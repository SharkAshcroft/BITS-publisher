import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth-context";
import "./admin.css";

/** Wraps every /admin route except /admin/login. Rules enforce the same check server-side. */
export default function AdminGate() {
  const { user, isAdmin, loading, accessError, signOutUser } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="admin-root admin-center" role="status">
        <div className="admin-spinner" aria-hidden="true" />
        <p>Checking your access…</p>
      </div>
    );
  }

  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;

  if (!isAdmin) {
    return (
      <div className="admin-root admin-center">
        <div className="admin-card">
          <h1>{accessError ? "Could not verify access" : "Not an authorized editor"}</h1>
          {accessError ? (
            <p>{accessError}</p>
          ) : (
            <>
              <p>
                <strong>{user.email}</strong> is signed in but has not been added as a BITS editor.
                Ask an existing editor to add this account, then sign in again.
              </p>
              <p className="admin-hint">
                Your user ID, needed to be added as an editor: <code>{user.uid}</code>
              </p>
            </>
          )}
          <div className="admin-actions">
            <button type="button" className="primary-button" onClick={() => void signOutUser()}>Sign out</button>
            <a className="secondary-button admin-link-button" href="/">Back to the website</a>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
