import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth-context";
import "./admin.css";

function friendlyAuthError(error: unknown): string {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-email":
      return "That email and password do not match an account.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a moment and try again, or reset your password.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "The Google sign-in window was closed before finishing.";
    case "auth/operation-not-allowed":
      return "This sign-in method is not enabled in the Firebase console yet.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    default:
      return "Sign-in failed. Please try again.";
  }
}

export default function AdminLogin() {
  const { user, loading, signInWithEmail, signInWithGoogle, resetPassword } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/admin";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  if (!loading && user) return <Navigate to={from} replace />;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage({ kind: "error", text: friendlyAuthError(error) });
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => signInWithEmail(email, password));
  };

  const onReset = () => {
    if (!email.trim()) {
      setMessage({ kind: "error", text: "Enter your email above first, then choose “Forgot password”." });
      return;
    }
    void run(async () => {
      await resetPassword(email);
      setMessage({ kind: "info", text: "If that account exists, a reset email is on its way." });
    });
  };

  return (
    <div className="admin-root admin-center">
      <div className="admin-card admin-login">
        <img src="/brand/bits-blue.png" alt="BITS logo" className="admin-login-logo" />
        <h1>BITS Content Studio</h1>
        <p className="admin-hint">Sign in with an authorized BITS editor account.</p>

        <form onSubmit={onSubmit} className="admin-form">
          <label>
            Email
            <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Password
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {message && (
            <p className={message.kind === "error" ? "admin-msg admin-msg--error" : "admin-msg admin-msg--info"} role="alert">
              {message.text}
            </p>
          )}
          <button type="submit" className="primary-button" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <div className="admin-divider"><span>or</span></div>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void run(signInWithGoogle)}>
          Continue with Google
        </button>
        <button type="button" className="admin-text-button" disabled={busy} onClick={onReset}>
          Forgot password
        </button>
        <a className="admin-text-button" href="/">← Back to the website</a>
      </div>
    </div>
  );
}
