import { useMemo, useState } from 'react';

export default function UserParticipationPanel({ users, analytics }) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'MULTI' | 'SINGLE'
  const [selectedUser, setSelectedUser] = useState(null);

  const summary = analytics?.summary || {};

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filterMode === 'MULTI' && u.event_count < 2) return false;
      if (filterMode === 'SINGLE' && u.event_count !== 1) return false;
      if (!q) return true;
      return (
        u.attendee_email.toLowerCase().includes(q) ||
        (u.attendee_name || '').toLowerCase().includes(q) ||
        (u.attendee_phone || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, filterMode]);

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
                    <th className="text-center">Jumlah Acara Masuk</th>
                    <th className="text-center">Hadir / Mungkin / Tidak</th>
                    <th>Kaedah</th>
                    <th>Kemaskini Terakhir</th>
                    <th className="text-end pe-3">Butiran</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.attendee_email}>
                      <td className="ps-3">
                        <div className="fw-semibold">{u.attendee_name || '—'}</div>
                        <div className="text-body-secondary">{u.attendee_email}</div>
                      </td>
                      <td className="font-monospace">{u.attendee_phone || '—'}</td>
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
                        <button
                          type="button"
                          onClick={() => setSelectedUser(u)}
                          className="btn btn-outline-primary btn-sm py-0 px-2"
                        >
                          <i className="bi bi-eye me-1"></i>
                          Lihat Acara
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
