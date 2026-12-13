import { useState } from 'react';
import { adminAddSpeaker, adminRemoveSpeaker } from '../lib/api';

export default function SpeakersPanel({ idToken, speakers = [], onSpeakersUpdated }) {
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [bio, setBio] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  async function handleAddSpeaker(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminAddSpeaker(idToken, {
        name: name.trim(),
        title: title.trim(),
        image_url: imageUrl.trim(),
        bio: bio.trim(),
      });
      onSpeakersUpdated(res.speakers || []);
      setName('');
      setTitle('');
      setImageUrl('');
      setBio('');
      setFeedback({
        type: 'success',
        message: 'Speaker / Tetamu berjaya ditambah ke direktori.',
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err.message || 'Gagal menambah Speaker / Tetamu.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveSpeaker(speaker) {
    if (!window.confirm(`Padam Speaker / Tetamu "${speaker.name}"?`)) return;
    setRemovingId(speaker.speaker_id);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminRemoveSpeaker(idToken, speaker.speaker_id);
      onSpeakersUpdated(res.speakers || []);
      setFeedback({
        type: 'warning',
        message: `${speaker.name} telah dipadam daripada senarai Speaker.`,
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err.message || 'Gagal memadam Speaker.',
      });
    } finally {
      setRemovingId('');
    }
  }

  return (
    <div className="row g-3">
      {/* Add Speaker Form */}
      <div className="col-lg-4">
        <div className="card card-primary card-outline">
          <div className="card-header">
            <h3 className="card-title">
              <i className="bi bi-mic-fill me-2"></i>
              Tambah Speaker / Tetamu
            </h3>
          </div>
          <form onSubmit={handleAddSpeaker}>
            <div className="card-body">
              <div className="mb-3">
                <label className="form-label small fw-semibold">
                  Nama Speaker / Tetamu <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  className="form-control"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="cth: Dato' Ahmad Fauzi"
                />
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold">Jawatan / Peranan</label>
                <input
                  type="text"
                  className="form-control"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="cth: Penceramah Utama / VIP"
                />
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold">URL Gambar</label>
                <input
                  type="url"
                  className="form-control"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://example.com/speaker.jpg"
                />
                {imageUrl.trim() && (
                  <div className="mt-2 d-flex align-items-center gap-2">
                    <img
                      src={imageUrl.trim()}
                      alt="Pratonton"
                      className="rounded-circle border object-fit-cover"
                      style={{ width: 52, height: 52 }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                    <span className="small text-body-secondary">Pratonton gambar</span>
                  </div>
                )}
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold">Ringkasan / Bio</label>
                <textarea
                  rows={2}
                  className="form-control"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Maklumat ringkas tetamu atau topik..."
                />
              </div>

              {feedback.message && (
                <div className={`alert alert-${feedback.type} py-2 small mb-0`}>
                  {feedback.message}
                </div>
              )}
            </div>
            <div className="card-footer bg-white">
              <button type="submit" disabled={submitting} className="btn btn-primary w-100">
                {submitting ? (
                  <span className="spinner-border spinner-border-sm me-2"></span>
                ) : (
                  <i className="bi bi-plus-circle me-2"></i>
                )}
                Tambah Speaker / Tetamu
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Speakers Directory */}
      <div className="col-lg-8">
        <div className="card card-info card-outline">
          <div className="card-header">
            <h3 className="card-title mb-0">
              <i className="bi bi-person-badge-fill me-2"></i>
              Senarai Speaker &amp; Tetamu ({speakers.length})
            </h3>
          </div>
          <div className="card-body p-0">
            {speakers.length === 0 ? (
              <div className="text-center py-5 text-body-secondary small">
                Tiada Speaker / Tetamu didaftarkan lagi. Tambah di panel sebelah kiri supaya boleh
                dipilih semasa mencipta acara.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover table-striped align-middle mb-0 small">
                  <thead className="table-light">
                    <tr>
                      <th className="ps-3">Gambar</th>
                      <th>Nama &amp; Jawatan</th>
                      <th>Bio</th>
                      <th>Ditambah Oleh</th>
                      <th className="text-end pe-3">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {speakers.map((sp) => (
                      <tr key={sp.speaker_id}>
                        <td className="ps-3">
                          {sp.image_url ? (
                            <img
                              src={sp.image_url}
                              alt={sp.name}
                              className="rounded-circle border object-fit-cover"
                              style={{ width: 42, height: 42 }}
                            />
                          ) : (
                            <span
                              className="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold"
                              style={{ width: 42, height: 42 }}
                            >
                              {sp.name.charAt(0).toUpperCase()}
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="fw-bold">{sp.name}</div>
                          {sp.title && <div className="text-body-secondary">{sp.title}</div>}
                        </td>
                        <td className="text-body-secondary" style={{ maxWidth: 240 }}>
                          {sp.bio || '—'}
                        </td>
                        <td className="text-body-secondary">{sp.created_by || '—'}</td>
                        <td className="text-end pe-3">
                          <button
                            type="button"
                            disabled={removingId === sp.speaker_id}
                            onClick={() => handleRemoveSpeaker(sp)}
                            className="btn btn-outline-danger btn-sm py-0 px-2"
                          >
                            {removingId === sp.speaker_id ? (
                              <span className="spinner-border spinner-border-sm"></span>
                            ) : (
                              <>
                                <i className="bi bi-trash me-1"></i>Padam
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
