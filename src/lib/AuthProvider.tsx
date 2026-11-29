import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { auth, checkIsAdmin, getFirebaseErrorMessage } from "../firebase";
import { AuthContext, type AuthState } from "./auth-context";

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setAccessError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      checkIsAdmin(nextUser.uid)
        .then((ok) => {
          if (cancelled) return;
          setIsAdmin(ok);
          setAccessError(null);
        })
        .catch((error) => {
          if (cancelled) return;
          setIsAdmin(false);
          setAccessError(getFirebaseErrorMessage(error, "Could not verify editor access."));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      isAdmin,
      loading,
      accessError,
      signInWithEmail: async (email, password) => {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      },
      signInWithGoogle: async () => {
        await signInWithPopup(auth, new GoogleAuthProvider());
      },
      resetPassword: async (email) => {
        await sendPasswordResetEmail(auth, email.trim());
      },
      signOutUser: async () => {
        await signOut(auth);
      },
    }),
    [user, isAdmin, loading, accessError]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
