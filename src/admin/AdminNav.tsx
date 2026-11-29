import { NavLink } from "react-router-dom";
import { useAuth } from "../lib/auth-context";
import "./admin.css";

export default function AdminNav() {
  const { user, signOutUser } = useAuth();
  return (
    <nav className="admin-nav" aria-label="Admin sections">
      <NavLink to="/admin" end>Articles</NavLink>
      <NavLink to="/admin/events">Events</NavLink>
      <NavLink to="/admin/recruitment">Recruitment</NavLink>
      <NavLink to="/">View site ↗</NavLink>
      <button type="button" className="admin-nav-signout" onClick={() => void signOutUser()} title={user?.email ?? undefined}>
        Sign out
      </button>
    </nav>
  );
}
