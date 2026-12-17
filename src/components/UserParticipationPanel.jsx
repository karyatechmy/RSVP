import { useEffect, useMemo, useState } from 'react';
import { adminAdjustUserPoints, adminSyncRsvpUsers, adminUpdateUserProfile } from '../lib/api';
import PaginationBar from './PaginationBar';

const USERS_PAGE_SIZE = 10;

export default function UserParticipationPanel({ idToken, users, analytics, onUsersUpdated }) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'MULTI' | 'SINGLE'
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedUser, setSelectedUser] = useState(null);
  const [editingUser, setEditingUser] = useState(null);

  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editOrg, setEditOrg] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editRole, setEditRole] = useState('USER');
  const [savingProfile, setSavingProfile] = useState(false);

  const [adjPoints, setAdjPoints] = useState('5');
  const [adjReason, setAdjReason] = useState('');
  const [savingPoints, setSavingPoints] = useState(false);
  const [syncingUsers, setSyncingUsers] = useState(false);
  const [syncMsg, setSyncMsg] = useState({ type: '', text: '' });
  const [modalMsg, setModalMsg] = useState({ type: '', text: '' });

  async function handleSyncRsvpUsers() {
    setSyncingUsers(true);
    setSyncMsg({ type: '', text: '' });
    try {
      const res = await adminSyncRsvpUsers(idToken);
      if (onUsersUpdated && res.users) {
        onUsersUpdated(res.users);
      }
      setSyncMsg({
        type: 'success',
        text: `Segerak selesai: ${res.createdUsers || 0} peserta ditambah ke sheet USERS dan ${res.awardedPoints || 0} rekod mata (+1 RSVP) dikemaskini.`,
      });
    } catch (err) {
      setSyncMsg({ type: 'danger', text: err.message || 'Gagal menyegerakkan peserta RSVP.' });
    } finally {
      setSyncingUsers(false);
    }
  }

  function openEditUserModal(u) {
    setEditingUser(u);
    setEditName(u.attendee_name || '');
    setEditPhone(u.attendee_phone || '');
    setEditOrg(u.organization || '');
    setEditTitle(u.job_title || '');
    setEditBio(u.bio || '');
    setEditRole((u.role || 'USER').toUpperCase() === 'PANEL' ? 'PANEL' : 'USER');
    setAdjPoints('5');
    setAdjReason('');
    setModalMsg({ type: '', text: '' });
  }

  async function handleSaveUserProfile(e) {
    e.preventDefault();
    if (!editingUser) return;
    setSavingProfile(true);
    setModalMsg({ type: '', text: '' });
    try {
      const res = await adminUpdateUserProfile(idToken, editingUser.attendee_email, {
        name: editName.trim(),
        phone: editPhone.trim(),
        organization: editOrg.trim(),
        job_title: editTitle.trim(),
        bio: editBio.trim(),
        role: editRole,
      });
      if (onUsersUpdated) onUsersUpdated(res.users || []);
      setModalMsg({ type: 'success', text: 'Profil pengguna berjaya dikemas kini.' });
    } catch (err) {
      setModalMsg({ type: 'danger', text: err.message || 'Gagal mengemas kini profil.' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAdjustPoints(e) {
    e.preventDefault();
    if (!editingUser) return;
    setSavingPoints(true);
    setModalMsg({ type: '', text: '' });
    try {
      const res = await adminAdjustUserPoints(
        idToken,
        editingUser.attendee_email,
        Number(adjPoints),
        adjReason.trim()
      );
      if (onUsersUpdated) onUsersUpdated(res.users || []);
      const updated = (res.users || []).find((x) => x.attendee_email === editingUser.attendee_email);
      if (updated) setEditingUser(updated);
      setAdjReason('');
      setModalMsg({ type: 'success', text: 'Mata pengguna berjaya dikemas kini.' });
    } catch (err) {
      setModalMsg({ type: 'danger', text: err.message || 'Gagal melaras mata.' });
    } finally {
      setSavingPoints(false);
    }
  }

  const summary = analytics?.summary || {};

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = users.filter((u) => {
      if (filterMode === 'MULTI' && u.event_count < 2) return false;
      if (filterMode === 'SINGLE' && u.event_count !== 1) return false;
      if (!q) return true;
      return (
        u.attendee_email.toLowerCase().includes(q) ||
        (u.attendee_name || '').toLowerCase().includes(q) ||
        (u.attendee_phone || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) =>
      String(b.last_rsvp_at || '').localeCompare(String(a.last_rsvp_at || ''))
    );
  }, [users, search, filterMode]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterMode]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedUsers = filteredUsers.slice(
    (safePage - 1) * USERS_PAGE_SIZE,
    safePage * USERS_PAGE_SIZE
  );

  return (
    <div>
      {/* Info Boxes for Multi-Event Participation */}
      <div className="row g-3 mb-3">
        <div className="col-sm-6 col-xl-3">
          <div className="info-box shadow-sm mb-0">
            <span className="info-box-icon text-bg-primary">
              <i className="bi bi-people-fill"></i>
            </span>
            <div className="info-box-content">
              <span className="info-box-text">Peserta Unik Berdaftar</span>
              <span className="info-box-number">{summary.uniqueParticipants || 0}</span>
            </div>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="info-box shadow-sm mb-0">
            <span className="info-box-icon text-bg-success">
              <i className="bi bi-layers-fill"></i>
            </span>
            <div className="info-box-content">
              <span className="info-box-text">Masuk Pelbagai Acara (2+)</span>
              <span className="info-box-number">{summary.multiEventParticipants || 0}</span>
            </div>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="info-box shadow-sm mb-0">
            <span className="info-box-icon text-bg-info">
              <i className="bi bi-bar-chart-steps"></i>
            </span>
            <div className="info-box-content">
              <span className="info-box-text">Purata Acara / Peserta</span>
              <span className="info-box-number">{summary.avgEventsPerUser || 0}</span>
            </div>
          </div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="info-box shadow-sm mb-0">
            <span className="info-box-icon text-bg-warning">
              <i className="bi bi-trophy-fill"></i>
            </span>
            <div className="info-box-content">
              <span className="info-box-text">Maks Acara Disertai</span>
              <span className="info-box-number">{summary.maxEventsJoined || 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Users Table Card */}
      <div className="card card-primary card-outline">
        <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
          <h3 className="card-title mb-0">
            <i className="bi bi-person-lines-fill me-2"></i>
            Direktori Peserta &amp; Bilangan Acara Disertai ({filteredUsers.length})
          </h3>
          <div className="d-flex flex-wrap align-items-center gap-2 ms-auto">
            <button
              type="button"
              disabled={syncingUsers}
              onClick={handleSyncRsvpUsers}
              className="btn btn-outline-success btn-sm"
              title="Salin semua peserta RSVP ke dalam sheet USERS dan kira mata +1 RSVP"
            >
              {syncingUsers ? (
                <span className="spinner-border spinner-border-sm me-1"></span>
              ) : (
                <i className="bi bi-arrow-repeat me-1"></i>
              )}
              Segerak ke Table Users
            </button>
            <input
              type="search"
              className="form-control form-control-sm"
              style={{ width: 220 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, emel atau telefon..."
            />
            <div className="btn-group btn-group-sm" role="group">
              <button
                type="button"
                onClick={() => setFilterMode('ALL')}
                className={`btn ${filterMode === 'ALL' ? 'btn-primary' : 'btn-outline-secondary'}`}
              >
                Semua ({users.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('MULTI')}
                className={`btn ${filterMode === 'MULTI' ? 'btn-primary' : 'btn-outline-secondary'}`}
              >
                2+ Acara
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('SINGLE')}
                className={`btn ${filterMode === 'SINGLE' ? 'btn-primary' : 'btn-outline-secondary'}`}
              >
                1 Acara
              </button>
            </div>
          </div>
        </div>

        <div className="card-body p-0">
          {syncMsg.text && (
            <div className={`alert alert-${syncMsg.type} py-2 px-3 m-3 mb-0 small`}>
              {syncMsg.text}
            </div>
          )}
          {filteredUsers.length === 0 ? (
            <div className="text-center py-5 text-body-secondary small">
              Tiada peserta ditemui bagi carian/penapis ini.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover table-striped align-middle mb-0 small">
                <thead className="table-light">
                  <tr>
                    <th className="ps-3">Peserta</th>
                    <th>Telefon</th>
                    <th className="text-center">Mata</th>
                    <th className="text-center">Jumlah Acara Masuk</th>
                    <th className="text-center">Hadir / Mungkin / Tidak</th>
                    <th>Kaedah</th>
                    <th>Kemaskini Terakhir</th>
                    <th className="text-end pe-3">Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedUsers.map((u) => (
                    <tr key={u.attendee_email}>
                      <td className="ps-3">
                        <div className="fw-semibold">
                          {u.attendee_name || '—'}
                          <span
                            className={`badge ms-2 ${
                              u.role === 'PANEL' ? 'text-bg-info' : 'text-bg-light border text-body-secondary'
                            }`}
                            style={{ fontSize: 10 }}
                          >
                            {u.role === 'PANEL' ? 'PANEL' : 'USER'}
                          </span>
                        </div>
                        <div className="text-body-secondary">{u.attendee_email}</div>
                        {(u.job_title || u.organization) && (
                          <div className="text-body-secondary" style={{ fontSize: 11 }}>
                            {[u.job_title, u.organization].filter(Boolean).join(' • ')}
                          </div>
                        )}
                      </td>
                      <td className="font-monospace">{u.attendee_phone || '—'}</td>
                      <td className="text-center">
                        <span className="badge text-bg-warning">
                          <i className="bi bi-star-fill me-1"></i>
                          {u.total_points || 0}
                        </span>
                      </td>
                      <td className="text-center">
                        <span
                          className={`badge rounded-pill ${
                            u.event_count >= 3
                              ? 'text-bg-primary'
                              : u.event_count === 2
                              ? 'text-bg-info'
                              : 'text-bg-secondary'
                          }`}
                        >
                          {u.event_count} Acara
                        </span>
                      </td>
                      <td className="text-center">
                        <span className="badge text-bg-success me-1">{u.going_count}</span>
                        <span className="badge text-bg-warning me-1">{u.maybe_count}</span>
                        <span className="badge text-bg-secondary">{u.not_going_count}</span>
                      </td>
                      <td>
                        {u.auth_methods.map((m) => (
                          <span key={m} className="badge text-bg-light border me-1">
                            {m}
                          </span>
                        ))}
                      </td>
                      <td className="font-monospace text-body-secondary">
                        {u.last_rsvp_at ? String(u.last_rsvp_at).slice(0, 10) : '—'}
                      </td>
                      <td className="text-end pe-3">
                        <div className="d-inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            className="btn btn-outline-secondary btn-sm py-0 px-2"
                            title="Edit Profil & Tambah Mata"
                          >
                            <i className="bi bi-pencil-square me-1"></i>
                            Edit / Mata
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedUser(u)}
                            className="btn btn-outline-primary btn-sm py-0 px-2"
                          >
                            <i className="bi bi-eye me-1"></i>
                            Acara
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <PaginationBar
          currentPage={safePage}
          totalItems={filteredUsers.length}
          pageSize={USERS_PAGE_SIZE}
          onPageChange={setCurrentPage}
        />
      </div>

      {/* Modal: Edit User Profile & Adjust Points */}
      {editingUser && (
        <div className="modal d-block modal-backdrop-react" tabIndex="-1" role="dialog" aria-modal="true">
          <div className="modal-dialog modal-lg modal-dialog-scrollable my-4">
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h5 className="modal-title fw-bold mb-0">
                    Edit Profil &amp; Mata — {editingUser.attendee_name || editingUser.attendee_email}
                  </h5>
                  <small className="text-body-secondary">
                    {editingUser.attendee_email} &bull; Mata Semasa:{' '}
                    <strong>{editingUser.total_points || 0}</strong>
                  </small>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Tutup"
                  onClick={() => setEditingUser(null)}
                ></button>
              </div>
              <div className="modal-body">
                {modalMsg.text && (
                  <div className={`alert alert-${modalMsg.type} py-2 small`}>{modalMsg.text}</div>
                )}

                <form onSubmit={handleSaveUserProfile} className="mb-4">
                  <h6 className="fw-bold small border-bottom pb-2 mb-3">Maklumat Profil Pengguna</h6>
                  <div className="row g-2 mb-2">
                    <div className="col-sm-6">
                      <label className="form-label small fw-semibold">Nama Penuh</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                      />
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label small fw-semibold">No. Telefon</label>
                      <input
                        type="tel"
                        className="form-control form-control-sm font-monospace"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-sm-6">
                      <label className="form-label small fw-semibold">Organisasi</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={editOrg}
                        onChange={(e) => setEditOrg(e.target.value)}
                      />
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label small fw-semibold">Jawatan</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Peranan Pengguna (Role)</label>
                    <select
                      className="form-select form-select-sm"
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value)}
                    >
                      <option value="USER">USER (Peserta Biasa — Lalai)</option>
                      <option value="PANEL">PANEL (Pengundi Topik di Halaman Login)</option>
                    </select>
                    <div className="form-text">
                      Pengguna berperanan <strong>PANEL</strong> akan melihat bahagian Undian Topik selepas log masuk di portal pengguna.
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Bio / Catatan</label>
                    <textarea
                      rows={2}
                      className="form-control form-control-sm"
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                    />
                  </div>
                  <button type="submit" disabled={savingProfile} className="btn btn-primary btn-sm">
                    {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
                  </button>
                </form>

                <form onSubmit={handleAdjustPoints} className="border-top pt-3">
                  <h6 className="fw-bold small mb-2">
                    <i className="bi bi-star-fill text-warning me-1"></i>
                    Tambah / Laras Mata Ganjaran
                  </h6>
                  <div className="row g-2 align-items-end">
                    <div className="col-sm-3">
                      <label className="form-label small fw-semibold">Mata (+/-)</label>
                      <input
                        type="number"
                        required
                        className="form-control form-control-sm"
                        value={adjPoints}
                        onChange={(e) => setAdjPoints(e.target.value)}
                      />
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label small fw-semibold">Sebab / Keterangan *</label>
                      <input
                        type="text"
                        required
                        className="form-control form-control-sm"
                        value={adjReason}
                        onChange={(e) => setAdjReason(e.target.value)}
                        placeholder="cth: Bonus Cabutan Bertuah / Pemenang Kuiz"
                      />
                    </div>
                    <div className="col-sm-3">
                      <button type="submit" disabled={savingPoints} className="btn btn-warning btn-sm w-100 fw-semibold">
                        {savingPoints ? 'Menyimpan...' : 'Kemas Kini Mata'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingUser(null)}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Inspect All Events Joined by Selected User */}
      {selectedUser && (
        <div className="modal d-block modal-backdrop-react" tabIndex="-1" role="dialog" aria-modal="true">
          <div className="modal-dialog modal-lg modal-dialog-scrollable my-4">
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h5 className="modal-title fw-bold mb-0">
                    Senarai Acara Disertai — {selectedUser.attendee_name || selectedUser.attendee_email}
                  </h5>
                  <small className="text-body-secondary">
                    {selectedUser.attendee_email}
                    {selectedUser.attendee_phone ? ` • ${selectedUser.attendee_phone}` : ''}
                  </small>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Tutup"
                  onClick={() => setSelectedUser(null)}
                ></button>
              </div>
              <div className="modal-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 small">
                    <thead className="table-light">
                      <tr>
                        <th className="ps-3">Acara</th>
                        <th>Tarikh Acara</th>
                        <th>Status RSVP</th>
                        <th>Kaedah</th>
                        <th className="pe-3">Tarikh Daftar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedUser.events.map((ev) => (
                        <tr key={ev.event_id}>
                          <td className="ps-3">
                            <div className="fw-semibold">{ev.event_name}</div>
                            <small className="font-monospace text-body-secondary">#{ev.event_id}</small>
                          </td>
                          <td>{ev.event_date || '—'}</td>
                          <td>
                            <span
                              className={`badge ${
                                ev.rsvp_status === 'GOING'
                                  ? 'text-bg-success'
                                  : ev.rsvp_status === 'MAYBE'
                                  ? 'text-bg-warning'
                                  : 'text-bg-secondary'
                              }`}
                            >
                              {ev.rsvp_status}
                            </span>
                          </td>
                          <td>
                            <span className="badge text-bg-light border">{ev.auth_method}</span>
                          </td>
                          <td className="pe-3 font-monospace text-body-secondary">
                            {ev.updated_at ? String(ev.updated_at).slice(0, 10) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedUser(null)}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
