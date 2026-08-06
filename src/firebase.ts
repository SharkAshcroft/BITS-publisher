import { initializeApp } from "firebase/app";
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
  orderBy,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";

// ─── Replace these values with your own Firebase project config ───────────────
const firebaseConfig = {
  apiKey: "AIzaSyB4DF54JRu5J-M-5O8zRDV1FcxpjbGHvYo",
  authDomain: "bits-publisher.firebaseapp.com",
  projectId: "bits-publisher",
  storageBucket: "bits-publisher.firebasestorage.app",
  messagingSenderId: "113511747545",
  appId: "1:113511747545:web:dc92966b59dd6feb0cd3c8",
  measurementId: "G-9TLP5ZYBSK",
};
// ─────────────────────────────────────────────────────────────────────────────

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);

const FIREBASE_TIMEOUT_MS = 8000;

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
        return "Firestore rejected the write because the project rules are blocking it. This is a Firebase/security-rules issue rather than a UI bug.";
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
// eslint-disable-next-line @typescript-eslint/no-explicit-any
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

const ARTICLES = "articles";

export async function listArticles(): Promise<ArticleMeta[]> {
  const q = query(collection(db, ARTICLES), orderBy("updatedAt", "desc"));
  const snap = await withFirebaseTimeout(getDocs(q), "Loading articles");
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ArticleMeta));
}

export async function getArticle(id: string): Promise<ArticleData | null> {
  const snap = await withFirebaseTimeout(getDoc(doc(db, ARTICLES, id)), "Loading article");
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as ArticleData;
}

export async function createArticle(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload: Omit<ArticleData, "id" | "createdAt" | "updatedAt">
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload: Omit<ArticleData, "id" | "createdAt" | "updatedAt">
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
