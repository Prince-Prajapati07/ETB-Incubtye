import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
} from "react-router-dom";
import { SessionProvider, useSession } from "./session";
import { Auth } from "./Auth";
import { Events } from "./Events";
import { Bookings } from "./Bookings";
import { Admin } from "./Admin";
import "./styles.css";
function Layout() {
  const { session, setSession } = useSession();
  if (!session) return <Navigate to="/login" replace />;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink className="brand" to="/events">
          <span className="brand-symbol">g.</span> gather
        </NavLink>
        <p className="nav-label">YOUR WORLD, LIVE</p>
        <nav aria-label="Main navigation">
          <NavLink to="/events">
            <span aria-hidden="true">◈</span> Discover events
          </NavLink>
          <NavLink to="/bookings">
            <span aria-hidden="true">▤</span> My bookings
          </NavLink>
          {session.user.role === "admin" && (
            <NavLink to="/admin">
              <span aria-hidden="true">✳</span> Admin studio
            </NavLink>
          )}
        </nav>
        <div className="sidebar-note">
          <span aria-hidden="true">↗</span>
          <p>
            There’s a whole
            <br />
            world out there.
          </p>
          <small>Make time for it.</small>
        </div>
        <div className="profile">
          <span className="avatar">
            {session.user.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <strong>{session.user.name}</strong>
            <small>{session.user.role}</small>
          </div>
          <button
            title="Log out"
            aria-label="Log out"
            onClick={() => setSession(null)}
          >
            ↪
          </button>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <span>EXPERIENCES OVER EVERYTHING</span>
          <span className="live-dot">Your next great plan awaits</span>
        </header>
        <main className="content">
          <Outlet />
        </main>
        <footer>
          gather <span>Good company. Great experiences.</span>
          <span>Made for showing up.</span>
        </footer>
      </div>
    </div>
  );
}
function AdminGuard() {
  return useSession().session?.user.role === "admin" ? (
    <Admin />
  ) : (
    <Navigate to="/events" replace />
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SessionProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Auth />} />
          <Route path="/register" element={<Auth register />} />
          <Route element={<Layout />}>
            <Route path="/events" element={<Events />} />
            <Route path="/bookings" element={<Bookings />} />
            <Route path="/admin" element={<AdminGuard />} />
          </Route>
          <Route path="*" element={<Navigate to="/events" replace />} />
        </Routes>
      </BrowserRouter>
    </SessionProvider>
  </StrictMode>,
);
