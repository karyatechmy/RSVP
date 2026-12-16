# Multi-Event RSVP SaaS

A lightweight, zero-cost, serverless **Multi-Event RSVP SaaS** built with **React + Vite + Bootstrap 5.3 + AdminLTE 4** (GitHub Pages), **Google Apps Script** (serverless REST API), and **Google Sheets** (database).

## Features

- **Zero-Secret Codebase:** No API keys, Sheet IDs, OAuth Client IDs, or Web App URLs are committed to the repository. Secrets are injected at build time via GitHub Actions.
- **AdminLTE 4 Dashboard (`/#/admin`):**
  - Protected by **Google Sign-In (SSO)** + an `Admins` whitelist tab in Google Sheets (unlisted emails are rejected immediately).
  - **Role-Based Access Control (`SUPER_ADMIN` vs `ADMIN`):**
    - `SUPER_ADMIN`: Views all events, platform-wide RSVP trends & analytics charts, multi-event participant directory (how many events each user joined), and manages `ADMIN` emails (add/remove Gmail accounts).
    - `ADMIN`: Only views and manages events they created themselves, with analytics scoped to their own events.
  - Create events with custom slugs, dates, locations, descriptions, capacity limits, per-event authentication modes (`SSO_ONLY`, `EMAIL_ONLY`, `BOTH`), and WhatsApp auto-reply/blasting via Wasapla.org.
- **Public Attendee RSVP Flow (`/#/event/:eventId` or `?event=:eventId`):**
  - Supports Google SSO, Email-only guest mode, or both.
  - Duplicate-safe upserts in Google Sheets (same `email` + `event_id` updates the existing row).
  - Concurrency locking (`LockService.getScriptLock()`) on the backend to prevent race conditions.
  - Confirmation screen with **Add to Google Calendar** button.

---

## Project Structure

```text
├── .github/workflows/deploy.yml   # GitHub Actions build & GitHub Pages deploy
├── backend/Code.gs                # Google Apps Script serverless API
├── src/
│   ├── components/                # UI components (Navbar, GoogleSignInButton, Modals)
│   ├── lib/                       # API client, config, calendar & CSV helpers
│   ├── pages/                     # HomePage, EventPage, AdminPage
│   ├── App.jsx                    # HashRouter + ?event= redirector
│   └── main.jsx
├── index.html
├── package.json
└── vite.config.js
```

---

## Setup Guide

### 1. Google Cloud OAuth 2.0 Client ID

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create (or select) a project.
2. Navigate to **APIs & Services → OAuth consent screen**:
   - Choose **External**, fill in App Name & Support Email, and save.
3. Navigate to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins**:
     - `https://<your-github-username>.github.io`
     - `http://localhost:5173` (optional, for local development)
4. Copy the generated **Client ID** (e.g. `1234567890-abc.apps.googleusercontent.com`). This will be your `VITE_GOOGLE_CLIENT_ID`.

---

### 2. Google Sheets & Apps Script Backend (`backend/Code.gs`)

1. Create a new **Google Sheet** (e.g., `RSVP SaaS Database`).
2. Open **Extensions → Apps Script**.
3. Replace the default `Code.gs` content with the entire contents of [`backend/Code.gs`](./backend/Code.gs) and save.
4. *(Optional but recommended)* In Apps Script **Project Settings → Script Properties**, add:
   - `GOOGLE_CLIENT_ID` = your Google OAuth Client ID (enforces strict `aud` token verification).
   - `SPREADSHEET_ID` = your Google Sheet ID (optional if the script is bound directly to the Sheet).
   - **Wasapla.org WhatsApp Integration (Optional):**
     - `WASAPLA_MATCHING_URL` = e.g. `https://api.wasapla.org/v1/instances/your-instance-id`
     - `WASAPLA_API_KEY` = your Wasapla Bearer key (`wsp_live_...`)
     - `WASAPLA_DOMAIN` = your allowed domain registered in Wasapla (e.g. `yourdomain.com`)
5. In the Apps Script Editor toolbar, select **`setupDatabase`** and click **Run** (grant permissions when prompted). This automatically creates the `Admins`, `Events`, and `RSVPs` tabs with headers.
6. Go back to your Google Sheet, open the **`Admins`** tab, and add your Google email in row 2:
   - `email`: `you@gmail.com`
   - `role`: `SUPER_ADMIN`
   - `added_at`: `2026-01-01`
7. Deploy the Web App in Apps Script:
   - Click **Deploy → New deployment**
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy** and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`). This will be your `VITE_API_BASE_URL`.

> **Note:** Whenever you edit `Code.gs`, create a **New version** under **Deploy → Manage deployments** so the live URL serves your latest code.

---

### 3. GitHub Secrets & GitHub Pages Deployment

1. Push this repository to GitHub on the `main` branch.
2. Go to **Repository Settings → Secrets and variables → Actions → New repository secret** and add:
   - `VITE_GOOGLE_CLIENT_ID`: Your Google OAuth Client ID
   - `VITE_API_BASE_URL`: Your deployed Google Apps Script Web App URL
3. Go to **Repository Settings → Pages**:
   - Under **Build and deployment → Source**, select **GitHub Actions**.
4. Trigger a push to `main` (or run the workflow manually under the **Actions** tab). Your app will be live at `https://<username>.github.io/<repo>/`.

---

### 4. Local Development

Create a `.env.local` file in the project root (already ignored by `.gitignore`):

```env
VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
VITE_API_BASE_URL=https://script.google.com/macros/s/your-deployment-id/exec
```

Then run:

```bash
npm install
npm run dev
```

---

### 5. Public Read-Only API for External Websites

Any external website (WordPress, Next.js, static HTML, etc.) can fetch public events, speakers, and public user profiles directly from your deployed Google Apps Script Web App URL (`VITE_API_BASE_URL`):

- **List Active Events:** `GET <WEB_APP_URL>?action=apiEvents&limit=10`
- **Single Event Details:** `GET <WEB_APP_URL>?action=apiEvent&eventId=<event_slug>`
- **Speakers & Presentations:** `GET <WEB_APP_URL>?action=apiSpeakers` (or `&speakerId=<speaker_id>`)
- **Public User Profile:** `GET <WEB_APP_URL>?action=apiProfile&userId=<usr-...>` (excludes private email/phone)
- **JSONP Support (Optional):** Append `&callback=myCallback` to any GET API endpoint.

Example:

```js
const res = await fetch('https://script.google.com/macros/s/YOUR_ID/exec?action=apiEvents');
const { ok, events } = await res.json();
```
