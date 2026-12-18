import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listPublicEvents } from '../lib/api';
import { hasApiConfig, hasGoogleConfig } from '../lib/config';
import { formatEventSchedule, slugifyEventId, sortEventsByNearestDate } from '../lib/calendar';
import { HOME_FAQS, applyHomeSeo } from '../lib/seo';
import Icon from '../components/Icon';

const PUBLIC_EVENTS_CACHE_KEY = 'rsvp_public_events_v1';

export default function HomePage() {
  const [eventSlug, setEventSlug] = useState('');
  const [openFaqIdx, setOpenFaqIdx] = useState(0);
  const [events, setEvents] = useState(() => {
    try {
      const cached = sessionStorage.getItem(PUBLIC_EVENTS_CACHE_KEY);
      return cached ? sortEventsByNearestDate(JSON.parse(cached)) : [];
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
    let liveResolved = false;
    let hasShownCache = events.length > 0;

    if (events.length === 0) {
      setLoadingEvents(true);
      fetch('./events-cache.json', { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || liveResolved) return;
          if (data?.ok && Array.isArray(data.events) && data.events.length > 0) {
            hasShownCache = true;
            setEvents(sortEventsByNearestDate(data.events));
            setLoadingEvents(false);
          }
        })
        .catch(() => {});
    }

    listPublicEvents()
      .then((res) => {
        if (!active) return;
        liveResolved = true;
        const list = sortEventsByNearestDate(res.events || []);
        setEvents(list);
        setBackendOutdated(false);
        setFetchError('');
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
        } else if (!hasShownCache) {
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
                <Icon name="exclamation-triangle" className="me-1" />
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
                  <Icon name="hash" />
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
                <Icon name="arrow-right" className="ms-1" />
              </button>
            </div>
          </form>
        </div>
      </div>

      <hr className="my-4" />

      <div className="d-flex align-items-center justify-content-between mb-3">
        <h2 className="h5 fw-bold mb-0">
          <Icon name="calendar-event" className="me-2 text-primary" />
          Acara Dibuka untuk RSVP
        </h2>
        <span className="badge text-bg-secondary">{events.length} Acara</span>
      </div>

      {loadingEvents ? (
        <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4" aria-busy="true" aria-label="Memuatkan senarai acara">
          {[0, 1, 2].map((n) => (
            <div key={n} className="col">
              <div className="card h-100 shadow-sm placeholder-glow">
                <div className="card-img-top event-banner-16x9 bg-secondary-subtle placeholder"></div>
                <div className="card-body d-flex flex-column">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="placeholder col-3 rounded"></span>
                    <span className="placeholder col-4 rounded"></span>
                  </div>
                  <h5 className="card-title placeholder col-9 mb-2"></h5>
                  <p className="card-text placeholder col-11 mb-3"></p>
                  <div className="small mb-3 mt-auto">
                    <div className="placeholder col-8 mb-1"></div>
                    <div className="placeholder col-6 mb-1"></div>
                    <div className="placeholder col-5"></div>
                  </div>
                  <span className="btn btn-primary disabled placeholder col-12 btn-sm"></span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : backendOutdated ? (
        <div className="alert alert-info small">
          <Icon name="info-circle" className="me-2" />
          Senarai acara automatik memerlukan versi terkini <code>backend/Code.gs</code> di Google Apps Script.
          Anda masih boleh membuka acara terus menggunakan ID acara di atas.
        </div>
      ) : fetchError ? (
        <div className="alert alert-danger small">{fetchError}</div>
      ) : events.length === 0 ? (
        <div className="card">
          <div className="card-body text-center py-5 text-body-secondary">
            <Icon name="calendar-x" className="fs-2 d-block mb-2" />
            Tiada acara aktif ditemui buat masa ini. Gunakan ID acara terus di atas jika anda mempunyai pautan khas.
          </div>
        </div>
      ) : (
        <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
          {events.map((ev, idx) => (
            <div key={ev.event_id} className="col">
              <div className="card h-100 shadow-sm">
                {ev.image_url && (
                  <img
                    src={ev.image_url}
                    alt={ev.event_name}
                    width="640"
                    height="360"
                    loading={idx < 2 ? 'eager' : 'lazy'}
                    fetchpriority={idx === 0 ? 'high' : undefined}
                    decoding="async"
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
                        <Icon name="calendar3" className="me-1" />
                        {formatEventSchedule(ev)}
                      </div>
                    )}
                    {ev.location && (
                      <div className="text-truncate">
                        <Icon name="geo-alt" className="me-1" />
                        {ev.location}
                      </div>
                    )}
                    <div className="mt-1">
                      <Icon name="people" className="me-1" />
                      {ev.counts?.going || 0} Hadir
                      {ev.max_capacity > 0 ? ` / ${ev.max_capacity} maks` : ''}
                    </div>
                  </div>
                  <Link to={`/event/${ev.event_id}`} className="btn btn-primary btn-sm w-100">
                    Daftar / RSVP
                    <Icon name="box-arrow-in-right" className="ms-1" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <hr className="my-5" />

      {/* Tentang Platform (GEO + AIO) & Soalan Lazim (AEO) */}
      <div className="row g-4 align-items-start">
        <div className="col-lg-5">
          <div className="card shadow-sm h-100">
            <div className="card-body p-4">
              <h2 className="h5 fw-bold mb-2">
                <Icon name="info-circle-fill" className="text-primary me-2" />
                Tentang RSVP Portal Malaysia
              </h2>
              <p className="small text-body-secondary mb-3">
                <strong>RSVP Portal Malaysia</strong> ialah platform pendaftaran pelbagai acara (
                <em>Multi-Event RSVP</em>) berasaskan awan untuk penganjur seminar, persidangan,
                bengkel, dan majlis korporat di Kuantan, Pahang, Lembah Klang serta seluruh Malaysia.
              </p>
              <ul className="list-unstyled small mb-0">
                <li className="mb-2 d-flex align-items-start gap-2">
                  <Icon name="check-circle-fill" className="text-success mt-1" />
                  <span>
                    <strong>Google SSO &amp; Emel:</strong> Pengesahan pantas dengan integrasi terus
                    ke Google Calendar.
                  </span>
                </li>
                <li className="mb-2 d-flex align-items-start gap-2">
                  <Icon name="check-circle-fill" className="text-success mt-1" />
                  <span>
                    <strong>Kod QR &amp; WhatsApp Automatik:</strong> Check-in lokasi majlis, mata
                    ganjaran peserta, dan pengesahan Wasapla.org.
                  </span>
                </li>
                <li className="d-flex align-items-start gap-2">
                  <Icon name="check-circle-fill" className="text-success mt-1" />
                  <span>
                    <strong>Pengurusan Penceramah:</strong> Pautan jemputan selamat untuk tajuk,
                    Google Slides, video, dan poster.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="col-lg-7">
          <h2 className="h5 fw-bold mb-3">
            <Icon name="question-circle-fill" className="text-primary me-2" />
            Soalan Lazim (FAQ)
          </h2>
          <div className="accordion shadow-sm" id="rsvpFaqAccordion">
            {HOME_FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q} className="accordion-item">
                  <h3 className="accordion-header">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                      className={`accordion-button py-2 px-3 small fw-semibold ${
                        isOpen ? '' : 'collapsed'
                      }`}
                      aria-expanded={isOpen}
                    >
                      {item.q}
                    </button>
                  </h3>
                  {isOpen && (
                    <div className="accordion-collapse collapse show">
                      <div className="accordion-body py-2 px-3 small text-body-secondary">
                        {item.a}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
