import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import {
  getFirestore,
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  setDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  Timestamp,
  writeBatch,
  type FieldValue,
} from "firebase/firestore";

export { serverTimestamp, Timestamp };

// Firebase web config is public by design (it identifies the project, it does not
// grant access). Access is enforced by firestore.rules and storage.rules, NOT by
// hiding these values. Override with VITE_FIREBASE_* variables to point the site at
// a different Firebase project.
const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? "AIzaSyB4DF54JRu5J-M-5O8zRDV1FcxpjbGHvYo",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? "bits-publisher.firebaseapp.com",
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? "bits-publisher",
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? "bits-publisher.firebasestorage.app",
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "113511747545",
  appId: env.VITE_FIREBASE_APP_ID ?? "1:113511747545:web:dc92966b59dd6feb0cd3c8",
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_BUCKET = firebaseConfig.storageBucket;

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);
// By default the Storage SDK silently retries a failed upload for up to 10 minutes, which looks like "nothing happens".
// Fail fast instead so the editor can show what is wrong.
storage.maxUploadRetryTime = 15000;
storage.maxOperationRetryTime = 15000;
export const auth = getAuth(app);

const FIREBASE_TIMEOUT_MS = 12000;

async function withFirebaseTimeout<T>(operation: Promise<T>, label: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      operation,
      new Promise<T>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(new Error(`${label} timed out after ${FIREBASE_TIMEOUT_MS}ms`));
        }, FIREBASE_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

export function getFirebaseErrorMessage(error: unknown, fallback = "Firebase request failed."): string {
  if (typeof error === "object" && error && "code" in error) {
    const code = String((error as { code?: string }).code ?? "");
    switch (code) {
      case "permission-denied":
        return "You do not have permission to do that. Sign in with an authorized BITS editor account, and make sure the Firebase security rules from this project are deployed.";
      case "unavailable":
        return "Firestore is temporarily unavailable. Please try again in a moment.";
      case "failed-precondition":
        return "Firestore is not enabled or configured correctly for this project.";
      case "not-found":
        return "The requested article could not be found in Firestore.";
      case "storage/unauthorized":
        return "Firebase Storage refused the upload. Publish storage.rules in Firebase → Storage → Rules (open /admin/setup for the exact rules), and make sure you are signed in as an editor.";
      case "storage/unauthenticated":
        return "You are signed out. Sign in again, then retry the upload.";
      case "storage/bucket-not-found":
      case "storage/project-not-found":
        return "Firebase Storage is not set up for this project yet. Open Firebase → Storage → Get started (it may require the Blaze plan).";
      case "storage/quota-exceeded":
        return "The Firebase Storage quota is used up.";
      case "storage/retry-limit-exceeded":
      case "storage/timeout":
        return "The upload took too long or could not reach Firebase Storage. Check your connection; if it keeps happening, Storage may not be enabled for this project (open /admin/setup).";
      default:
        break;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type ArticleMeta = {
  id: string;
  title: string;
  category: string;
  author: string;
  description: string;
  status: "draft" | "published";
  /** Denormalised cover image (first image in the article). Optional on legacy docs. */
  coverImage?: string;
  /** Set the first time an article is published. Legacy docs fall back to updatedAt. */
  publishedAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
};

export type ArticleData = ArticleMeta & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  editorState: any; // the full EditorSnapshot from App.tsx
};

// ─── Firestore helpers ────────────────────────────────────────────────────────

/**
 * Recursively removes keys whose value is `undefined` from an object/array.
 * Firestore rejects writes containing undefined field values, so every payload
 * must be cleaned before being passed to addDoc / setDoc.
 */
function removeUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(removeUndefined) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, removeUndefined(v)])
    ) as T;
  }
  return value;
}

export type ArticleWriteInput = Omit<ArticleData, "id" | "createdAt" | "updatedAt" | "publishedAt"> & {
  publishedAt?: FieldValue;
};

const ARTICLES = "articles";

export async function listArticles(): Promise<ArticleMeta[]> {
  const q = query(collection(db, ARTICLES), orderBy("updatedAt", "desc"));
  const snap = await withFirebaseTimeout(getDocs(q), "Loading articles");
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ArticleMeta));
}

/**
 * Public query. Only returns published articles, which is exactly what the
 * Firestore rules allow unauthenticated visitors to read. Sorting happens on the
 * client so no composite index is required.
 */
export async function listPublishedArticles(): Promise<ArticleData[]> {
  const q = query(collection(db, ARTICLES), where("status", "==", "published"));
  const snap = await withFirebaseTimeout(getDocs(q), "Loading articles");
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ArticleData));
}

export async function getArticle(id: string): Promise<ArticleData | null> {
  const snap = await withFirebaseTimeout(getDoc(doc(db, ARTICLES, id)), "Loading article");
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as ArticleData;
}

export async function createArticle(
  payload: ArticleWriteInput
): Promise<string> {
  const ref = await withFirebaseTimeout(addDoc(collection(db, ARTICLES), removeUndefined({
    ...payload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })), "Creating article");
  return ref.id;
}

