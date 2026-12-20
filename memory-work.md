# memory-work.md - Rekod Perbincangan & Pelan Kerja

> Dokumen ini menyimpan perbincangan, idea, dan seni bina yang dipersetujui sebelum arahan execute dijalankan.

## 🗓️ Sesi Perbincangan: 2026-12-20 18:43:57

### 💬 Keperluan / Idea Pengguna:
Penganjur perlu editor untuk WhatsApp blast/respon. Kerana setiap event ada mesej tertentu
Buat fungsi ini

### 📐 Analisis & Pelan Kerja AI:
### 💡 Penilaian Seni Bina & Cadangan Penyelesaian

Berdasarkan semakan kod semasa (`backend/Code.gs`, `src/components/CreateEventModal.jsx`, dan `src/components/AttendeeListModal.jsx`):
* **Auto-Reply RSVP (`auto_reply_wa`)** kini menggunakan mesej *hardcoded* daripada `buildDefaultRsvpMessage_()` di `backend/Code.gs` — penganjur tiada ruang mengubah suai mesej mengikut acara.
* **WhatsApp Blast** di `AttendeeListModal.jsx` pula hanya mempunyai `<textarea>` sementara (`DEFAULT_SELECTED_TEMPLATE`) yang **tidak disimpan** bagi setiap acara, dan hanya muncul apabila sekurang-kurangnya 1 peserta ditanda.
* *Backend* sudah mempunyai enjin templat `applyMessageTemplate_()` yang menyokong `{name}`, `{event}`, `{date}`, `{time}`, `{location}`, dan `{status}`.

**Cadangan Seni Bina:**
1. **Penyimpanan Per-Acara (Google Sheets `Events`)**: Tambah 2 lajur baharu pada tab `Events` iaitu `wa_autoreply_template` (untuk respon automatik selepas RSVP) dan `wa_blast_template` (untuk mesej blast/jemputan khusus acara). Jika kosong, sistem kekal menggunakan mesej lalai sedia ada (*backward-compatible*).
2. **Komponen Editor Bersepadu (`src/components/WhatsAppTemplateEditor.jsx`)**:
   * **Butang Sisip Pemboleh Ubah (Chips)**: Klik untuk tambah `{name}`, `{event}`, `{date}`, `{time}`, `{location}`, `{status}` pada posisi kursor.
   * **Bantuan Format WhatsApp**: Butang pantas `*tebal*`, `_condong_`, `~potong~`, serta butang *Reset ke Lalai* / preset (cth: Pengesahan RSVP, Terpilih, Peringatan Acara).
   * **Pratonton Langsung (Live Preview)**: Gelembung mesej ala-WhatsApp menggunakan butiran sebenar acara tersebut.
3. **Dua Titik Integrasi UI**:
   * **Di `CreateEventModal.jsx`**: Penganjur boleh sunting templat *Auto-Reply* (apabila `autoReplyWa` aktif) dan templat *Blast* terus semasa mencipta/mengemas kini acara.
   * **Di `AttendeeListModal.jsx`**: Editor memuatkan `event.wa_blast_template` secara automatik, boleh digunakan walaupun untuk penghantaran individu, dan disertakan butang **"Simpan Templat ke Acara"** supaya penganjur tidak perlu menaip semula setiap kali membuka senarai peserta.

---

### 📋 Pelan Tindakan Bertahap (Action Plan)

* [ ] **Fasa 1: Kemas Kini Skema & Logik Backend (`backend/Code.gs`)**
  * [ ] Tambah lajur `wa_autoreply_template` dan `wa_blast_template` ke dalam definisi header `Events` serta pastikan fungsi muat/cipta/kemas kini acara membaca & menyimpan kedua-dua medan ini.
  * [ ] Kemas kini logik *auto-reply* RSVP untuk menggunakan `applyMessageTemplate_(eventRow.wa_autoreply_template, ...)` jika diisi, dan kekalkan `buildDefaultRsvpMessage_()` sebagai *fallback*.
  * [ ] Kemas kini `handleAdminSendWasapla_` supaya menggunakan `eventRow.wa_blast_template` jika `customMessage` tidak dibekalkan.
