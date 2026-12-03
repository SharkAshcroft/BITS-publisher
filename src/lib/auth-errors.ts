/** Turns a Firebase Auth error into something an editor can act on, keeping the raw code for debugging. */
export type FriendlyAuthError = { message: string; code: string };

export function friendlyAuthError(error: unknown): FriendlyAuthError {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "unknown";
  const host = typeof window !== "undefined" ? window.location.hostname : "this site";
  const map: Record<string, string> = {
    "auth/invalid-credential": "That email and password do not match an account.",
    "auth/wrong-password": "That email and password do not match an account.",
    "auth/user-not-found": "That email and password do not match an account.",
    "auth/invalid-email": "That email address does not look right.",
    "auth/missing-password": "Enter your password.",
    "auth/weak-password": "Choose a stronger password (at least 6 characters).",
    "auth/email-already-in-use": "An account with this email already exists. Use “Sign in” instead.",
    "auth/user-disabled": "This account has been disabled. Contact a BITS editor.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes, or reset your password.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
    "auth/operation-not-allowed": "This sign-in method is not turned on yet. In the Firebase console, open Authentication → Sign-in method and enable it.",
    "auth/unauthorized-domain": `“${host}” is not an authorised domain for sign-in. In the Firebase console, open Authentication → Settings → Authorized domains and add “${host}”. (Using http://localhost:5173 instead of 127.0.0.1 also works while developing.)`,
    "auth/popup-closed-by-user": "The Google window was closed before sign-in finished. If it closes by itself straight away, this domain is probably not authorised (see Authentication → Settings → Authorized domains).",
    "auth/cancelled-popup-request": "Another sign-in window was already open. Close it and try again.",
    "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site and try again.",
    "auth/account-exists-with-different-credential": "This email already has an account that uses a different sign-in method. Sign in with that method instead.",
    "auth/internal-error": "Firebase reported an internal error. This is usually a misconfigured sign-in provider or API key restriction — check the Firebase console and the browser console.",
    "auth/invalid-api-key": "The Firebase API key is invalid. Check the project configuration.",
    "auth/requires-recent-login": "Please sign in again to continue.",
  };
  if (code.startsWith("auth/requests-from-referer")) {
    return { code, message: "The Firebase API key is restricted and blocks this website. In Google Cloud → APIs & Services → Credentials, add this site to the key's allowed referrers." };
  }
  return { code, message: map[code] ?? "Sign-in failed. The exact error code is shown below." };
}
