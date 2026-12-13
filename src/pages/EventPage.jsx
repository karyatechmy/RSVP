import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Users,
  XCircle,
} from 'lucide-react';
import { getEvent, submitRsvp } from '../lib/api';
import GoogleSignInButton from '../components/GoogleSignInButton';
import RsvpConfirmation from '../components/RsvpConfirmation';

const RSVP_OPTIONS = [
  { value: 'GOING', label: 'Going', icon: CheckCircle2, activeClass: 'border-emerald-500 bg-emerald-50 text-emerald-700' },
  { value: 'MAYBE', label: 'Maybe', icon: HelpCircle, activeClass: 'border-amber-500 bg-amber-50 text-amber-700' },
  { value: 'NOT_GOING', label: 'Not Going', icon: XCircle, activeClass: 'border-slate-500 bg-slate-100 text-slate-800' },
];

export default function EventPage() {
  const { eventId } = useParams();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [event, setEvent] = useState(null);
  const [counts, setCounts] = useState({ going: 0, maybe: 0, notGoing: 0, total: 0 });

  // Auth state for attendee
  const [authTab, setAuthTab] = useState('GOOGLE'); // 'GOOGLE' | 'EMAIL'
  const [idToken, setIdToken] = useState('');
  const [googleUser, setGoogleUser] = useState(null);
  const [attendeeName, setAttendeeName] = useState('');
  const [attendeeEmail, setAttendeeEmail] = useState('');
  const [attendeePhone, setAttendeePhone] = useState('');

  // RSVP form state
  const [rsvpStatus, setRsvpStatus] = useState('GOING');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  const fetchEvent = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await getEvent(eventId);
      setEvent(res.event);
      setCounts(res.counts || { going: 0, maybe: 0, notGoing: 0, total: 0 });
      if (res.event?.auth_mode === 'EMAIL_ONLY') {
        setAuthTab('EMAIL');
      } else {
        setAuthTab('GOOGLE');
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load event');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchEvent();
  }, [fetchEvent]);

  const handleGoogleSuccess = useCallback((credential, profile) => {
    setIdToken(credential);
    setGoogleUser(profile);
    if (profile?.name) setAttendeeName(profile.name);
    if (profile?.email) setAttendeeEmail(profile.email);
    setSubmitError('');
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');

    const useGoogle =
      event.auth_mode === 'SSO_ONLY' ||
      (event.auth_mode === 'BOTH' && authTab === 'GOOGLE');

    if (useGoogle && !idToken) {
      setSubmitError('Please sign in with Google before submitting your RSVP.');
      return;
    }

    const cleanPhone = attendeePhone.replace(/[\s\-\(\)\+]/g, '').trim();
    if (!/^01\d{8,9}$/.test(cleanPhone) && !/^0\d{8,11}$/.test(cleanPhone)) {
      setSubmitError('Sila masukkan nombor telefon yang sah (format: 01212345678).');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        eventId: event.event_id,
        rsvpStatus,
        attendeePhone: cleanPhone,
        notes,
      };

      if (useGoogle) {
        payload.idToken = idToken;
        payload.attendeeName = attendeeName;
      } else {
        payload.attendeeName = attendeeName.trim();
        payload.attendeeEmail = attendeeEmail.trim();
      }

      const res = await submitRsvp(payload);
      if (res.counts) {
        setCounts(res.counts);
      }
      setConfirmation({
        rsvp: res.rsvp,
        updated: res.updated,
        waAutoSent: res.waAutoSent,
      });
    } catch (err) {
      setSubmitError(err.message || 'Failed to submit RSVP');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 flex flex-col items-center justify-center text-slate-500 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-sm font-medium">Loading event details...</p>
      </div>
    );
  }

  if (loadError || !event) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-4 shadow-sm">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h2 className="font-display text-xl font-bold text-slate-900">Event Unavailable</h2>
          <p className="text-sm text-slate-600">{loadError || 'Event not found.'}</p>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const isClosed = event.status !== 'ACTIVE';
  const isFull = event.max_capacity > 0 && counts.going >= event.max_capacity;

  return (
    <div className="bg-tech-grid py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Event Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {event.image_url ? (
            <div className="aspect-video w-full bg-slate-100 overflow-hidden">
              <img
                src={event.image_url}
                alt={event.event_name}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="h-2 bg-gradient-to-r from-blue-600 via-cyan-500 to-emerald-500" />
          )}

          <div className="p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-mono bg-slate-100 text-slate-600">
                #{event.event_id}
              </span>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${
                  isClosed
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {isClosed ? 'RSVPs Closed' : 'Open for RSVP'}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
              {event.event_name}
            </h1>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-600">
              {event.event_date && (
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{event.event_date}</span>
                </div>
              )}
              {event.event_time && (
                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{event.event_time}</span>
                </div>
              )}
              {event.location && (
                <div className="flex items-center gap-2.5 sm:col-span-2">
                  <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{event.location}</span>
                </div>
              )}
            </div>

            {event.description && (
              <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed pt-2 border-t border-slate-100">
                {event.description}
              </p>
            )}

            {/* Live Headcount Bar */}
            <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-slate-100 text-xs sm:text-sm">
              <div className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <Users className="w-4 h-4 text-emerald-600" />
                <span>{counts.going} Going</span>
                {event.max_capacity > 0 && (
                  <span className="text-slate-400">/ {event.max_capacity} max</span>
                )}
              </div>
              <span className="text-slate-300">•</span>
              <span className="text-slate-600">{counts.maybe} Maybe</span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-500">{counts.notGoing} Not Going</span>
            </div>
          </div>
        </div>

        {/* Confirmation Screen or RSVP Form */}
        {confirmation ? (
          <RsvpConfirmation
            event={event}
            rsvp={confirmation.rsvp}
            updated={confirmation.updated}
            waAutoSent={confirmation.waAutoSent}
            onEdit={() => setConfirmation(null)}
          />
        ) : isClosed ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2 shadow-sm">
            <Lock className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              This event is no longer accepting RSVPs
            </h2>
            <p className="text-sm text-slate-500">
              Contact the event organizer if you need to make changes.
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-slate-900">Submit Your RSVP</h2>
              {isFull && (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                  Capacity Reached ({event.max_capacity})
                </span>
              )}
            </div>

            {submitError && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Auth Mode Switcher if BOTH */}
            {event.auth_mode === 'BOTH' && (
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setAuthTab('GOOGLE')}
                  className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    authTab === 'GOOGLE'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Continue with Google
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab('EMAIL')}
                  className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    authTab === 'EMAIL'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  RSVP with Email
                </button>
              </div>
            )}

            {/* Google SSO Section */}
            {(event.auth_mode === 'SSO_ONLY' ||
              (event.auth_mode === 'BOTH' && authTab === 'GOOGLE')) && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                {googleUser ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {googleUser.picture && (
                        <img
                          src={googleUser.picture}
                          alt={googleUser.name}
                          className="w-10 h-10 rounded-full border border-slate-200"
                        />
                      )}
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{googleUser.name}</p>
                        <p className="text-xs text-slate-500">{googleUser.email}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIdToken('');
                        setGoogleUser(null);
                      }}
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      Switch account
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-600">
                      Sign in with Google to verify your identity:
                    </p>
                    <GoogleSignInButton onSuccess={handleGoogleSuccess} />
                  </div>
                )}
              </div>
            )}

            {/* Email Guest Form */}
            {(event.auth_mode === 'EMAIL_ONLY' ||
              (event.auth_mode === 'BOTH' && authTab === 'EMAIL')) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={attendeeName}
                    onChange={(e) => setAttendeeName(e.target.value)}
                    placeholder="e.g. Aina Syafiqah"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="email"
                      required
                      value={attendeeEmail}
                      onChange={(e) => setAttendeeEmail(e.target.value)}
                      placeholder="aina@example.com"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Phone Number (WhatsApp) */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                No. Telefon (WhatsApp) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="tel"
                  required
                  value={attendeePhone}
                  onChange={(e) => setAttendeePhone(e.target.value)}
                  placeholder="01212345678"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm font-mono"
                />
              </div>
              <p className="text-xs text-slate-500 mt-1">Format: 01212345678</p>
            </div>

            {/* Attendance Status */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">
                Will you attend?
              </label>
              <div className="grid grid-cols-3 gap-3">
                {RSVP_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const selected = rsvpStatus === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRsvpStatus(opt.value)}
                      className={`flex flex-col sm:flex-row items-center justify-center gap-2 py-3 px-3 rounded-xl border-2 text-xs sm:text-sm font-semibold transition-all ${
                        selected
                          ? opt.activeClass
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notes / Dietary */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Dietary Requirements or Notes <span className="text-xs text-slate-400">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Vegetarian, wheelchair access, or questions for the host..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm shadow-sm transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Confirm RSVP
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
