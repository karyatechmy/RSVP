import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { userCheckinEvent, userClaimSpecialQr } from '../lib/api';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { USER_SESSION_KEY } from '../lib/config';
import Icon from '../components/Icon';

export default function QrClaimPage({ mode }) {
  const { eventId, qrId } = useParams();
  const [idToken, setIdToken] = useState(() => sessionStorage.getItem(USER_SESSION_KEY) || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const claimPoints = useCallback(
    async (token) => {
      if (!token) return;
      setLoading(true);
      setError('');
      try {
        const res =
          mode === 'checkin'
            ? await userCheckinEvent(token, eventId)
            : await userClaimSpecialQr(token, qrId);
        setResult(res);
      } catch (err) {
        const msg = err.message || 'Gagal menebus mata QR.';
        setError(msg);
        if (msg.toLowerCase().includes('token')) {
          sessionStorage.removeItem(USER_SESSION_KEY);
          setIdToken('');
        }
      } finally {
        setLoading(false);
      }
    },
    [mode, eventId, qrId]
  );

  useEffect(() => {
    if (idToken) {
      claimPoints(idToken);
    }
  }, [idToken, claimPoints]);

  const handleGoogleSuccess = useCallback((credential) => {
    sessionStorage.setItem(USER_SESSION_KEY, credential);
    window.dispatchEvent(new Event('rsvp-auth-changed'));
    setIdToken(credential);
  }, []);

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-md-6 col-lg-5">
          <div className="card shadow-sm text-center">
            <div className="card-body p-4 p-md-5">
              {!idToken ? (
                <>
                  <Icon name="qr-code-scan" className="text-primary fs-1 mb-2 d-block" />
                  <h1 className="h4 fw-bold mb-2">
                    {mode === 'checkin'
                      ? 'Check-In Kehadiran Acara (+2 Mata)'
                      : 'Tuntut Mata QR Khas'}
                  </h1>
                  <p className="small text-body-secondary mb-4">
                    Sila log masuk dengan akaun Google anda untuk mengesahkan imbasan dan mengumpul
                    mata ganjaran.
                  </p>
                  {error && <div className="alert alert-danger small text-start">{error}</div>}
                  <div className="d-flex justify-content-center my-3">
                    <GoogleSignInButton onSuccess={handleGoogleSuccess} text="continue_with" />
                  </div>
                </>
              ) : loading ? (
                <div className="py-4 text-body-secondary">
                  <div className="spinner-border text-primary mb-2" role="status"></div>
                  <p className="small mb-0">Mengesahkan imbasan QR &amp; mengira mata...</p>
                </div>
              ) : error ? (
                <>
                  <Icon name="exclamation-triangle-fill" className="text-danger fs-1 mb-2 d-block" />
                  <h2 className="h5 fw-bold mb-2">Imbasan Gagal</h2>
                  <p className="small text-danger mb-4">{error}</p>
                  <Link to="/login" className="btn btn-dark btn-sm">
                    Ke Halaman Mata Saya
                  </Link>
                </>
              ) : result ? (
                <>
                  <i
                    className={`bi ${
                      result.alreadyClaimed
                        ? 'bi-info-circle-fill text-info'
                        : 'bi-check-circle-fill text-success'
                    } fs-1 mb-2 d-block`}
                  ></i>
                  <h2 className="h4 fw-bold mb-2">
                    {result.alreadyClaimed
                      ? 'Mata Telah Dituntut Sebelum Ini'
                      : `+${result.pointsAwarded} Mata Berjaya Ditambah!`}
                  </h2>
                  <p className="small text-body-secondary mb-3">
                    {mode === 'checkin'
                      ? result.event?.event_name
                      : result.qr?.title}
                  </p>
                  <div className="bg-body-tertiary border rounded p-3 mb-4">
                    <div className="small text-body-secondary">Jumlah Mata Terkumpul Anda</div>
                    <div className="h3 fw-bold text-primary mb-0">
                      <Icon name="star-fill" className="text-warning me-1" />
                      {result.totalPoints} Mata
                    </div>
                  </div>
                  <div className="d-flex flex-wrap justify-content-center gap-2">
                    <Link to="/login" className="btn btn-primary btn-sm">
                      <Icon name="award" className="me-1" />Lihat Rekod Mata
                    </Link>
                    {(result.event?.event_id || result.qr?.event_id) && (
                      <Link
                        to={`/event/${result.event?.event_id || result.qr?.event_id}`}
                        className="btn btn-outline-primary btn-sm"
                      >
                        <Icon name="hand-thumbs-up" className="me-1" />
                        Undi Speaker &amp; Produk
                      </Link>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
