import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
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

export default function App() {
  return (
    <HashRouter>
      <QueryParamRedirect />
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/event/:eventId" element={<EventPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
          Multi-Event RSVP SaaS • Serverless Architecture (GitHub Pages + Google Apps Script + Google Sheets)
        </footer>
      </div>
    </HashRouter>
  );
}
