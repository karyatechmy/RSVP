import { useState } from 'react';

const AVATAR_COLORS = [
  '#0d6efd',
  '#198754',
  '#6610f2',
  '#d63384',
  '#fd7e14',
  '#0dcaf0',
  '#20c997',
  '#6c757d',
];

function getInitialColor(initial) {
  const code = String(initial || 'A').charCodeAt(0);
  return AVATAR_COLORS[code % AVATAR_COLORS.length];
}

export function AttendeeAvatar({ attendee, size = 34, style = {} }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (attendee?.initial || attendee?.name || '?').charAt(0).toUpperCase();
  const showImage = Boolean(attendee?.picture) && !imgFailed;

  if (showImage) {
    return (
      <img
        src={attendee.picture}
        alt={attendee.name || 'Peserta'}
        title={`${attendee.name || 'Peserta'} (Google)`}
        onError={() => setImgFailed(true)}
        className="rounded-circle border border-2 border-white shadow-sm object-fit-cover bg-white"
        style={{ width: size, height: size, flexShrink: 0, ...style }}
      />
    );
  }

  return (
    <span
      title={`${attendee?.name || 'Peserta'} (${attendee?.auth_method === 'GOOGLE_SSO' ? 'Google' : 'Emel'})`}
      className="rounded-circle border border-2 border-white shadow-sm d-inline-flex align-items-center justify-content-center text-white fw-bold"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.42)),
        backgroundColor: getInitialColor(initial),
        flexShrink: 0,
        userSelect: 'none',
        ...style,
      }}
    >
      {initial}
    </span>
  );
}

export default function AttendeeAvatarStack({ attendees = [], maxVisible = 12 }) {
  if (!attendees || attendees.length === 0) {
    return null;
  }

  const visible = attendees.slice(0, maxVisible);
  const remaining = attendees.length - visible.length;

  return (
    <div className="d-flex align-items-center flex-wrap gap-2">
      <div className="d-inline-flex align-items-center">
        {visible.map((att, idx) => (
          <AttendeeAvatar
            key={`${att.name}-${att.updated_at}-${idx}`}
            attendee={att}
            size={34}
            style={{
              position: 'relative',
              marginLeft: idx === 0 ? 0 : '-10px',
              zIndex: visible.length - idx,
            }}
          />
        ))}
        {remaining > 0 && (
          <span
            className="rounded-circle border border-2 border-white bg-light text-dark fw-semibold d-inline-flex align-items-center justify-content-center shadow-sm"
            style={{
              width: 34,
              height: 34,
              fontSize: 11,
              position: 'relative',
              marginLeft: '-10px',
              zIndex: 0,
            }}
          >
            +{remaining}
          </span>
        )}
      </div>
      <span className="small text-body-secondary">
        {attendees.length} disahkan hadir (terkini di hadapan)
      </span>
    </div>
  );
}
