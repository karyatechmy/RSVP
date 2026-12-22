import { useState } from 'react';
import { adminAddProduct, adminRemoveProduct, adminToggleProduct } from '../lib/api';
import Icon from './Icon';

export default function ProductsPanel({
  idToken,
  events = [],
  products = [],
  onProductsUpdated,
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [url, setUrl] = useState('');
  const [eventId, setEventId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  async function handleAddProduct(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminAddProduct(idToken, {
        name: name.trim(),
        description: description.trim(),
        image_url: imageUrl.trim(),
        url: url.trim(),
        event_id: eventId,
      });
      onProductsUpdated(res.products || []);
      setName('');
      setDescription('');
      setImageUrl('');
      setUrl('');
      setEventId('');
      setFeedback({ type: 'success', message: 'Produk berjaya ditambah untuk undian peserta hadir.' });
    } catch (err) {
      setFeedback({ type: 'danger', message: err.message || 'Gagal menambah produk.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(prod) {
    const nextStatus = prod.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setBusyId(prod.product_id);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminToggleProduct(idToken, prod.product_id, nextStatus);
      onProductsUpdated(res.products || []);
    } catch (err) {
      setFeedback({ type: 'danger', message: err.message || 'Gagal mengemas kini status produk.' });
    } finally {
      setBusyId('');
    }
  }

  async function handleRemove(prod) {
    if (!window.confirm(`Padam produk "${prod.name}"?`)) return;
    setBusyId(prod.product_id);
    setFeedback({ type: '', message: '' });
    try {
      const res = await adminRemoveProduct(idToken, prod.product_id);
      onProductsUpdated(res.products || []);
      setFeedback({ type: 'warning', message: `Produk "${prod.name}" telah dipadam.` });
    } catch (err) {
      setFeedback({ type: 'danger', message: err.message || 'Gagal memadam produk.' });
    } finally {
      setBusyId('');
    }
  }

  const eventMap = Object.fromEntries(events.map((e) => [e.event_id, e.event_name]));

  return (
    <div className="row g-3">
      <div className="col-lg-5">
        <div className="card card-outline card-primary shadow-sm">
          <div className="card-header">
            <h3 className="card-title fw-bold mb-0">
              <Icon name="plus-circle" className="me-2 text-primary" />
              Tambah Produk Undian
            </h3>
          </div>
          <form onSubmit={handleAddProduct}>
            <div className="card-body">
              {feedback.message && (
                <div className={`alert alert-${feedback.type} py-2 small`}>{feedback.message}</div>
              )}
              <div className="mb-3">
                <label className="form-label small fw-semibold">
                  Nama Produk <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  className="form-control form-control-sm"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="cth: Weeding Planner"
                />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Keterangan Ringkas</label>
                <textarea
                  rows={2}
                  className="form-control form-control-sm"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Penerangan ringkas produk..."
                />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Pautan Produk (pilihan)</label>
                <input
                  type="url"
                  className="form-control form-control-sm"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">URL Gambar (pilihan)</label>
                <input
                  type="url"
                  className="form-control form-control-sm"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div className="mb-0">
                <label className="form-label small fw-semibold">Skop Acara</label>
                <select
                  className="form-select form-select-sm"
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                >
                  <option value="">Semua Acara (Global)</option>
                  {events.map((ev) => (
                    <option key={ev.event_id} value={ev.event_id}>
                      {ev.event_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="card-footer bg-white">
              <button type="submit" disabled={submitting} className="btn btn-primary btn-sm w-100">
                {submitting && (
                  <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                )}
                Tambah Produk
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="col-lg-7">
        <div className="card shadow-sm">
          <div className="card-header d-flex justify-content-between align-items-center">
            <h3 className="card-title fw-bold mb-0">
              <Icon name="stars" className="me-2 text-warning" />
              Senarai Produk &amp; Undian Peserta ({products.length})
            </h3>
          </div>
          <div className="card-body p-0">
            {products.length === 0 ? (
              <div className="text-center py-5 text-body-secondary small">
                Tiada produk didaftarkan lagi.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0 small">
                  <thead className="table-light">
                    <tr>
                      <th>Produk</th>
                      <th>Acara</th>
                      <th className="text-center">Undian</th>
                      <th>Status</th>
                      <th className="text-end">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((prod) => {
                      const isBusy = busyId === prod.product_id;
                      const isActive = prod.status === 'ACTIVE';
                      return (
                        <tr key={prod.product_id}>
                          <td>
                            <div className="fw-bold">{prod.name}</div>
                            {prod.speaker_name && (
                              <div className="text-primary" style={{ fontSize: '0.75rem' }}>
                                Dari Speaker: {prod.speaker_name}
                              </div>
                            )}
                            {prod.description && (
                              <div className="text-body-secondary">{prod.description}</div>
                            )}
                          </td>
                          <td>
                            <span className="badge text-bg-light border text-dark">
                              {prod.event_id ? eventMap[prod.event_id] || prod.event_id : 'Semua Acara'}
                            </span>
                          </td>
                          <td className="text-center">
                            <span className="badge text-bg-light border text-dark">
                              <Icon name="star-fill" className="text-warning me-1" />
                              {prod.vote_count > 0
                                ? `${prod.avg_rating || 0} (${prod.vote_count})`
                                : '0'}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                isActive ? 'text-bg-success' : 'text-bg-secondary'
                              }`}
                            >
                              {isActive ? 'AKTIF' : 'TIDAK AKTIF'}
                            </span>
                          </td>
                          <td className="text-end">
                            {prod.source === 'SPEAKER' ? (
                              <span className="badge text-bg-light border text-body-secondary">
                                Auto (Speaker)
                              </span>
                            ) : (
                              <div className="btn-group btn-group-sm">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggle(prod)}
                                  className={`btn ${
                                    isActive ? 'btn-outline-secondary' : 'btn-outline-success'
                                  }`}
                                >
                                  {isActive ? 'Nyahaktif' : 'Aktifkan'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRemove(prod)}
                                  className="btn btn-outline-danger"
                                  title="Padam produk"
                                >
                                  <Icon name="trash" />
                                </button>
                              </div>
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
  );
}