* [ ] **Fasa 2: Bina Komponen `src/components/WhatsAppTemplateEditor.jsx`**
  * [ ] Sediakan editor teks dengan sisipan pemboleh ubah pada posisi kursor, butang format WhatsApp (`*`, `_`, `~`), pilihan preset, dan butang *Reset ke Lalai*.
  * [ ] Tambah panel pratonton langsung (Live Preview) dengan penggantian pemboleh ubah menggunakan data acara semasa.
* [ ] **Fasa 3: Integrasi ke Dalam UI Penganjur**
  * [ ] Integrasikan editor ke dalam `src/components/CreateEventModal.jsx` untuk `wa_autoreply_template` dan `wa_blast_template`.
  * [ ] Integrasikan editor ke dalam `src/components/AttendeeListModal.jsx` dengan sokongan muat templat acara, penghantaran individu/pukal, dan butang simpan templat terus ke acara melalui `adminUpdateEvent`.
* [ ] **Fasa 4: Pengesahan & Binaan (Verification)**
  * [ ] Jalankan binaan frontend (`npm run build`) untuk memastikan tiada ralat sintaks atau import, serta semak keserasian dengan acara sedia ada yang belum mempunyai templat tersuai.

---

### ⚠️ Pertimbangan / Risiko Teknikal

* **Migrasi Lajur Google Sheets Sedia Ada**: Pangkalan data menggunakan Google Sheets (`Events`). Lajur baharu mesti ditambah secara selamat tanpa merosakkan susunan data acara lama (acara lama tanpa nilai lajur ini mesti jatuh semula kepada mesej lalai).
* **Had Masa Pelaksanaan Google Apps Script (GAS) & Wasapla**: Menghantar *blast* secara serentak kepada ramai peserta menggunakan `UrlFetchApp.fetch` dalam satu gelung berisiko terkena had masa pelaksanaan GAS (~6 minit) atau *rate limit* Wasapla.org jika terlalu ramai peserta dipilih sekali gus.
* **Pengekodan Aksara / Baris Baharu**: Templat yang disimpan dalam sel Google Sheets perlu mengekalkan baris baharu (`\n`) dan emoji dengan betul apabila dihantar melalui JSON API ke frontend dan ke Wasapla.

---

### ❓ Soalan Penjelasan

1. Adakah penganjur perlu mempunyai **2 templat berasingan** bagi setiap acara (satu untuk **Auto-Reply selepas RSVP**, satu lagi untuk **Blast / Terpilih**), atau adakah templat tambahan lain seperti **Peringatan (Reminder)** juga diperlukan?
2. Adakah terdapat **pemboleh ubah tambahan** selain `{name}`, `{event}`, `{date}`, `{time}`, `{location}`, dan `{status}` yang kerap diperlukan oleh penganjur (contohnya pautan acara `{link}` atau kod/pautan QR)?

---
Jika pelan ini menepati keperluan anda, sila klik **'🚀 Laksana (Execute)'** atau taip `/execute` untuk saya mulakan pelaksanaan kod.

---

## 🗓️ Sesi Perbincangan: 2026-12-20 18:50:06

### 💬 Keperluan / Idea Pengguna:
Sebelum deploy website, minta audit Cross-Origin Resource Sharing (CORS).
CORS ialah mekanisme browser yang mengawal akses cross-origin melalui:
Allow-Origin: Origin yang dibenarkan.
Allow-Methods: HTTP methods yang dibenarkan.
Allow-Headers: Request headers yang dibenarkan.
Allow-Credentials: Kebenaran menghantar credentials.
Max-Age: Tempoh cache preflight request.
Jangan semata-mata nak hilangkan CORS error, terus allow semua origin.

### 📐 Analisis & Pelan Kerja AI:
Berikut ialah **Audit Seni Bina CORS** bagi projek ini sebelum *deployment*, berdasarkan semakan terus terhadap kod semasa (`src/lib/api.js`, `backend/Code.gs`, `backend/appsscript.json`, dan `.github/workflows/`).

---

### 1. 💡 Penilaian Seni Bina & Cadangan Penyelesaian

