import { useState } from 'react';
import { adminAddAdmin, adminRemoveAdmin } from '../lib/api';
import Icon from './Icon';

export default function AdminManagementPanel({ idToken, admins, currentAdminEmail, onAdminsUpdated }) {
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState('ADMIN');
  const [roleFilter, setRoleFilter] = useState('ALL'); // 'ALL' | 'ADMIN' | 'PANEL'
  const [submitting, setSubmitting] = useState(false);
  const [removingEmail, setRemovingEmail] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const adminOnlyCount = admins.filter((a) => a.role === 'ADMIN').length;
  const panelCount = admins.filter((a) => a.role === 'PANEL' || a.role === 'COMMITTEE').length;
  const superAdminCount = admins.filter((a) => a.role === 'SUPER_ADMIN').length;

  const filteredAdmins =
    roleFilter === 'ALL'
      ? admins
      : roleFilter === 'PANEL'
      ? admins.filter((a) => a.role === 'PANEL' || a.role === 'COMMITTEE')
      : admins.filter((a) => a.role === roleFilter);

  async function handleAddAdmin(e) {
    e.preventDefault();
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail) return;

    setSubmitting(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminAddAdmin(idToken, cleanEmail, newRole);
      onAdminsUpdated(res.admins || []);
      setNewEmail('');
      setFeedback({
        type: 'success',
        message: `Berjaya menambah ${cleanEmail} sebagai ${newRole}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err.message || 'Gagal menambah admin baharu.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveAdmin(email) {
    if (!window.confirm(`Padam akses ADMIN untuk ${email}?`)) return;
    setRemovingEmail(email);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminRemoveAdmin(idToken, email);
      onAdminsUpdated(res.admins || []);
      setFeedback({
        type: 'warning',
        message: `Akses ADMIN untuk ${email} telah dibuang.`,
      });
    } catch (err) {
      setFeedback({
        type: 'danger',
        message: err.message || 'Gagal memadam admin.',
      });
    } finally {
      setRemovingEmail('');
    }
  }

  return (
    <div className="row g-3">
      {/* Add Admin Gmail Card */}
      <div className="col-lg-4">
        <div className="card card-primary card-outline">
          <div className="card-header">
            <h3 className="card-title">
              <Icon name="person-plus-fill" className="me-2" />
              Tambah Emel Admin (Gmail)
            </h3>
          </div>
          <form onSubmit={handleAddAdmin}>
            <div className="card-body">
              <p className="small text-body-secondary">
                Hanya emel yang didaftarkan oleh <strong>SUPER_ADMIN</strong> dibenarkan log masuk
                sebagai <code>ADMIN</code>. Emel lain yang cuba log masuk akan ditolak serta-merta.
              </p>

              <div className="mb-3">
                <label className="form-label small fw-semibold">
                  Alamat Emel Google / Gmail <span className="text-danger">*</span>
                </label>
                <div className="input-group">
                  <span className="input-group-text">
                    <Icon name="google" />
                  </span>
                  <input
                    type="email"
                    required
                    className="form-control"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="nama@gmail.com"
                  />
                </div>
                <div className="form-text">Pilih peranan yang dibenarkan di portal.</div>
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold">Peranan</label>
                <select
                  className="form-select form-select-sm"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                >
                  <option value="ADMIN">ADMIN (Urus Acara &amp; Undi)</option>
                  <option value="PANEL">PANEL (Undi Topik Sahaja)</option>
                </select>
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
                Tambah ADMIN
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Admin List Table */}
      <div className="col-lg-8">
        <div className="card card-dark card-outline">
          <div className="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
            <h3 className="card-title mb-0">
              <Icon name="shield-lock-fill" className="me-2" />
              Senarai Pentadbir ({filteredAdmins.length})
            </h3>
            <div className="btn-group btn-group-sm ms-auto" role="group">
              <button
                type="button"
                onClick={() => setRoleFilter('ALL')}
                className={`btn ${roleFilter === 'ALL' ? 'btn-primary' : 'btn-outline-secondary'}`}
              >
                Semua ({adminOnlyCount + panelCount + superAdminCount})
              </button>
              <button
                type="button"
                onClick={() => setRoleFilter('ADMIN')}
                className={`btn ${roleFilter === 'ADMIN' ? 'btn-primary' : 'btn-outline-secondary'}`}
              >
                ADMIN ({adminOnlyCount})
              </button>
              <button
                type="button"
                onClick={() => setRoleFilter('PANEL')}
                className={`btn ${roleFilter === 'PANEL' ? 'btn-primary' : 'btn-outline-secondary'}`}
              >
                PANEL ({panelCount})
              </button>
            </div>
          </div>

          <div className="card-body p-0">
            {filteredAdmins.length === 0 ? (
              <div className="text-center py-5 text-body-secondary small">
                Tiada rekod admin bagi penapis ini.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover table-striped align-middle mb-0 small">
                  <thead className="table-light">
                    <tr>
                      <th className="ps-3">Emel</th>
                      <th>Peranan</th>
                      <th className="text-center">Acara Dicipta</th>
                      <th className="text-center">Jumlah RSVP</th>
                      <th>Ditambah Oleh</th>
                      <th>Tarikh Ditambah</th>
                      <th className="text-end pe-3">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAdmins.map((a) => (
                      <tr key={a.email}>
                        <td className="ps-3 fw-semibold">
                          {a.email}
                          {a.email === currentAdminEmail && (
                            <span className="badge text-bg-light border ms-2">Anda</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              a.role === 'SUPER_ADMIN'
                                ? 'text-bg-danger'
                                : a.role === 'PANEL' || a.role === 'COMMITTEE'
                                ? 'text-bg-info'
                                : 'text-bg-primary'
                            }`}
                          >
                            {a.role}
                          </span>
                        </td>
                        <td className="text-center fw-semibold">{a.events_created || 0}</td>
                        <td className="text-center">{a.total_rsvps || 0}</td>
                        <td className="text-body-secondary">{a.added_by || '—'}</td>
                        <td className="text-body-secondary font-monospace">
                          {a.added_at ? String(a.added_at).slice(0, 10) : '—'}
                        </td>
                        <td className="text-end pe-3">
                          {a.role !== 'SUPER_ADMIN' ? (
                            <button
                              type="button"
                              disabled={removingEmail === a.email}
                              onClick={() => handleRemoveAdmin(a.email)}
                              className="btn btn-outline-danger btn-sm py-0 px-2"
                            >
                              {removingEmail === a.email ? (
                                <span className="spinner-border spinner-border-sm"></span>
                              ) : (
                                <>
                                  <Icon name="trash" className="me-1" />Buang
                                </>
                              )}
                            </button>
                          ) : (
                            <span className="text-body-secondary fst-italic">Dilindungi</span>
                          )}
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
