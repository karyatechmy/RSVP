import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getSpeakerInvite, submitSpeakerInvite } from '../lib/api';
import { formatEventSchedule } from '../lib/calendar';
import Icon from '../components/Icon';

export default function SpeakerInvitePage() {
  const { token } = useParams();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [invite, setInvite] = useState(null);

  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [bio, setBio] = useState('');

  const [presentationTitle, setPresentationTitle] = useState('');
  const [presentationDescription, setPresentationDescription] = useState('');
  const [presentationSlideUrl, setPresentationSlideUrl] = useState('');
  const [presentationVideoUrl, setPresentationVideoUrl] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [topicType, setTopicType] = useState('VOTE');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedSpeaker, setSubmittedSpeaker] = useState(null);

  const fetchInvite = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await getSpeakerInvite(token);
      setInvite(res.invite);
      if (res.invite?.topic_type) {
        setTopicType(res.invite.topic_type);
      }
      if (res.speaker) {
        const sp = res.speaker;
        setName(sp.name || '');
        setTitle(sp.title || '');
        setImageUrl(sp.image_url || '');
        setBio(sp.bio || '');
        setPresentationTitle(sp.presentation_title || '');
        setPresentationDescription(sp.presentation_description || '');
        setPresentationSlideUrl(sp.presentation_slide_url || '');
        setPresentationVideoUrl(sp.presentation_video_url || '');
        setPosterUrl(sp.poster_url || '');
        if (sp.topic_type) setTopicType(sp.topic_type);
      }
    } catch (err) {
      setLoadError(err.message || 'Pautan jemputan tidak sah atau telah tamat tempoh.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchInvite();
  }, [fetchInvite]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');
    setSubmitting(true);
    try {
      const res = await submitSpeakerInvite(token, {
        name: name.trim(),
        title: title.trim(),
        image_url: imageUrl.trim(),
        bio: bio.trim(),
        presentation_title: presentationTitle.trim(),
        presentation_description: presentationDescription.trim(),
        presentation_slide_url: presentationSlideUrl.trim(),
        presentation_video_url: presentationVideoUrl.trim(),
        poster_url: posterUrl.trim(),
        topic_type: topicType,
      });
      setSubmittedSpeaker(res.speaker);
    } catch (err) {
      setSubmitError(err.message || 'Gagal menghantar maklumat.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="container py-5 text-center text-body-secondary">
        <div className="spinner-border text-primary mb-2" role="status"></div>
        <p className="small mb-0">Mengesahkan pautan jemputan...</p>
      </div>
    );
  }

  if (loadError || !invite) {
    return (
      <div className="container py-5">
        <div className="row justify-content-center">
          <div className="col-md-6">
            <div className="card border-danger text-center shadow-sm">
              <div className="card-body p-4">
                <Icon name="shield-exclamation" className="text-danger fs-1 mb-2 d-block" />
                <h2 className="h5 fw-bold">Pautan Jemputan Tidak Sah</h2>
                <p className="small text-body-secondary mb-3">
                  {loadError || 'Pautan jemputan tidak dijumpai.'}
                </p>
                <Link to="/" className="btn btn-dark btn-sm">
                  Kembali ke Portal Utama
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isSpeaker = invite.invite_type === 'SPEAKER';

  return (
    <div className="container py-4 py-md-5">
      <div className="row justify-content-center">
        <div className="col-lg-8">
          {/* Header / Linked Event Info */}
          <div className="card shadow-sm mb-4">
            <div className="card-body p-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <div className="d-flex flex-wrap gap-1">
                  <span className={`badge ${isSpeaker ? 'text-bg-primary' : 'text-bg-info'}`}>
                    <Icon name={isSpeaker ? 'mic-fill' : 'person-badge-fill'} className="me-1" />
                    {isSpeaker ? 'Jemputan Speaker & Pembentangan' : 'Jemputan Tetamu Khas'}
                  </span>
                  {isSpeaker && (
                    <span className={`badge ${topicType === 'KHAS' ? 'text-bg-warning' : 'text-bg-secondary'}`}>
                      {topicType === 'KHAS' ? 'Topik Khas (Tanpa Undi)' : 'Topik Undian Jawatankuasa'}
                    </span>
                  )}
                </div>
                {invite.expires_at && (
                  <small className="text-body-secondary">
                    Sah sehingga: {invite.expires_at.slice(0, 10)}
                  </small>
                )}
              </div>

              <h1 className="h4 fw-bold mb-1">
                {isSpeaker
                  ? 'Borang Maklumat Speaker & Pembentangan'
                  : 'Borang Maklumat Tetamu Khas'}
              </h1>
              {invite.label && (
                <p className="small text-body-secondary mb-2">Catatan: {invite.label}</p>
              )}

              {invite.event && (
                <div className="bg-body-tertiary border rounded p-3 mt-3 small">
                  <div className="fw-bold text-primary mb-1">
                    <Icon name="calendar-event" className="me-1" />
                    Acara Berkaitan: {invite.event.event_name}
                  </div>
                  {invite.event.event_date && (
                    <div className="text-body-secondary">
                      <Icon name="clock" className="me-1" />
                      {formatEventSchedule(invite.event)}
                    </div>
                  )}
                  {invite.event.location && (
                    <div className="text-body-secondary">
                      <Icon name="geo-alt" className="me-1" />
                      {invite.event.location}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {submittedSpeaker ? (
            <div className="card shadow-sm text-center">
              <div className="card-body p-4 p-md-5">
                <Icon name="check-circle-fill" className="text-success fs-1 mb-3 d-block" />
                <h2 className="h4 fw-bold mb-2">Maklumat Anda Telah Disimpan!</h2>
                <p className="small text-body-secondary mb-4">
                  Terima kasih <strong>{submittedSpeaker.name}</strong>. Profil
                  {isSpeaker ? ' dan bahan pembentangan' : ''} anda telah direkodkan.
                </p>

                {isSpeaker && submittedSpeaker.presentation_title && (
                  <div className="bg-body-tertiary border rounded p-3 text-start small mb-4">
                    <div className="fw-bold mb-1">{submittedSpeaker.presentation_title}</div>
                    {submittedSpeaker.presentation_description && (
                      <p className="text-body-secondary mb-2" style={{ whiteSpace: 'pre-line' }}>
                        {submittedSpeaker.presentation_description}
                      </p>
                    )}
                    <div className="d-flex flex-wrap gap-2">
                      {submittedSpeaker.presentation_slide_url && (
                        <a
                          href={submittedSpeaker.presentation_slide_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline-primary btn-sm"
                        >
                          <Icon name="file-earmark-slides" className="me-1" />Google Slides
                        </a>
                      )}
                      {submittedSpeaker.presentation_video_url && (
                        <a
                          href={submittedSpeaker.presentation_video_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline-danger btn-sm"
                        >
                          <Icon name="play-circle" className="me-1" />Video
                        </a>
                      )}
                    </div>
                    {submittedSpeaker.poster_url && (
                      <div className="mt-3">
                        <img
                          src={submittedSpeaker.poster_url}
                          alt="Poster Pembentangan"
                          className="img-fluid rounded border"
                          style={{ maxHeight: 260 }}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="d-flex flex-wrap justify-content-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSubmittedSpeaker(null)}
                    className="btn btn-outline-secondary btn-sm"
                  >
                    <Icon name="pencil-square" className="me-1" />
                    Kemaskini Maklumat
                  </button>
                  {invite.event && (
                    <Link to={`/event/${invite.event.event_id}`} className="btn btn-primary btn-sm">
                      <Icon name="box-arrow-up-right" className="me-1" />
                      Lihat Halaman Acara
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="card shadow-sm">
              <div className="card-body p-4">
                {submitError && (
                  <div className="alert alert-danger small">{submitError}</div>
                )}

                <h2 className="h6 fw-bold border-bottom pb-2 mb-3">
                  <Icon name="person-circle" className="text-primary me-2" />
                  Maklumat Profil
                </h2>

                <div className="row g-3 mb-3">
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">
                      Nama Penuh <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      className="form-control"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="cth: Dr. Siti Nurhaliza"
                    />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">Jawatan / Organisasi</label>
                    <input
                      type="text"
                      className="form-control"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="cth: Ketua Pegawai Teknologi"
                    />
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold">URL Gambar Profil</label>
                  <input
                    type="url"
                    className="form-control"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://example.com/profile.jpg"
                  />
                  {imageUrl.trim() && (
                    <div className="mt-2 d-flex align-items-center gap-2">
                      <img
                        src={imageUrl.trim()}
                        alt="Pratonton Profil"
                        className="rounded-circle border object-fit-cover"
                        style={{ width: 52, height: 52 }}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                      <span className="small text-body-secondary">Pratonton gambar profil</span>
                    </div>
                  )}
                </div>

                <div className="mb-4">
                  <label className="form-label small fw-semibold">Bio / Ringkasan</label>
                  <textarea
                    rows={3}
                    className="form-control"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Latar belakang ringkas anda..."
                  />
                </div>

                {isSpeaker && (
                  <>
                    <h2 className="h6 fw-bold border-bottom pb-2 mb-3">
                      <Icon name="easel-fill" className="text-primary me-2" />
                      Maklumat Pembentangan (Presentation)
                    </h2>

                    <div className="mb-3">
                      <label className="form-label small fw-semibold">
                        Tajuk Pembentangan <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        className="form-control"
                        value={presentationTitle}
                        onChange={(e) => setPresentationTitle(e.target.value)}
                        placeholder="cth: Masa Depan AI dalam Sektor Awam"
                      />
                    </div>

                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Diskripsi Pembentangan</label>
                      <textarea
                        rows={3}
                        className="form-control"
                        value={presentationDescription}
                        onChange={(e) => setPresentationDescription(e.target.value)}
                        placeholder="Ringkasan topik, objektif atau perkara yang akan dikongsikan..."
                      />
                    </div>

                    <div className="row g-3 mb-3">
                      <div className="col-sm-6">
                        <label className="form-label small fw-semibold">
                          Pautan Google Slides / Slaid
                        </label>
                        <div className="input-group">
                          <span className="input-group-text">
                            <Icon name="file-earmark-slides" className="text-warning-emphasis" />
                          </span>
                          <input
                            type="url"
                            className="form-control"
                            value={presentationSlideUrl}
                            onChange={(e) => setPresentationSlideUrl(e.target.value)}
                            placeholder="https://docs.google.com/presentation/d/..."
                          />
                        </div>
                      </div>

                      <div className="col-sm-6">
                        <label className="form-label small fw-semibold">
                          Pautan Video (YouTube / Drive)
                        </label>
                        <div className="input-group">
                          <span className="input-group-text">
                            <Icon name="play-btn-fill" className="text-danger" />
                          </span>
                          <input
                            type="url"
                            className="form-control"
                            value={presentationVideoUrl}
                            onChange={(e) => setPresentationVideoUrl(e.target.value)}
                            placeholder="https://youtu.be/... atau Google Drive"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mb-4">
                      <label className="form-label small fw-semibold">
                        URL Gambar Poster <span className="text-body-secondary fw-normal">(pilihan)</span>
                      </label>
                      <input
                        type="url"
                        className="form-control"
                        value={posterUrl}
                        onChange={(e) => setPosterUrl(e.target.value)}
                        placeholder="https://example.com/poster-pembentangan.jpg"
                      />
                      {posterUrl.trim() && (
                        <div className="mt-2 border rounded overflow-hidden bg-body-tertiary text-center p-2">
                          <img
                            src={posterUrl.trim()}
                            alt="Pratonton Poster"
                            className="img-fluid rounded"
                            style={{ maxHeight: 240 }}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </>
                )}

                <button type="submit" disabled={submitting} className="btn btn-primary w-100 fw-semibold">
                  {submitting && (
                    <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                  )}
                  Hantar &amp; Simpan Maklumat
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