#### Status Semasa Projek
* **Frontend (`src/lib/api.js`)**: Menghantar permintaan `GET` dan `POST` terus ke URL Google Apps Script (GAS) Web App (`VITE_API_BASE_URL`), menggunakan `Content-Type: text/plain;charset=utf-8` supaya pelayar tidak mencetuskan *CORS preflight (`OPTIONS`)*.
* **Backend (`backend/Code.gs` & `backend/appsscript.json`)**: Berjalan sebagai Google Apps Script Web App (`access: ANYONE_ANONYMOUS`) menggunakan `ContentService` melalui `jsonResponse_()`. Selain itu, `doGet` turut menyokong parameter `callback` (JSONP) untuk beberapa *endpoint*.

#### Dapatan Audit CORS
1. **Had Infrastruktur Google Apps Script (GAS)**:
   * GAS (`ContentService.createTextOutput`) **tidak membenarkan pembangun menetapkan header HTTP tersuai** seperti `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`, `Access-Control-Allow-Credentials`, atau `Access-Control-Max-Age`, dan GAS juga **tidak menyokong `doOptions(e)`** untuk *preflight*.
   * Secara lalai, infrastruktur Google menyuntik `Access-Control-Allow-Origin: *` apabila permintaan `GET` atau *simple `POST`* berjaya. Ini bermakna **GAS secara bersendirian tidak boleh mengehadkan `Allow-Origin` kepada domain tertentu sahaja**.
2. **Permukaan Pendedahan Tambahan (`callback` / JSONP)**:
   * Sokongan `params.callback` dalam `doGet()` membolehkan mana-mana laman web pihak ketiga memuatkan respons API melalui tag `<script>` tanpa sekatan CORS.

#### Cadangan Penyelesaian (Dua Pilihan Seni Bina)
* **Pilihan A (Disyorkan untuk Kawalan CORS Sebenar): Tambah Lapisan Reverse Proxy (cth. Cloudflare Worker / Vercel Edge)**
  * Letakkan *proxy* nipis di hadapan URL GAS. *Proxy* ini akan mengawal kesemua 5 header CORS secara ketat:
    * `Access-Control-Allow-Origin`: Semak header `Origin` terhadap senarai putih (*whitelist*) domain rasmi sahaja (cth. domain produksi + `http://localhost:5173` untuk dev) — **bukan `*`**.
    * `Access-Control-Allow-Methods`: `GET, POST, OPTIONS` sahaja.
    * `Access-Control-Allow-Headers`: `Content-Type` (atau `Authorization` jika digunakan).
    * `Access-Control-Allow-Credentials`: `false` (kerana aplikasi menggunakan `idToken` dalam badan JSON, bukan cookie sesi; elakkan `true` kecuali benar-benar perlu cookie).
    * `Access-Control-Max-Age`: `86400` (24 jam) untuk mengehadkan *preflight `OPTIONS`* berulang.
  * *Bonus*: Frontend boleh kembali menggunakan `Content-Type: application/json` yang standard.
* **Pilihan B (Kekal Terus ke GAS Tanpa Proxy): Perketat Pengesahan & Tutup Pintasan**
  * Memandangkan header `Access-Control-Allow-*` di GAS tidak boleh diubah suai dari kod `Code.gs`, keselamatan *cross-origin* mesti diperkukuh melalui:
    * Mengaudit dan menyahaktifkan/mengesahkan `callback` (JSONP) dalam `doGet` jika tidak digunakan.
    * Memastikan semua tindakan sensitif (`admin*`, `user*`) mengesahkan `idToken` Google di pelayan dan `Authorized JavaScript Origins` pada `VITE_GOOGLE_CLIENT_ID` di Google Cloud Console hanya menyenaraikan domain rasmi.
    * Menyemak sama ada *endpoint* awam (`publicRsvp`, `apiSpeakers`, `apiProfile`) wajar didedahkan secara terbuka atau perlu dihadkan medan datanya.

---

### 2. 📋 Pelan Tindakan Bertahap (Action Plan)

