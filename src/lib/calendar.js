/**
 * Decode a Google JWT credential payload for client-side display only.
 * Authoritative verification always happens on the backend via Google tokeninfo.
 */
export function decodeJwtPayload(token) {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

export function slugifyEventId(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function buildPublicEventUrl(eventId) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/event/${encodeURIComponent(eventId)}`;
}

/**
 * Generates an "Add to Google Calendar" URL from event metadata.
 */
export function buildGoogleCalendarUrl(event) {
  const title = encodeURIComponent(event.event_name || 'Event');
  const location = encodeURIComponent(event.location || '');
  const details = encodeURIComponent(event.description || '');

  let datesParam = '';
  if (event.event_date) {
    const dateClean = event.event_date.replace(/-/g, '');
    if (event.event_time && /^\d{2}:\d{2}/.test(event.event_time)) {
      const [hh, mm] = event.event_time.split(':').map((n) => parseInt(n, 10));
      const startHour = String(hh).padStart(2, '0');
      const startMin = String(mm).padStart(2, '0');
      const endHour = String((hh + 2) % 24).padStart(2, '0');
      datesParam = `&dates=${dateClean}T${startHour}${startMin}00/${dateClean}T${endHour}${startMin}00`;
    } else {
      datesParam = `&dates=${dateClean}/${dateClean}`;
    }
  }

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}${datesParam}&location=${location}&details=${details}`;
}

export function exportRsvpsToCsv(eventId, rsvps) {
  const headers = [
    'rsvp_id',
    'event_id',
    'attendee_name',
    'attendee_email',
    'attendee_phone',
    'auth_method',
    'rsvp_status',
    'notes',
    'updated_at',
    'wa_sent_at',
  ];
  const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.join(','),
    ...rsvps.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rsvps-${eventId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
