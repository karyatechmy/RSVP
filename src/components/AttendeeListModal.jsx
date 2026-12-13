import { useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import { exportRsvpsToCsv } from '../lib/calendar';

export default function AttendeeListModal({ event, rsvps, loading, onClose }) {
  const [filter, setFilter] = useState('ALL');

  const filtered =
    filter === 'ALL' ? rsvps : rsvps.filter((r) => r.rsvp_status === filter);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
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
                    <th className="py-2.5 pr-4 font-semibold">Name</th>
                    <th className="py-2.5 pr-4 font-semibold">Email</th>
                    <th className="py-2.5 pr-4 font-semibold">Auth</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((r) => (
                    <tr key={r.rsvp_id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-medium text-slate-900">{r.attendee_name}</td>
                      <td className="py-3 pr-4 text-slate-600">{r.attendee_email}</td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                          {r.auth_method === 'GOOGLE_SSO' ? 'Google SSO' : 'Email'}
                        </span>
                      </td>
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
                      <td className="py-3 text-slate-500 max-w-xs truncate" title={r.notes}>
                        {r.notes || '—'}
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
  );
}