* [ ] **Fasa 1: Audit Endpoint & Permukaan Pendedahan (`backend/Code.gs` & `src/lib/api.js`)**
  * [ ] Semak semua *endpoint* `doGet` (`health`, `getEvent`, `listPublicEvents`, `apiSpeakers`, `apiProfile`, `publicRsvp`, `getSpeakerInvite`) dan pastikan tiada data peribadi/sensitif terdedah tanpa kawalan.
  * [ ] Audit penggunaan `params.callback` (JSONP) dalam `doGet`: buang atau ketatkan validasi nama fungsi `callback` jika tidak diperlukan.
  * [ ] Sahkan semua *action* dalam `doPost` yang mengubah data atau membaca data peserta menguatkuasakan semakan `idToken` dan peranan admin/pemilik acara.
* [ ] **Fasa 2: Pelaksanaan Kawalan CORS Ketat (Mengikut Pilihan Seni Bina)**
  * [ ] *(Jika Pilihan A - Proxy)*: Bina kod *Reverse Proxy* (cth. `proxy/worker.js` untuk Cloudflare Workers) dengan senarai putih `ALLOWED_ORIGINS`, pengendali `OPTIONS` (*preflight*), `Allow-Methods`, `Allow-Headers`, `Allow-Credentials: false`, dan `Max-Age: 86400`.
  * [ ] *(Jika Pilihan A - Proxy)*: Kemas kini `src/lib/api.js` untuk menghantar `Content-Type: application/json` ke URL *proxy* (melalui `VITE_API_BASE_URL`).
  * [ ] *(Jika Pilihan B - Terus ke GAS)*: Kekalkan `text/plain;charset=utf-8` di `src/lib/api.js`, dokumentasikan had CORS GAS dalam repo, dan semak tetapan `Authorized JavaScript Origins` bagi `VITE_GOOGLE_CLIENT_ID`.
* [ ] **Fasa 3: Pengesahan & Ujian Sebelum Deploy**
  * [ ] Uji permintaan `OPTIONS` (jika guna *proxy*) serta `GET`/`POST` daripada origin dibenarkan vs origin tidak dibenarkan (cth. guna `curl -I -X OPTIONS -H "Origin: https://evil.example"`).
  * [ ] Jalankan `npm run build` untuk memastikan binaan frontend bersih tanpa ralat.

---

### 3. ⚠️ Pertimbangan / Risiko Teknikal

* **CORS Bukan Pengganti Autentikasi**: Walaupun `Allow-Origin` dihadkan kepada domain tertentu, penyerang masih boleh memanggil API terus dari pelayan (*server-to-server*, `curl`, Postman) kerana CORS hanya dikuatkuasakan oleh pelayar web. Pengesahan `idToken` di `backend/Code.gs` kekal sebagai benteng utama.
* **Sekatan `Allow-Credentials: true` dengan `*`**: Pelayar akan menolak respons jika `Access-Control-Allow-Credentials: true` digabungkan dengan `Access-Control-Allow-Origin: *`. Aplikasi ini menggunakan `idToken` dalam JSON *payload* (bukan *cookie*), maka `Allow-Credentials` sebaiknya kekal `false` atau tidak diset.
* **Limpahan Redirect GAS (`script.google.com` → `script.googleusercontent.com`)**: GAS melakukan `302 Redirect` untuk respons `ContentService`. Jika menggunakan *proxy*, *proxy* mesti mengikut *redirect* tersebut di sebelah pelayan (`redirect: 'follow'`) dan memulangkan respons akhir dengan header CORS yang bersih kepada pelayar.

---

### 4. ❓ Soalan Penjelasan

1. Adakah anda ingin saya menyediakan **lapisan Reverse Proxy (contohnya Cloudflare Workers)** untuk menguatkuasakan kesemua 5 header CORS (`Allow-Origin` spesifik, `Allow-Methods`, `Allow-Headers`, `Allow-Credentials`, `Max-Age`) secara ketat, **atau** kekal terus ke URL Google Apps Script dengan memfokuskan audit pada pengesahan `idToken`, JSONP (`callback`), dan `Authorized JavaScript Origins`?
2. Apakah **domain produksi rasmi** (dan sebarang domain *preview/staging*) yang perlu dimasukkan ke dalam senarai putih `Allow-Origin`?
3. Adakah ciri **JSONP (`callback`)** dalam `doGet` di `backend/Code.gs` masih digunakan oleh mana-mana laman luar, atau boleh dibuang terus?

