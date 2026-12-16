import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { userGetPoints } from '../lib/api';
import GoogleSignInButton from '../components/GoogleSignInButton';

export const USER_SESSION_KEY = 'rsvp_user_token';

export default function LoginPage() {
  const [idToken, setIdToken] = useState(() => sessionStorage.getItem(USER_SESSION_KEY) || '');
  const [user, setUser] = useState(null);
  const [totalPoints, setTotalPoints] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [qrInput, setQrInput] = useState('');
  const navigate = useNavigate();

  const loadUserPoints = useCallback(async (token) => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await userGetPoints(token);
      setUser(res.user);
      setTotalPoints(res.totalPoints || 0);
      setTransactions(res.transactions || []);
    } catch (err) {
      setError(err.message || 'Sesi log masuk tamat. Sila log masuk semula.');
      sessionStorage.removeItem(USER_SESSION_KEY);
      setIdToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (idToken) {
      loadUserPoints(idToken);
    }
  }, [idToken, loadUserPoints]);

  const handleGoogleSuccess = useCallback((credential) => {
    sessionStorage.setItem(USER_SESSION_KEY, credential);
    setIdToken(credential);
  }, []);

  function handleLogout() {
    sessionStorage.removeItem(USER_SESSION_KEY);
    setIdToken('');
    setUser(null);
    setTotalPoints(0);
    setTransactions([]);
  }

  function handleManualClaim(e) {
    e.preventDefault();
    const raw = qrInput.trim();
    if (!raw) return;

    // Support full URL (#/checkin/..., #/claim-qr/...) or raw spqr-... / eventId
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
  }

  if (!idToken || (!user && !loading)) {
    return (
      <div className="container py-5">
        <div className="row justify-content-center">
          <div className="col-md-6 col-lg-5">
            <div className="card shadow-sm">
              <div className="card-body p-4 p-md-5 text-center">
                <i className="bi bi-award-fill text-primary fs-1 mb-2 d-block"></i>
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
                    <i className="bi bi-arrow-left me-1"></i>Kembali ke Senarai Acara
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
            <div className="card-body p-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
              <div className="d-flex align-items-center gap-3">
                {user?.picture ? (
                  <img
                    src={user.picture}
                    alt={user.name}
                    className="rounded-circle border object-fit-cover"
                    style={{ width: 56, height: 56 }}
                  />
                ) : (
                  <span
                    className="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold fs-4"
                    style={{ width: 56, height: 56 }}
                  >
                    {(user?.name || user?.email || 'U').charAt(0).toUpperCase()}
                  </span>
                )}
                <div>
                  <h1 className="h5 fw-bold mb-0">{user?.name || 'Peserta'}</h1>
                  <div className="small text-body-secondary">{user?.email}</div>
                </div>
              </div>

              <div className="d-flex align-items-center gap-3">
                <div className="text-end">
                  <div className="small text-body-secondary">Jumlah Mata Terkumpul</div>
                  <div className="h3 fw-bold text-primary mb-0">
                    <i className="bi bi-star-fill text-warning me-1"></i>
                    {totalPoints} Mata
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => loadUserPoints(idToken)}
                  disabled={loading}
                  className="btn btn-outline-secondary btn-sm"
                  title="Muat Semula"
                >
                  <i className="bi bi-arrow-clockwise"></i>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn btn-outline-danger btn-sm"
                >
                  Keluar
                </button>
              </div>
            </div>
          </div>

          {/* Points Guide & Manual QR Claim */}
          <div className="row g-3 mb-4">
            <div className="col-md-6">
              <div className="card h-100 shadow-sm">
                <div className="card-header bg-white fw-bold small">
                  <i className="bi bi-info-circle text-primary me-1"></i>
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
                  <i className="bi bi-qr-code-scan text-success me-1"></i>
                  Tebus Kod QR / Check-In Secara Manual
                </div>
                <form onSubmit={handleManualClaim} className="card-body">
                  <p className="small text-body-secondary mb-2">
                    Masukkan ID QR khas (cth: <code>spqr-...</code>), ID acara untuk check-in, atau tampal pautan QR:
                  </p>
                  <div className="input-group input-group-sm">
                    <input
                      type="text"
                      className="form-control font-monospace"
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      placeholder="spqr-... atau tech-summit-2026"
                    />
                    <button type="submit" className="btn btn-success">
                      Tebus
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>

          {/* Points Transaction History */}
          <div className="card shadow-sm">
            <div className="card-header bg-white d-flex justify-content-between align-items-center">
              <h2 className="h6 fw-bold mb-0">
                <i className="bi bi-clock-history me-2 text-primary"></i>
                Sejarah Mata Ganjaran ({transactions.length})
              </h2>
              <Link to="/" className="btn btn-primary btn-sm">
                <i className="bi bi-calendar-event me-1"></i>Lihat Acara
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
        </div>
      </div>
    </div>
  );
}