export async function saveArticle(
  id: string,
  payload: ArticleWriteInput
): Promise<void> {
  await withFirebaseTimeout(setDoc(
    doc(db, ARTICLES, id),
    removeUndefined({ ...payload, updatedAt: serverTimestamp() }),
    { merge: true }
  ), "Saving article");
}

export async function deleteArticle(id: string): Promise<void> {
  await withFirebaseTimeout(deleteDoc(doc(db, ARTICLES, id)), "Deleting article");
}

// ─── Firebase Storage helpers ─────────────────────────────────────────────────

/**
 * Uploads a File (or Blob) to Firebase Storage under images/<articleId>/<filename>
 * and returns the public download URL.
 */
export async function uploadImageToStorage(
  file: File,
  articleId: string,
  slot: string,          // e.g. "img_abc123" or "gallery_abc123_0" or "pageBg"
): Promise<string> {
  const ext = file.name.split(".").pop() ?? "webp";
  const path = `images/${articleId}/${slot}.${ext}`;
  const fileRef = storageRef(storage, path);
  await withStorageTimeout(uploadBytes(fileRef, file), 45000);
  return withStorageTimeout(getDownloadURL(fileRef), 15000);
}

/** True when a failure means "Storage can't be used right now" (as opposed to a bad file). */
export function isStorageUnavailable(error: unknown): boolean {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "";
  return [
    "storage/unauthorized", "storage/unauthenticated", "storage/bucket-not-found", "storage/project-not-found",
    "storage/quota-exceeded", "storage/retry-limit-exceeded", "storage/timeout", "storage/unknown",
  ].includes(code);
}

function withStorageTimeout<T>(operation: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("Storage upload timed out"), { code: "storage/timeout" })), ms);
  });
  return Promise.race([operation, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * Deletes an image from Firebase Storage by its download URL.
 * Firebase Storage download URLs encode the object path inside the `name`
 * query parameter (URL-encoded). We must decode that and pass the bare path
 * to storageRef() — NOT the full https:// URL.
 * Silently ignores errors (e.g. already deleted).
 */
export async function deleteImageFromStorage(url: string): Promise<void> {
  try {
    // Download URLs look like:
    //   https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<encoded-path>?...
    // The object path is the URL-decoded segment after /o/
    const match = url.match(/\/o\/([^?]+)/);
    if (!match) return; // not a Firebase Storage URL, skip
    const storagePath = decodeURIComponent(match[1]);
    const fileRef = storageRef(storage, storagePath);
    await deleteObject(fileRef);
  } catch { /* ignore */ }
}


// ─── Admin check ──────────────────────────────────────────────────────────────

/** An editor is a user who has a document at admins/<uid>. Rules enforce the same check. */
export async function checkIsAdmin(uid: string): Promise<boolean> {
  const snap = await withFirebaseTimeout(getDoc(doc(db, "admins", uid)), "Checking editor access");
  return snap.exists();
}

// ─── Events ───────────────────────────────────────────────────────────────────

export type SiteEvent = {
  id: string;
  title: string;
  description: string;
  /** Start of the event. Null means the date has not been announced. */
  startsAt: Timestamp | null;
  endsAt: Timestamp | null;
  location: string;
  coverImage: string;
  /** Optional published article id with more coverage of this event. */
  articleId: string;
  /** Optional id of one of the official activities (see src/data/activities.ts). */
  activityId: string;
  featured: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
};

export type SiteEventInput = Omit<SiteEvent, "id" | "createdAt" | "updatedAt">;

const EVENTS = "events";

export async function listEvents(): Promise<SiteEvent[]> {
  const snap = await withFirebaseTimeout(getDocs(collection(db, EVENTS)), "Loading events");
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SiteEvent));
}

export async function createEvent(input: SiteEventInput): Promise<string> {
  const ref = await withFirebaseTimeout(
    addDoc(collection(db, EVENTS), removeUndefined({ ...input, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })),
    "Creating event"
  );
  return ref.id;
}

export async function saveEvent(id: string, input: SiteEventInput): Promise<void> {
  await withFirebaseTimeout(
    setDoc(doc(db, EVENTS, id), removeUndefined({ ...input, updatedAt: serverTimestamp() }), { merge: true }),
    "Saving event"
  );
}

export async function deleteEvent(id: string): Promise<void> {
  await withFirebaseTimeout(deleteDoc(doc(db, EVENTS, id)), "Deleting event");
}

// ─── Recruitment settings ─────────────────────────────────────────────────────

export type RecruitmentStatus = "closed" | "opening-soon" | "open";

export type RecruitmentSettings = {
  status: RecruitmentStatus;
  /** Application form URL. Only shown when status is "open" and the URL is https. */
  formUrl: string;
  /** Free text, e.g. "Second Semester" — whatever the officers want to show. */
  periodLabel: string;
  /** Free text, e.g. a deadline sentence. Never auto-generated. */
  deadlineNote: string;
  /** Extra note shown on the Join page. */
  note: string;
};

