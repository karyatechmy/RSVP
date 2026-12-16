import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listPublicEvents } from '../lib/api';
import { hasApiConfig, hasGoogleConfig } from '../lib/config';
import { formatEventSchedule, slugifyEventId } from '../lib/calendar';
import { applyHomeSeo } from '../lib/seo';

const PUBLIC_EVENTS_CACHE_KEY = 'rsvp_public_events_v1';

export default function HomePage() {
  const [eventSlug, setEventSlug] = useState('');
  const [events, setEvents] = useState(() => {
    try {
      const cached = sessionStorage.getItem(PUBLIC_EVENTS_CACHE_KEY);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loadingEvents, setLoadingEvents] = useState(() => events.length === 0);
  const [fetchError, setFetchError] = useState('');
  const [backendOutdated, setBackendOutdated] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!hasApiConfig()) return;
    let active = true;
    if (events.length === 0) setLoadingEvents(true);
    listPublicEvents()
      .then((res) => {
        if (!active) return;
        const list = res.events || [];
        setEvents(list);
        setBackendOutdated(false);
        try {
          sessionStorage.setItem(PUBLIC_EVENTS_CACHE_KEY, JSON.stringify(list));
        } catch {}
      })
      .catch((err) => {
        if (!active) return;
        const msg = err.message || 'Gagal memuatkan senarai acara.';
        if (msg.includes('Unknown GET action')) {
          setBackendOutdated(true);
          setFetchError('');
        } else if (events.length === 0) {
          setFetchError(msg);
        }
      })
      .finally(() => {
        if (active) setLoadingEvents(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    applyHomeSeo(events);
  }, [events]);

  function handleLookup(e) {
    e.preventDefault();
    const clean = slugifyEventId(eventSlug);
    if (clean) {
      navigate(`/event/${clean}`);
    }
  }

  return (
    <div className="container py-5">
      <div className="row justify-content-center mb-4">
        <div className="col-lg-8 text-center">
          <h1 className="fw-bold mb-2">Portal Pendaftaran Acara (RSVP)</h1>
          <p className="text-body-secondary mb-4">
            Masukkan ID acara atau pilih daripada senarai acara aktif di bawah untuk mengesahkan kehadiran anda.
          </p>

          {(!hasApiConfig() || !hasGoogleConfig()) && (
            <div className="alert alert-warning text-start small mb-4">
              <div className="fw-semibold mb-1">
                <i className="bi bi-exclamation-triangle me-1"></i>
                Konfigurasi Persekitaran Belum Lengkap
              </div>
              <div>
                Secret yang tiada:{' '}
                {!hasApiConfig() && <code className="me-1">VITE_API_BASE_URL</code>}
                {!hasGoogleConfig() && <code>VITE_GOOGLE_CLIENT_ID</code>}
              </div>
            </div>
          )}

          <form onSubmit={handleLookup} className="row g-2 justify-content-center">
            <div className="col-sm-8 col-md-7">
              <div className="input-group">
                <span className="input-group-text">
                  <i className="bi bi-hash"></i>
                </span>
                <input
                  type="text"
                  className="form-control"
                  value={eventSlug}
                  onChange={(e) => setEventSlug(e.target.value)}
                  placeholder="Masukkan ID acara (cth: tech-summit-2026)"
                />
              </div>
            </div>
            <div className="col-sm-auto">
              <button type="submit" className="btn btn-primary w-100">
                Buka Acara
                <i className="bi bi-arrow-right ms-1"></i>
              </button>
            </div>
          </form>
        </div>
      </div>

      <hr className="my-4" />

      <div className="d-flex align-items-center justify-content-between mb-3">
        <h2 className="h5 fw-bold mb-0">
          <i className="bi bi-calendar-event me-2 text-primary"></i>
          Acara Dibuka untuk RSVP
        </h2>
        <span className="badge text-bg-secondary">{events.length} Acara</span>
      </div>

      {loadingEvents ? (
        <div className="text-center py-5 text-body-secondary">
          <div className="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
          Memuatkan senarai acara...
        </div>
      ) : backendOutdated ? (
        <div className="alert alert-info small">
          <i className="bi bi-info-circle me-2"></i>
          Senarai acara automatik memerlukan versi terkini <code>backend/Code.gs</code> di Google Apps Script.
          Anda masih boleh membuka acara terus menggunakan ID acara di atas.
        </div>
      ) : fetchError ? (
        <div className="alert alert-danger small">{fetchError}</div>
      ) : events.length === 0 ? (
        <div className="card">
          <div className="card-body text-center py-5 text-body-secondary">
            <i className="bi bi-calendar-x fs-2 d-block mb-2"></i>
            Tiada acara aktif ditemui buat masa ini. Gunakan ID acara terus di atas jika anda mempunyai pautan khas.
          </div>
        </div>
      ) : (
        <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
          {events.map((ev) => (
            <div key={ev.event_id} className="col">
              <div className="card h-100 shadow-sm">
                {ev.image_url && (
                  <img
                    src={ev.image_url}
                    alt={ev.event_name}
                    loading="lazy"
                    className="card-img-top event-banner-16x9"
                  />
                )}
                <div className="card-body d-flex flex-column">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="badge text-bg-success">ACTIVE</span>
                    <small className="font-monospace text-body-secondary">#{ev.event_id}</small>
                  </div>
                  <h5 className="card-title fw-bold">{ev.event_name}</h5>
                  {ev.description && (
                    <p className="card-text small text-body-secondary text-truncate mb-2">
                      {ev.description}
                    </p>
                  )}
                  <div className="small text-body-secondary mb-3 mt-auto">
                    {ev.event_date && (
                      <div>
                        <i className="bi bi-calendar3 me-1"></i>
                        {formatEventSchedule(ev)}
                      </div>
                    )}
                    {ev.location && (
                      <div className="text-truncate">
                        <i className="bi bi-geo-alt me-1"></i>
                        {ev.location}
                      </div>
                    )}
                    <div className="mt-1">
                      <i className="bi bi-people me-1"></i>
                      {ev.counts?.going || 0} Hadir
                      {ev.max_capacity > 0 ? ` / ${ev.max_capacity} maks` : ''}
                    </div>
                  </div>
                  <Link to={`/event/${ev.event_id}`} className="btn btn-primary btn-sm w-100">
                    Daftar / RSVP
                    <i className="bi bi-box-arrow-in-right ms-1"></i>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
