import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { adminPreviewEvent, getEvent, getEventVoteStatus, submitRsvp, userVoteAttendeeItem } from '../lib/api';
import { decodeJwtPayload, formatEventSchedule } from '../lib/calendar';
import { applyEventSeo } from '../lib/seo';
import GoogleSignInButton from '../components/GoogleSignInButton';
import RsvpConfirmation from '../components/RsvpConfirmation';
import AttendeeAvatarStack from '../components/AttendeeAvatarStack';
import { USER_SESSION_KEY } from '../lib/config';
import Icon from '../components/Icon';

const RSVP_OPTIONS = [
  { value: 'GOING', label: 'Hadir (Going)', icon: 'bi-check-circle-fill', btnClass: 'btn-outline-success', activeClass: 'btn-success' },
  { value: 'MAYBE', label: 'Mungkin (Maybe)', icon: 'bi-question-circle-fill', btnClass: 'btn-outline-warning', activeClass: 'btn-warning' },
  { value: 'NOT_GOING', label: "Tidak Hadir (Can't Go)", icon: 'bi-x-circle-fill', btnClass: 'btn-outline-secondary', activeClass: 'btn-secondary' },
];

export default function EventPage() {
  const { eventId } = useParams();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [event, setEvent] = useState(null);
  const [isPreview, setIsPreview] = useState(false);
  const [counts, setCounts] = useState({ going: 0, maybe: 0, notGoing: 0, total: 0 });
  const [attendeesPreview, setAttendeesPreview] = useState([]);

  const [authTab, setAuthTab] = useState('GOOGLE');
  const [idToken, setIdToken] = useState(() => sessionStorage.getItem(USER_SESSION_KEY) || '');
  const [googleUser, setGoogleUser] = useState(() => {
    const saved = sessionStorage.getItem(USER_SESSION_KEY);
    return saved ? decodeJwtPayload(saved) : null;
  });
  const [attendeeName, setAttendeeName] = useState(() => {
    const saved = sessionStorage.getItem(USER_SESSION_KEY);
    return (saved && decodeJwtPayload(saved)?.name) || '';
  });
  const [attendeeEmail, setAttendeeEmail] = useState(() => {
    const saved = sessionStorage.getItem(USER_SESSION_KEY);
    return (saved && decodeJwtPayload(saved)?.email) || '';
  });
  const [attendeePhone, setAttendeePhone] = useState('');

  const [rsvpStatus, setRsvpStatus] = useState('GOING');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  const [products, setProducts] = useState([]);
  const [speakerVoteCounts, setSpeakerVoteCounts] = useState({});
  const [productVoteCounts, setProductVoteCounts] = useState({});
  const [mySpeakerVotes, setMySpeakerVotes] = useState([]);
  const [myProductVotes, setMyProductVotes] = useState([]);
  const [hasCheckedIn, setHasCheckedIn] = useState(false);
  const [loadingVoteStatus, setLoadingVoteStatus] = useState(false);
  const [votingKey, setVotingKey] = useState('');
  const [voteError, setVoteError] = useState('');

  const fetchEvent = useCallback(async () => {
    const cacheKey = `rsvp_event_${eventId}`;
    let hasCached = false;
    let liveResolved = false;

    try {
      const cachedRaw = sessionStorage.getItem(cacheKey);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached?.event) {
          setEvent(cached.event);
          setProducts(cached.event?.products || []);
          setSpeakerVoteCounts(cached.speakerVoteCounts || {});
          setProductVoteCounts(cached.productVoteCounts || {});
          setCounts(cached.counts || { going: 0, maybe: 0, notGoing: 0, total: 0 });
          setAttendeesPreview(cached.attendeesPreview || []);
          setAuthTab(cached.event?.auth_mode === 'EMAIL_ONLY' ? 'EMAIL' : 'GOOGLE');
          setLoading(false);
          hasCached = true;
        }
      }

      if (!hasCached) {
        const listRaw = sessionStorage.getItem('rsvp_public_events_v1');
        if (listRaw) {
          const list = JSON.parse(listRaw);
          const matched = Array.isArray(list) ? list.find((ev) => ev.event_id === eventId) : null;
          if (matched) {
            setEvent(matched);
            setCounts(matched.counts || { going: 0, maybe: 0, notGoing: 0, total: 0 });
            setAuthTab(matched.auth_mode === 'EMAIL_ONLY' ? 'EMAIL' : 'GOOGLE');
            setLoading(false);
            hasCached = true;
          }
        }
      }
    } catch {}

    if (!hasCached) {
      setLoading(true);
      fetch('./events-cache.json', { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (liveResolved) return;
          const matched = data?.ok && Array.isArray(data.events)
            ? data.events.find((ev) => ev.event_id === eventId)
            : null;
          if (matched) {
            hasCached = true;
            setEvent(matched);
            setCounts(matched.counts || { going: 0, maybe: 0, notGoing: 0, total: 0 });
            setAuthTab(matched.auth_mode === 'EMAIL_ONLY' ? 'EMAIL' : 'GOOGLE');
            setLoading(false);
          }
        })
        .catch(() => {});
    }

    setLoadError('');
    setIsPreview(false);
    try {
      const res = await getEvent(eventId);
      liveResolved = true;
      setEvent(res.event);
      setProducts(res.event?.products || []);
      setSpeakerVoteCounts(res.speakerVoteCounts || {});
      setProductVoteCounts(res.productVoteCounts || {});
      setCounts(res.counts || { going: 0, maybe: 0, notGoing: 0, total: 0 });
      setAttendeesPreview(res.attendeesPreview || []);
      if (res.event?.auth_mode === 'EMAIL_ONLY') {
        setAuthTab('EMAIL');
      } else {
        setAuthTab('GOOGLE');
      }
      try {
        sessionStorage.setItem(
          cacheKey,
          JSON.stringify({
            event: res.event,
            speakerVoteCounts: res.speakerVoteCounts || {},
            productVoteCounts: res.productVoteCounts || {},
            counts: res.counts,
            attendeesPreview: res.attendeesPreview,
          })
        );
      } catch {}
    } catch (err) {
      liveResolved = true;
      const adminToken = sessionStorage.getItem('rsvp_admin_token');
      if (adminToken) {
        try {
          const prevRes = await adminPreviewEvent(adminToken, eventId);
          setEvent(prevRes.event);
          setIsPreview(true);
          setCounts(prevRes.counts || { going: 0, maybe: 0, notGoing: 0, total: 0 });
          setAttendeesPreview(prevRes.attendeesPreview || []);
          setAuthTab(prevRes.event?.auth_mode === 'EMAIL_ONLY' ? 'EMAIL' : 'GOOGLE');
          setLoading(false);
          return;
        } catch {}
      }
      if (!hasCached) {
        try {
          sessionStorage.removeItem(cacheKey);
        } catch {}
        setEvent(null);
        setLoadError(err.message || 'Acara gagal dimuatkan.');
      }
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchEvent();
  }, [fetchEvent]);

  useEffect(() => {
    if (event && event.status !== 'DRAFT') {
      applyEventSeo(event);
    }
  }, [event]);

  useEffect(() => {
    if (!idToken || !eventId || isPreview) {
      setHasCheckedIn(false);
      setMySpeakerVotes([]);
      setMyProductVotes([]);
      return;
    }
    let active = true;
    setLoadingVoteStatus(true);
    getEventVoteStatus(idToken, eventId)
      .then((res) => {
        if (!active) return;
        setHasCheckedIn(Boolean(res.hasCheckedIn));
        if (Array.isArray(res.products)) setProducts(res.products);
        if (res.speakerVoteCounts) setSpeakerVoteCounts(res.speakerVoteCounts);
        if (res.productVoteCounts) setProductVoteCounts(res.productVoteCounts);
        setMySpeakerVotes(res.mySpeakerVotes || []);
        setMyProductVotes(res.myProductVotes || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingVoteStatus(false);
      });
    return () => {
      active = false;
    };
  }, [idToken, eventId, isPreview]);

  async function handleAttendeeVote(targetType, targetId) {
    if (!idToken || !event?.event_id) return;
    const key = `${targetType}:${targetId}`;
    setVotingKey(key);
    setVoteError('');
    try {
      const res = await userVoteAttendeeItem(idToken, event.event_id, targetType, targetId);
      setSpeakerVoteCounts(res.speakerVoteCounts || {});
      setProductVoteCounts(res.productVoteCounts || {});
      setMySpeakerVotes(res.mySpeakerVotes || []);
      setMyProductVotes(res.myProductVotes || []);
      try {
        sessionStorage.removeItem(`rsvp_event_${event.event_id}`);
      } catch {}
    } catch (err) {
      setVoteError(err.message || 'Gagal merekodkan undian.');
    } finally {
      setVotingKey('');
    }
  }

  const handleGoogleSuccess = useCallback((credential, profile) => {
    sessionStorage.setItem(USER_SESSION_KEY, credential);
    window.dispatchEvent(new Event('rsvp-auth-changed'));
    setIdToken(credential);
    setGoogleUser(profile);
    if (profile?.name) setAttendeeName(profile.name);
    if (profile?.email) setAttendeeEmail(profile.email);
    setSubmitError('');
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');

    const useGoogle =
      event.auth_mode === 'SSO_ONLY' ||
      (event.auth_mode === 'BOTH' && authTab === 'GOOGLE');

    if (useGoogle && !idToken) {
      setSubmitError('Sila log masuk dengan Google terlebih dahulu sebelum menghantar RSVP.');
      return;
    }

    const cleanPhone = attendeePhone.replace(/[\s\-\(\)\+]/g, '').trim();
    if (!/^01\d{8,9}$/.test(cleanPhone) && !/^0\d{8,11}$/.test(cleanPhone)) {
      setSubmitError('Sila masukkan nombor telefon yang sah (format: 01212345678).');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        eventId: event.event_id,
        rsvpStatus,
        attendeePhone: cleanPhone,
        notes,
      };

      if (useGoogle) {
        payload.idToken = idToken;
        payload.attendeeName = attendeeName;
      } else {
        payload.attendeeName = attendeeName.trim();
        payload.attendeeEmail = attendeeEmail.trim();
      }

      const res = await submitRsvp(payload);
      if (res.counts) {
        setCounts(res.counts);
      }
      if (res.attendeesPreview) {
        setAttendeesPreview(res.attendeesPreview);
      }
      try {
        sessionStorage.removeItem(`rsvp_event_${event.event_id}`);
        sessionStorage.removeItem('rsvp_public_events_v1');
      } catch {}
      setConfirmation({
        rsvp: res.rsvp,
        updated: res.updated,
        waAutoSent: res.waAutoSent,
      });
    } catch (err) {
      setSubmitError(err.message || 'Gagal menghantar RSVP.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="container py-4 py-md-5" aria-busy="true" aria-label="Memuatkan maklumat acara">
        <div className="row justify-content-center">
          <div className="col-lg-8">
            <div className="card shadow-sm mb-4 overflow-hidden placeholder-glow">
              <div className="card-img-top event-banner-16x9 bg-secondary-subtle placeholder"></div>
              <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <span className="placeholder col-3 rounded"></span>
                  <span className="placeholder col-2 rounded"></span>
                </div>
                <h1 className="h3 placeholder col-8 mb-3"></h1>
                <div className="placeholder col-6 mb-2"></div>
                <div className="placeholder col-5 mb-3"></div>
                <p className="placeholder col-11 mb-1"></p>
                <p className="placeholder col-9 mb-0"></p>
              </div>
            </div>
            <div className="card shadow-sm placeholder-glow">
              <div className="card-body p-4">
                <div className="placeholder col-4 mb-3"></div>
                <div className="placeholder col-12 mb-2" style={{ height: '38px' }}></div>
                <div className="placeholder col-12" style={{ height: '38px' }}></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !event) {
    return (
      <div className="container py-5">
        <div className="row justify-content-center">
          <div className="col-md-6">
            <div className="card border-danger text-center shadow-sm">
              <div className="card-body p-4">
                <Icon name="exclamation-circle" className="text-danger fs-1 mb-2 d-block" />
                <h2 className="h5 fw-bold">Acara Tidak Dijumpai</h2>
                <p className="small text-body-secondary">{loadError || 'Acara tidak wujud.'}</p>
                <Link to="/" className="btn btn-dark btn-sm">
                  Kembali ke Laman Utama
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isDraft = event.status === 'DRAFT';
  const isClosed = event.status !== 'ACTIVE';
  const isFull = event.max_capacity > 0 && counts.going >= event.max_capacity;

  return (
    <div className="container py-4 py-md-5">
      <div className="row justify-content-center">
        <div className="col-lg-8">
          {(isDraft || isPreview) && (
            <div className="alert alert-warning d-flex align-items-center justify-content-between gap-2 shadow-sm mb-3">
              <div className="small">
                <Icon name="eye-fill" className="me-2" />
                <strong>MOD DRAF (PREVIEW):</strong> Acara ini belum diterbitkan kepada umum. Hanya{' '}
                <strong>SUPER_ADMIN</strong> dan <strong>ADMIN</strong> pencipta acara boleh melihat pratonton ini.
              </div>
              <Link to="/admin" className="btn btn-warning btn-sm flex-shrink-0">
                Ke Admin
              </Link>
            </div>
          )}

          {/* Event Details Card */}
          <div className="card shadow-sm mb-4 overflow-hidden">
            {event.image_url && (
              <img
                src={event.image_url}
                alt={event.event_name}
                width="800"
                height="450"
                fetchpriority="high"
                decoding="async"
                className="card-img-top event-banner-16x9"
              />
            )}
            <div className="card-body p-4">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="badge text-bg-light border font-monospace">#{event.event_id}</span>
                <span className={`badge ${isClosed ? 'text-bg-danger' : 'text-bg-success'}`}>
                  {isClosed ? 'RSVP Ditutup' : 'Dibuka untuk RSVP'}
                </span>
              </div>

              <h1 className="h3 fw-bold mb-3">{event.event_name}</h1>

              <div className="row g-2 small text-body-secondary mb-3">
                {event.event_date && (
                  <div className="col-12">
                    <Icon name="calendar3" className="text-primary me-2" />
                    {formatEventSchedule(event)}
                  </div>
                )}
                {(event.location || event.maps_url) && (
                  <div className="col-12 d-flex flex-wrap align-items-center gap-2">
                    <Icon name="geo-alt" className="text-primary" />
                    {event.location && <span>{event.location}</span>}
                    {event.maps_url && (
                      <a
                        href={event.maps_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline-danger btn-sm py-0 px-2"
                      >
                        <Icon name="map" className="me-1" />
                        Buka di Google Maps
                      </a>
                    )}
                  </div>
                )}
              </div>

              {event.description && (
                <p className="small text-body-secondary border-top pt-3 mb-3" style={{ whiteSpace: 'pre-line' }}>
                  {event.description}
                </p>
              )}

              {event.speakers && event.speakers.length > 0 && (
                <div className="border-top pt-3 mb-3">
                  <h2 className="h6 fw-bold mb-2">
                    <Icon name="mic-fill" className="text-primary me-1" />
                    Kehadiran / Speaker
                  </h2>
                  <div className="row g-2">
                    {event.speakers.map((sp) => (
                      <div key={sp.speaker_id} className="col-12">
                        <div className="p-3 border rounded bg-body-tertiary">
                          <div className="d-flex align-items-center gap-3">
                            {sp.image_url ? (
                              <img
                                src={sp.image_url}
                                alt={sp.name}
                                className="rounded-circle border object-fit-cover flex-shrink-0"
                                style={{ width: 52, height: 52 }}
                              />
                            ) : (
                              <span
                                className="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold flex-shrink-0"
                                style={{ width: 52, height: 52 }}
                              >
                                {sp.name.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0 flex-grow-1">
                              <div className="fw-bold small">{sp.name}</div>
                              {sp.title && (
                                <div className="text-primary small" style={{ fontSize: '0.75rem' }}>
                                  {sp.title}
                                </div>
                              )}
                              {sp.bio && (
                                <div className="text-body-secondary small">{sp.bio}</div>
                              )}
                            </div>
                            <div className="d-flex flex-column align-items-end gap-1 flex-shrink-0">
                              <span className="badge text-bg-light border text-dark">
                                <Icon name="hand-thumbs-up-fill" className="text-primary me-1" />
                                {speakerVoteCounts[sp.speaker_id] || 0} Undian
                              </span>
                              {hasCheckedIn && (
                                <button
                                  type="button"
                                  disabled={votingKey === `SPEAKER:${sp.speaker_id}`}
                                  onClick={() => handleAttendeeVote('SPEAKER', sp.speaker_id)}
                                  className={`btn btn-sm py-0 px-2 ${
                                    mySpeakerVotes.includes(sp.speaker_id)
                                      ? 'btn-success'
                                      : 'btn-outline-primary'
                                  }`}
                                >
                                  {votingKey === `SPEAKER:${sp.speaker_id}` ? (
                                    <span className="spinner-border spinner-border-sm" role="status"></span>
                                  ) : mySpeakerVotes.includes(sp.speaker_id) ? (
                                    <>
                                      <Icon name="check-lg" className="me-1" />
                                      Diundi
                                    </>
                                  ) : (
                                    <>
                                      <Icon name="hand-thumbs-up" className="me-1" />
                                      Undi
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          {(sp.presentation_title ||
                            sp.presentation_slide_url ||
                            sp.presentation_video_url ||
                            sp.poster_url) && (
                            <div className="border-top mt-2 pt-2 small">
                              {sp.presentation_title && (
                                <div className="fw-semibold mb-1">
                                  <Icon name="easel" className="me-1 text-primary" />
                                  {sp.presentation_title}
                                </div>
                              )}
                              {sp.presentation_description && (
                                <p className="text-body-secondary mb-2" style={{ whiteSpace: 'pre-line' }}>
                                  {sp.presentation_description}
                                </p>
                              )}
                              <div className="d-flex flex-wrap gap-2">
                                {sp.presentation_slide_url && (
                                  <a
                                    href={sp.presentation_slide_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn btn-outline-primary btn-sm py-0 px-2"
                                  >
                                    <Icon name="file-earmark-slides" className="me-1" />
                                    Google Slides
                                  </a>
                                )}
                                {sp.presentation_video_url && (
                                  <a
                                    href={sp.presentation_video_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn btn-outline-danger btn-sm py-0 px-2"
                                  >
                                    <Icon name="play-btn" className="me-1" />
                                    Video
                                  </a>
                                )}
                                {sp.poster_url && (
                                  <a
                                    href={sp.poster_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn btn-outline-secondary btn-sm py-0 px-2"
                                  >
                                    <Icon name="image" className="me-1" />
                                    Poster
                                  </a>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {products.length > 0 && (
                <div className="border-top pt-3 mb-3">
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                    <h2 className="h6 fw-bold mb-0">
                      <Icon name="stars" className="text-warning me-1" />
                      Produk &amp; Undian Peserta Hadir
                    </h2>
                    {hasCheckedIn && (
                      <span className="badge text-bg-success">
                        <Icon name="check-circle-fill" className="me-1" />
                        Layak Mengundi (Hadir)
                      </span>
                    )}
                  </div>

                  {voteError && (
                    <div className="alert alert-danger py-2 small mb-2">{voteError}</div>
                  )}

                  {!googleUser ? (
                    <div className="alert alert-light border small d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                      <span>
                        Log masuk Google &amp; Check-In di acara ini untuk mengundi Speaker &amp; Produk.
                      </span>
                      <Link to={`/checkin/${event.event_id}`} className="btn btn-outline-primary btn-sm">
                        <Icon name="qr-code-scan" className="me-1" />
                        Check-In Acara
                      </Link>
                    </div>
                  ) : !loadingVoteStatus && !hasCheckedIn ? (
                    <div className="alert alert-info py-2 small d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                      <span>
                        Hanya peserta yang telah <strong>Check-In kehadiran</strong> boleh mengundi Speaker &amp; Produk.
                      </span>
                      <Link to={`/checkin/${event.event_id}`} className="btn btn-primary btn-sm">
                        <Icon name="qr-code-scan" className="me-1" />
                        Check-In Sekarang
                      </Link>
                    </div>
                  ) : null}

                  <div className="row g-2">
                    {products.map((prod) => {
                      const vCount = productVoteCounts[prod.product_id] || 0;
                      const isVoted = myProductVotes.includes(prod.product_id);
                      const isBusy = votingKey === `PRODUCT:${prod.product_id}`;
                      return (
                        <div key={prod.product_id} className="col-12">
                          <div className="p-3 border rounded bg-body-tertiary d-flex align-items-center justify-content-between gap-3">
                            <div className="d-flex align-items-center gap-3 min-w-0">
                              {prod.image_url ? (
                                <img
                                  src={prod.image_url}
                                  alt={prod.name}
                                  className="rounded border object-fit-cover flex-shrink-0"
                                  style={{ width: 48, height: 48 }}
                                />
                              ) : (
                                <span
                                  className="rounded bg-warning-subtle text-warning-emphasis border d-inline-flex align-items-center justify-content-center flex-shrink-0"
                                  style={{ width: 48, height: 48 }}
                                >
                                  <Icon name="award-fill" className="fs-5" />
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="fw-bold small">{prod.name}</div>
                                {prod.speaker_name && (
                                  <div className="text-primary small" style={{ fontSize: '0.75rem' }}>
                                    Pembentang: {prod.speaker_name}
                                  </div>
                                )}
                                {prod.description && (
                                  <div className="text-body-secondary small">{prod.description}</div>
                                )}
                                {prod.url && (
                                  <a
                                    href={prod.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="small text-decoration-none"
                                  >
                                    Lihat Produk <Icon name="box-arrow-up-right" className="ms-1" />
                                  </a>
                                )}
                              </div>
                            </div>
                            <div className="d-flex flex-column align-items-end gap-1 flex-shrink-0">
                              <span className="badge text-bg-light border text-dark">
                                <Icon name="hand-thumbs-up-fill" className="text-primary me-1" />
                                {vCount} Undian
                              </span>
                              {hasCheckedIn && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleAttendeeVote('PRODUCT', prod.product_id)}
                                  className={`btn btn-sm py-0 px-2 ${
                                    isVoted ? 'btn-success' : 'btn-outline-primary'
                                  }`}
                                >
                                  {isBusy ? (
                                    <span className="spinner-border spinner-border-sm" role="status"></span>
                                  ) : isVoted ? (
                                    <>
                                      <Icon name="check-lg" className="me-1" />
                                      Diundi
                                    </>
                                  ) : (
                                    <>
                                      <Icon name="hand-thumbs-up" className="me-1" />
                                      Undi
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="d-flex flex-wrap gap-3 border-top pt-3 small">
                <span className="fw-semibold text-success">
                  <Icon name="people-fill" className="me-1" />
                  {counts.going} Hadir
                  {event.max_capacity > 0 ? ` / ${event.max_capacity} maks` : ''}
                </span>
                <span className="text-warning-emphasis">{counts.maybe} Mungkin</span>
                <span className="text-body-secondary">{counts.notGoing} Tidak Hadir</span>
              </div>

              {attendeesPreview.length > 0 && (
                <div className="border-top pt-3 mt-3">
                  <AttendeeAvatarStack attendees={attendeesPreview} maxVisible={12} />
                </div>
              )}
            </div>
          </div>

          {/* Confirmation or RSVP Form */}
          {confirmation ? (
            <RsvpConfirmation
              event={event}
              rsvp={confirmation.rsvp}
              updated={confirmation.updated}
              waAutoSent={confirmation.waAutoSent}
              onEdit={() => setConfirmation(null)}
            />
          ) : isDraft ? (
            <div className="card border-warning shadow-sm text-center">
              <div className="card-body p-4">
                <Icon name="file-earmark-lock" className="fs-2 text-warning mb-2 d-block" />
                <h2 className="h5 fw-bold">Acara Dalam Mod Draf</h2>
                <p className="small text-body-secondary mb-0">
                  Borang RSVP hanya akan dibuka selepas acara ini diterbitkan (<code>ACTIVE</code>) di papan pemuka Admin.
                </p>
              </div>
            </div>
          ) : isClosed ? (
            <div className="card shadow-sm text-center">
              <div className="card-body p-5">
                <Icon name="lock-fill" className="fs-1 text-body-secondary mb-2 d-block" />
                <h2 className="h5 fw-bold">Acara ini tidak lagi menerima RSVP</h2>
                <p className="small text-body-secondary mb-0">
                  Sila hubungi penganjur acara sekiranya anda perlu membuat perubahan.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="card shadow-sm">
              <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
                <h2 className="h5 fw-bold mb-0">Hantar Pengesahan RSVP</h2>
                {isFull && (
                  <span className="badge text-bg-warning">
                    Kapasiti Penuh ({event.max_capacity})
                  </span>
                )}
              </div>

              <div className="card-body p-4">
                {submitError && (
                  <div className="alert alert-danger d-flex align-items-start gap-2 small">
                    <Icon name="exclamation-circle-fill" className="mt-1" />
                    <span>{submitError}</span>
                  </div>
                )}

                {event.auth_mode === 'BOTH' && (
                  <ul className="nav nav-pills nav-fill bg-body-tertiary p-1 rounded mb-3">
                    <li className="nav-item">
                      <button
                        type="button"
                        onClick={() => setAuthTab('GOOGLE')}
                        className={`nav-link btn-sm ${authTab === 'GOOGLE' ? 'active' : ''}`}
                      >
                        Log Masuk Google
                      </button>
                    </li>
                    <li className="nav-item">
                      <button
                        type="button"
                        onClick={() => setAuthTab('EMAIL')}
                        className={`nav-link btn-sm ${authTab === 'EMAIL' ? 'active' : ''}`}
                      >
                        RSVP dengan Emel
                      </button>
                    </li>
                  </ul>
                )}

                {(event.auth_mode === 'SSO_ONLY' ||
                  (event.auth_mode === 'BOTH' && authTab === 'GOOGLE')) && (
                  <div className="p-3 bg-body-tertiary border rounded mb-3">
                    {googleUser ? (
                      <div className="d-flex justify-content-between align-items-center gap-2">
                        <div className="d-flex align-items-center gap-2">
                          {googleUser.picture && (
                            <img
                              src={googleUser.picture}
                              alt={googleUser.name}
                              className="rounded-circle border"
                              width="40"
                              height="40"
                            />
                          )}
                          <div>
                            <div className="fw-semibold small">{googleUser.name}</div>
                            <div className="text-body-secondary small">{googleUser.email}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIdToken('');
                            setGoogleUser(null);
                          }}
                          className="btn btn-link btn-sm text-decoration-none"
                        >
                          Tukar akaun
                        </button>
                      </div>
                    ) : (
                      <div>
                        <p className="small text-body-secondary mb-2">
                          Log masuk dengan akaun Google untuk mengesahkan identiti anda:
                        </p>
                        <GoogleSignInButton onSuccess={handleGoogleSuccess} />
                      </div>
                    )}
                  </div>
                )}

                {(event.auth_mode === 'EMAIL_ONLY' ||
                  (event.auth_mode === 'BOTH' && authTab === 'EMAIL')) && (
                  <div className="row g-3 mb-3">
                    <div className="col-sm-6">
                      <label className="form-label small fw-semibold">
                        Nama Penuh <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        className="form-control"
                        value={attendeeName}
                        onChange={(e) => setAttendeeName(e.target.value)}
                        placeholder="cth: Aina Syafiqah"
                      />
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label small fw-semibold">
                        Alamat Emel <span className="text-danger">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        className="form-control"
                        value={attendeeEmail}
                        onChange={(e) => setAttendeeEmail(e.target.value)}
                        placeholder="aina@gmail.com"
                      />
                    </div>
                  </div>
                )}

                <div className="mb-3">
                  <label className="form-label small fw-semibold">
                    No. Telefon (WhatsApp) <span className="text-danger">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    className="form-control font-monospace"
                    value={attendeePhone}
                    onChange={(e) => setAttendeePhone(e.target.value)}
                    placeholder="01212345678"
                  />
                  <div className="form-text">Format: 01212345678</div>
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold">Adakah anda akan hadir?</label>
                  <div className="row g-2">
                    {RSVP_OPTIONS.map((opt) => {
                      const selected = rsvpStatus === opt.value;
                      return (
                        <div key={opt.value} className="col-4">
                          <button
                            type="button"
                            onClick={() => setRsvpStatus(opt.value)}
                            className={`btn w-100 btn-sm py-2 ${
                              selected ? opt.activeClass : opt.btnClass
                            }`}
                          >
                            <Icon name={opt.icon.replace(/^bi-/, '')} className="me-1" />
                            {opt.label}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mb-4">
                  <label className="form-label small fw-semibold">
                    Keperluan Makanan / Nota <span className="text-body-secondary fw-normal">(pilihan)</span>
                  </label>
                  <textarea
                    rows={2}
                    className="form-control"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Vegetarian, akses kerusi roda, atau soalan untuk penganjur..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary w-100 fw-semibold"
                >
                  {submitting && (
                    <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                  )}
                  Sahkan RSVP
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
