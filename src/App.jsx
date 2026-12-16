import { Suspense, lazy, useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import EventPage from './pages/EventPage';

const AdminPage = lazy(() => import('./pages/AdminPage'));
const SpeakerInvitePage = lazy(() => import('./pages/SpeakerInvitePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const QrClaimPage = lazy(() => import('./pages/QrClaimPage'));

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
      <Suspense
        fallback={
          <div className="login-page bg-body-secondary min-vh-100">
            <div className="text-center">
              <div className="spinner-border text-primary mb-2" role="status"></div>
              <p className="small text-body-secondary mb-0">Memuatkan Portal Admin...</p>
            </div>
          </div>
        }
      >
        <Routes>
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <div className="min-vh-100 d-flex flex-column bg-body-tertiary">
      <Navbar />
      <main className="flex-grow-1 pb-5">
        <Suspense
          fallback={
            <div className="container py-5 text-center text-body-secondary">
              <div className="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
              Memuatkan...
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/event/:eventId" element={<EventPage />} />
            <Route path="/speaker-invite/:token" element={<SpeakerInvitePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/checkin/:eventId" element={<QrClaimPage mode="checkin" />} />
            <Route path="/claim-qr/:qrId" element={<QrClaimPage mode="special" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <footer className="fixed-bottom border-top bg-white py-3 text-center small text-body-secondary">
        <div className="container">
          Sistem RSVP Pelbagai Acara &bull; Powered by Serverless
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
