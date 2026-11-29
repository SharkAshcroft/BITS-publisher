import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Nav from "./components/Nav";
import Footer from "./components/Footer";
import "./styles/layout.css";
import "./styles/components.css";

/** Resets scroll on route change (and honours #anchors on the same page). */
function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const id = decodeURIComponent(hash.slice(1));
      // Wait a frame so the target section has rendered after navigation.
      const frame = requestAnimationFrame(() => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ block: "start" });
          el.focus({ preventScroll: true });
        }
      });
      return () => cancelAnimationFrame(frame);
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);
  return null;
}

export default function SiteLayout() {
  const { pathname } = useLocation();
  return (
    <>
      <a className="s-skip" href="#main">Skip to main content</a>
      <ScrollManager />
      <Nav />
      <main id="main" tabIndex={-1} className="s-main">
        {/* key forces the page fade-in animation on every route change */}
        <div key={pathname} className="s-page">
          <Outlet />
        </div>
      </main>
      <Footer />
    </>
  );
}
