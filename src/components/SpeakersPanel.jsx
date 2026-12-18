import { useState } from 'react';
import {
  adminAddSpeaker,
  adminCreateSpeakerInvite,
  adminRemoveSpeaker,
  adminRevokeSpeakerInvite,
} from '../lib/api';
import { buildSpeakerInviteUrl } from '../lib/calendar';
import PaginationBar from './PaginationBar';
import Icon from './Icon';

const SPEAKERS_PAGE_SIZE = 5;

export default function SpeakersPanel({
  idToken,
  isSuperAdmin,
  events = [],
  speakers = [],
  invites = [],
  onSpeakersUpdated,
  onInvitesUpdated,
}) {
  // Direct Speaker / Tetamu Khas Add (SUPER_ADMIN)
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [directSpeakerType, setDirectSpeakerType] = useState('GUEST');
  const [imageUrl, setImageUrl] = useState('');
  const [bio, setBio] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Dynamic Invite Link Generator (SUPER_ADMIN & ADMIN)
  const [inviteType, setInviteType] = useState('SPEAKER');
  const [topicType, setTopicType] = useState('VOTE');
  const [inviteEventId, setInviteEventId] = useState(() =>
    !isSuperAdmin && events.length > 0 ? events[0].event_id : ''
  );
  const [inviteLabel, setInviteLabel] = useState('');
  const [expiresInDays, setExpiresInDays] = useState('7');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [revokingId, setRevokingId] = useState('');
  const [generatedLink, setGeneratedLink] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState({ type: '', message: '' });

  // Presentation Preview Modal
  const [selectedSpeaker, setSelectedSpeaker] = useState(null);
  const [guestPage, setGuestPage] = useState(1);
  const [topicPage, setTopicPage] = useState(1);

  const guestPanelList = speakers.filter((sp) => !String(sp.presentation_title || '').trim());
  const topicSpeakersList = speakers.filter((sp) => Boolean(String(sp.presentation_title || '').trim()));

  const guestTotalPages = Math.max(1, Math.ceil(guestPanelList.length / SPEAKERS_PAGE_SIZE));
  const safeGuestPage = Math.min(guestPage, guestTotalPages);
  const paginatedGuests = guestPanelList.slice(
    (safeGuestPage - 1) * SPEAKERS_PAGE_SIZE,
    safeGuestPage * SPEAKERS_PAGE_SIZE
  );

  const topicTotalPages = Math.max(1, Math.ceil(topicSpeakersList.length / SPEAKERS_PAGE_SIZE));
  const safeTopicPage = Math.min(topicPage, topicTotalPages);
  const paginatedTopicSpeakers = topicSpeakersList.slice(
    (safeTopicPage - 1) * SPEAKERS_PAGE_SIZE,
    safeTopicPage * SPEAKERS_PAGE_SIZE
  );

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
        speaker_type: directSpeakerType,
        topic_type: 'KHAS',
      });
      onSpeakersUpdated(res.speakers || []);
      setName('');
      setTitle('');
      setImageUrl('');
      setBio('');
      setFeedback({
        type: 'success',
        message: 'Speaker / Tetamu Khas berjaya ditambah ke direktori.',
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

  async function handleCreateInvite(e) {
    e.preventDefault();
    setCreatingInvite(true);
    setInviteFeedback({ type: '', message: '' });
    setGeneratedLink('');
    try {
      const res = await adminCreateSpeakerInvite(idToken, {
        inviteType,
        topicType: inviteType === 'SPEAKER' ? topicType : 'KHAS',
        eventId: inviteEventId,
        label: inviteLabel.trim(),
        expiresInDays: Number(expiresInDays) || 7,
      });
      const url = buildSpeakerInviteUrl(res.rawToken);
      setGeneratedLink(url);
      setCopiedLink(false);
      setInviteLabel('');
      if (onInvitesUpdated) {
        onInvitesUpdated(res.invites || []);
      }
      setInviteFeedback({
        type: 'success',
        message: 'Pautan jemputan dinamik berjaya dijana. Sila salin dan kongsi kepada Speaker / Tetamu.',
      });
    } catch (err) {
      setInviteFeedback({
        type: 'danger',
        message: err.message || 'Gagal menjana pautan jemputan.',
      });
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleRevokeInvite(inviteId) {
    if (!window.confirm('Batalkan pautan jemputan ini? Pautan tidak lagi boleh digunakan.')) return;
    setRevokingId(inviteId);
    try {
      const res = await adminRevokeSpeakerInvite(idToken, inviteId);
      if (onInvitesUpdated) {
        onInvitesUpdated(res.invites || []);
      }
    } catch (err) {
      alert(err.message || 'Gagal membatalkan jemputan.');
    } finally {
      setRevokingId('');
    }
  }

  function handleCopyGenerated() {
    if (!generatedLink) return;
    navigator.clipboard.writeText(generatedLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  }

  return (
    <div>
      {/* SECTION 1: DYNAMIC SECURE INVITE GENERATOR */}
      <div className="row g-3 mb-4">
        <div className="col-lg-5">
          <div className="card card-success card-outline h-100">
            <div className="card-header">
              <h3 className="card-title">
                <Icon name="link-45deg" className="me-2" />
                Jana Pautan Jemputan Dinamik
              </h3>
            </div>
            <form onSubmit={handleCreateInvite}>
              <div className="card-body">
                <p className="small text-body-secondary">
                  Jana pautan unik &amp; selamat untuk diberikan kepada{' '}
                  <strong>Speaker</strong> (termasuk borang pembentangan: tajuk, diskripsi,
                  Google Slides, video &amp; poster) atau <strong>Tetamu Khas</strong>.
                </p>

                <div className="row g-2 mb-3">
                  <div className="col-sm-4">
                    <label className="form-label small fw-semibold">Jenis Jemputan</label>
                    <select
                      className="form-select form-select-sm"
                      value={inviteType}
                      onChange={(e) => setInviteType(e.target.value)}
                    >
                      <option value="SPEAKER">SPEAKER (+ Pembentangan)</option>
                      <option value="GUEST">TETAMU KHAS</option>
                    </select>
                  </div>
                  {inviteType === 'SPEAKER' && (
                    <div className="col-sm-4">
                      <label className="form-label small fw-semibold">Undian Topik</label>
                      <select
                        className="form-select form-select-sm"
                        value={topicType}
                        onChange={(e) => setTopicType(e.target.value)}
                      >
                        <option value="VOTE">VOTE (Perlu Undi)</option>
                        <option value="KHAS">KHAS (Tanpa Undi)</option>
                      </select>
                    </div>
                  )}
                  <div className={inviteType === 'SPEAKER' ? 'col-sm-4' : 'col-sm-8'}>
                    <label className="form-label small fw-semibold">Tempoh Sah</label>
                    <select
                      className="form-select form-select-sm"
                      value={expiresInDays}
                      onChange={(e) => setExpiresInDays(e.target.value)}
                    >
                      <option value="1">1 Hari</option>
                      <option value="3">3 Hari</option>
                      <option value="7">7 Hari</option>
                      <option value="14">14 Hari</option>
                      <option value="30">30 Hari</option>
                    </select>
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold">
                    Pautkan ke Acara {!isSuperAdmin && <span className="text-danger">*</span>}
                  </label>
                  <select
                    required={!isSuperAdmin}
                    className="form-select form-select-sm"
                    value={inviteEventId}
                    onChange={(e) => setInviteEventId(e.target.value)}
                  >
                    {isSuperAdmin && <option value="">— Umum (Semua Acara) —</option>}
                    {events.map((ev) => (
                      <option key={ev.event_id} value={ev.event_id}>
                        {ev.event_name} (#{ev.event_id})
                      </option>
                    ))}
                  </select>
                  <div className="form-text">
                    Jika dipilih, Speaker/Tetamu akan dipautkan terus ke acara ini selepas menghantar borang.
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold">Label / Catatan</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={inviteLabel}
                    onChange={(e) => setInviteLabel(e.target.value)}
                    placeholder="cth: Untuk Dr. Ahmad - Keynote Slot 1"
                  />
                </div>

                {inviteFeedback.message && (
                  <div className={`alert alert-${inviteFeedback.type} py-2 small`}>
                    {inviteFeedback.message}
                  </div>
                )}

                {generatedLink && (
                  <div className="p-2 bg-success-subtle border border-success-subtle rounded mb-2">
                    <div className="small fw-semibold text-success-emphasis mb-1">
                      Pautan Selamat Dijana (simpan sekarang):
                    </div>
                    <div className="input-group input-group-sm">
                      <input
                        type="text"
                        readOnly
                        className="form-control font-monospace"
                        value={generatedLink}
                      />
                      <button
                        type="button"
                        onClick={handleCopyGenerated}
                        className="btn btn-success"
                      >
                        <Icon name={copiedLink ? 'check-lg' : 'clipboard'} className="me-1" />
                        {copiedLink ? 'Disalin' : 'Salin'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="card-footer bg-white">
                <button
                  type="submit"
                  disabled={creatingInvite || (!isSuperAdmin && events.length === 0)}
                  className="btn btn-success btn-sm w-100 fw-semibold"
                >
                  {creatingInvite ? (
                    <span className="spinner-border spinner-border-sm me-2"></span>
                  ) : (
                    <Icon name="shield-plus" className="me-2" />
                  )}
                  Jana Pautan Selamat
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Invites History Table */}
        <div className="col-lg-7">
          <div className="card card-dark card-outline h-100">
            <div className="card-header">
              <h3 className="card-title mb-0">
                <Icon name="envelope-paper" className="me-2" />
                Senarai Pautan Jemputan ({invites.length})
              </h3>
            </div>
            <div className="card-body p-0">
              {invites.length === 0 ? (
                <div className="text-center py-5 text-body-secondary small">
                  Belum ada pautan jemputan dijana.
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover table-striped align-middle mb-0 small">
                    <thead className="table-light">
                      <tr>
                        <th className="ps-3">Jenis &amp; Label</th>
                        <th>Acara</th>
                        <th>Status</th>
                        <th>Tamat Tempoh</th>
                        <th className="text-end pe-3">Tindakan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invites.map((inv) => {
                        const isExpired =
                          inv.expires_at && new Date(inv.expires_at).getTime() < Date.now();
                        const effectiveStatus =
                          inv.status === 'REVOKED'
                            ? 'REVOKED'
                            : isExpired
                            ? 'EXPIRED'
                            : inv.status;
                        const badgeClass =
                          effectiveStatus === 'SUBMITTED'
                            ? 'text-bg-success'
                            : effectiveStatus === 'ACTIVE'
                            ? 'text-bg-primary'
                            : effectiveStatus === 'REVOKED'
                            ? 'text-bg-danger'
                            : 'text-bg-secondary';

                        return (
                          <tr key={inv.invite_id}>
                            <td className="ps-3">
                              <span
                                className={`badge ${
                                  inv.invite_type === 'SPEAKER' ? 'text-bg-info' : 'text-bg-light border'
                                } me-1`}
                              >
                                {inv.invite_type}
                              </span>
                              <div className="fw-semibold">{inv.label || inv.invite_id}</div>
                            </td>
                            <td className="font-monospace">
                              {inv.event_id ? `#${inv.event_id}` : 'Umum'}
                            </td>
                            <td>
                              <span className={`badge ${badgeClass}`}>{effectiveStatus}</span>
                            </td>
                            <td className="font-monospace text-body-secondary">
                              {inv.expires_at ? inv.expires_at.slice(0, 10) : '—'}
                            </td>
                            <td className="text-end pe-3">
                              {effectiveStatus !== 'REVOKED' ? (
                                <button
                                  type="button"
                                  disabled={revokingId === inv.invite_id}
                                  onClick={() => handleRevokeInvite(inv.invite_id)}
                                  className="btn btn-outline-danger btn-sm py-0 px-2"
                                >
                                  {revokingId === inv.invite_id ? (
                                    <span className="spinner-border spinner-border-sm"></span>
                                  ) : (
                                    'Batal'
                                  )}
                                </button>
                              ) : (
                                <span className="text-body-secondary fst-italic">Dibatalkan</span>
                              )}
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

      {/* SECTION 2: SUPER_ADMIN SPEAKERS DIRECTORY */}
      {isSuperAdmin && (
        <div className="row g-3">
          {/* Add Speaker / Tetamu Khas Form */}
          <div className="col-lg-4">
            <div className="card card-primary card-outline">
              <div className="card-header">
                <h3 className="card-title">
                  <Icon name="person-plus-fill" className="me-2" />
                  Tambah Speaker / Tetamu Khas
                </h3>
              </div>
              <form onSubmit={handleAddSpeaker}>
                <div className="card-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Kategori</label>
                    <select
                      className="form-select form-select-sm"
                      value={directSpeakerType}
                      onChange={(e) => setDirectSpeakerType(e.target.value)}
                    >
                      <option value="GUEST">Tetamu Khas / VIP</option>
                      <option value="SPEAKER">Speaker (Tanpa Topik Undian)</option>
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">
                      Nama Speaker / Tetamu Khas <span className="text-danger">*</span>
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
                      placeholder="cth: Penceramah Utama / Tetamu Khas"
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
                      <Icon name="plus-circle" className="me-2" />
                    )}
                    Tambah Speaker / Tetamu Khas
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Separate Directories: 1) Tetamu Khas (Manual/Invite), 2) Speaker & Topik Pembentangan */}
          <div className="col-lg-8 d-flex flex-column gap-3">
            {/* TABLE 1: TETAMU KHAS & SPEAKER MANUAL */}
            <div className="card card-info card-outline mb-0">
              <div className="card-header d-flex align-items-center justify-content-between">
                <h3 className="card-title mb-0">
                  <Icon name="people-fill" className="me-2" />
                  Direktori Tetamu Khas ({guestPanelList.length})
                </h3>
                <span className="badge text-bg-light border">Manual / Pautan Jemputan</span>
              </div>
              <div className="card-body p-0">
                {guestPanelList.length === 0 ? (
                  <div className="text-center py-4 text-body-secondary small">
                    Tiada Tetamu / Panel didaftarkan lagi.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-hover table-striped align-middle mb-0 small">
                      <thead className="table-light">
                        <tr>
                          <th className="ps-3">Gambar</th>
                          <th>Nama &amp; Jawatan</th>
                          <th>Kategori</th>
                          <th>Ditambah Oleh</th>
                          <th className="text-end pe-3">Tindakan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedGuests.map((sp) => (
                          <tr key={sp.speaker_id}>
                            <td className="ps-3">
                              {sp.image_url ? (
                                <img
                                  src={sp.image_url}
                                  alt={sp.name}
                                  className="rounded-circle border object-fit-cover"
                                  style={{ width: 40, height: 40 }}
                                />
                              ) : (
                                <span
                                  className="rounded-circle bg-info text-white d-inline-flex align-items-center justify-content-center fw-bold"
                                  style={{ width: 40, height: 40 }}
                                >
                                  {sp.name.charAt(0).toUpperCase()}
                                </span>
                              )}
                            </td>
                            <td>
                              <div className="fw-bold">{sp.name}</div>
                              {sp.title && <div className="text-body-secondary">{sp.title}</div>}
                            </td>
                            <td>
                              <span className="badge text-bg-light border">
                                {sp.speaker_type === 'SPEAKER' ? 'SPEAKER' : 'TETAMU KHAS'}
                              </span>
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
                                    <Icon name="trash" className="me-1" />Padam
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
              <PaginationBar
                currentPage={safeGuestPage}
                totalItems={guestPanelList.length}
                pageSize={SPEAKERS_PAGE_SIZE}
                onPageChange={setGuestPage}
              />
            </div>

            {/* TABLE 2: SPEAKER & TOPIK PEMBENTANGAN */}
            <div className="card card-primary card-outline mb-0">
              <div className="card-header d-flex align-items-center justify-content-between">
                <h3 className="card-title mb-0">
                  <Icon name="easel-fill" className="me-2" />
                  Direktori Speaker &amp; Topik Pembentangan ({topicSpeakersList.length})
                </h3>
                <span className="badge text-bg-primary">Pautan Undian Topik</span>
              </div>
              <div className="card-body p-0">
                {topicSpeakersList.length === 0 ? (
                  <div className="text-center py-4 text-body-secondary small">
                    Tiada Speaker dengan topik pembentangan didaftarkan lagi.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-hover table-striped align-middle mb-0 small">
                      <thead className="table-light">
                        <tr>
                          <th className="ps-3">Gambar</th>
                          <th>Nama &amp; Jawatan</th>
                          <th>Topik Pembentangan</th>
                          <th>Jenis</th>
                          <th>Bahan</th>
                          <th className="text-end pe-3">Tindakan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedTopicSpeakers.map((sp) => (
                          <tr key={sp.speaker_id}>
                            <td className="ps-3">
                              {sp.image_url ? (
                                <img
                                  src={sp.image_url}
                                  alt={sp.name}
                                  className="rounded-circle border object-fit-cover"
                                  style={{ width: 40, height: 40 }}
                                />
                              ) : (
                                <span
                                  className="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold"
                                  style={{ width: 40, height: 40 }}
                                >
                                  {sp.name.charAt(0).toUpperCase()}
                                </span>
                              )}
                            </td>
                            <td>
                              <div className="fw-bold">{sp.name}</div>
                              {sp.title && <div className="text-body-secondary">{sp.title}</div>}
                            </td>
                            <td style={{ maxWidth: 220 }}>
                              <div className="fw-semibold text-truncate">{sp.presentation_title}</div>
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  sp.topic_type === 'KHAS' ? 'text-bg-warning' : 'text-bg-primary'
                                }`}
                              >
                                {sp.topic_type === 'KHAS' ? 'KHAS' : 'VOTE'}
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                onClick={() => setSelectedSpeaker(sp)}
                                className="btn btn-outline-info btn-sm py-0 px-2"
                              >
                                <Icon name="easel" className="me-1" />
                                Lihat Bahan
                              </button>
                            </td>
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
                                    <Icon name="trash" className="me-1" />Padam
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
              <PaginationBar
                currentPage={safeTopicPage}
                totalItems={topicSpeakersList.length}
                pageSize={SPEAKERS_PAGE_SIZE}
                onPageChange={setTopicPage}
              />
            </div>
          </div>
        </div>
      )}

      {/* Presentation Details Modal */}
      {selectedSpeaker && (
        <div className="modal d-block modal-backdrop-react" tabIndex="-1" role="dialog" aria-modal="true">
          <div className="modal-dialog modal-lg modal-dialog-scrollable my-4">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">
                  <Icon name="easel-fill" className="text-primary me-2" />
                  Pembentangan — {selectedSpeaker.name}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Tutup"
                  onClick={() => setSelectedSpeaker(null)}
                ></button>
              </div>
              <div className="modal-body">
                <h6 className="fw-bold">{selectedSpeaker.presentation_title || 'Tiada Tajuk'}</h6>
                {selectedSpeaker.presentation_description && (
                  <p className="small text-body-secondary" style={{ whiteSpace: 'pre-line' }}>
                    {selectedSpeaker.presentation_description}
                  </p>
                )}

                <div className="d-flex flex-wrap gap-2 mb-3">
                  {selectedSpeaker.presentation_slide_url && (
                    <a
                      href={selectedSpeaker.presentation_slide_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline-primary btn-sm"
                    >
                      <Icon name="file-earmark-slides" className="me-1" />
                      Buka Google Slides
                    </a>
                  )}
                  {selectedSpeaker.presentation_video_url && (
                    <a
                      href={selectedSpeaker.presentation_video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline-danger btn-sm"
                    >
                      <Icon name="play-btn" className="me-1" />
                      Tonton Video
                    </a>
                  )}
                </div>

                {selectedSpeaker.poster_url && (
                  <div className="border rounded p-2 bg-body-tertiary text-center">
                    <img
                      src={selectedSpeaker.poster_url}
                      alt="Poster Pembentangan"
                      className="img-fluid rounded"
                      style={{ maxHeight: 360 }}
                    />
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedSpeaker(null)}
                >
                  Tutup
                </button>
              </div>
              <PaginationBar
                currentPage={safeSpeakersPage}
                totalItems={speakers.length}
                pageSize={SPEAKERS_PAGE_SIZE}
                onPageChange={setSpeakersPage}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
