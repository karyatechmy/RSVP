import { Link } from 'react-router-dom';
import { buildGoogleCalendarUrl, formatEventSchedule } from '../lib/calendar';
import Icon from './Icon';

const STATUS_BADGES = {
  GOING: {
    label: 'Hadir (Going)',
    icon: 'bi-check-circle-fill',
    badgeClass: 'text-bg-success',
  },
  MAYBE: {
    label: 'Mungkin (Maybe)',
    icon: 'bi-question-circle-fill',
    badgeClass: 'text-bg-warning',
  },
  NOT_GOING: {
    label: 'Tidak Hadir',
    icon: 'bi-x-circle-fill',
    badgeClass: 'text-bg-secondary',
  },
};

export default function RsvpConfirmation({ event, rsvp, updated, waAutoSent, onEdit }) {
  const badge = STATUS_BADGES[rsvp.rsvp_status] || STATUS_BADGES.GOING;
  const calendarUrl = buildGoogleCalendarUrl(event);

  return (
    <div className="card shadow-sm">
      <div className="card-body p-4 p-md-5 text-center">
        <div className="mb-3">
          <Icon name="check-circle-fill" className="text-success" style={{ fontSize: '3rem' }} />
        </div>

        <span className={`badge ${badge.badgeClass} mb-2 px-3 py-2`}>
          <Icon name={badge.icon.replace(/^bi-/, '')} className="me-1" />
          Status RSVP: {badge.label}
        </span>

        <h2 className="h4 fw-bold mt-2">
          {updated ? 'RSVP anda telah dikemas kini!' : 'Pendaftaran RSVP anda berjaya!'}
        </h2>

        <p className="text-body-secondary small mb-3">
          Rekod untuk <strong className="text-body">{rsvp.attendee_name}</strong> ({rsvp.attendee_email}
          {rsvp.attendee_phone ? ` • ${rsvp.attendee_phone}` : ''})
        </p>

        {waAutoSent && (
          <div className="alert alert-success d-inline-flex align-items-center gap-2 py-1 px-3 small mb-3">
            <Icon name="whatsapp" />
            <span>Pengesahan WhatsApp telah dihantar ke {rsvp.attendee_phone}</span>
          </div>
        )}

        <div className="bg-body-tertiary border rounded p-3 text-start mb-4">
          <h6 className="fw-bold mb-2">{event.event_name}</h6>
          {(event.event_date || event.event_time) && (
            <div className="small text-body-secondary mb-1">
              <Icon name="clock" className="me-2" />
              {formatEventSchedule(event) || event.event_time}
            </div>
          )}
          {event.location && (
            <div className="small text-body-secondary mb-1">
              <Icon name="geo-alt" className="me-2" />
              {event.location}
            </div>
          )}
          {rsvp.notes && (
            <div className="small text-body-secondary border-top pt-2 mt-2">
              Nota: {rsvp.notes}
            </div>
          )}
        </div>

        <div className="d-flex flex-wrap justify-content-center gap-2">
          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
          >
            <Icon name="calendar-plus" className="me-2" />
            Tambah ke Google Calendar
          </a>
          <button type="button" onClick={onEdit} className="btn btn-outline-secondary">
            <Icon name="pencil-square" className="me-2" />
            Ubah RSVP
          </button>
          <Link to="/" className="btn btn-outline-dark">
            <Icon name="grid" className="me-2" />
            Lihat Acara Lain
          </Link>
        </div>
      </div>
    </div>
  );
}
