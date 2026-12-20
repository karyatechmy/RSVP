import { useState } from 'react';
import { slugifyEventId } from '../lib/calendar';
import Icon from './Icon';
import WhatsAppTemplateEditor from './WhatsAppTemplateEditor';

export default function CreateEventModal({
  speakers = [],
  initialEvent = null,
  onClose,
  onCreate,
}) {
  const isEdit = Boolean(initialEvent);

  const [eventName, setEventName] = useState(initialEvent?.event_name || '');
  const [eventId, setEventId] = useState(initialEvent?.event_id || '');
  const [slugEdited, setSlugEdited] = useState(isEdit);
  const [isMultiDay, setIsMultiDay] = useState(
    Boolean(initialEvent?.event_end_date && initialEvent.event_end_date !== initialEvent.event_date)
  );
  const [eventDate, setEventDate] = useState(initialEvent?.event_date || '');
  const [eventEndDate, setEventEndDate] = useState(initialEvent?.event_end_date || '');
  const [eventTime, setEventTime] = useState(initialEvent?.event_time || '');
  const [eventEndTime, setEventEndTime] = useState(initialEvent?.event_end_time || '');
  const [location, setLocation] = useState(initialEvent?.location || '');
  const [mapsUrl, setMapsUrl] = useState(initialEvent?.maps_url || '');
  const [extraLink, setExtraLink] = useState(initialEvent?.extra_link || '');
  const [imageUrl, setImageUrl] = useState(initialEvent?.image_url || '');
  const [description, setDescription] = useState(initialEvent?.description || '');
  const [selectedSpeakers, setSelectedSpeakers] = useState(() => {
    if (Array.isArray(initialEvent?.speaker_ids)) return initialEvent.speaker_ids;
    if (Array.isArray(initialEvent?.speakers)) {
      return initialEvent.speakers.map((s) => s.speaker_id);
    }
    return [];
  });
  const [authMode, setAuthMode] = useState(initialEvent?.auth_mode || 'BOTH');
  const [maxCapacity, setMaxCapacity] = useState(
    initialEvent?.max_capacity !== undefined ? String(initialEvent.max_capacity) : '0'
  );
  const [status, setStatus] = useState(initialEvent?.status || 'ACTIVE');
  const [autoReplyWa, setAutoReplyWa] = useState(Boolean(initialEvent?.auto_reply_wa));
  const [waAutoreplyTemplate, setWaAutoreplyTemplate] = useState(
    initialEvent?.wa_autoreply_template || ''
  );
  const [waBlastTemplate, setWaBlastTemplate] = useState(
    initialEvent?.wa_blast_template || ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function toggleSpeaker(speakerId) {
    setSelectedSpeakers((prev) =>
      prev.includes(speakerId) ? prev.filter((id) => id !== speakerId) : [...prev, speakerId]
    );
  }

  function handleNameChange(val) {
    setEventName(val);
    if (!isEdit && !slugEdited) {
      setEventId(slugifyEventId(val));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (isMultiDay && eventDate && eventEndDate && eventEndDate < eventDate) {
      setError('Tarikh tamat tidak boleh lebih awal daripada tarikh mula.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        event_name: eventName.trim(),
        event_date: eventDate,
        event_end_date: isMultiDay ? eventEndDate : '',
        event_time: eventTime,
        event_end_time: eventEndTime,
        location: location.trim(),
        maps_url: mapsUrl.trim(),
        extra_link: extraLink.trim(),
        image_url: imageUrl.trim(),
        description: description.trim(),
        speakers: selectedSpeakers,
        auth_mode: authMode,
        max_capacity: Number(maxCapacity) || 0,
        status,
        auto_reply_wa: autoReplyWa,
        wa_autoreply_template: waAutoreplyTemplate.trim(),
        wa_blast_template: waBlastTemplate.trim(),
      };
      if (!isEdit) {
        payload.event_id = eventId.trim() || slugifyEventId(eventName);
      }
      await onCreate(payload);
      onClose();
    } catch (err) {
      setError(err.message || (isEdit ? 'Gagal mengemas kini acara.' : 'Gagal mencipta acara.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal d-block modal-backdrop-react" tabIndex="-1" role="dialog" aria-modal="true">
      <div className="modal-dialog modal-lg modal-dialog-scrollable my-4">
        <form onSubmit={handleSubmit} className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title fw-bold">
              <i
                className={`bi ${
                  isEdit ? 'bi-pencil-square' : 'bi-calendar-plus'
                } me-2 text-primary`}
              ></i>
              {isEdit ? 'Kemaskini Acara' : 'Cipta Acara Baharu'}
            </h5>
            <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose}></button>
          </div>

          <div className="modal-body">
            {error && <div className="alert alert-danger small">{error}</div>}

            <div className="mb-3">
              <label className="form-label small fw-semibold">
                Nama Acara <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                required
                className="form-control"
                value={eventName}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="cth: Tech Summit 2026"
              />
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold">
                Event Slug / ID <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                required
                disabled={isEdit}
                className="form-control font-monospace"
                value={eventId}
                onChange={(e) => {
                  setSlugEdited(true);
                  setEventId(slugifyEventId(e.target.value));
                }}
                placeholder="tech-summit-2026"
              />
              <div className="form-text">
                Pautan awam: <code>#/event/{eventId || 'slug-anda'}</code>
              </div>
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold d-block">Tempoh Acara</label>
              <div className="btn-group btn-group-sm" role="group">
                <button
                  type="button"
                  onClick={() => setIsMultiDay(false)}
                  className={`btn ${!isMultiDay ? 'btn-primary' : 'btn-outline-secondary'}`}
                >
                  <Icon name="calendar-event" className="me-1" />
                  1 Hari
                </button>
                <button
                  type="button"
                  onClick={() => setIsMultiDay(true)}
                  className={`btn ${isMultiDay ? 'btn-primary' : 'btn-outline-secondary'}`}
                >
                  <Icon name="calendar-range" className="me-1" />
                  Lebih Sehari
                </button>
              </div>
            </div>

            {!isMultiDay ? (
              <div className="row g-3 mb-3">
                <div className="col-sm-4">
                  <label className="form-label small fw-semibold">Tarikh</label>
                  <input
                    type="date"
                    className="form-control"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                  />
                </div>
                <div className="col-sm-4">
                  <label className="form-label small fw-semibold">Masa Mula</label>
                  <input
                    type="time"
                    className="form-control"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                  />
                </div>
                <div className="col-sm-4">
                  <label className="form-label small fw-semibold">Masa Tamat</label>
                  <input
                    type="time"
                    className="form-control"
                    value={eventEndTime}
                    onChange={(e) => setEventEndTime(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="row g-3 mb-3">
                <div className="col-sm-6">
                  <label className="form-label small fw-semibold">Tarikh Mula</label>
                  <input
                    type="date"
                    className="form-control"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-semibold">Masa Mula</label>
                  <input
                    type="time"
                    className="form-control"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-semibold">Tarikh Tamat</label>
                  <input
                    type="date"
                    className="form-control"
                    min={eventDate || undefined}
                    value={eventEndDate}
                    onChange={(e) => setEventEndDate(e.target.value)}
                  />
                </div>
                <div className="col-sm-6">
                  <label className="form-label small fw-semibold">Masa Tamat</label>
                  <input
                    type="time"
                    className="form-control"
                    value={eventEndTime}
                    onChange={(e) => setEventEndTime(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="mb-3">
              <label className="form-label small fw-semibold">Lokasi / Pautan</label>
              <input
                type="text"
                className="form-control"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="cth: Kompleks Yayasan Pahang, Kuantan, Pahang"
              />
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold">
                Pautan Google Maps <span className="text-body-secondary fw-normal">(pilihan)</span>
              </label>
              <div className="input-group">
                <span className="input-group-text">
                  <Icon name="geo-alt-fill" className="text-danger" />
                </span>
                <input
                  type="url"
                  className="form-control"
                  value={mapsUrl}
                  onChange={(e) => setMapsUrl(e.target.value)}
                  placeholder="https://maps.google.com/?q=Kompleks+Yayasan+Pahang,Kuantan,Pahang"
                />
              </div>
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold">
                Pautan Tambahan Acara{' '}
                <span className="text-body-secondary fw-normal">
                  (pilihan — Group WhatsApp / Zoom / Meet, digunakan sebagai <code>{'{link}'}</code>)
                </span>
              </label>
              <div className="input-group">
                <span className="input-group-text">
                  <Icon name="link-45deg" className="text-primary" />
                </span>
                <input
                  type="url"
                  className="form-control"
                  value={extraLink}
                  onChange={(e) => setExtraLink(e.target.value)}
                  placeholder="https://chat.whatsapp.com/... atau https://meet.google.com/..."
                />
              </div>
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold">
                Kehadiran / Speaker <span className="text-body-secondary fw-normal">(pilihan)</span>
              </label>
              {speakers.length === 0 ? (
                <div className="form-text">
                  Tiada Speaker didaftarkan lagi. SUPER_ADMIN boleh menambah Speaker di menu{' '}
                  <strong>Speaker / Tetamu</strong>.
                </div>
              ) : (
                <div
                  className="border rounded p-2 bg-body-tertiary"
                  style={{ maxHeight: 160, overflowY: 'auto' }}
                >
                  {speakers.map((sp) => {
                    const checked = selectedSpeakers.includes(sp.speaker_id);
                    return (
                      <label
                        key={sp.speaker_id}
                        className="d-flex align-items-center gap-2 p-1 rounded cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          className="form-check-input mt-0"
                          checked={checked}
                          onChange={() => toggleSpeaker(sp.speaker_id)}
                        />
                        {sp.image_url ? (
                          <img
                            src={sp.image_url}
                            alt={sp.name}
                            className="rounded-circle object-fit-cover border"
                            style={{ width: 28, height: 28 }}
                          />
                        ) : (
                          <span
                            className="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center fw-bold"
                            style={{ width: 28, height: 28, fontSize: 11 }}
                          >
                            {sp.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className="small">
                          <strong>{sp.name}</strong>
                          {sp.title ? <span className="text-body-secondary"> — {sp.title}</span> : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold">
                URL Gambar Banner <span className="text-body-secondary fw-normal">(nisbah 16:9)</span>
              </label>
              <input
                type="url"
                className="form-control"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://example.com/poster-16x9.jpg"
              />
              {imageUrl.trim() && (
                <div className="mt-2 border rounded overflow-hidden bg-body-tertiary">
                  <img
                    src={imageUrl.trim()}
                    alt="Pratonton Banner 16:9"
                    className="event-banner-16x9"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
              )}
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold">Penerangan</label>
              <textarea
                rows={3}
                className="form-control"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Agenda acara, kod pakaian, atau arahan khas..."
              />
            </div>

            <div className="row g-3 mb-3">
              <div className="col-sm-4">
                <label className="form-label small fw-semibold">Mod Pengesahan</label>
                <select
                  className="form-select"
                  value={authMode}
                  onChange={(e) => setAuthMode(e.target.value)}
                >
                  <option value="BOTH">BOTH (SSO + Emel)</option>
                  <option value="SSO_ONLY">SSO_ONLY</option>
                  <option value="EMAIL_ONLY">EMAIL_ONLY</option>
                </select>
              </div>
              <div className="col-sm-4">
                <label className="form-label small fw-semibold">
                  Kapasiti Maks <span className="text-body-secondary fw-normal">(0=tiada had)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  className="form-control"
                  value={maxCapacity}
                  onChange={(e) => setMaxCapacity(e.target.value)}
                />
              </div>
              <div className="col-sm-4">
                <label className="form-label small fw-semibold">Status</label>
                <select
                  className="form-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="DRAFT">DRAFT (Draf - Tidak Diterbitkan)</option>
                  <option value="ACTIVE">ACTIVE (Diterbitkan)</option>
                  <option value="CLOSED">CLOSED (Ditutup)</option>
                </select>
              </div>
            </div>

            <div className="form-check p-3 bg-success-subtle border border-success-subtle rounded mb-3">
              <input
                id="autoReplyWaCheck"
                type="checkbox"
                className="form-check-input ms-0 me-2"
                checked={autoReplyWa}
                onChange={(e) => setAutoReplyWa(e.target.checked)}
              />
              <label className="form-check-label small" htmlFor="autoReplyWaCheck">
                <strong className="d-block text-success-emphasis">
                  <Icon name="whatsapp" className="me-1" />
                  Auto-Reply WhatsApp (Wasapla.org)
                </strong>
                <span className="text-body-secondary">
                  Hantar pengesahan WhatsApp secara automatik ke nombor peserta sejurus RSVP berjaya.
                </span>
              </label>
            </div>

            {autoReplyWa && (
              <div className="mb-3">
                <WhatsAppTemplateEditor
                  label="Templat Auto-Reply RSVP"
                  description="Dihantar secara automatik sebaik sahaja peserta menghantar RSVP."
                  mode="autoreply"
                  value={waAutoreplyTemplate}
                  onChange={setWaAutoreplyTemplate}
                  allowClearToDefault
                  eventData={{
                    event_name: eventName,
                    event_date: eventDate,
                    event_end_date: isMultiDay ? eventEndDate : '',
                    event_time: eventTime,
                    event_end_time: eventEndTime,
                    location,
                    extra_link: extraLink,
                  }}
                />
              </div>
            )}

            <div className="mb-2">
              <WhatsAppTemplateEditor
                label="Templat WhatsApp Blast / Terpilih"
                description="Digunakan apabila menghantar hebahan WhatsApp kepada peserta dari senarai peserta."
                mode="blast"
                value={waBlastTemplate}
                onChange={setWaBlastTemplate}
                allowClearToDefault
                eventData={{
                  event_name: eventName,
                  event_date: eventDate,
                  event_end_date: isMultiDay ? eventEndDate : '',
                  event_time: eventTime,
                  event_end_time: eventEndTime,
                  location,
                  extra_link: extraLink,
                }}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className="btn btn-primary">
              {submitting && (
                <span className="spinner-border spinner-border-sm me-2" role="status"></span>
              )}
              {isEdit ? 'Simpan Perubahan' : 'Cipta Acara'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
