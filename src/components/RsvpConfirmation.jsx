import { CalendarPlus, CheckCircle2, Clock, HelpCircle, MapPin, MessageCircle, RefreshCw, XCircle } from 'lucide-react';
import { buildGoogleCalendarUrl } from '../lib/calendar';

const STATUS_BADGES = {
  GOING: {
    label: 'Going',
    icon: CheckCircle2,
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  MAYBE: {
    label: 'Maybe',
    icon: HelpCircle,
    classes: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  NOT_GOING: {
    label: 'Not Going',
    icon: XCircle,
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export default function RsvpConfirmation({ event, rsvp, updated, waAutoSent, onEdit }) {
  const badge = STATUS_BADGES[rsvp.rsvp_status] || STATUS_BADGES.GOING;
  const BadgeIcon = badge.icon;
  const calendarUrl = buildGoogleCalendarUrl(event);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center space-y-6">
      <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
        <CheckCircle2 className="w-8 h-8 text-emerald-600" />
      </div>

      <div className="space-y-2">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${badge.classes}`}
        >
          <BadgeIcon className="w-3.5 h-3.5" />
          RSVP Status: {badge.label}
        </span>
        <h2 className="font-display text-2xl font-bold text-slate-900">
          {updated ? 'Your RSVP has been updated!' : 'You are on the list!'}
        </h2>
        <p className="text-sm text-slate-600">
          Confirmation recorded for <span className="font-semibold text-slate-800">{rsvp.attendee_name}</span> ({rsvp.attendee_email}
          {rsvp.attendee_phone ? ` • ${rsvp.attendee_phone}` : ''})
        </p>
        {waAutoSent && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            <MessageCircle className="w-3.5 h-3.5" />
            Pengesahan WhatsApp telah dihantar ke {rsvp.attendee_phone}
          </p>
        )}
      </div>

      <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 text-left space-y-2 text-sm">
        <p className="font-display font-semibold text-slate-900 text-base">{event.event_name}</p>
        {(event.event_date || event.event_time) && (
          <div className="flex items-center gap-2 text-slate-600">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              {event.event_date} {event.event_time ? `• ${event.event_time}` : ''}
            </span>
          </div>
        )}
        {event.location && (
          <div className="flex items-center gap-2 text-slate-600">
            <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
            <span>{event.location}</span>
          </div>
        )}
        {rsvp.notes && (
          <p className="text-xs text-slate-500 pt-1 border-t border-slate-200">
            Notes: {rsvp.notes}
          </p>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <a
          href={calendarUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors"
        >
          <CalendarPlus className="w-4 h-4" />
          Add to Google Calendar
        </a>
        <button
          type="button"
          onClick={onEdit}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Change RSVP
        </button>
      </div>
    </div>
  );
}
