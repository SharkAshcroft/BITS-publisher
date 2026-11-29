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

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);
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
  await uploadBytes(fileRef, file);
  return getDownloadURL(fileRef);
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
