import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  auth,
  cancelAccessRequest,
  checkIsAdmin,
  createAccessRequest,
  getFirebaseErrorMessage,
  getMyAccessRequest,
  type AccessRequest,
} from "../firebase";
import { AuthContext, type AuthState } from "./auth-context";
import { friendlyAuthError } from "./auth-errors";
import { getNotifyEmails, notifyAccessRequest } from "./notify";

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [request, setRequest] = useState<AccessRequest | null>(null);
  const [redirectError, setRedirectError] = useState<string | null>(null);
  const [notify, setNotify] = useState<AuthState["notify"]>(null);
  const alive = useRef(true);

  /** Reads editor status and, for non-editors, their access request. */
  const loadAccess = useCallback(async (current: User) => {
    try {
      const admin = await checkIsAdmin(current.uid);
      if (!alive.current) return;
      setIsAdmin(admin);
      setAccessError(null);
      if (admin) {
        setRequest(null);
      } else {
        // A failed request lookup must not hide the page, so it is non-fatal.
        setRequest(await getMyAccessRequest(current.uid).catch(() => null));
      }
    } catch (error) {
      if (!alive.current) return;
      setIsAdmin(false);
      setRequest(null);
      setAccessError(getFirebaseErrorMessage(error, "Could not verify editor access."));
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    // Finishes a redirect-based Google sign-in (used when the popup is blocked) and surfaces its error.
    getRedirectResult(auth).catch((error) => {
      const { message, code } = friendlyAuthError(error);
      if (alive.current) setRedirectError(`${message} (${code})`);
    });
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setRequest(null);
        setEmailVerified(false);
        setAccessError(null);
        setLoading(false);
        return;
      }
      setEmailVerified(nextUser.emailVerified);
      setLoading(true);
      void loadAccess(nextUser).finally(() => {
        if (alive.current) setLoading(false);
      });
    });
    return () => {
      alive.current = false;
      unsubscribe();
    };
  }, [loadAccess]);

  const refreshAccess = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    // A new ID token carries the updated email_verified claim that the security rules check.
    await current.getIdToken(true);
    setEmailVerified(current.emailVerified);
    await loadAccess(current);
    return current.emailVerified;
  }, [loadAccess]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      isAdmin,
      loading,
      accessError,
      emailVerified,
      request,
      redirectError,
      notify,
      signInWithEmail: async (email, password) => {
        setRedirectError(null);
        await signInWithEmailAndPassword(auth, email.trim(), password);
      },
      signUpWithEmail: async (name, email, password) => {
        setRedirectError(null);
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
        await sendEmailVerification(cred.user);
      },
      signInWithGoogle: async () => {
        setRedirectError(null);
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        try {
          await signInWithPopup(auth, provider);
        } catch (error) {
          const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "";
          // Popups can be blocked outright (some mobile / in-app browsers). A full-page redirect always works.
          if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
            await signInWithRedirect(auth, provider);
            return;
          }
          throw error;
        }
      },
      resetPassword: async (email) => {
        await sendPasswordResetEmail(auth, email.trim());
      },
      signOutUser: async () => {
        await signOut(auth);
      },
      resendVerification: async () => {
        if (auth.currentUser) await sendEmailVerification(auth.currentUser);
      },
      refreshAccess,
      requestAccess: async (name) => {
        const current = auth.currentUser;
        if (!current?.email) throw new Error("No email address on this account.");
        const person = { uid: current.uid, email: current.email, name: (name || current.displayName || current.email).trim() };
        await createAccessRequest(person);
        // Tell the editors. A failure here never blocks the request: it is already saved for them on the Team page.
        const recipients = await getNotifyEmails();
        setNotify({ result: await notifyAccessRequest(person, recipients), recipients });
        await loadAccess(current);
      },
      cancelRequest: async () => {
        const current = auth.currentUser;
        if (!current) return;
        await cancelAccessRequest(current.uid);
        await loadAccess(current);
      },
    }),
    [user, isAdmin, loading, accessError, emailVerified, request, redirectError, notify, refreshAccess, loadAccess]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