---
Jika pelan dan cadangan ini menepati keperluan anda (atau setelah anda menjawab soalan di atas), sila klik **'🚀 Laksana (Execute)'** atau taip `/execute` untuk saya mulakan pelaksanaan.

---

## 🗓️ Sesi Perbincangan: 2026-12-20 18:56:25

### 💬 Keperluan / Idea Pengguna:
Jawapn:
Soalan penjelasan 1:
1. Penganjur perlu template berasingan bagi setiap event
2. Ya nama tarikh termasuk link tambahan

Soalan penjelasan 2:
1. Guna google tapi pantas.
2. Ya allow url dalam senarai putih.
3. Tiada guna oleh laman lain kerana sudah minta sediakan api

### 📐 Analisis & Pelan Kerja AI:
Berdasarkan jawapan anda bagi kedua-dua sesi perbincangan, berikut ialah **penyatuan spesifikasi dan pelan seni bina muktamad** sebelum pelaksanaan kod dimulakan.

---

### 1. 💡 Penilaian Seni Bina & Cadangan Penyelesaian

#### A. Modul Templat Mesej WhatsApp Per-Acara
* **2 Templat Berasingan per Acara**: Setiap acara dalam helaian `Events` akan mempunyai lajur `wa_autoreply_template` (respon automatik selepas RSVP) dan `wa_blast_template` (mesej jemputan/blast/terpilih). Acara lama tanpa nilai ini akan jatuh semula (*fallback*) kepada mesej lalai sedia ada.
* **Set Pemboleh Ubah Lengkap**: Menyokong `{name}`, `{event}`, `{date}`, `{time}`, `{location}`, `{status}`, dan **`{link}`** (pautan halaman RSVP acara atau pautan tambahan acara).
* **Komponen Bersepadu (`src/components/WhatsAppTemplateEditor.jsx`)**: Menyediakan sisipan *chip* pemboleh ubah pada posisi kursor, butang format WhatsApp (`*tebal*`, `_condong_`, `~potong~`), preset pantas, butang *Reset ke Lalai*, dan pratonton gelembung mesej ala-WhatsApp. Diintegrasikan ke dalam `CreateEventModal.jsx` dan `AttendeeListModal.jsx` (dengan butang *"Simpan Templat ke Acara"*).

#### B. Kawalan CORS Ketat dalam Ekosistem Google yang Pantas
* **Mengapa Perlu Lapisan Proxy Google**: Google Apps Script (`backend/Code.gs`) tidak membenarkan pembangun menetapkan header `Access-Control-Allow-*` dan tidak menyokong `doOptions(e)`. Oleh itu, cara terbaik untuk kekal dalam ekosistem Google dan menguatkuasakan **senarai putih `Allow-Origin`** ialah meletakkan **Reverse Proxy nipis pada Google Cloud Run / Cloud Functions Gen 2** di rantau **`asia-southeast1` (Singapura)** (terdekat & terpantas untuk pengguna di Malaysia).
* **Konfigurasi 5 Header CORS pada Proxy**:
  * `Access-Control-Allow-Origin`: Disemak secara dinamik terhadap senarai putih `ALLOWED_ORIGINS` (hanya domain produksi rasmi + `http://localhost:5173` untuk dev; **tiada `*`**).
  * `Access-Control-Allow-Methods`: `GET, POST, OPTIONS` sahaja.
  * `Access-Control-Allow-Headers`: `Content-Type`.
  * `Access-Control-Allow-Credentials`: `false` (kerana aplikasi menghantar `idToken` dalam badan JSON, bukan *cookie*).
  * `Access-Control-Max-Age`: `86400` (cache *preflight* selama 24 jam supaya tidak melambatkan permintaan berulang).
* **Penutupan JSONP (`callback`)**: Memandangkan tiada laman luar yang menggunakannya, sokongan `params.callback` dalam `doGet()` dan `jsonResponse_()` di `backend/Code.gs` akan **dibuang sepenuhnya** bagi menutup pintasan *cross-origin* melalui tag `<script>`.

---

### 2. 📋 Pelan Tindakan Bertahap (Action Plan)

