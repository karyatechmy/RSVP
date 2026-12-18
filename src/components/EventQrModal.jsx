import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { adminCreateSpecialQr, adminToggleSpecialQr } from '../lib/api';
import { buildEventCheckinUrl, buildSpecialQrUrl } from '../lib/calendar';
import Icon from './Icon';

function QrPreview({ url, label }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, { width: 220, margin: 2 })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url]);

  if (!dataUrl) return null;

  return (
    <div className="text-center">
      <img src={dataUrl} alt={label} className="border rounded bg-white p-1" style={{ width: 140 }} />
      <div className="mt-1">
        <a
          href={dataUrl}
          download={`${label.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}.png`}
          className="btn btn-outline-secondary btn-sm py-0 px-2"
        >
          <Icon name="download" className="me-1" />Muat Turun QR
        </a>
      </div>
    </div>
  );
}

export default function EventQrModal({
  idToken,
  event,
  specialQRs = [],
  onQRsUpdated,
  onClose,
}) {
  const [title, setTitle] = useState('');
  const [points, setPoints] = useState('3');
  const [creating, setCreating] = useState(false);
  const [togglingId, setTogglingId] = useState('');
  const [copiedUrl, setCopiedUrl] = useState('');
  const [error, setError] = useState('');

  const checkinUrl = buildEventCheckinUrl(event.event_id);
  const eventQRs = specialQRs.filter((q) => q.event_id === event.event_id);

  function handleCopy(url) {
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(''), 2000);
  }

  async function handleCreateSpecialQr(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setError('');
    try {
      const res = await adminCreateSpecialQr(
        idToken,
        event.event_id,
        title.trim(),
        Number(points) || 2
      );
      onQRsUpdated(res.specialQRs || []);
      setTitle('');
      setPoints('3');
    } catch (err) {
      setError(err.message || 'Gagal mencipta QR khas.');
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(qr) {
    const nextStatus = qr.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    setTogglingId(qr.qr_id);
    try {
      const res = await adminToggleSpecialQr(idToken, qr.qr_id, nextStatus);
      onQRsUpdated(res.specialQRs || []);
    } catch (err) {
      alert(err.message || 'Gagal mengemas kini status QR.');
    } finally {
      setTogglingId('');
    }
  }

  return (
    <div className="modal d-block modal-backdrop-react" tabIndex="-1" role="dialog" aria-modal="true">
      <div className="modal-dialog modal-lg modal-dialog-scrollable my-4">
        <div className="modal-content">
          <div className="modal-header">
            <div>
              <h5 className="modal-title fw-bold mb-0">
                <Icon name="qr-code-scan" className="me-2 text-primary" />
                QR Check-In &amp; QR Khas — {event.event_name}
              </h5>
              <small className="font-monospace text-body-secondary">#{event.event_id}</small>
            </div>
            <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose}></button>
          </div>

          <div className="modal-body">
            {/* Standard Event Check-In QR (+2 Points) */}
            <div className="card border-primary mb-4">
              <div className="card-header bg-primary-subtle fw-bold small">
                <Icon name="door-open-fill" className="me-1" />
                QR Check-In Kehadiran Acara (+2 Mata)
              </div>
              <div className="card-body d-flex flex-column flex-sm-row align-items-center gap-3">
                <QrPreview url={checkinUrl} label={`checkin-${event.event_id}`} />
                <div className="flex-grow-1 min-w-0">
                  <p className="small text-body-secondary mb-2">
                    Paparkan QR ini di pintu masuk acara. Peserta yang mengimbas dan log masuk di{' '}
                    <code>#/login</code> akan menerima <strong>+2 mata</strong> (sekali bagi setiap acara).
                  </p>
                  <div className="input-group input-group-sm">
                    <input type="text" readOnly className="form-control font-monospace" value={checkinUrl} />
                    <button
                      type="button"
                      onClick={() => handleCopy(checkinUrl)}
                      className="btn btn-outline-primary"
                    >
                      <Icon name={copiedUrl === checkinUrl ? 'check-lg' : 'clipboard'} />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Create Special Event QR */}
            <div className="card mb-4">
              <div className="card-header fw-bold small">
                <Icon name="stars" className="text-warning me-1" />
                Tambah QR Khas Acara (Bonus Mata Tambahan)
              </div>
              <form onSubmit={handleCreateSpecialQr} className="card-body">
                {error && <div className="alert alert-danger py-2 small">{error}</div>}
                <div className="row g-2 align-items-end">
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">Nama / Lokasi QR Khas</label>
                    <input
                      type="text"
                      required
                      className="form-control form-control-sm"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="cth: Booth Pameran A / Sesi Q&A"
                    />
                  </div>
                  <div className="col-sm-3">
                    <label className="form-label small fw-semibold">Mata Bonus</label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      required
                      className="form-control form-control-sm"
                      value={points}
                      onChange={(e) => setPoints(e.target.value)}
                    />
                  </div>
                  <div className="col-sm-3">
                    <button type="submit" disabled={creating} className="btn btn-primary btn-sm w-100">
                      {creating ? (
                        <span className="spinner-border spinner-border-sm"></span>
                      ) : (
                        <>
                          <Icon name="plus-lg" className="me-1" />Jana QR
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>

            {/* Special QRs List */}
            <h6 className="fw-bold small mb-2">Senarai QR Khas ({eventQRs.length})</h6>
            {eventQRs.length === 0 ? (
              <p className="small text-body-secondary mb-0">Belum ada QR khas dicipta untuk acara ini.</p>
            ) : (
              <div className="row g-3">
                {eventQRs.map((qr) => {
                  const qrUrl = buildSpecialQrUrl(qr.qr_id);
                  const isActive = qr.status === 'ACTIVE';
                  return (
                    <div key={qr.qr_id} className="col-md-6">
                      <div className={`card h-100 ${isActive ? 'border-success' : 'border-secondary'}`}>
                        <div className="card-body d-flex gap-3 align-items-center">
                          <QrPreview url={qrUrl} label={`special-${qr.qr_id}`} />
                          <div className="min-w-0 flex-grow-1">
                            <div className="d-flex justify-content-between align-items-start gap-1">
                              <div className="fw-bold small text-truncate" title={qr.title}>
                                {qr.title}
                              </div>
                              <span className={`badge ${isActive ? 'text-bg-success' : 'text-bg-secondary'}`}>
                                +{qr.points} pts
                              </span>
                            </div>
                            <div className="font-monospace text-body-secondary small mb-2">
                              {qr.qr_id}
                            </div>
                            <div className="d-flex gap-1">
                              <button
                                type="button"
                                onClick={() => handleCopy(qrUrl)}
                                className="btn btn-outline-secondary btn-sm py-0 px-2"
                              >
                                <Icon name={copiedUrl === qrUrl ? 'check-lg' : 'clipboard'} className={copiedUrl === qrUrl ? 'text-success me-1' : 'me-1'} />
                                Salin
                              </button>
                              <button
                                type="button"
                                disabled={togglingId === qr.qr_id}
                                onClick={() => handleToggle(qr)}
                                className={`btn btn-sm py-0 px-2 ${
                                  isActive ? 'btn-outline-warning' : 'btn-outline-success'
                                }`}
                              >
                                {isActive ? 'Nyahaktif' : 'Aktifkan'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
