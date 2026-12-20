import { useState } from 'react';
import { exportRsvpsToCsv } from '../lib/calendar';
import { adminSendWasapla, adminUpdateEvent } from '../lib/api';
import { AttendeeAvatar } from './AttendeeAvatarStack';
import Icon from './Icon';
import WhatsAppTemplateEditor, { DEFAULT_BLAST_TEMPLATE } from './WhatsAppTemplateEditor';

export default function AttendeeListModal({
  idToken,
  event,
  rsvps,
  loading,
  wasaplaConfigured,
  onRsvpsUpdated,
  onEventUpdated,
  onClose,
}) {
  const [filter, setFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState([]);
  const [messageTemplate, setMessageTemplate] = useState(
    () => (event?.wa_blast_template || '').trim() || DEFAULT_BLAST_TEMPLATE
  );
  const [showEditor, setShowEditor] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState('');

  const filtered = filter === 'ALL' ? rsvps : rsvps.filter((r) => r.rsvp_status === filter);
  const allFilteredIds = filtered.map((r) => r.rsvp_id);
  const allChecked =
    allFilteredIds.length > 0 && allFilteredIds.every((id) => selectedIds.includes(id));

  function toggleAll() {
    if (allChecked) {
      setSelectedIds((prev) => prev.filter((id) => !allFilteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...allFilteredIds])));
    }
  }

  function toggleOne(rsvpId) {
    setSelectedIds((prev) =>
      prev.includes(rsvpId) ? prev.filter((id) => id !== rsvpId) : [...prev, rsvpId]
    );
  }

  async function handleSendWhatsApp(targetIds) {
    if (!targetIds.length) return;
    setSending(true);
    setSendFeedback('');
    try {
      const res = await adminSendWasapla(idToken, event.event_id, targetIds, messageTemplate);
      const results = res.results || [];
      const successMap = {};
      let okCount = 0;
      let failCount = 0;
      let firstError = '';

      for (const item of results) {
        if (item.ok) {
          okCount += 1;
          successMap[item.rsvp_id] = item.wa_sent_at;
        } else {
          failCount += 1;
          if (!firstError && item.error) {
            firstError = item.error;
          }
        }
      }

      if (okCount > 0 && onRsvpsUpdated) {
        onRsvpsUpdated((prev) =>
          prev.map((row) =>
            successMap[row.rsvp_id] ? { ...row, wa_sent_at: successMap[row.rsvp_id] } : row
          )
        );
      }

      setSendFeedback(
        `Selesai: ${okCount} berjaya dihantar${
          failCount > 0 ? `, ${failCount} gagal${firstError ? ` (${firstError})` : ''}` : ''
        }.`
      );
      if (targetIds.length > 1 && failCount === 0) {
        setSelectedIds([]);
      }
    } catch (err) {
      setSendFeedback(`Ralat: ${err.message || 'Gagal menghantar WhatsApp'}`);
    } finally {
      setSending(false);
    }
  }

  async function handleSaveTemplateToEvent() {
    setSavingTemplate(true);
    setSendFeedback('');
    try {
      const cleaned = messageTemplate.trim();
      await adminUpdateEvent(idToken, event.event_id, { wa_blast_template: cleaned });
      if (onEventUpdated) {
        onEventUpdated(event.event_id, { wa_blast_template: cleaned });
      }
      setSendFeedback('Templat WhatsApp berjaya disimpan ke acara ini.');
    } catch (err) {
      setSendFeedback(`Ralat simpan templat: ${err.message || 'Gagal menyimpan templat'}`);
    } finally {
      setSavingTemplate(false);
    }
  }

  const isEditorVisible = showEditor || selectedIds.length > 0;

  return (
    <div className="modal d-block modal-backdrop-react" tabIndex="-1" role="dialog" aria-modal="true">
      <div className="modal-dialog modal-xl modal-dialog-scrollable my-4">
        <div className="modal-content">
          <div className="modal-header">
            <div>
              <h5 className="modal-title fw-bold mb-0">Peserta — {event.event_name}</h5>
              <small className="font-monospace text-body-secondary">#{event.event_id}</small>
            </div>
            <div className="d-flex align-items-center gap-2 ms-auto">
              <button
                type="button"
                disabled={loading || rsvps.length === 0}
                onClick={() => exportRsvpsToCsv(event.event_id, filtered)}
                className="btn btn-outline-secondary btn-sm"
              >
                <Icon name="download" className="me-1" />
                Eksport CSV
              </button>
              <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose}></button>
            </div>
          </div>

          <div className="bg-body-tertiary border-bottom px-3 py-2 d-flex flex-wrap align-items-center gap-2">
            {['ALL', 'GOING', 'MAYBE', 'NOT_GOING'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`btn btn-sm ${filter === tab ? 'btn-dark' : 'btn-outline-secondary'}`}
              >
                {tab.replace('_', ' ')}
              </button>
            ))}
            <div className="ms-auto d-flex align-items-center gap-2">
              <button
                type="button"
                onClick={() => setShowEditor((prev) => !prev)}
                className={`btn btn-sm ${isEditorVisible ? 'btn-success' : 'btn-outline-success'}`}
              >
                <Icon name="whatsapp" className="me-1" />
                Editor Mesej WA
              </button>
              <span className="small text-body-secondary">
                Memaparkan {filtered.length} daripada {rsvps.length} respons
              </span>
            </div>
          </div>

          {isEditorVisible && (
            <div className="bg-success-subtle border-bottom px-3 py-3">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <span className="small fw-semibold text-success-emphasis">
                  <Icon name="whatsapp" className="me-1" />
                  {selectedIds.length > 0
                    ? `${selectedIds.length} peserta dipilih untuk penghantaran pukal`
                    : 'Editor Mesej WhatsApp Acara (digunakan untuk penghantaran individu & pukal)'}
                </span>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <button
                    type="button"
                    disabled={savingTemplate}
                    onClick={handleSaveTemplateToEvent}
                    className="btn btn-outline-success bg-white btn-sm"
                  >
                    {savingTemplate && (
                      <span className="spinner-border spinner-border-sm me-1"></span>
                    )}
                    Simpan Templat ke Acara
                  </button>
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => handleSendWhatsApp(selectedIds)}
                      className="btn btn-success btn-sm"
                    >
                      {sending ? (
                        <span className="spinner-border spinner-border-sm me-1"></span>
                      ) : (
                        <Icon name="send" className="me-1" />
                      )}
                      Hantar WhatsApp ({selectedIds.length})
                    </button>
                  )}
                </div>
              </div>
              <WhatsAppTemplateEditor
                label="Templat Mesej WhatsApp"
                mode="blast"
                value={messageTemplate}
                onChange={setMessageTemplate}
                eventData={event}
                sampleName={filtered[0]?.attendee_name || rsvps[0]?.attendee_name || 'Ahmad'}
                sampleStatus={filtered[0]?.rsvp_status || rsvps[0]?.rsvp_status || 'GOING'}
                rows={3}
                compact
              />
            </div>
          )}

          {sendFeedback && (
            <div className="alert alert-info alert-dismissible m-3 mb-0 py-2 small" role="alert">
              {sendFeedback}
              <button
                type="button"
                className="btn-close btn-sm"
                onClick={() => setSendFeedback('')}
                aria-label="Tutup"
              ></button>
            </div>
          )}

          {!wasaplaConfigured && !loading && (
            <div className="alert alert-warning m-3 mb-0 py-2 small">
              Nota: Untuk menghantar WhatsApp melalui Wasapla.org, tetapkan{' '}
              <code>WASAPLA_MATCHING_URL</code>, <code>WASAPLA_API_KEY</code>, dan{' '}
              <code>WASAPLA_DOMAIN</code> dalam Script Properties Google Apps Script.
            </div>
          )}

          <div className="modal-body p-0">
            {loading ? (
              <div className="text-center py-5 text-body-secondary">
                <div className="spinner-border spinner-border-sm me-2"></div>
                Memuatkan senarai peserta...
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-5 small text-body-secondary">
                Tiada rekod RSVP untuk penapis ini.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover table-striped align-middle mb-0 small">
                  <thead className="table-light">
                    <tr>
                      <th className="ps-3">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={allChecked}
                          onChange={toggleAll}
                          aria-label="Pilih semua"
                        />
                      </th>
                      <th>Nama</th>
                      <th>Telefon</th>
                      <th>Emel</th>
                      <th>Status</th>
                      <th>Nota</th>
                      <th className="pe-3">WhatsApp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((r) => {
                      const checked = selectedIds.includes(r.rsvp_id);
                      const statusBadge =
                        r.rsvp_status === 'GOING'
                          ? 'text-bg-success'
                          : r.rsvp_status === 'MAYBE'
                          ? 'text-bg-warning'
                          : 'text-bg-secondary';
                      return (
                        <tr key={r.rsvp_id}>
                          <td className="ps-3">
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={checked}
                              onChange={() => toggleOne(r.rsvp_id)}
                              aria-label={`Pilih ${r.attendee_name}`}
                            />
                          </td>
                          <td className="fw-semibold">
                            <div className="d-flex align-items-center gap-2">
                              <AttendeeAvatar
                                attendee={{
                                  name: r.attendee_name,
                                  picture: r.auth_method === 'GOOGLE_SSO' ? r.attendee_picture : '',
                                  initial: (r.attendee_name || r.attendee_email || '?')
                                    .charAt(0)
                                    .toUpperCase(),
                                  auth_method: r.auth_method,
                                }}
                                size={28}
                              />
                              <span>{r.attendee_name}</span>
                            </div>
                          </td>
                          <td className="font-monospace">{r.attendee_phone || '—'}</td>
                          <td>{r.attendee_email}</td>
                          <td>
                            <span className={`badge ${statusBadge}`}>{r.rsvp_status}</span>
                          </td>
                          <td className="text-truncate" style={{ maxWidth: 180 }} title={r.notes}>
                            {r.notes || '—'}
                          </td>
                          <td className="pe-3">
                            <div className="d-flex align-items-center gap-2">
                              {r.wa_sent_at && (
                                <span
                                  className="badge text-bg-success"
                                  title={`Dihantar pada ${r.wa_sent_at}`}
                                >
                                  <Icon name="check2-all" className="me-1" />Sent
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={sending || !r.attendee_phone}
                                onClick={() => handleSendWhatsApp([r.rsvp_id])}
                                className="btn btn-outline-success btn-sm py-0 px-2"
                              >
                                <Icon name="send" className="me-1" />
                                {r.wa_sent_at ? 'Hantar Semula' : 'Hantar WA'}
                              </button>
                            </div>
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