* [ ] **Fasa 1: Kemas Kini Skema & Keselamatan Backend (`backend/Code.gs`)**
  * [ ] Buang parameter `callback` (JSONP) daripada `doGet()` dan `jsonResponse_()`.
  * [ ] Tambah lajur `wa_autoreply_template` dan `wa_blast_template` dalam definisi `Events`, serta kemas kini fungsi baca/cipta/kemas kini acara.
  * [ ] Kemas kini `applyMessageTemplate_()` untuk menyokong `{link}` dan sambungkan ke logik *auto-reply* RSVP serta `handleAdminSendWasapla_()` (dengan *fallback* mesej lalai).
* [ ] **Fasa 2: Bina Reverse Proxy CORS Pantas (Google Cloud Run / Functions)**
  * [ ] Sediakan servis proxy ringan (cth. `proxy/index.js` + `proxy/Dockerfile` atau Cloud Functions Gen 2) yang mengendalikan `OPTIONS` (*preflight*), menguatkuasakan `ALLOWED_ORIGINS`, mengikut `302 Redirect` GAS di pelayan, dan memulangkan respons dengan 5 header CORS yang ketat.
  * [ ] Kemas kini `src/lib/api.js` untuk menggunakan `Content-Type: application/json` apabila berhubung melalui proxy.
* [ ] **Fasa 3: Bina Komponen & Integrasi UI Templat WhatsApp**
  * [ ] Bina `src/components/WhatsAppTemplateEditor.jsx` lengkap dengan pemboleh ubah (`{name}`, `{event}`, `{date}`, `{time}`, `{location}`, `{status}`, `{link}`), format teks, preset, dan pratonton langsung.
  * [ ] Integrasikan editor ke dalam `src/components/CreateEventModal.jsx` dan `src/components/AttendeeListModal.jsx`.
* [ ] **Fasa 4: Pengesahan & Binaan**
  * [ ] Uji permintaan `OPTIONS`, `GET`, dan `POST` daripada origin dibenarkan vs origin tidak dibenarkan.
  * [ ] Jalankan `npm run build` untuk memastikan binaan frontend (GitHub Pages) bersih tanpa ralat.

---

### 3. ⚠️ Pertimbangan / Risiko Teknikal

* **Kos & *Cold Start* Cloud Run**: Menetapkan `min-instances: 0` kekal dalam *free tier* Google Cloud tetapi mungkin mengalami *cold start* (~300–800ms) selepas lama terbiar; `min-instances: 1` menghapuskan *cold start* sepenuhnya dengan kos bulanan yang kecil.
* **Kesesuaian `VITE_API_BASE_URL` di `.github/workflows/deploy.yml`**: Selepas proxy dideploy ke Cloud Run, rahsia `VITE_API_BASE_URL` dalam GitHub Secrets perlu dikemas kini ke URL Cloud Run tersebut, dan `Authorized JavaScript Origins` pada `VITE_GOOGLE_CLIENT_ID` di Google Cloud Console mesti menyenaraikan domain GitHub Pages / domain rasmi anda.
* **Had Masa GAS & Wasapla**: Penghantaran *blast* pukal dalam `backend/Code.gs` masih tertakluk kepada had masa pelaksanaan GAS (~6 minit) dan had kadar Wasapla.org.

---

### 4. ❓ Soalan Penjelasan

Sebelum saya mula menulis kod, sila sahkan **2 perkara ringkas** ini:
1. Apakah **URL domain rasmi** (cth. `https://<username>.github.io` atau domain tersuai anda) yang perlu dimasukkan ke dalam senarai putih `ALLOWED_ORIGINS`?
2. Untuk pemboleh ubah **`{link}`** dalam templat WhatsApp, adakah ia merujuk kepada **pautan halaman RSVP acara tersebut** secara automatik, atau **medan pautan tambahan tersuai** (cth. pautan Zoom / Google Meet / lokasi) yang diisi oleh penganjur?

---
Apabila anda sudah berpuas hati dengan pelan ini (dan setelah menjawab soalan di atas), sila klik **'🚀 Laksana (Execute)'** atau taip `/execute` untuk saya mulakan pelaksanaan.

---

## 🗓️ Sesi Perbincangan: 2026-12-20 18:58:08

### 💬 Keperluan / Idea Pengguna:
Jawapan:
1. https://karyatechmy.github.io / https://karyatech.my

