import { createContext, useContext } from "react";
import type { User } from "firebase/auth";
import type { AccessRequest } from "../firebase";

export type AuthState = {
  user: User | null;
  isAdmin: boolean;
  /** True until Firebase has reported the initial auth state and the editor check finished. */
  loading: boolean;
  /** Set when the editor check itself failed (network, rules), as opposed to "not an editor". */
  accessError: string | null;
  /** Whether the signed-in email address has been verified (always true for Google). */
  emailVerified: boolean;
  /** The signed-in user's access request, when they are not yet an editor. */
  request: AccessRequest | null;
  /** An error from a sign-in that finished on another page (redirect flow). */
  redirectError: string | null;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  /** Sends Firebase's own verification email to the signed-in address. */
  resendVerification: () => Promise<void>;
  /** Re-reads the account (verified flag, editor status, request status). Resolves to the verified flag. */
  refreshAccess: () => Promise<boolean>;
  requestAccess: (name: string) => Promise<void>;
  /** What happened to the notification email after the last request (null = no request sent in this session). */
  notify: { result: "sent" | "not-configured" | "failed"; recipients: string[] } | null;
  cancelRequest: () => Promise<void>;
};

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
