import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { userGetPoints, userUpdateProfile, userVoteAttendeeItem, userVoteTopic } from '../lib/api';
import GoogleSignInButton from '../components/GoogleSignInButton';
import StarRatingControl from '../components/StarRatingControl';
import { USER_SESSION_KEY } from '../lib/config';
import Icon from '../components/Icon';

const QrCameraScanner = lazy(() => import('../components/QrCameraScanner'));
const TopicVotingPanel = lazy(() => import('../components/TopicVotingPanel'));
const USER_PROFILE_CACHE_KEY = 'rsvp_user_profile_v1';

function escapeVCard(val) {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function buildVCardString(user) {
  const fullName = String(user?.name || user?.email || 'Peserta RSVP').trim();
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCard(fullName)}`,
    `N:${escapeVCard(fullName)};;;;`,
  ];
  if (user?.organization) lines.push(`ORG:${escapeVCard(user.organization)}`);
  if (user?.job_title) lines.push(`TITLE:${escapeVCard(user.job_title)}`);
  if (user?.phone) lines.push(`TEL;TYPE=CELL:${String(user.phone).trim()}`);
  if (user?.email) lines.push(`EMAIL;TYPE=INTERNET:${String(user.email).trim()}`);
  if (user?.bio) lines.push(`NOTE:${escapeVCard(user.bio)}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

export default function LoginPage() {
  const [idToken, setIdToken] = useState(() => sessionStorage.getItem(USER_SESSION_KEY) || '');
  const [user, setUser] = useState(null);
  const [totalPoints, setTotalPoints] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profOrg, setProfOrg] = useState('');
  const [profTitle, setProfTitle] = useState('');
  const [profBio, setProfBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [showContactQr, setShowContactQr] = useState(false);
  const [contactQrDataUrl, setContactQrDataUrl] = useState('');
  const [isVoter, setIsVoter] = useState(false);
  const [voterRole, setVoterRole] = useState('');
  const [voterTopics, setVoterTopics] = useState([]);
  const [checkedInEvents, setCheckedInEvents] = useState([]);
  const [votingKey, setVotingKey] = useState('');
  const [voteError, setVoteError] = useState('');
  const navigate = useNavigate();

  const applyUserPayload = useCallback((res) => {
    setUser(res.user);
    setProfName(res.user?.name || '');
    setProfPhone(res.user?.phone || '');
    setProfOrg(res.user?.organization || '');
    setProfTitle(res.user?.job_title || '');
    setProfBio(res.user?.bio || '');
    setTotalPoints(res.totalPoints || 0);
    setTransactions(res.transactions || []);
    setCheckedInEvents(res.checkedInEvents || []);
    setIsVoter(Boolean(res.isVoter));
    setVoterRole(res.voterRole || '');
    setVoterTopics(res.topics || []);
  }, []);

  const loadUserPoints = useCallback(async (token) => {
    if (!token) return;
    let hasCached = false;
    try {
      const raw = sessionStorage.getItem(USER_PROFILE_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached?.tokenPrefix === token.slice(-16) && cached?.payload?.user) {
          applyUserPayload(cached.payload);
          hasCached = true;
        }
      }
    } catch {}

    if (!hasCached) setLoading(true);
    setError('');
    try {
      const res = await userGetPoints(token);
      applyUserPayload(res);
      try {
        sessionStorage.setItem(
          USER_PROFILE_CACHE_KEY,
          JSON.stringify({
            tokenPrefix: token.slice(-16),
            payload: {
              user: res.user,
              totalPoints: res.totalPoints || 0,
              transactions: res.transactions || [],
              checkedInEvents: res.checkedInEvents || [],
              isVoter: Boolean(res.isVoter),
              voterRole: res.voterRole || '',
              topics: res.topics || [],
            },
          })
        );
      } catch {}
    } catch (err) {
      setError(err.message || 'Sesi log masuk tamat. Sila log masuk semula.');
      sessionStorage.removeItem(USER_SESSION_KEY);
      sessionStorage.removeItem(USER_PROFILE_CACHE_KEY);
      window.dispatchEvent(new Event('rsvp-auth-changed'));
      setIdToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [applyUserPayload]);

  useEffect(() => {
    if (idToken) {
      loadUserPoints(idToken);
    }
  }, [idToken, loadUserPoints]);

  useEffect(() => {
    if (!showContactQr || !user) {
      setContactQrDataUrl('');
      return;
    }
    let active = true;
    const vcard = buildVCardString(user);
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(vcard, { width: 280, margin: 2 }))
      .then((url) => {
        if (active) setContactQrDataUrl(url);
      })
      .catch(() => {
        if (active) setContactQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [showContactQr, user]);

  useEffect(() => {
    const syncAuth = () => {
      const token = sessionStorage.getItem(USER_SESSION_KEY) || '';
      if (!token) {
        setIdToken('');
        setUser(null);
        setTotalPoints(0);
        setTransactions([]);
        setShowContactQr(false);
      }
    };
    window.addEventListener('rsvp-auth-changed', syncAuth);
    return () => window.removeEventListener('rsvp-auth-changed', syncAuth);
  }, []);

  const handleGoogleSuccess = useCallback((credential) => {
    sessionStorage.setItem(USER_SESSION_KEY, credential);
    window.dispatchEvent(new Event('rsvp-auth-changed'));
    setIdToken(credential);
  }, []);

  function handleLogout() {
    sessionStorage.removeItem(USER_SESSION_KEY);
    sessionStorage.removeItem(USER_PROFILE_CACHE_KEY);
    window.dispatchEvent(new Event('rsvp-auth-changed'));
    setIdToken('');
    setUser(null);
    setTotalPoints(0);
    setTransactions([]);
    setCheckedInEvents([]);
    setShowContactQr(false);
    setIsVoter(false);
    setVoterRole('');
    setVoterTopics([]);
  }

  async function handleRateCheckedInProduct(eventId, productId, star) {
    if (!idToken || !eventId || !productId) return;
    const key = `${eventId}:${productId}`;
    setVotingKey(key);
    setVoteError('');
    try {
      const res = await userVoteAttendeeItem(idToken, eventId, 'PRODUCT', productId, star);
      setCheckedInEvents((prev) =>
        prev.map((ev) =>
          ev.event_id === eventId
            ? {
                ...ev,
                productRatings: res.productRatings || ev.productRatings,
                myProductRatings: res.myProductRatings || ev.myProductRatings,
              }
            : ev
        )
      );
      try {
        sessionStorage.removeItem(USER_PROFILE_CACHE_KEY);
      } catch {}
    } catch (err) {
      setVoteError(err.message || 'Gagal merekodkan undian.');
    } finally {
      setVotingKey('');
    }
  }

  function handleDownloadVCard() {
    if (!user) return;
    const vcard = buildVCardString(user);
    const blob = new Blob([vcard], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(user.name || 'contact').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vcf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const processQrValue = useCallback(
    (value) => {
      const raw = String(value || '').trim();
      if (!raw) return;

      const checkinMatch = raw.match(/#\/checkin\/([^/?#]+)/i);
      if (checkinMatch) {
        navigate(`/checkin/${checkinMatch[1]}`);
        return;
      }
      const claimMatch = raw.match(/#\/claim-qr\/([^/?#]+)/i);
      if (claimMatch) {
        navigate(`/claim-qr/${claimMatch[1]}`);
        return;
      }
      if (raw.toLowerCase().startsWith('spqr-')) {
        navigate(`/claim-qr/${encodeURIComponent(raw)}`);
      } else {
        navigate(`/checkin/${encodeURIComponent(raw)}`);
      }
    },
    [navigate]
  );

  function handleManualClaim(e) {
    e.preventDefault();
    processQrValue(qrInput);
  }

  const handleCameraScan = useCallback(
    (data) => {
      setScanning(false);
      processQrValue(data);
    },
    [processQrValue]
  );

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg('');
    try {
      const res = await userUpdateProfile(idToken, {
        name: profName.trim(),
        phone: profPhone.trim(),
        organization: profOrg.trim(),
        job_title: profTitle.trim(),
        bio: profBio.trim(),
      });
      setUser(res.user);
      setEditingProfile(false);
      setProfileMsg('Profil berjaya dikemas kini.');
      setTimeout(() => setProfileMsg(''), 3000);
    } catch (err) {
      alert(err.message || 'Gagal mengemas kini profil.');
    } finally {
      setSavingProfile(false);
    }
  }

  if (!idToken || (!user && !loading)) {
    return (
      <div className="container py-5">
        <div className="row justify-content-center">
          <div className="col-md-6 col-lg-5">
            <div className="card shadow-sm">
              <div className="card-body p-4 p-md-5 text-center">
                <Icon name="award-fill" className="text-primary fs-1 mb-2 d-block" />
                <h1 className="h4 fw-bold mb-2">Log Masuk Peserta &amp; Mata Ganjaran</h1>
                <p className="small text-body-secondary mb-4">
                  Log masuk dengan Google untuk mengumpul mata ganjaran daripada setiap RSVP
                  (<strong>+1 mata</strong>), imbasan kehadiran acara (<strong>+2 mata</strong>),
                  dan QR khas acara.
                </p>

                {error && <div className="alert alert-danger small text-start">{error}</div>}

                <div className="d-flex justify-content-center my-3">
                  <GoogleSignInButton onSuccess={handleGoogleSuccess} text="signin_with" />
                </div>

                <div className="border-top pt-3 mt-3 small text-body-secondary">
                  <Link to="/" className="text-decoration-none">
                    <Icon name="arrow-left" className="me-1" />Kembali ke Senarai Acara
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-4 py-md-5">
      <div className="row justify-content-center">
        <div className="col-lg-9">
          {/* User Profile & Total Points Banner */}
          <div className="card shadow-sm mb-4">
            <div className="card-body p-3 p-md-4">
              <div className="row g-3 align-items-center">
                <div className="col-md-7">
                  <div className="d-flex align-items-center gap-3">
                    {user?.picture ? (
                      <img
                        src={user.picture}
                        alt={user.name}
                        className="rounded-circle border object-fit-cover flex-shrink-0"
                        style={{ width: 60, height: 60 }}
                      />
                    ) : (
                      <span
                        className="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold fs-4 flex-shrink-0"
                        style={{ width: 60, height: 60 }}
                      >
                        {(user?.name || user?.email || 'U').charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <h1 className="h5 fw-bold mb-0 text-truncate">{user?.name || 'Peserta'}</h1>
                      <div className="small text-body-secondary text-break">{user?.email}</div>
                      {(user?.job_title || user?.organization) && (
                        <div className="small text-body-secondary text-truncate">
                          {[user.job_title, user.organization].filter(Boolean).join(' • ')}
                        </div>
                      )}
                      {user?.phone && (
                        <div className="small text-body-secondary font-monospace">
                          <Icon name="telephone" className="me-1" />
                          {user.phone}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="col-md-5">
                  <div className="d-flex flex-column align-items-stretch align-items-md-end gap-2">
                    <div className="d-flex align-items-center justify-content-between justify-content-md-end gap-2 bg-body-tertiary border rounded px-3 py-2">
                      <span className="small text-body-secondary">Jumlah Mata</span>
                      <span className="h5 fw-bold text-primary mb-0">
                        <Icon name="star-fill" className="text-warning me-1" />
                        {totalPoints} Mata
                      </span>
                    </div>

                    <div className="d-flex flex-wrap justify-content-between justify-content-md-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowContactQr((prev) => !prev)}
                        className={`btn btn-sm flex-grow-1 flex-md-grow-0 ${
                          showContactQr ? 'btn-success' : 'btn-outline-success'
                        }`}
                      >
                        <Icon name="qr-code" className="me-1" />
                        QR Kenalan
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingProfile((prev) => !prev)}
                        className={`btn btn-sm flex-grow-1 flex-md-grow-0 ${
                          editingProfile ? 'btn-primary' : 'btn-outline-primary'
                        }`}
                      >
                        <Icon name="pencil-square" className="me-1" />
                        Edit Profil
                      </button>
                      <button
                        type="button"
                        onClick={() => loadUserPoints(idToken)}
                        disabled={loading}
                        className="btn btn-outline-secondary btn-sm"
                        title="Muat Semula"
                      >
                        <Icon name="arrow-clockwise" />
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="btn btn-outline-danger btn-sm"
                      >
                        <Icon name="box-arrow-right" className="me-1" />
                        Keluar
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {showContactQr && user && (
            <div className="card shadow-sm mb-4 border-success">
              <div className="card-header bg-success-subtle d-flex align-items-center justify-content-between">
                <span className="fw-bold small">
                  <Icon name="person-vcard" className="me-2 text-success" />
                  QR Kad Kenalan (vCard)
                </span>
                <button
                  type="button"
                  onClick={() => setShowContactQr(false)}
                  className="btn-close btn-sm"
                  aria-label="Tutup"
                ></button>
              </div>
              <div className="card-body p-3 p-md-4 text-center">
                <p className="small text-body-secondary mb-3">
                  Imbas kod QR ini menggunakan kamera telefon untuk terus menyimpan nombor &amp; maklumat kenalan ke dalam telefon.
                </p>
                {contactQrDataUrl ? (
                  <img
                    src={contactQrDataUrl}
                    alt={`vCard QR ${user.name || user.email}`}
                    className="img-fluid border rounded p-2 bg-white shadow-sm mb-3"
                    style={{ maxWidth: 240 }}
                  />
                ) : (
                  <div className="py-4 text-body-secondary small">Menjana QR vCard...</div>
                )}
                <div className="small text-body-secondary mb-3">
                  <div className="fw-semibold text-body">{user.name || 'Peserta'}</div>
                  {user.job_title || user.organization ? (
                    <div>{[user.job_title, user.organization].filter(Boolean).join(' • ')}</div>
                  ) : null}
                  <div>{user.email}</div>
                  {user.phone ? <div className="font-monospace">{user.phone}</div> : null}
                </div>
                {(!user.phone || !user.organization || !user.job_title) && (
                  <div className="alert alert-light border small py-2 mb-3">
                    Tip: Lengkapkan No. Telefon, Organisasi &amp; Jawatan di <strong>Edit Profil</strong> supaya kenalan tersimpan penuh.
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleDownloadVCard}
                  className="btn btn-outline-success btn-sm"
                >
                  <Icon name="download" className="me-1" />
                  Muat Turun Kad Kenalan (.vcf)
                </button>
              </div>
            </div>
          )}

          {profileMsg && (
            <div className="alert alert-success py-2 small mb-3">{profileMsg}</div>
          )}

          {editingProfile && (
            <form onSubmit={handleSaveProfile} className="card shadow-sm mb-4 border-primary">
              <div className="card-header bg-primary-subtle fw-bold small">
                <Icon name="person-lines-fill" className="me-1" />
                Kemaskini Profil Saya
              </div>
              <div className="card-body">
                <div className="row g-2 mb-2">
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">Nama Penuh *</label>
                    <input
                      type="text"
                      required
                      className="form-control form-control-sm"
                      value={profName}
                      onChange={(e) => setProfName(e.target.value)}
                    />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">No. Telefon</label>
                    <input
                      type="tel"
                      className="form-control form-control-sm font-monospace"
                      value={profPhone}
                      onChange={(e) => setProfPhone(e.target.value)}
                      placeholder="01212345678"
                    />
                  </div>
                </div>
                <div className="row g-2 mb-2">
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">Organisasi / Syarikat</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={profOrg}
                      onChange={(e) => setProfOrg(e.target.value)}
                    />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">Jawatan</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={profTitle}
                      onChange={(e) => setProfTitle(e.target.value)}
                    />
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Bio / Catatan</label>
                  <textarea
                    rows={2}
                    className="form-control form-control-sm"
                    value={profBio}
                    onChange={(e) => setProfBio(e.target.value)}
                  />
                </div>
                <div className="d-flex justify-content-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="btn btn-outline-secondary btn-sm"
                  >
                    Batal
                  </button>
                  <button type="submit" disabled={savingProfile} className="btn btn-primary btn-sm">
                    {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Points Guide & Manual QR Claim */}
          <div className="row g-3 mb-4">
            <div className="col-md-6">
              <div className="card h-100 shadow-sm">
                <div className="card-header bg-white fw-bold small">
                  <Icon name="info-circle" className="text-primary me-1" />
                  Cara Mengumpul Mata
                </div>
                <div className="card-body small">
                  <ul className="mb-0 ps-3">
                    <li className="mb-1">
                      <strong>RSVP Acara (+1 Mata):</strong> Hantar RSVP (Hadir, Mungkin, atau Tidak Hadir).
                    </li>
                    <li className="mb-1">
                      <strong>Hadir &amp; Imbas QR Masuk (+2 Mata):</strong> Imbas QR check-in di lokasi acara.
                    </li>
                    <li>
                      <strong>QR Khas Acara (+Bonus):</strong> Imbas QR khas di booth atau sesi khas acara.
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="col-md-6">
              <div className="card h-100 shadow-sm">
                <div className="card-header bg-white fw-bold small">
                  <Icon name="qr-code-scan" className="text-success me-1" />
                  Imbas QR / Tebus Kod
                </div>
                <div className="card-body">
                  {scanning ? (
                    <Suspense
                      fallback={
                        <div className="text-center py-3 small text-body-secondary">
                          <div className="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
                          Membuka pengimbas kamera...
                        </div>
                      }
                    >
                      <QrCameraScanner
                        onScan={handleCameraScan}
                        onClose={() => setScanning(false)}
                      />
                    </Suspense>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setScanning(true)}
                      className="btn btn-primary btn-sm w-100 mb-3"
                    >
                      <Icon name="camera-fill" className="me-2" />
                      Buka Kamera Imbas QR
                    </button>
                  )}

                  <form onSubmit={handleManualClaim}>
                    <div className="input-group input-group-sm">
                      <input
                        type="text"
                        className="form-control font-monospace"
                        value={qrInput}
                        onChange={(e) => setQrInput(e.target.value)}
                        placeholder="Masukkan kod manual..."
                      />
                      <button type="submit" className="btn btn-success">
                        Tebus
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>

          {checkedInEvents.some((ev) => ev.products && ev.products.length > 0) && (
            <div className="card shadow-sm mb-4 border-warning">
              <div className="card-header bg-warning-subtle d-flex align-items-center justify-content-between">
                <span className="fw-bold small">
                  <Icon name="stars" className="me-2 text-warning" />
                  Nilaikan Produk / Pembentangan (1–5 Bintang)
                </span>
                <span className="badge text-bg-success">
                  {isVoter ? `Layak (${voterRole || 'PANEL'})` : 'Kehadiran Disahkan'}
                </span>
              </div>
              <div className="card-body">
                {voteError && (
                  <div className="alert alert-danger py-2 small mb-3">{voteError}</div>
                )}
                {checkedInEvents
                  .filter((ev) => ev.products && ev.products.length > 0)
                  .map((ev) => (
                  <div key={ev.event_id} className="mb-3">
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="fw-bold small text-primary">{ev.event_name}</span>
                      <Link
                        to={`/event/${ev.event_id}`}
                        className="small text-decoration-none"
                      >
                        Halaman Acara
                      </Link>
                    </div>
                    {!ev.products || ev.products.length === 0 ? (
                      <div className="small text-body-secondary border rounded p-2 bg-body-tertiary">
                        Tiada produk/pembentangan bertanda undian peserta untuk acara ini.
                      </div>
                    ) : (
                      <div className="d-flex flex-column gap-2">
                        {ev.products.map((prod) => (
                          <div
                            key={prod.product_id}
                            className="p-2 border rounded bg-body-tertiary d-flex align-items-center justify-content-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="fw-bold small text-truncate">{prod.name}</div>
                              {prod.speaker_name && (
                                <div className="text-body-secondary" style={{ fontSize: '0.75rem' }}>
                                  Pembentang: {prod.speaker_name}
                                </div>
                              )}
                            </div>
                            <StarRatingControl
                              ratingInfo={ev.productRatings?.[prod.product_id]}
                              myRating={ev.myProductRatings?.[prod.product_id] || 0}
                              canVote={true}
                              busy={votingKey === `${ev.event_id}:${prod.product_id}`}
                              onRate={(star) =>
                                handleRateCheckedInProduct(ev.event_id, prod.product_id, star)
                              }
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Points Transaction History */}
          <div className="card shadow-sm">
            <div className="card-header bg-white d-flex justify-content-between align-items-center">
              <h2 className="h6 fw-bold mb-0">
                <Icon name="clock-history" className="me-2 text-primary" />
                Sejarah Mata Ganjaran ({transactions.length})
              </h2>
              <Link to="/" className="btn btn-primary btn-sm">
                <Icon name="calendar-event" className="me-1" />Lihat Acara
              </Link>
            </div>
            <div className="card-body p-0">
              {loading && transactions.length === 0 ? (
                <div className="text-center py-5 text-body-secondary small">
                  <div className="spinner-border spinner-border-sm me-2"></div>
                  Memuatkan rekod mata...
                </div>
              ) : transactions.length === 0 ? (
                <div className="text-center py-5 text-body-secondary small">
                  Belum ada mata direkodkan. Daftar RSVP acara pertama anda untuk mula mengumpul mata!
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover table-striped align-middle mb-0 small">
                    <thead className="table-light">
                      <tr>
                        <th className="ps-3">Sumber</th>
                        <th>Keterangan</th>
                        <th className="text-center">Mata</th>
                        <th className="pe-3">Tarikh</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((tx) => {
                        const badgeClass =
                          tx.source_type === 'CHECKIN'
                            ? 'text-bg-success'
                            : tx.source_type === 'SPECIAL_QR'
                            ? 'text-bg-warning'
                            : 'text-bg-primary';
                        return (
                          <tr key={tx.tx_id}>
                            <td className="ps-3">
                              <span className={`badge ${badgeClass}`}>{tx.source_type}</span>
                            </td>
                            <td>{tx.description}</td>
                            <td className="text-center fw-bold text-success">+{tx.points}</td>
                            <td className="pe-3 font-monospace text-body-secondary">
                              {tx.created_at ? tx.created_at.slice(0, 10) : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {isVoter && (
            <div className="card shadow-sm mt-4 border-info">
              <div className="card-header bg-info-subtle d-flex align-items-center justify-content-between">
                <span className="fw-bold small">
                  <Icon name="hand-thumbs-up-fill" className="me-2 text-info" />
                  Undian Topik ({voterRole || 'PANEL'})
                </span>
                <span className="badge text-bg-info">Akses Pengundi</span>
              </div>
              <div className="card-body">
                <Suspense
                  fallback={
                    <div className="text-center py-3 small text-body-secondary">
                      <div className="spinner-border spinner-border-sm text-info me-2" role="status"></div>
                      Memuatkan panel undian...
                    </div>
                  }
                >
                  <TopicVotingPanel
                    idToken={idToken}
                    isCommittee={true}
                    topics={voterTopics}
                    onTopicsUpdated={setVoterTopics}
                    onVoteTopic={userVoteTopic}
                  />
                </Suspense>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