2. Medan tambhahan sepaerti join group WhatsApp atau zoom atau lain

### 📐 Analisis & Pelan Kerja AI:
Terima kasih atas pengesahan tersebut. Dengan jawapan ini, spesifikasi seni bina untuk kedua-dua modul (**Templat Mesej WhatsApp Per-Acara** dan **Reverse Proxy CORS Google Cloud**) kini lengkap dan sedia untuk dilaksanakan.

---

### 1. 💡 Penilaian Seni Bina & Cadangan Penyelesaian

#### A. Medan Pautan Tambahan (`extra_link`) & Templat WhatsApp Per-Acara
* **Skema `Events` (`backend/Code.gs`)**: Tambah 3 lajur baharu dalam `HEADERS.Events`:
  * `extra_link`: Medan pautan tambahan khusus bagi setiap acara (cth. pautan jemputan kumpulan WhatsApp, Zoom, Google Meet, atau pautan sumber lain) — boleh diisi semasa cipta/kemas kini acara.
  * `wa_autoreply_template`: Templat mesej WhatsApp automatik selepas peserta menghantar RSVP.
  * `wa_blast_template`: Templat mesej WhatsApp untuk jemputan/hebahan (*blast*) atau peserta terpilih.
* **Enjin Pembolehubah (`applyMessageTemplate_()`)**: Tambah sokongan `{link}` yang memetakan nilai `extra_link` acara tersebut (bersama `{name}`, `{event}`, `{date}`, `{time}`, `{location}`, `{status}`). Acara lama tanpa templat tersuai akan kekal menggunakan mesej lalai (*fallback*).
* **UI Editor Bersepadu (`src/components/WhatsAppTemplateEditor.jsx`)**:
  * Medan input pautan tambahan (`extra_link`) dalam `CreateEventModal.jsx`.
  * Editor templat dengan sisipan *chip* pemboleh ubah pada posisi kursor, butang format WhatsApp (`*tebal*`, `_condong_`, `~potong~`), preset pantas, butang *Reset ke Lalai*, dan pratonton gelembung mesej secara langsung.
  * Diintegrasikan ke dalam `CreateEventModal.jsx` (tetapan awal acara) dan `AttendeeListModal.jsx` (suntingan & simpanan terus sebelum *blast*).

#### B. Reverse Proxy CORS Ketat di Google Cloud (`asia-southeast1`)
* **Senarai Putih Origin (`ALLOWED_ORIGINS`)**:
  * Produksi: `https://karyatechmy.github.io`, `https://karyatech.my` (dan `https://www.karyatech.my` jika digunakan).
  * Pembangunan (*dev*): `http://localhost:5173`.
* **Penguatkuasaan 5 Header CORS pada Proxy**:
  * `Access-Control-Allow-Origin`: Dipulangkan secara dinamik hanya jika header `Origin` sepadan dengan `ALLOWED_ORIGINS` (tiada `*`). Permintaan dari origin tidak dibenarkan akan ditolak (`403 Forbidden`) atau tanpa header CORS.
  * `Access-Control-Allow-Methods`: `GET, POST, OPTIONS`.
  * `Access-Control-Allow-Headers`: `Content-Type`.
  * `Access-Control-Allow-Credentials`: `false` (pengesahan menggunakan `idToken` dalam badan JSON, bukan *cookie*).
  * `Access-Control-Max-Age`: `86400` (cache *preflight* 24 jam).
* **Penutupan JSONP (`callback`)**: Parameter `params.callback` dalam `doGet()` dan `jsonResponse_()` di `backend/Code.gs` dibuang sepenuhnya.
* **Kemas Kini Frontend (`src/lib/api.js`)**: Menyokong `Content-Type: application/json` apabila menghantar permintaan ke URL proxy (melalui `VITE_API_BASE_URL`).

---

### 2. 📋 Pelan Tindakan Bertahap (Action Plan)

