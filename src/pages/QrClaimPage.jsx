import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { userCheckinEvent, userClaimSpecialQr, userVoteAttendeeItem } from '../lib/api';
import GoogleSignInButton from '../components/GoogleSignInButton';
import StarRatingControl from '../components/StarRatingControl';
import { USER_SESSION_KEY } from '../lib/config';
import Icon from '../components/Icon';

export default function QrClaimPage({ mode }) {
  const { eventId, qrId } = useParams();
  const [idToken, setIdToken] = useState(() => sessionStorage.getItem(USER_SESSION_KEY) || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [productRatings, setProductRatings] = useState({});
  const [myProductRatings, setMyProductRatings] = useState({});
  const [votingId, setVotingId] = useState('');
  const [voteError, setVoteError] = useState('');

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
        setProductRatings(res.productRatings || {});
        setMyProductRatings(res.myProductRatings || {});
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

  async function handleRateProduct(productId, star) {
    if (!idToken || !result?.event?.event_id) return;
    setVotingId(productId);
    setVoteError('');
    try {
      const res = await userVoteAttendeeItem(
        idToken,
        result.event.event_id,
        'PRODUCT',
        productId,
        star
      );
      setProductRatings(res.productRatings || {});
      setMyProductRatings(res.myProductRatings || {});
    } catch (err) {
      setVoteError(err.message || 'Gagal merekodkan undian.');
    } finally {
      setVotingId('');
    }
  }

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
                  {mode === 'checkin' && Array.isArray(result.products) && result.products.length > 0 && (
                    <div className="text-start border-top pt-3 mb-4">
                      <h3 className="h6 fw-bold mb-1">
                        <Icon name="stars" className="text-warning me-1" />
                        Nilaikan Produk / Pembentangan (1–5 Bintang)
                      </h3>
                      <p className="small text-body-secondary mb-2">
                        Kehadiran anda telah disahkan. Sila beri penilaian 1–5 bintang selepas pembentangan:
                      </p>
                      {voteError && (
                        <div className="alert alert-danger py-2 small mb-2">{voteError}</div>
                      )}
                      <div className="d-flex flex-column gap-2">
                        {result.products.map((prod) => (
                          <div
                            key={prod.product_id}
                            className="p-2 border rounded bg-body-tertiary d-flex align-items-center justify-content-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="fw-bold small text-truncate">{prod.name}</div>
                              {prod.speaker_name && (
                                <div className="text-primary" style={{ fontSize: '0.75rem' }}>
                                  {prod.speaker_name}
                                </div>
                              )}
                            </div>
                            <StarRatingControl
                              ratingInfo={productRatings[prod.product_id]}
                              myRating={myProductRatings[prod.product_id] || 0}
                              canVote={true}
                              busy={votingId === prod.product_id}
                              onRate={(star) => handleRateProduct(prod.product_id, star)}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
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
