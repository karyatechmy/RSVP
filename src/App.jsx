import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import EventPage from './pages/EventPage';
import AdminPage from './pages/AdminPage';

/**
 * Supports `?event=<event_id>` links by redirecting to `/#/event/<event_id>`
 * so both query-param and HashRouter URLs work cleanly on GitHub Pages.
 */
function QueryParamRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const eventParam = params.get('event');
    if (eventParam) {
      window.history.replaceState({}, '', window.location.pathname + window.location.hash);
      navigate(`/event/${encodeURIComponent(eventParam.trim())}`, { replace: true });
    }
  }, [navigate]);

  return null;
}

function AppLayout() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  if (isAdminRoute) {
    return (
      <Routes>
        <Route path="/admin" element={<AdminPage />} />
      </Routes>
    );
  }

  return (
    <div className="min-vh-100 d-flex flex-column bg-body-tertiary">
      <Navbar />
      <main className="flex-grow-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/event/:eventId" element={<EventPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="border-top bg-white py-3 text-center small text-body-secondary">
        <div className="container">
          Sistem RSVP Pelbagai Acara &bull; Powered by Google Sheets &amp; Apps Script
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <QueryParamRedirect />
      <AppLayout />
    </HashRouter>
  );
}
