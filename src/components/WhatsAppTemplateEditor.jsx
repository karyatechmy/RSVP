import { useMemo, useRef, useState } from 'react';
import Icon from './Icon';

export const DEFAULT_AUTOREPLY_TEMPLATE =
  'Hai {name}! Terima kasih atas RSVP anda.\n\nAcara: *{event}*\nStatus: {status}\nTarikh: {date} • {time}\nLokasi: {location}';

export const DEFAULT_BLAST_TEMPLATE =
  'Tahniah {name}! Penyertaan anda telah *TERPILIH* untuk *{event}*.\nTarikh: {date} • {time}\nLokasi: {location}\n\nJumpa anda di sana!';

const VARIABLES = [
  { token: '{name}', label: 'Nama' },
  { token: '{event}', label: 'Acara' },
  { token: '{date}', label: 'Tarikh' },
  { token: '{time}', label: 'Masa' },
  { token: '{location}', label: 'Lokasi' },
  { token: '{status}', label: 'Status' },
  { token: '{link}', label: 'Pautan' },
];

const PRESETS = {
  autoreply: [
    {
      label: 'Pengesahan Standard',
      text: DEFAULT_AUTOREPLY_TEMPLATE,
    },
    {
      label: 'Pengesahan + Pautan',
      text: 'Hai {name}! RSVP anda untuk *{event}* telah direkodkan ({status}).\n\nTarikh: {date} • {time}\nLokasi: {location}\nPautan penting: {link}\n\nJumpa anda nanti!',
    },
  ],
  blast: [
    {
      label: 'Peserta Terpilih',
      text: DEFAULT_BLAST_TEMPLATE,
    },
    {
      label: 'Hebahan + Pautan',
      text: 'Hai {name}, maklumat terkini untuk *{event}*!\nTarikh: {date} • {time}\nLokasi: {location}\n\nSertai di sini: {link}',
    },
    {
      label: 'Peringatan Acara',
      text: 'Peringatan mesra untuk {name}: *{event}* akan berlangsung pada {date} ({time}) di {location}.\n\nPautan: {link}',
    },
  ],
};

