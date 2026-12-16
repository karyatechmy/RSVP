const SITE_URL = 'https://karyatechmy.github.io/RSVP/';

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

function setCanonical(url) {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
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

export const HOME_FAQS = [
  {
    q: 'Macam mana cara peserta sahkan kehadiran guna sistem RSVP ini?',
    a: 'Peserta cuma perlu buka pautan acara, pilih status Hadir, Mungkin, atau Tidak Hadir, dan sahkan menggunakan akaun Google atau emel dalam masa kurang 30 saat.',
  },
  {
    q: 'Boleh ke penganjur hantar pengesahan WhatsApp automatik selepas peserta daftar?',
    a: 'Ya, penganjur hanya perlu aktifkan tetapan Auto-Reply WhatsApp pada acara tersebut untuk menghantar mesej pengesahan terus ke nombor telefon peserta.',
  },
  {
    q: 'Macam mana penganjur nak rekod kehadiran peserta di pintu masuk majlis?',
    a: 'Penganjur boleh muat turun QR Check-In daripada papan pemuka Admin; peserta hanya imbas QR tersebut di lokasi untuk merekodkan kehadiran dan mengumpul mata ganjaran.',
  },
  {
    q: 'Boleh ke seorang peserta mendaftar lebih daripada satu acara?',
    a: 'Boleh, sistem menyokong pendaftaran pelbagai acara menggunakan akaun Google atau emel yang sama tanpa bertindih dengan rekod acara lain.',
  },
  {
    q: 'Bagaimana cara penceramah menghantar tajuk, slaid, dan poster pembentangan mereka?',
    a: 'Admin hanya perlu jana pautan jemputan dinamik dan kongsikan kepada penceramah untuk mereka isi profil serta pautan Google Slides, video, dan poster terus ke sistem.',
  },
];

export function applyHomeSeo(events = []) {
  const title = 'RSVP Portal Malaysia — Pengurusan Acara & Kehadiran';
  const desc =
    'Portal pendaftaran acara (RSVP) dalam talian di Malaysia. Semak jadual, penceramah, lokasi Google Maps dan daftar kehadiran.';

  document.title = title;
  setCanonical(SITE_URL);
  setMetaTag('name', 'description', desc);
  setMetaTag('property', 'og:url', SITE_URL);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', desc);
  setMetaTag('property', 'og:type', 'website');
  setMetaTag('property', 'og:image', `${SITE_URL}og-image.png`);
  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', desc);
  setMetaTag('name', 'twitter:image', `${SITE_URL}og-image.png`);

  const graph = [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}#organization`,
      name: 'RSVP Portal Malaysia',
      url: SITE_URL,
      logo: `${SITE_URL}apple-touch-icon.png`,
      description:
        'Platform pengurusan pendaftaran pelbagai acara (Multi-Event RSVP), jemputan penceramah, kod QR kehadiran, dan notifikasi WhatsApp automatik di Malaysia.',
      areaServed: 'Malaysia',
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}#website`,
      url: SITE_URL,
      name: 'RSVP Portal Malaysia',
      inLanguage: 'ms-MY',
      publisher: { '@id': `${SITE_URL}#organization` },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Utama',
          item: SITE_URL,
        },
      ],
    },
    {
      '@type': 'FAQPage',
      mainEntity: HOME_FAQS.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    },
  ];

  if (events.length > 0) {
    graph.push({
      '@type': 'ItemList',
      name: 'Senarai Acara RSVP Aktif',
      numberOfItems: events.length,
      itemListElement: events.slice(0, 20).map((ev, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${SITE_URL}#/event/${encodeURIComponent(ev.event_id)}`,
        name: ev.event_name,
      })),
    });
  }

  setJsonLd('dynamic-jsonld', {
    '@context': 'https://schema.org',
    '@graph': graph,
  });
}

export function applyEventSeo(event) {
  if (!event) return;
  const eventUrl = `${SITE_URL}#/event/${encodeURIComponent(event.event_id)}`;
  const title = `${event.event_name} — RSVP Portal Malaysia`;
  const rawDesc =
    event.description ||
    `Sertai ${event.event_name}${event.event_date ? ` pada ${event.event_date}` : ''}${
      event.location ? ` di ${event.location}` : ''
    }. Daftar RSVP anda sekarang.`;
  const desc = rawDesc.slice(0, 152);
  const ogImage = event.image_url || `${SITE_URL}og-image.png`;

  document.title = title;
  setCanonical(eventUrl);
  setMetaTag('name', 'description', desc);
  setMetaTag('property', 'og:url', eventUrl);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', desc);
  setMetaTag('property', 'og:type', 'event');
  setMetaTag('property', 'og:image', ogImage);
  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', desc);
  setMetaTag('name', 'twitter:image', ogImage);

  const startDate = event.event_date
    ? `${event.event_date}${event.event_time ? `T${event.event_time}:00` : ''}`
    : undefined;
  const endDate =
    event.event_end_date || event.event_date
      ? `${event.event_end_date || event.event_date}${
          event.event_end_time ? `T${event.event_end_time}:00` : ''
        }`
      : undefined;

  const eventSchema = {
    '@type': 'Event',
    '@id': `${eventUrl}#event`,
    name: event.event_name,
    description: event.description || desc,
    inLanguage: 'ms-MY',
    eventStatus:
      event.status === 'ACTIVE'
        ? 'https://schema.org/EventScheduled'
        : 'https://schema.org/EventCancelled',
    url: eventUrl,
    organizer: { '@id': `${SITE_URL}#organization` },
  };

  if (startDate) eventSchema.startDate = startDate;
  if (endDate) eventSchema.endDate = endDate;
  eventSchema.image = [ogImage];
  if (event.location || event.maps_url) {
    eventSchema.location = {
      '@type': 'Place',
      name: event.location || event.event_name,
      ...(event.maps_url ? { hasMap: event.maps_url } : {}),
    };
  }
  if (event.speakers && event.speakers.length > 0) {
    eventSchema.performer = event.speakers.map((sp) => ({
      '@type': 'Person',
      name: sp.name,
      ...(sp.title ? { jobTitle: sp.title } : {}),
      ...(sp.image_url ? { image: sp.image_url } : {}),
    }));
  }

  setJsonLd('dynamic-jsonld', {
    '@context': 'https://schema.org',
    '@graph': [
      eventSchema,
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Utama', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: event.event_name, item: eventUrl },
        ],
      },
    ],
  });
}
