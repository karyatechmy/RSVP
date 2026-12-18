import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { hasApiConfig, hasGoogleConfig, USER_SESSION_KEY } from '../lib/config';
import { decodeJwtPayload } from '../lib/calendar';
import Icon from './Icon';

function getSessionUser() {
  const token = sessionStorage.getItem(USER_SESSION_KEY);
  if (!token) return null;
  const payload = decodeJwtPayload(token);
  if (!payload || !payload.email) return null;
  return {
    name: payload.name || payload.email,
    email: payload.email,
    picture: payload.picture || '',
  };
}

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const configured = hasApiConfig() && hasGoogleConfig();
  const [user, setUser] = useState(() => getSessionUser());
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    setUser(getSessionUser());
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const syncAuth = () => setUser(getSessionUser());
    window.addEventListener('rsvp-auth-changed', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.removeEventListener('rsvp-auth-changed', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutsideClick(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [menuOpen]);

  function handleLogout() {
    sessionStorage.removeItem(USER_SESSION_KEY);
    setUser(null);
    setMenuOpen(false);
    window.dispatchEvent(new Event('rsvp-auth-changed'));
    if (location.pathname.startsWith('/login')) {
      navigate('/');
    }
  }

  return (
    <nav className="navbar navbar-expand-md navbar-dark bg-dark border-bottom border-secondary-subtle sticky-top">
      <div className="container">
        <Link to="/" className="navbar-brand d-flex align-items-center gap-2 fw-semibold">
          <Icon name="calendar2-check-fill" className="text-primary" />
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

          {!user ? (
            <Link
              to="/login"
              className={`btn btn-sm ${
                location.pathname.startsWith('/login') ? 'btn-primary' : 'btn-outline-light'
              }`}
            >
              <Icon name="box-arrow-in-right" className="me-1" />
              Login
            </Link>
          ) : (
            <div className="dropdown position-relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="btn btn-sm btn-outline-light d-flex align-items-center gap-2 dropdown-toggle"
                aria-expanded={menuOpen}
              >
                {user.picture ? (
                  <img
                    src={user.picture}
                    alt={user.name}
                    className="rounded-circle object-fit-cover"
                    style={{ width: 22, height: 22 }}
                  />
                ) : (
                  <span
                    className="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold"
                    style={{ width: 22, height: 22, fontSize: 11 }}
                  >
                    {user.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="d-none d-sm-inline text-truncate" style={{ maxWidth: 130 }}>
                  {user.name.split(' ')[0]}
                </span>
                <span className="d-sm-none">Profil</span>
              </button>

              {menuOpen && (
                <div
                  className="dropdown-menu dropdown-menu-end show shadow-sm mt-2"
                  style={{ right: 0, left: 'auto', minWidth: 220 }}
                >
                  <div className="px-3 py-2 border-bottom">
                    <div className="fw-bold small text-truncate">{user.name}</div>
                    <div className="text-body-secondary text-truncate" style={{ fontSize: 11 }}>
                      {user.email}
                    </div>
                  </div>
                  <Link
                    to="/login"
                    onClick={() => setMenuOpen(false)}
                    className="dropdown-item small py-2"
                  >
                    <Icon name="person-circle" className="me-2 text-primary" />
                    Profil &amp; QR Kenalan
                  </Link>
                  <div className="dropdown-divider my-1"></div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="dropdown-item small py-2 text-danger"
                  >
                    <Icon name="box-arrow-right" className="me-2" />
                    Log Keluar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
