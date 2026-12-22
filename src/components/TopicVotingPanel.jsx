import { useState } from 'react';
import { adminToggleTopicAttendeeVote, adminUpdateSpeakerTopicType, adminVoteTopic } from '../lib/api';
import Icon from './Icon';

export default function TopicVotingPanel({
  idToken,
  isCommittee,
  topics = [],
  onTopicsUpdated,
  onVoteTopic,
}) {
  const [filterType, setFilterType] = useState('ALL'); // 'ALL' | 'VOTE' | 'PENDING' | 'APPROVED' | 'KHAS'
  const [comments, setComments] = useState({});
  const [submittingId, setSubmittingId] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const filtered = topics.filter((t) => {
    const tType = t.topic_type || 'VOTE';
    const status = t.approval_status || (tType === 'KHAS' ? 'KHAS' : 'PENDING');
    if (filterType === 'ALL') return true;
    if (filterType === 'VOTE') return tType === 'VOTE';
    if (filterType === 'PENDING') return tType === 'VOTE' && status === 'PENDING';
    if (filterType === 'APPROVED') return status === 'APPROVED' || tType === 'KHAS';
    return tType === filterType;
  });

  const voteRequiredCount = topics.filter((t) => (t.topic_type || 'VOTE') === 'VOTE').length;
  const pendingCount = topics.filter(
    (t) => (t.topic_type || 'VOTE') === 'VOTE' && (t.approval_status || 'PENDING') === 'PENDING'
  ).length;
  const khasCount = topics.filter((t) => t.topic_type === 'KHAS').length;

  async function handleVote(speakerId, vote) {
    setSubmittingId(speakerId);
    setFeedback({ type: '', message: '' });
    try {
      const comment = comments[speakerId] !== undefined ? comments[speakerId] : '';
      const voteFn = onVoteTopic || adminVoteTopic;
      const res = await voteFn(idToken, speakerId, vote, comment);
      onTopicsUpdated(res.topics || []);
      setFeedback({
        type: 'success',
        message: `Undian (${vote === 'APPROVE' ? 'Setuju' : 'Tidak Setuju'}) berjaya direkodkan.`,
      });
    } catch (err) {
      setFeedback({ type: 'danger', message: err.message || 'Gagal merekodkan undian.' });
    } finally {
      setSubmittingId('');
    }
  }

  async function handleToggleAttendeeVote(speakerId, currentEnabled) {
    setSubmittingId(speakerId);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminToggleTopicAttendeeVote(idToken, speakerId, !currentEnabled);
      onTopicsUpdated(res.topics || []);
      setFeedback({
        type: 'success',
        message: !currentEnabled
          ? 'Topik dipilih untuk undian peserta hadir (1–5 bintang).'
          : 'Topik dinyahpilih daripada senarai undian peserta hadir.',
      });
    } catch (err) {
      setFeedback({ type: 'danger', message: err.message || 'Gagal mengemas kini pilihan undian peserta.' });
    } finally {
      setSubmittingId('');
    }
  }

  async function handleToggleTopicType(speakerId, currentType) {
    const nextType = currentType === 'KHAS' ? 'VOTE' : 'KHAS';
    setSubmittingId(speakerId);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminUpdateSpeakerTopicType(idToken, speakerId, nextType);
      onTopicsUpdated(res.topics || []);
    } catch (err) {
      setFeedback({ type: 'danger', message: err.message || 'Gagal menukar jenis topik.' });
    } finally {
      setSubmittingId('');
    }
  }

  async function handleToggleAttendeeVote(speakerId, currentEnabled) {
    setSubmittingId(speakerId);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminToggleTopicAttendeeVote(idToken, speakerId, !currentEnabled);
      onTopicsUpdated(res.topics || []);
      setFeedback({
        type: 'success',
        message: !currentEnabled
          ? 'Topik dipilih untuk undian peserta hadir (1–5 bintang).'
          : 'Topik dinyahpilih daripada senarai undian peserta hadir.',
      });
    } catch (err) {
      setFeedback({ type: 'danger', message: err.message || 'Gagal mengemas kini pilihan undian peserta.' });
    } finally {
      setSubmittingId('');
    }
  }

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <span className="small text-body-secondary">
            <strong>PANEL</strong> dan <strong>ADMIN</strong> mengundi topik bertanda{' '}
            <span className="badge text-bg-primary">VOTE</span>. Topik yang dihantar tidak akan
            dipaparkan di halaman acara sehingga{' '}
            <strong>semua panel &amp; admin selesai mengundi dengan keputusan menang</strong>{' '}
            (Setuju &gt; Tidak Setuju). Topik <span className="badge text-bg-warning">KHAS</span>{' '}
            dipaparkan tanpa undian.
          </span>
        </div>
        <div className="btn-group btn-group-sm" role="group">
          <button
            type="button"
            onClick={() => setFilterType('ALL')}
            className={`btn ${filterType === 'ALL' ? 'btn-primary' : 'btn-outline-secondary'}`}
          >
            Semua ({topics.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('PENDING')}
            className={`btn ${filterType === 'PENDING' ? 'btn-primary' : 'btn-outline-secondary'}`}
          >
            Menunggu ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('VOTE')}
            className={`btn ${filterType === 'VOTE' ? 'btn-primary' : 'btn-outline-secondary'}`}
          >
            Semua Undian ({voteRequiredCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('KHAS')}
            className={`btn ${filterType === 'KHAS' ? 'btn-primary' : 'btn-outline-secondary'}`}
          >
            Khas ({khasCount})
          </button>
        </div>
      </div>

      {feedback.message && (
        <div className={`alert alert-${feedback.type} py-2 small mb-3`}>{feedback.message}</div>
      )}

      {filtered.length === 0 ? (
        <div className="card">
          <div className="card-body text-center py-5 text-body-secondary small">
            Tiada topik pembentangan ditemui buat masa ini.
          </div>
        </div>
      ) : (
        <div className="row g-3">
          {filtered.map((t) => {
            const isKhas = t.topic_type === 'KHAS';
            const votes = t.votes || { approve: 0, reject: 0, total: 0, myVote: '', myComment: '', voters: [] };
            const roster = Array.isArray(t.voter_roster) && t.voter_roster.length > 0
              ? t.voter_roster
              : votes.voters || [];
            const eligibleCount = Number(t.eligible_count ?? roster.length ?? 0);
            const votedCount = Number(t.voted_count ?? votes.total ?? 0);
            const approvalStatus = t.approval_status || (isKhas ? 'KHAS' : 'PENDING');
            const isBusy = submittingId === t.speaker_id;

            const statusBadge = isKhas
              ? { cls: 'text-bg-warning', label: 'Topik Khas • Dipaparkan' }
              : approvalStatus === 'APPROVED'
              ? { cls: 'text-bg-success', label: 'Lulus • Dipaparkan di Acara' }
              : approvalStatus === 'REJECTED'
              ? { cls: 'text-bg-danger', label: 'Ditolak • Tidak Dipaparkan' }
              : {
                  cls: 'text-bg-secondary',
                  label: `Menunggu Undian (${votedCount}/${eligibleCount || '?'} Panel/Admin)`,
                };

            return (
              <div key={t.speaker_id} className="col-lg-6">
                <div
                  className={`card h-100 card-outline ${
                    isKhas ? 'card-warning' : 'card-primary'
                  }`}
                >
                  <div className="card-header d-flex align-items-center justify-content-between gap-2">
                    <div className="d-flex align-items-center gap-2">
                      {t.image_url ? (
                        <img
                          src={t.image_url}
                          alt={t.name}
                          className="rounded-circle object-fit-cover border"
                          style={{ width: 34, height: 34 }}
                        />
                      ) : (
                        <span
                          className="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold"
                          style={{ width: 34, height: 34, fontSize: 13 }}
                        >
                          {t.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div>
                        <div className="fw-bold small">{t.name}</div>
                        {t.title && <div className="text-body-secondary" style={{ fontSize: 11 }}>{t.title}</div>}
                      </div>
                    </div>

                    <div className="d-flex align-items-center gap-1 ms-auto">
                      <span className={`badge ${isKhas ? 'text-bg-warning' : 'text-bg-primary'}`}>
                        {isKhas ? 'KHAS' : 'VOTE'}
                      </span>
                      {!isCommittee && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleTopicType(t.speaker_id, t.topic_type)}
                          className="btn btn-outline-secondary btn-sm py-0 px-2"
                          title="Tukar antara VOTE dan KHAS"
                        >
                          Tukar ke {isKhas ? 'VOTE' : 'KHAS'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="card-body d-flex flex-column">
                    <h6 className="fw-bold mb-1">
                      {t.presentation_title || '(Tiada tajuk pembentangan)'}
                    </h6>
                    {t.presentation_description && (
                      <p className="small text-body-secondary mb-2" style={{ whiteSpace: 'pre-line' }}>
                        {t.presentation_description}
                      </p>
                    )}

                    <div className="d-flex flex-wrap gap-2 mb-3">
                      {t.presentation_slide_url && (
                        <a
                          href={t.presentation_slide_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline-primary btn-sm py-0 px-2"
                        >
                          <Icon name="file-earmark-slides" className="me-1" />Slides
                        </a>
                      )}
                      {t.presentation_video_url && (
                        <a
                          href={t.presentation_video_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline-danger btn-sm py-0 px-2"
                        >
                          <Icon name="play-btn" className="me-1" />Video
                        </a>
                      )}
                      {t.poster_url && (
                        <a
                          href={t.poster_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline-secondary btn-sm py-0 px-2"
                        >
                          <Icon name="image" className="me-1" />Poster
                        </a>
                      )}
                    </div>

                    <div className="mt-auto border-top pt-3">
                      {!isKhas && (
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 p-2 rounded bg-body-tertiary border">
                          <div className="small">
                            <Icon name="star-fill" className="text-warning me-1" />
                            <span className="fw-semibold">Penilaian Peserta Hadir:</span>{' '}
                            {t.attendee_rating?.count > 0
                              ? `${t.attendee_rating.avg}/5 (${t.attendee_rating.count} undian)`
                              : 'Belum ada undian'}
                          </div>
                          {!isCommittee && approvalStatus === 'APPROVED' && (
                            <div className="form-check form-switch mb-0">
                              <input
                                className="form-check-input"
                                type="checkbox"
                                role="switch"
                                id={`att-vote-${t.speaker_id}`}
                                checked={t.attendee_vote_enabled !== false}
                                disabled={isBusy}
                                onChange={() =>
                                  handleToggleAttendeeVote(
                                    t.speaker_id,
                                    t.attendee_vote_enabled !== false
                                  )
                                }
                              />
                              <label
                                className="form-check-label small"
                                htmlFor={`att-vote-${t.speaker_id}`}
                              >
                                Senarai Undian (1–5★)
                              </label>
                            </div>
                          )}
                        </div>
                      )}
                      {isKhas ? (
                        <div className="alert alert-warning py-2 px-3 small mb-0">
                          <Icon name="star-fill" className="me-1" />
                          Topik bertanda <strong>KHAS</strong> tidak memerlukan undian dan terus dipaparkan di halaman acara.
                        </div>
                      ) : (
                        <div>
                          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 small mb-2">
                            <span className={`badge ${statusBadge.cls}`}>{statusBadge.label}</span>
                            <div>
                              <span className="badge text-bg-success me-1">
                                Setuju: {votes.approve}
                              </span>
                              <span className="badge text-bg-danger">
                                Tidak Setuju: {votes.reject}
                              </span>
                            </div>
                          </div>

                          {votes.myVote && (
                            <div className="small text-body-secondary mb-2">
                              Undian anda:{' '}
                              <strong>
                                {votes.myVote === 'APPROVE' ? 'Setuju' : 'Tidak Setuju'}
                              </strong>
                            </div>
                          )}

                          {/* Senarai Panel & Admin Pengundi */}
                          {roster.length > 0 && (
                            <div className="border rounded bg-body-tertiary p-2 mb-2">
                              <div className="small fw-semibold mb-1 text-body-secondary">
                                <Icon name="people-fill" className="me-1" />
                                Senarai Panel &amp; Admin ({votedCount}/{eligibleCount} telah mengundi)
                              </div>
                              <div className="d-flex flex-column gap-1" style={{ maxHeight: 150, overflowY: 'auto' }}>
                                {roster.map((vr) => (
                                  <div
                                    key={vr.email}
                                    className="d-flex align-items-center justify-content-between gap-2 small bg-white border rounded px-2 py-1"
                                  >
                                    <div className="text-truncate">
                                      <span className="fw-medium">{vr.email}</span>
                                      <span className="badge text-bg-light border ms-1" style={{ fontSize: 10 }}>
                                        {vr.role || 'PANEL'}
                                      </span>
                                      {vr.comment && (
                                        <span className="text-body-secondary ms-1 fst-italic">
                                          “{vr.comment}”
                                        </span>
                                      )}
                                    </div>
                                    <span
                                      className={`badge flex-shrink-0 ${
                                        vr.vote === 'APPROVE'
                                          ? 'text-bg-success'
                                          : vr.vote === 'REJECT'
                                          ? 'text-bg-danger'
                                          : 'text-bg-secondary'
                                      }`}
                                    >
                                      {vr.vote === 'APPROVE'
                                        ? 'Setuju'
                                        : vr.vote === 'REJECT'
                                        ? 'Tidak Setuju'
                                        : 'Belum Undi'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="input-group input-group-sm mb-2">
                            <input
                              type="text"
                              className="form-control"
                              placeholder="Catatan undian (pilihan)..."
                              value={
                                comments[t.speaker_id] !== undefined
                                  ? comments[t.speaker_id]
                                  : votes.myComment || ''
                              }
                              onChange={(e) =>
                                setComments((prev) => ({
                                  ...prev,
                                  [t.speaker_id]: e.target.value,
                                }))
                              }
                            />
                          </div>

                          <div className="d-flex gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleVote(t.speaker_id, 'APPROVE')}
                              className={`btn btn-sm flex-grow-1 ${
                                votes.myVote === 'APPROVE' ? 'btn-success' : 'btn-outline-success'
                              }`}
                            >
                              <Icon name="hand-thumbs-up" className="me-1" />
                              Setuju
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleVote(t.speaker_id, 'REJECT')}
                              className={`btn btn-sm flex-grow-1 ${
                                votes.myVote === 'REJECT' ? 'btn-danger' : 'btn-outline-danger'
                              }`}
                            >
                              <Icon name="hand-thumbs-down" className="me-1" />
                              Tidak Setuju
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
