import { Link, useLocation } from 'react-router-dom';
import { hasApiConfig, hasGoogleConfig } from '../lib/config';

export default function Navbar() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');
  const configured = hasApiConfig() && hasGoogleConfig();

  return (
    <nav className="navbar navbar-expand-md navbar-dark bg-dark border-bottom border-secondary-subtle sticky-top">
      <div className="container">
        <Link to="/" className="navbar-brand d-flex align-items-center gap-2 fw-semibold">
          <i className="bi bi-calendar2-check-fill text-primary"></i>
          <span>RSVP Portal</span>
        </Link>

        <div className="d-flex align-items-center gap-2">
          {!configured && (
            <span
              className="badge text-bg-warning d-none d-md-inline-block"
              title="Missing VITE_API_BASE_URL or VITE_GOOGLE_CLIENT_ID"
            >
              Setup Diperlukan
            </span>
          )}
          <Link
            to="/"
            className={`btn btn-sm ${!isAdmin && location.pathname === '/' ? 'btn-primary' : 'btn-outline-light'}`}
          >
            <i className="bi bi-house-door me-1"></i>
            Utama
          </Link>
          <Link
            to="/login"
            className={`btn btn-sm ${location.pathname === '/login' ? 'btn-warning' : 'btn-outline-warning'}`}
          >
            <i className="bi bi-award me-1"></i>
            Log Masuk / Mata
          </Link>
        </div>
      </div>
    </nav>
  );
}