* [ ] **Fasa 1: Kemas Kini Skema & Keselamatan Backend (`backend/Code.gs`)**
  * [ ] Buang sokongan `callback` (JSONP) daripada `doGet()` dan `jsonResponse_()`.
  * [ ] Tambah lajur `extra_link`, `wa_autoreply_template`, dan `wa_blast_template` dalam `HEADERS.Events` serta fungsi baca/cipta/kemas kini acara.
  * [ ] Kemas kini `applyMessageTemplate_()` untuk menyokong `{link}` dan sambungkan ke logik *auto-reply* RSVP serta `handleAdminSendWasapla_()` dengan *fallback* mesej lalai.
* [ ] **Fasa 2: Bina Reverse Proxy CORS Google Cloud (`proxy/`) & Kemas Kini API Client**
  * [ ] Cipta servis proxy ringan (`proxy/index.js`, `proxy/package.json`, `proxy/Dockerfile`) untuk Cloud Run / Cloud Functions Gen 2 (`asia-southeast1`) yang mengendalikan `OPTIONS`, menguatkuasakan `ALLOWED_ORIGINS` (`https://karyatechmy.github.io`, `https://karyatech.my`, `http://localhost:5173`), dan mengikut `302 Redirect` GAS di pelayan.
  * [ ] Kemas kini `src/lib/api.js` untuk menggunakan `Content-Type: application/json` apabila berkomunikasi melalui proxy.
* [ ] **Fasa 3: Bina Komponen & Integrasi UI Templat WhatsApp**
  * [ ] Bina `src/components/WhatsAppTemplateEditor.jsx` dengan sokongan `{link}`, pemboleh ubah acara lain, butang format teks, preset, dan pratonton langsung.
  * [ ] Tambah input `extra_link` dan editor templat dalam `src/components/CreateEventModal.jsx`.
  * [ ] Integrasikan editor templat dan butang simpan ke dalam `src/components/AttendeeListModal.jsx`.
* [ ] **Fasa 4: Pengesahan & Binaan**
  * [ ] Uji tingkah laku CORS proxy (`OPTIONS`, `GET`, `POST`) bagi origin dibenarkan vs origin tidak dibenarkan.
  * [ ] Jalankan `npm run build` untuk memastikan binaan frontend bersih tanpa ralat.

---

### 3. ⚠️ Pertimbangan / Risiko Teknikal

* **Nilai `{link}` Kosong**: Jika penganjur tidak mengisi `extra_link` pada sesuatu acara tetapi menggunakan `{link}` dalam templat, `{link}` akan digantikan dengan rentetan kosong (`""`) supaya tiada teks mentah `{link}` dihantar kepada peserta; UI editor juga wajar memaparkan peringatan ringkas jika `{link}` digunakan semasa medan pautan masih kosong.
* **Domain `www` & `Authorized JavaScript Origins`**: Pastikan `https://karyatechmy.github.io` dan `https://karyatech.my` (serta `https://www.karyatech.my` jika ada *redirect/alias*) didaftarkan dalam `Authorized JavaScript Origins` bagi `VITE_GOOGLE_CLIENT_ID` di Google Cloud Console, dan rahsia `VITE_API_BASE_URL` dikemas kini selepas proxy dideploy ke Cloud Run.
* **Keselamatan Lapisan Aplikasi**: CORS hanya mengawal akses daripada pelayar web; pengesahan `idToken` dan semakan peranan admin dalam `backend/Code.gs` kekal menjadi kawalan keselamatan utama bagi permintaan terus ke pelayan.

---

### 4. ❓ Soalan Penjelasan

Tiada soalan kritikal yang tinggal — kesemua keperluan utama sudah jelas. (Sekiranya anda mahu domain tambahan seperti `https://www.karyatech.my` turut dimasukkan ke dalam `ALLOWED_ORIGINS`, anda boleh nyatakannya; jika tidak, saya akan teruskan dengan `https://karyatechmy.github.io`, `https://karyatech.my`, dan `http://localhost:5173`.)

Sila klik **'🚀 Laksana (Execute)'** atau taip `/execute` apabila anda berpuas hati untuk saya memulakan pelaksanaan.

---

## 🗓️ Sesi Perbincangan: 2026-12-20 19:02:48

### 💬 Keperluan / Idea Pengguna:
/execute

### 📐 Analisis & Pelan Kerja AI:
Pelan ini telah dilaksanakan pada 2026-12-20 19:02:48

---

