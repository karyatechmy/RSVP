function setMetaTag(attr, key, content) {
  if (!content) return;
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setJsonLd(id, data) {
  let script = document.getElementById(id);
  if (!data) {
    if (script) script.remove();
    return;
  }
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function applyHomeSeo(events = []) {
  const title = 'RSVP Portal — Senarai Acara & Pendaftaran Kehadiran';
  const desc =
    'Portal pendaftaran acara dan pengesahan kehadiran (RSVP) dalam talian. Semak jadual acara, penceramah, lokasi Google Maps, dan daftar kehadiran dengan mudah.';

  document.title = title;
  setMetaTag('name', 'description', desc);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', desc);
  setMetaTag('property', 'og:type', 'website');
  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', desc);

  if (events.length > 0) {
    setJsonLd('dynamic-jsonld', {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Senarai Acara RSVP Aktif',
      numberOfItems: events.length,
      itemListElement: events.slice(0, 20).map((ev, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${window.location.origin}${window.location.pathname}#/event/${encodeURIComponent(ev.event_id)}`,
        name: ev.event_name,
      })),
    });
  } else {
    setJsonLd('dynamic-jsonld', null);
  }
}

export function applyEventSeo(event) {
  if (!event) return;
  const title = `${event.event_name} — RSVP Portal`;
  const desc =
    (event.description || '').slice(0, 155) ||
    `Sertai ${event.event_name}${event.event_date ? ` pada ${event.event_date}` : ''}${
      event.location ? ` di ${event.location}` : ''
    }. Daftar RSVP anda sekarang.`;

  document.title = title;
  setMetaTag('name', 'description', desc);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', desc);
  setMetaTag('property', 'og:type', 'event');
  if (event.image_url) {
    setMetaTag('property', 'og:image', event.image_url);
    setMetaTag('name', 'twitter:image', event.image_url);
  }
  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', desc);

  const startDate = event.event_date
    ? `${event.event_date}${event.event_time ? `T${event.event_time}:00` : ''}`
    : undefined;
  const endDate = event.event_end_date || event.event_date
    ? `${event.event_end_date || event.event_date}${
        event.event_end_time ? `T${event.event_end_time}:00` : ''
      }`
    : undefined;

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.event_name,
    description: event.description || desc,
    eventStatus:
      event.status === 'ACTIVE'
        ? 'https://schema.org/EventScheduled'
        : 'https://schema.org/EventCancelled',
    url: `${window.location.origin}${window.location.pathname}#/event/${encodeURIComponent(event.event_id)}`,
  };

  if (startDate) schema.startDate = startDate;
  if (endDate) schema.endDate = endDate;
  if (event.image_url) schema.image = [event.image_url];
  if (event.location || event.maps_url) {
    schema.location = {
      '@type': 'Place',
      name: event.location || event.event_name,
      ...(event.maps_url ? { hasMap: event.maps_url } : {}),
    };
  }
  if (event.speakers && event.speakers.length > 0) {
    schema.performer = event.speakers.map((sp) => ({
      '@type': 'Person',
      name: sp.name,
      ...(sp.title ? { jobTitle: sp.title } : {}),
      ...(sp.image_url ? { image: sp.image_url } : {}),
    }));
  }

  setJsonLd('dynamic-jsonld', schema);
}