function formatPreviewLine(line, keyPrefix) {
  const tokenRegex = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|https?:\/\/[^\s]+)/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push(<strong key={key}>{token.slice(1, -1)}</strong>);
    } else if (token.startsWith('_') && token.endsWith('_') && token.length > 2) {
      parts.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('~') && token.endsWith('~') && token.length > 2) {
      parts.push(<del key={key}>{token.slice(1, -1)}</del>);
    } else {
      parts.push(
        <span key={key} className="text-primary text-decoration-underline">
          {token}
        </span>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts.length > 0 ? parts : '\u00A0';
}

export function renderTemplatePreview(template, eventData = {}, sampleName = 'Ahmad', sampleStatus = 'GOING') {
  const startDate = eventData.event_date || '2026-12-30';
  const endDate = eventData.event_end_date || '';
  const dateDisplay = endDate && endDate !== startDate ? `${startDate} - ${endDate}` : startDate;

  const startTime = eventData.event_time || '09:00';
  const endTime = eventData.event_end_time || '';
  const timeDisplay = endTime ? `${startTime} - ${endTime}` : startTime;

  return String(template || '')
    .replace(/\{name\}/gi, sampleName)
    .replace(/\{event\}/gi, eventData.event_name || 'Nama Acara Anda')
    .replace(/\{date\}/gi, dateDisplay)
    .replace(/\{time\}/gi, timeDisplay)
    .replace(/\{location\}/gi, eventData.location || 'Lokasi Acara')
    .replace(/\{status\}/gi, sampleStatus)
    .replace(/\{link\}/gi, eventData.extra_link || '');
}

export default function WhatsAppTemplateEditor({
  label,
  description = '',
  value = '',
  onChange,
  mode = 'blast',
  eventData = {},
  sampleName = 'Ahmad',
  sampleStatus = 'GOING',
  rows = 4,
  allowClearToDefault = false,
  compact = false,
}) {
  const textareaRef = useRef(null);
  const [showPreview, setShowPreview] = useState(true);
  const [showPresets, setShowPresets] = useState(false);

  const defaultText = mode === 'autoreply' ? DEFAULT_AUTOREPLY_TEMPLATE : DEFAULT_BLAST_TEMPLATE;
  const presets = PRESETS[mode] || PRESETS.blast;
  const effectiveText = value && value.trim() ? value : defaultText;
  const isUsingSystemDefault = allowClearToDefault && !value.trim();

  const missingExtraLink = useMemo(() => {
    return /\{link\}/i.test(effectiveText) && !(eventData?.extra_link || '').trim();
  }, [effectiveText, eventData?.extra_link]);

  const previewText = useMemo(
    () => renderTemplatePreview(effectiveText, eventData, sampleName, sampleStatus),
    [effectiveText, eventData, sampleName, sampleStatus]
  );

  function insertAtCursor(snippet) {
    const el = textareaRef.current;
    if (!el) {
      onChange((value || '') + snippet);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + snippet + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function wrapSelection(marker, placeholder) {
    const el = textareaRef.current;
    if (!el) {
      onChange((value || '') + `${marker}${placeholder}${marker}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end);
    const inner = selected || placeholder;
    const wrapped = `${marker}${inner}${marker}`;
    const next = value.slice(0, start) + wrapped + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      if (selected) {
        el.setSelectionRange(start + wrapped.length, start + wrapped.length);
      } else {
        el.setSelectionRange(start + marker.length, start + marker.length + placeholder.length);
      }
    });
  }

  return (
    <div className={`border rounded bg-body ${compact ? 'p-2' : 'p-3'}`}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
        <div>
          <span className="small fw-semibold d-block">
            <Icon name="whatsapp" className="text-success me-1" />
            {label}
          </span>
          {description && <span className="form-text d-block mt-0">{description}</span>}
        </div>
        <div className="d-flex flex-wrap align-items-center gap-1">
          <div className="position-relative">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm dropdown-toggle py-0 px-2"
              aria-expanded={showPresets}
              onClick={() => setShowPresets((prev) => !prev)}
            >
              Preset
            </button>
            {showPresets && (
              <ul
                className="dropdown-menu dropdown-menu-end show"
                style={{ position: 'absolute', right: 0, top: '100%', zIndex: 20 }}
              >
                {presets.map((p) => (
                  <li key={p.label}>
                    <button
                      type="button"
                      className="dropdown-item small"
                      onClick={() => {
                        onChange(p.text);
                        setShowPresets(false);
                      }}
                    >
                      {p.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {allowClearToDefault ? (
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm py-0 px-2"
              onClick={() => onChange(isUsingSystemDefault ? defaultText : '')}
              title={isUsingSystemDefault ? 'Sunting daripada templat lalai' : 'Guna templat lalai sistem'}
            >
              {isUsingSystemDefault ? 'Sunting Lalai' : 'Reset Lalai'}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm py-0 px-2"
              onClick={() => onChange(defaultText)}
            >
              Reset Lalai
            </button>
          )}
          <button
            type="button"
            className={`btn btn-sm py-0 px-2 ${showPreview ? 'btn-success' : 'btn-outline-success'}`}
            onClick={() => setShowPreview((prev) => !prev)}
          >
            <Icon name="eye" className="me-1" />
            Pratonton
          </button>
        </div>
      </div>

      <div className="d-flex flex-wrap align-items-center gap-1 mb-2">
        <div className="btn-group btn-group-sm me-1" role="group" aria-label="Format WhatsApp">
          <button
            type="button"
            className="btn btn-outline-secondary py-0 px-2 fw-bold"
            title="Tebal (*teks*)"
            onClick={() => wrapSelection('*', 'teks')}
          >
            B
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary py-0 px-2 fst-italic"
            title="Condong (_teks_)"
            onClick={() => wrapSelection('_', 'teks')}
          >
            I
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary py-0 px-2 text-decoration-line-through"
            title="Potong (~teks~)"
            onClick={() => wrapSelection('~', 'teks')}
          >
            S
          </button>
        </div>
        {VARIABLES.map((v) => (
          <button
            key={v.token}
            type="button"
            className="btn btn-light border btn-sm py-0 px-2 font-monospace"
            style={{ fontSize: '0.75rem' }}
            title={`Sisip ${v.label} (${v.token})`}
            onClick={() => insertAtCursor(v.token)}
          >
            + {v.token}
          </button>
        ))}
      </div>

      <div className={showPreview ? 'row g-2' : ''}>
        <div className={showPreview ? 'col-lg-7' : ''}>
          <textarea
            ref={textareaRef}
            rows={rows}
            className="form-control form-control-sm font-monospace"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              allowClearToDefault
                ? `Biarkan kosong untuk guna mesej lalai sistem:\n${defaultText}`
                : 'Tulis mesej WhatsApp anda di sini...'
            }
          />
          {isUsingSystemDefault && (
            <div className="form-text">
              Menggunakan templat lalai sistem. Taip di atas atau klik <strong>Preset</strong> untuk
              menyesuaikan mesej acara ini.
            </div>
          )}
          {missingExtraLink && (
            <div className="form-text text-warning-emphasis">
              <Icon name="exclamation-triangle" className="me-1" />
              Pemboleh ubah <code>{'{link}'}</code> digunakan tetapi medan{' '}
              <strong>Pautan Tambahan</strong> acara masih kosong.
            </div>
          )}
        </div>

        {showPreview && (
          <div className="col-lg-5">
            <div
              className="rounded p-2 h-100 border"
              style={{ backgroundColor: '#efeae2', minHeight: 100 }}
            >
              <div className="small text-body-secondary mb-1" style={{ fontSize: '0.7rem' }}>
                Pratonton WhatsApp {isUsingSystemDefault ? '(Lalai Sistem)' : ''}
              </div>
              <div
                className="rounded-3 p-2 shadow-sm small"
                style={{
                  backgroundColor: '#d9fdd3',
                  color: '#111b21',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  fontSize: '0.82rem',
                  lineHeight: 1.4,
                }}
              >
                {previewText.split('\n').map((line, i) => (
                  <div key={i}>{formatPreviewLine(line, `line-${i}`)}</div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
