import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sheet,
  Users,
} from 'lucide-react';
import {
  adminCreateEvent,
  adminGetRsvps,
  adminListEvents,
  adminUpdateEvent,
} from '../lib/api';
import { buildPublicEventUrl } from '../lib/calendar';
import GoogleSignInButton from '../components/GoogleSignInButton';
import CreateEventModal from '../components/CreateEventModal';
import AttendeeListModal from '../components/AttendeeListModal';

const SESSION_KEY = 'rsvp_admin_token';

export default function AdminPage() {
  const [idToken, setIdToken] = useState(() => sessionStorage.getItem(SESSION_KEY) || '');
  const [adminUser, setAdminUser] = useState(null);
  const [events, setEvents] = useState([]);
  const [spreadsheetUrl, setSpreadsheetUrl] = useState('');
  const [wasaplaConfigured, setWasaplaConfigured] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [updatingId, setUpdatingId] = useState('');

  const [selectedEventForRsvps, setSelectedEventForRsvps] = useState(null);
  const [rsvps, setRsvps] = useState([]);
  const [loadingRsvps, setLoadingRsvps] = useState(false);

  const loadDashboard = useCallback(async (token) => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await adminListEvents(token);
      setAdminUser(res.admin);
      setEvents(res.events || []);
      setSpreadsheetUrl(res.spreadsheetUrl || '');
      setWasaplaConfigured(Boolean(res.wasaplaConfigured));
    } catch (err) {
      setError(err.message || 'Authentication failed');
      setAdminUser(null);
      sessionStorage.removeItem(SESSION_KEY);
      setIdToken('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (idToken) {
      loadDashboard(idToken);
    }
  }, [idToken, loadDashboard]);

  const handleGoogleLogin = useCallback((credential) => {
    sessionStorage.setItem(SESSION_KEY, credential);
    setIdToken(credential);
  }, []);

  function handleLogout() {
    sessionStorage.removeItem(SESSION_KEY);
    setIdToken('');
    setAdminUser(null);
    setEvents([]);
    setError('');
  }

  async function handleCreateEvent(eventPayload) {
    const res = await adminCreateEvent(idToken, eventPayload);
    setEvents((prev) => [res.event, ...prev]);
  }

  async function handleUpdateEvent(eventId, updates) {
    setUpdatingId(eventId);
    try {
      await adminUpdateEvent(idToken, eventId, updates);
      setEvents((prev) =>
        prev.map((ev) => (ev.event_id === eventId ? { ...ev, ...updates } : ev))
      );
    } catch (err) {
      alert(err.message || 'Failed to update event');
    } finally {
      setUpdatingId('');
    }
  }

  async function handleViewAttendees(ev) {
    setSelectedEventForRsvps(ev);
    setRsvps([]);
    setLoadingRsvps(true);
    try {
      const res = await adminGetRsvps(idToken, ev.event_id);
      setRsvps(res.rsvps || []);
    } catch (err) {
      alert(err.message || 'Failed to fetch attendees');
    } finally {
      setLoadingRsvps(false);
    }
  }

  function handleCopyLink(eventId) {
    const url = buildPublicEventUrl(eventId);
    navigator.clipboard.writeText(url);
    setCopiedId(eventId);
    setTimeout(() => setCopiedId(''), 2000);
  }

  if (!idToken || (!adminUser && !loading)) {
    return (
      <div className="bg-tech-grid py-16 px-4">
        <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7 text-blue-600" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-slate-900">Admin Portal</h1>
            <p className="text-sm text-slate-600">
              Sign in with a Google account listed in your Google Sheet{' '}
              <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">Admins</code>{' '}
              whitelist.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 text-left p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-center pt-1">
            <GoogleSignInButton onSuccess={handleGoogleLogin} text="signin_with" />
          </div>
        </div>
      </div>
    );
  }

  const activeCount = events.filter((e) => e.status === 'ACTIVE').length;
  const totalGoing = events.reduce((acc, e) => acc + (e.counts?.going || 0), 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Event Dashboard
          </h1>
          {adminUser && (
            <p className="text-sm text-slate-500 mt-0.5">
              Signed in as <span className="font-medium text-slate-700">{adminUser.email}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {spreadsheetUrl && (
            <a
              href={spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700"
            >
              <Sheet className="w-4 h-4 text-emerald-600" />
              Google Sheet
            </a>
          )}
          <button
            type="button"
            onClick={() => loadDashboard(idToken)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Create Event
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-xs sm:text-sm font-medium"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Events</p>
          <p className="font-display text-3xl font-extrabold text-slate-900 mt-1">{events.length}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Active Events</p>
          <p className="font-display text-3xl font-extrabold text-emerald-600 mt-1">{activeCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Confirmed Going</p>
          <p className="font-display text-3xl font-extrabold text-blue-600 mt-1">{totalGoing}</p>
        </div>
      </div>

      {/* Events List */}
      {loading && events.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          <span className="text-sm font-medium">Loading events from Google Sheets...</span>
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <p className="font-display font-bold text-lg text-slate-900">No events created yet</p>
          <p className="text-sm text-slate-500">Create your first event to generate a shareable RSVP link.</p>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Create Event
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((ev) => (
            <div
              key={ev.event_id}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
            >
              <div className="space-y-2 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      ev.status === 'ACTIVE'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {ev.status}
                  </span>
                  <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                    {ev.event_id}
                  </span>
                  {ev.event_date && (
                    <span className="text-xs text-slate-500">
                      {ev.event_date} {ev.event_time ? `• ${ev.event_time}` : ''}
                    </span>
                  )}
                </div>

                <h3 className="font-display text-lg font-bold text-slate-900">{ev.event_name}</h3>

                {ev.location && <p className="text-xs text-slate-500">{ev.location}</p>}

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-medium">
                  <span className="text-emerald-700">
                    Going: {ev.counts?.going || 0}
                    {ev.max_capacity > 0 ? ` / ${ev.max_capacity}` : ''}
                  </span>
                  <span className="text-amber-700">Maybe: {ev.counts?.maybe || 0}</span>
                  <span className="text-slate-500">Not Going: {ev.counts?.notGoing || 0}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Auth Mode"
                  disabled={updatingId === ev.event_id}
                  value={ev.auth_mode}
                  onChange={(e) =>
                    handleUpdateEvent(ev.event_id, { auth_mode: e.target.value })
                  }
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700"
                >
                  <option value="BOTH">BOTH</option>
                  <option value="SSO_ONLY">SSO_ONLY</option>
                  <option value="EMAIL_ONLY">EMAIL_ONLY</option>
                </select>

                <button
                  type="button"
                  disabled={updatingId === ev.event_id}
                  onClick={() =>
                    handleUpdateEvent(ev.event_id, {
                      auto_reply_wa: !ev.auto_reply_wa,
                    })
                  }
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    ev.auto_reply_wa
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Auto WA: {ev.auto_reply_wa ? 'ON' : 'OFF'}
                </button>

                <button
                  type="button"
                  disabled={updatingId === ev.event_id}
                  onClick={() =>
                    handleUpdateEvent(ev.event_id, {
                      status: ev.status === 'ACTIVE' ? 'CLOSED' : 'ACTIVE',
                    })
                  }
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    ev.status === 'ACTIVE'
                      ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  {ev.status === 'ACTIVE' ? 'Close' : 'Reopen'}
                </button>

                <button
                  type="button"
                  onClick={() => handleViewAttendees(ev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <Users className="w-3.5 h-3.5" />
                  Attendees ({ev.counts?.total || 0})
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyLink(ev.event_id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  {copiedId === ev.event_id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Link
                    </>
                  )}
                </button>

                <Link
                  to={`/event/${ev.event_id}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  Open
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreateModal && (
        <CreateEventModal
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateEvent}
        />
      )}

      {selectedEventForRsvps && (
        <AttendeeListModal
          idToken={idToken}
          event={selectedEventForRsvps}
          rsvps={rsvps}
          loading={loadingRsvps}
          wasaplaConfigured={wasaplaConfigured}
          onRsvpsUpdated={setRsvps}
          onClose={() => setSelectedEventForRsvps(null)}
        />
      )}
    </div>
  );
}
