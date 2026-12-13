import { useState } from 'react';
import { X, Loader2, Image as ImageIcon, MessageSquare } from 'lucide-react';
import { slugifyEventId } from '../lib/calendar';

export default function CreateEventModal({ onClose, onCreate }) {
  const [eventName, setEventName] = useState('');
  const [eventId, setEventId] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [location, setLocation] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [authMode, setAuthMode] = useState('BOTH');
  const [maxCapacity, setMaxCapacity] = useState('0');
  const [status, setStatus] = useState('ACTIVE');
  const [autoReplyWa, setAutoReplyWa] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function handleNameChange(val) {
    setEventName(val);
    if (!slugEdited) {
      setEventId(slugifyEventId(val));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onCreate({
        event_name: eventName.trim(),
        event_id: eventId.trim() || slugifyEventId(eventName),
        event_date: eventDate,
        event_time: eventTime,
        location: location.trim(),
        image_url: imageUrl.trim(),
        description: description.trim(),
        auth_mode: authMode,
        max_capacity: Number(maxCapacity) || 0,
        status,
        auto_reply_wa: autoReplyWa,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to create event');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-xl overflow-hidden my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h3 className="font-display font-bold text-lg text-slate-900">Create New Event</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Event Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={eventName}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Tech Summit 2026"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Event Slug / ID <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={eventId}
              onChange={(e) => {
                setSlugEdited(true);
                setEventId(slugifyEventId(e.target.value));
              }}
              placeholder="tech-summit-2026"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm font-mono"
            />
            <p className="text-xs text-slate-500 mt-1">
              Public link will use <code className="text-slate-700">#/event/{eventId || 'your-slug'}</code>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Time</label>
              <input
                type="time"
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Location / Link</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Auditorium Yayasan Pahang or Google Meet URL"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Banner Image URL <span className="text-xs text-slate-400">(16:9 ratio, link only)</span>
            </label>
            <div className="relative">
              <ImageIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://example.com/poster-16x9.jpg"
                className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
            </div>
            {imageUrl.trim() && (
              <div className="mt-2 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-video">
                <img
                  src={imageUrl.trim()}
                  alt="16:9 Banner Preview"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Event agenda, dress code, or special instructions..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Auth Mode</label>
              <select
                value={authMode}
                onChange={(e) => setAuthMode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              >
                <option value="BOTH">BOTH (SSO + Email)</option>
                <option value="SSO_ONLY">SSO_ONLY</option>
                <option value="EMAIL_ONLY">EMAIL_ONLY</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Max Capacity <span className="text-xs text-slate-400">(0=unlim.)</span>
              </label>
              <input
                type="number"
                min="0"
                value={maxCapacity}
                onChange={(e) => setMaxCapacity(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
            <input
              type="checkbox"
              checked={autoReplyWa}
              onChange={(e) => setAutoReplyWa(e.target.checked)}
              className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
            />
            <div className="text-xs sm:text-sm">
              <span className="font-semibold text-emerald-900 inline-flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                Auto-Reply WhatsApp (Wasapla.org)
              </span>
              <p className="text-xs text-emerald-700 mt-0.5">
                Hantar pengesahan WhatsApp secara automatik ke nombor peserta sejurus RSVP berjaya.
              </p>
            </div>
          </label>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Create Event
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
