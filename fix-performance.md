# Pelan Pembaikan Prestasi Step-by-Step (`fix-performance.md`)

Dokumen ini menyusun langkah demi langkah untuk membaiki isu prestasi yang dikenal pasti dalam [performance.html](file:///home/maui/github/RSVP/performance.html) (Skor Mobile **49 → ≥90**, LCP Mobile **8.6 s → ≤2.5 s**, CLS Mobile **0.512 → ≤0.10**).

---

## Nota Senibina: Adakah `backend/Code.gs` Terlalu Besar?

- **Status semasa:** `backend/Code.gs` bersaiz **4,127 baris (~132 KB)**.
- **Adakah ia punca utama website perlahan?** **Bukan punca utama.** Ujian `curl` terus ke `?action=health` (yang tidak membaca Google Sheet) masih mengambil **1.27 s – 1.77 s** kerana platform Google Apps Script (GAS) wajib melalui `302 Redirect` (`script.google.com` → `script.googleusercontent.com`) serta *cold start* kontena V8. Apabila cache 180 s tamat, bacaan tab Google Sheets (`EVENTS`, `RSVPS`, `SPEAKERS`, `TOPIC_VOTES`) memanjangkan masa ke **3.99 s – 4.67 s**.
- **Bolehkah dibahagi *by function call*?** **Ya, sangat digalakkan untuk kebolehselenggaraan kod.** Semua fail `.gs` di dalam folder `backend/` (mengikut `.clasp.json`) berkongsi *global namespace* yang sama di GAS. Namun, memecahkan fail `.gs` **tidak mengurangkan latency rangkaian GAS**—untuk itu, kita perlukan strategi *snapshot/edge cache* di Fasa 2 dan optimasi frontend di Fasa 1.

---

## Fasa 1: Quick Wins Frontend (LCP & CLS — Impak Paling Cepat)

- [ ] **Langkah 1.1 — Preconnect `script.googleusercontent.com` & Async Google Fonts**
  - **Fail:** `index.html`
  - **Tindakan:**
    1. Tambah `<link rel="preconnect" href="https://script.googleusercontent.com" crossorigin />` bersebelahan preconnect `script.google.com` (baris 46).
    2. Tukar `<link>` Google Fonts (`Source Sans 3`, baris 49–52) supaya tidak menyekat paparan (*non-render-blocking*) menggunakan `media="print" onload="this.media='all'"` beserta `<noscript>` fallback.
  - **Jangkaan impak:** Kurangkan sekatan paparan ~770 ms dan percepat *handshake* selepas 302 redirect GAS.

- [ ] **Langkah 1.2 — Muat Turun Dinamik Skrip Google Sign-In (`gsi/client`)**
  - **Fail:** `index.html` (baris 140), `src/components/GoogleSignInButton.jsx`
  - **Tindakan:**
    1. Buang `<script src="https://accounts.google.com/gsi/client" async defer></script>` daripada `index.html`.
    2. Muatkan skrip `https://accounts.google.com/gsi/client` secara dinamik (lazy script loader) hanya apabila `GoogleSignInButton.jsx` dipasang (*mounted*).
  - **Jangkaan impak:** Jimat ~105 KB JS (84.7% tidak digunakan di `HomePage`) dan baiki skor *Best Practices* (77 → 90+).

- [ ] **Langkah 1.3 — Skeleton Loader Kad di `HomePage.jsx` (Hapuskan CLS 0.512)**
  - **Fail:** `src/pages/HomePage.jsx` (baris 128–133), `src/index.css`
  - **Tindakan:**
    1. Gantikan kotak spinner 1-baris semasa `loadingEvents === true` dengan grid **3 kad Skeleton Loader** yang menempah ketinggian kad dan ruang imej `aspect-ratio: 16 / 9`.
  - **Jangkaan impak:** Turunkan CLS daripada **0.512 → < 0.05**.

- [ ] **Langkah 1.4 — Baiki Prioriti Muat Turun Imej LCP (`loading="lazy"` → `fetchpriority="high"`)**
  - **Fail:** `src/pages/HomePage.jsx` (baris 150–160)
  - **Tindakan:**
    1. Gunakan indeks `events.map((ev, idx) => ...)`.
    2. Untuk kad `idx < 2`, buang `loading="lazy"` (gunakan `loading="eager"`).
    3. Untuk kad pertama (`idx === 0`), tambah `fetchpriority="high"` dan `decoding="async"`.
  - **Jangkaan impak:** Pelayar terus memuat turun imej LCP sebaik sahaja DOM wujud.

- [ ] **Langkah 1.5 — Optimumkan Imej Banner & Elakkan Redirect Google Drive**
  - **Fail/Aset:** Imej banner (`b-21-12-2026.jpg` ~677 KB) dan URL `drive.google.com/thumbnail?...` dalam data acara.
  - **Tindakan:**
    1. Tukar imej banner utama ke format **WebP** (~768–960 px lebar, sasaran `< 100 KB`).
    2. Simpan imej acara di GitHub Pages (`public/banners/...`) atau CDN terus tanpa URL `drive.google.com/thumbnail` yang mencetuskan `302 Redirect` (~393 ms setiap imej).
  - **Jangkaan impak:** Jimat ~600–945 KiB dan percepat LCP ~1.0 s.

---

## Fasa 2: Hapuskan Kelewatan GAS API (4.6 s → <200 ms)

- [ ] **Langkah 2.1 — Snapshot JSON Statik + Stale-While-Revalidate di `HomePage.jsx`**
  - **Fail:** `.github/workflows/...`, `public/events-cache.json`, `src/pages/HomePage.jsx`
  - **Tindakan:**
    1. Sediakan mekanisme menjana `public/events-cache.json` (contohnya melalui GitHub Actions berjadual setiap 5–15 minit atau semasa deploy) daripada `?action=listPublicEvents`.
    2. Dalam `HomePage.jsx`, jika `sessionStorage` kosong, muatkan `/events-cache.json` terlebih dahulu (~50–150 ms dari GitHub Pages CDN) untuk paparan segera, kemudian panggil `listPublicEvents()` dari GAS di latar belakang untuk mengemas kini kiraan RSVP terkini secara senyap.
  - **Jangkaan impak:** Menghapuskan kelewatan blocking 1.5 s – 4.6 s pada lawatan pertama; LCP Mobile turun ke **< 2.5 s**.

- [ ] **Langkah 2.2 — (Pilihan) Edge Cache Cloudflare Worker untuk Endpoint Awam GAS**
  - **Skop:** Infrastruktur domain tersuai (jika digunakan).
  - **Tindakan:** Tambah Cloudflare Worker di hadapan URL GAS untuk cache respons `?action=listPublicEvents` dan `?action=getEvent` (TTL 60–180 s) serta tetapkan `Cache-Control: public, max-age=31536000, immutable` bagi aset `/assets/*`.

---

## Fasa 3: Pengurangan Saiz CSS & Ikon (~170 KB Jimat)

- [ ] **Langkah 3.1 — Ganti Font `bootstrap-icons.woff2` (131.1 KB) dengan SVG Inline**
  - **Fail:** `src/main.jsx`, komponen-komponen yang menggunakan `<i className="bi bi-...">`
  - **Tindakan:**
    1. Senaraikan semua kelas `bi-*` yang benar-benar digunakan dalam `src/`.
    2. Buat komponen ringan `<Icon name="..." />` berasaskan SVG inline untuk ikon-ikon tersebut, kemudian buang import `bootstrap-icons/font/bootstrap-icons.min.css` daripada `src/main.jsx`.
  - **Jangkaan impak:** Jimat **131.1 KB** muat turun font pada halaman utama.

- [ ] **Langkah 3.2 — Kurangkan CSS Bootstrap Tidak Digunakan (92.86% Unused)**
  - **Fail:** `src/main.jsx`, `vite.config.js` / konfigurasi PurgeCSS
  - **Tindakan:** Pasang `@fullhuman/postcss-purgecss` (dengan safelist untuk kelas dinamik Bootstrap/modal/alert) atau import modul SCSS Bootstrap yang diperlukan sahaja.
  - **Jangkaan impak:** Jimat ~40 KB gzip CSS dan percepat FCP Mobile.

---

## Fasa 4: Optimasi & Pecahan `backend/Code.gs` (Maintainability + Cold-Start Reduction)

- [ ] **Langkah 4.1 — Elakkan `ensureDatabaseReady_(ss)` Menyemak 9 Tab Setiap Request**
  - **Fail:** `backend/Code.gs` (atau modul database selepas dipecah)
  - **Tindakan:** Gunakan `CacheService.getScriptCache()` / `PropertiesService` untuk menyimpan flag `db_schema_ready_v1` (TTL 6 jam) supaya `doGet` tidak mengulang semakan tab/header apabila pangkalan data sudah sedia.

- [ ] **Langkah 4.2 — Pecahkan `backend/Code.gs` (4,127 baris) kepada Modul `.gs` Mengikut Fungsi**
  - **Folder:** `backend/` (rujuk `.clasp.json` → `"rootDir": "backend"`)
  - **Cadangan struktur pecahan:**
    - `backend/00_Config.gs` — Konstanta (`SHEET_NAMES`, konfigurasi) & utiliti umum (`constantTimeEquals_`, `sha256ShortHex_`, format tarikh/masa).
    - `backend/01_Router.gs` — `doGet`, `doPost`, `jsonResponse_`.
    - `backend/02_Database.gs` — `setupDatabase`, `getSpreadsheet_`, `ensureDatabaseReady_`, `getSheetObjects_`, `getSheetByGid_`.
    - `backend/03_PublicApi.gs` — `handleListPublicEvents_`, `handleGetEvent_`, `handleApiSpeakers_`, `handleApiPublicProfile_`, `handlePublicRsvpExport_`.
    - `backend/04_Rsvp.gs` — `handleSubmitRsvp_`, pembantu kiraan & semakan kapasiti.
    - `backend/05_Admin.gs` — `handleAdminGetDashboard_`, `handleAdminCreateEvent_`, `handleAdminUpdateEvent_`, `handleAdminGetRsvps_`, `handleAdminSendWasapla_`, pengurusan admin & export API keys.
    - `backend/06_Speakers.gs` — `handleGetSpeakerInvite_`, `handleSubmitSpeakerInvite_`, `handleAdminCreateSpeakerInvite_`, `handleAdminRevokeSpeakerInvite_`, `getSpeakersMap_`.
  - **Pengesahan:** Jalankan `npm run gas:push` (atau semak dengan `clasp`) dan uji semua endpoint GET/POST.

---

## Senarai Semak Pengesahan Selepas Semua Fasa

- [ ] Jalankan `npm run build` tanpa ralat.
- [ ] Uji aliran utama di pelayar: Home → EventPage → RSVP → AdminPage → SpeakerInvitePage.
- [ ] Jalankan semula audit Lighthouse (Mobile & Desktop) dan kemas kini metrik dalam `performance.html`.