export const DEFAULT_RECRUITMENT: RecruitmentSettings = {
  status: "closed",
  formUrl: "",
  periodLabel: "",
  deadlineNote: "",
  note: "",
};

export async function getRecruitmentSettings(): Promise<RecruitmentSettings> {
  const snap = await withFirebaseTimeout(getDoc(doc(db, "siteSettings", "recruitment")), "Loading recruitment info");
  if (!snap.exists()) return DEFAULT_RECRUITMENT;
  return { ...DEFAULT_RECRUITMENT, ...(snap.data() as Partial<RecruitmentSettings>) };
}

export async function saveRecruitmentSettings(settings: RecruitmentSettings): Promise<void> {
  await withFirebaseTimeout(
    setDoc(doc(db, "siteSettings", "recruitment"), removeUndefined({ ...settings, updatedAt: serverTimestamp() })),
    "Saving recruitment info"
  );
}

/** Uploads an event cover image under events/<eventKey>/. */
export async function uploadEventImage(file: File, eventKey: string): Promise<string> {
  const ext = file.name.split(".").pop() ?? "webp";
  const fileRef = storageRef(storage, `events/${eventKey}/cover_${Date.now()}.${ext}`);
  await uploadBytes(fileRef, file);
  return getDownloadURL(fileRef);
}


// ─── Editor access (requests, approvals, team) ────────────────────────────────

export type AccessRequestStatus = "pending" | "approved" | "denied";

export type AccessRequest = {
  /** Same as the requester's Firebase user id. */
  id: string;
  email: string;
  name: string;
  status: AccessRequestStatus;
  createdAt?: Timestamp | null;
  decidedBy?: string;
  decidedAt?: Timestamp | null;
};

export type EditorRecord = {
  id: string;
  email: string;
  name: string;
  addedBy?: string;
  addedAt?: Timestamp | null;
};

const ACCESS_REQUESTS = "accessRequests";
const ADMINS = "admins";

export async function getMyAccessRequest(uid: string): Promise<AccessRequest | null> {
  const snap = await withFirebaseTimeout(getDoc(doc(db, ACCESS_REQUESTS, uid)), "Checking your access request");
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as AccessRequest) : null;
}

/** Creates a pending request. Rules only allow it for a verified email address. */
export async function createAccessRequest(user: { uid: string; email: string; name: string }): Promise<void> {
  await withFirebaseTimeout(
    setDoc(doc(db, ACCESS_REQUESTS, user.uid), {
      email: user.email.trim().toLowerCase(),
      name: user.name.trim() || user.email.split("@")[0],
      status: "pending",
      createdAt: serverTimestamp(),
    }),
    "Sending your access request"
  );
}

export async function cancelAccessRequest(uid: string): Promise<void> {
  await withFirebaseTimeout(deleteDoc(doc(db, ACCESS_REQUESTS, uid)), "Cancelling the request");
}

export async function listAccessRequests(): Promise<AccessRequest[]> {
  const snap = await withFirebaseTimeout(getDocs(collection(db, ACCESS_REQUESTS)), "Loading access requests");
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AccessRequest));
}

/** Approve (also grants editor access, atomically) or deny a request. Editors only. */
export async function resolveAccessRequest(
  request: AccessRequest,
  approve: boolean,
  by: { uid: string; email: string }
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, ACCESS_REQUESTS, request.id), {
    status: approve ? "approved" : "denied",
    decidedBy: by.email,
    decidedAt: serverTimestamp(),
  });
  if (approve) {
    batch.set(doc(db, ADMINS, request.id), {
      email: request.email,
      name: request.name,
      addedBy: by.email,
      addedAt: serverTimestamp(),
    });
  }
  await withFirebaseTimeout(batch.commit(), approve ? "Approving access" : "Declining the request");
}

export async function listEditors(): Promise<EditorRecord[]> {
  const snap = await withFirebaseTimeout(getDocs(collection(db, ADMINS)), "Loading editors");
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as EditorRecord));
}

/** Removes editor access and clears their request so they could ask again later. */
export async function removeEditor(uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, ADMINS, uid));
  batch.delete(doc(db, ACCESS_REQUESTS, uid));
  await withFirebaseTimeout(batch.commit(), "Removing the editor");
}


// ─── Access notification settings ─────────────────────────────────────────────

export type AccessSettings = {
  /** Addresses that should hear about new access requests. Public by design (like the contact email). */
  notifyEmails: string[];
};

export async function getAccessSettings(): Promise<AccessSettings> {
  const snap = await withFirebaseTimeout(getDoc(doc(db, "siteSettings", "access")), "Loading access settings");
  const data = snap.exists() ? (snap.data() as Partial<AccessSettings>) : {};
  return { notifyEmails: Array.isArray(data.notifyEmails) ? data.notifyEmails.filter((e) => typeof e === "string") : [] };
}

export async function saveAccessSettings(settings: AccessSettings): Promise<void> {
  await withFirebaseTimeout(
    setDoc(doc(db, "siteSettings", "access"), { notifyEmails: settings.notifyEmails, updatedAt: serverTimestamp() }),
    "Saving access settings"
  );
}
