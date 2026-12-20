# RSVP CORS Reverse Proxy (Google Cloud Run)

Proksi nipis untuk menguatkuasakan dasar CORS yang ketat di hadapan Google Apps Script (GAS) Web App.

## Header CORS yang Dikuatkuasakan
- `Access-Control-Allow-Origin`: Dinamik mengikut senarai putih `ALLOWED_ORIGINS` (lalai: `https://karyatechmy.github.io`, `https://karyatech.my`, `http://localhost:5173`). Tiada `*`.
- `Access-Control-Allow-Methods`: `GET, POST, OPTIONS`
- `Access-Control-Allow-Headers`: `Content-Type`
- `Access-Control-Allow-Credentials`: `false`
- `Access-Control-Max-Age`: `86400`

## Deploy ke Google Cloud Run (`asia-southeast1` - Singapura)

```bash
cd proxy
gcloud run deploy rsvp-api-proxy \
  --source . \
  --region asia-southeast1 \
  --platform managed \
  --allow-unauthenticated \
  --set-env-vars "GAS_EXEC_URL=https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec,ALLOWED_ORIGINS=https://karyatechmy.github.io,https://karyatech.my,http://localhost:5173"
```

Selepas berjaya:
1. Salin URL Cloud Run (cth: `https://rsvp-api-proxy-xxxxx-as.a.run.app`) ke dalam GitHub Secret `VITE_API_BASE_URL`.
2. Pastikan `https://karyatechmy.github.io` dan `https://karyatech.my` didaftarkan dalam **Authorized JavaScript Origins** bagi `VITE_GOOGLE_CLIENT_ID` di Google Cloud Console.
