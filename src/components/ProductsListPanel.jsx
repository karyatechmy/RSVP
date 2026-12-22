import { useState } from 'react';
import { adminToggleProduct } from '../lib/api';
import Icon from './Icon';

export default function ProductsListPanel({
  idToken,
  events = [],
  products = [],
  onProductsUpdated,
}) {
  const [busyId, setBusyId] = useState('');
  const [feedback, setFeedback] = useState('');

  const eventMap = Object.fromEntries(events.map((e) => [e.event_id, e.event_name]));

  async function handleToggle(prod) {
    const nextStatus = prod.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setBusyId(prod.product_id);
    setFeedback('');
    try {
      const res = await adminToggleProduct(idToken, prod.product_id, nextStatus);
      onProductsUpdated(res.products || []);
    } catch (err) {
      setFeedback(err.message || 'Gagal mengemas kini status produk.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="card shadow-sm">
      <div className="card-header d-flex justify-content-between align-items-center">
        <h3 className="card-title fw-bold mb-0">
          <Icon name="stars" className="me-2 text-warning" />
          Senarai Produk (Jadual Products) ({products.length})
        </h3>
      </div>
      <div className="card-body p-0">
        {feedback && <div className="alert alert-danger m-3 py-2 small">{feedback}</div>}
        {products.length === 0 ? (
          <div className="text-center py-5 text-body-secondary small">
            Tiada rekod dalam jadual Products.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th>Produk</th>
                  <th>Acara (event_id)</th>
                  <th className="text-center">Total Rate</th>
                  <th className="text-center">Purata / Undian</th>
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
                        {prod.description && (
                          <div className="text-body-secondary">{prod.description}</div>
                        )}
                      </td>
                      <td>
                        <span className="badge text-bg-light border text-dark">
                          {prod.event_id ? eventMap[prod.event_id] || prod.event_id : 'Semua Acara'}
                        </span>
                      </td>
                      <td className="text-center fw-bold text-primary">
                        {prod.total_rate || 0}★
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
                          {isActive ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </td>
                      <td className="text-end">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggle(prod)}
                          className={`btn btn-sm ${
                            isActive ? 'btn-outline-secondary' : 'btn-outline-success'
                          }`}
                        >
                          {isActive ? 'Nyahaktif' : 'Aktifkan'}
                        </button>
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
  );
}
