import { useState } from 'react';
import { CheckCircle2, Download, Loader2, MessageCircle, Send, X } from 'lucide-react';
import { exportRsvpsToCsv } from '../lib/calendar';
import { adminSendWasapla } from '../lib/api';

const DEFAULT_SELECTED_TEMPLATE =
  'Tahniah {name}! Penyertaan anda telah *TERPILIH* untuk *{event}*.\nTarikh: {date} • {time}\nLokasi: {location}\n\nJumpa anda di sana!';

export default function AttendeeListModal({
  idToken,
  event,
  rsvps,
  loading,
  wasaplaConfigured,
  onRsvpsUpdated,
  onClose,
}) {
  const [filter, setFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState([]);
  const [messageTemplate, setMessageTemplate] = useState(DEFAULT_SELECTED_TEMPLATE);
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState('');

  const filtered =
    filter === 'ALL' ? rsvps : rsvps.filter((r) => r.rsvp_status === filter);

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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              Attendees — {event.event_name}
            </h3>
            <p className="text-xs text-slate-500 font-mono">{event.event_id}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || rsvps.length === 0}
              onClick={() => exportRsvpsToCsv(event.event_id, filtered)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2">
          {['ALL', 'GOING', 'MAYBE', 'NOT_GOING'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                filter === tab
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.replace('_', ' ')}
            </button>
          ))}
          <span className="ml-auto text-xs text-slate-500">
            Showing {filtered.length} of {rsvps.length} responses
          </span>
        </div>

        {/* WhatsApp Selected Action Panel */}
        {selectedIds.length > 0 && (
          <div className="px-6 py-4 bg-emerald-50 border-b border-emerald-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                <span>{selectedIds.length} peserta dipilih sebagai Terpilih</span>
              </div>
              <button
                type="button"
                disabled={sending}
                onClick={() => handleSendWhatsApp(selectedIds)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
              >
                {sending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Hantar WhatsApp Terpilih ({selectedIds.length})
              </button>
            </div>
            <div>
              <textarea
                rows={2}
                value={messageTemplate}
                onChange={(e) => setMessageTemplate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-xs text-slate-700 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
              <p className="text-[11px] text-emerald-700 mt-1">
                Pemboleh ubah: <code>{'{name}'}</code>, <code>{'{event}'}</code>,{' '}
                <code>{'{date}'}</code>, <code>{'{time}'}</code>, <code>{'{location}'}</code>
              </p>
            </div>
          </div>
        )}

        {sendFeedback && (
          <div className="px-6 py-2.5 bg-blue-50 border-b border-blue-200 text-xs font-medium text-blue-800 flex items-center justify-between">
            <span>{sendFeedback}</span>
            <button
              type="button"
              onClick={() => setSendFeedback('')}
              className="text-blue-600 hover:underline"
            >
              Tutup
            </button>
          </div>
        )}

        {!wasaplaConfigured && !loading && (
          <div className="px-6 py-2 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-800">
            Nota: Untuk menghantar WhatsApp melalui Wasapla.org, tetapkan{' '}
            <code>WASAPLA_MATCHING_URL</code>, <code>WASAPLA_API_KEY</code>, dan{' '}
            <code>WASAPLA_DOMAIN</code> dalam Script Properties Google Apps Script.
          </div>
        )}

        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-slate-500 gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Loading attendees...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-sm text-slate-500">
              No RSVPs found for this filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-3">
                      <input
                        type="checkbox"
                        checked={allChecked}
                        onChange={toggleAll}
                        aria-label="Select all"
                        className="rounded border-slate-300"
                      />
                    </th>
                    <th className="py-2.5 pr-4 font-semibold">Name</th>
                    <th className="py-2.5 pr-4 font-semibold">Phone</th>
                    <th className="py-2.5 pr-4 font-semibold">Email</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 pr-4 font-semibold">Notes</th>
                    <th className="py-2.5 font-semibold">WhatsApp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((r) => {
                    const checked = selectedIds.includes(r.rsvp_id);
                    return (
                      <tr key={r.rsvp_id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOne(r.rsvp_id)}
                            aria-label={`Select ${r.attendee_name}`}
                            className="rounded border-slate-300"
                          />
                        </td>
                        <td className="py-3 pr-4 font-medium text-slate-900">{r.attendee_name}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-700">
                          {r.attendee_phone || '—'}
                        </td>
                        <td className="py-3 pr-4 text-slate-600 text-xs">{r.attendee_email}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              r.rsvp_status === 'GOING'
                                ? 'bg-emerald-50 text-emerald-700'
                                : r.rsvp_status === 'MAYBE'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {r.rsvp_status}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-slate-500 max-w-[180px] truncate text-xs" title={r.notes}>
                          {r.notes || '—'}
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            {r.wa_sent_at ? (
                              <span
                                title={`Sent at ${r.wa_sent_at}`}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Sent
                              </span>
                            ) : null}
                            <button
                              type="button"
                              disabled={sending || !r.attendee_phone}
                              onClick={() => handleSendWhatsApp([r.rsvp_id])}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 disabled:opacity-40 text-emerald-700 text-[11px] font-semibold"
                            >
                              <Send className="w-3 h-3" />
                              {r.wa_sent_at ? 'Resend' : 'Hantar WA'}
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
  );
}
