# RSVP
Simple SaaS RSVP using GoogleSheet

> **Nota Seni Bina Penting (Keselamatan Key di GitHub Pages):**
> Memandangkan **GitHub Pages** bersifat statik (kod *frontend* boleh dilihat oleh pengguna melalui *Inspect Element*), sebarang *secret key* yang dimasukkan semasa *build* GitHub Actions akan terdedah jika dipanggil terus dari *browser*. Oleh itu, dalam PRD di bawah, seni bina direka menggunakan **Google Apps Script (GAS) Web App** (atau *Serverless Edge Proxy*) sebagai lapisan *backend* tanpa pelayan (*serverless*) yang berkomunikasi dengan **Google Sheets** dan mengesahkan token **Google SSO**. Hanya `PUBLIC_GOOGLE_CLIENT_ID` dan `PUBLIC_API_ENDPOINT` sahaja yang disuntik melalui **GitHub Actions Secrets** semasa proses *deploy*.

---

### 1. Fail `idea.md` (Product Requirements Document - PRD)

Salin kandungan di bawah dan simpan sebagai `idea.md` dalam direktori utama projek anda:

```markdown
# Product Requirements Document (PRD): Multi-Event RSVP SaaS

## 1. Project Overview
Build a lightweight, zero-cost, serverless **Multi-Event RSVP SaaS** web application. The platform allows event administrators to create and manage multiple events, while attendees can submit RSVPs either via **Google Single Sign-On (SSO)** or **Email-only guest mode** (configurable per event by the admin).

- **Frontend Hosting:** GitHub Pages (Static SPA - React/Vite or Vanilla JS/Tailwind CSS)
- **Serverless Backend / API Layer:** Google Apps Script (GAS) Web App (acting as a secure REST API proxy to Google Sheets & Google OAuth token verifier)
- **Database:** Google Sheets (Multi-tab or relational-style sheet structure)
- **CI/CD & Secrets Management:** GitHub Actions (Secrets injected at build time; zero hardcoded keys or `.env` files committed to the repository)

---

## 2. Core User Roles & Flows

### A. Admin Flow
1. **Authentication:** Admin logs in via Google SSO. The backend validates the Google ID Token and checks the user's email against an `Admins` whitelist tab in Google Sheets.
2. **Create Event:** Admin creates a new event with the following fields:
   - `event_id` (Auto-generated unique slug/UUID, e.g., `tech-summit-2026`)
   - `event_name` (Title of the event)
   - `event_date` & `event_time`
   - `location` (Physical address or virtual link)
   - `description` (Markdown or plain text details)
   - `auth_mode` (Enum: `SSO_ONLY` | `EMAIL_ONLY` | `BOTH`)
   - `max_capacity` (Optional integer; `0` = unlimited)
   - `status` (`ACTIVE` | `CLOSED`)
3. **Manage Events & Dashboard:**
   - View list of created events with real-time RSVP counts (`Going`, `Maybe`, `Not Going`).
   - Copy shareable public RSVP link (`https://<username>.github.io/<repo>/?event=<event_id>`).
   - Toggle event status (`ACTIVE` / `CLOSED`) or switch `auth_mode`.
   - Export/view attendee list directly from the dashboard or open the linked Google Sheet.

### B. Attendee (Guest) Flow
1. **Landing on Event Page:** User opens the event link (`?event=<event_id>`). Frontend fetches public event metadata from the serverless API.
2. **Authentication / Identification (Based on `auth_mode`):**
   - **If `SSO_ONLY`:** User must click *"Sign in with Google"* (Google Identity Services). Frontend obtains a Google `credential` (JWT ID Token) and sends it to the backend. Backend verifies the token via `https://oauth2.googleapis.com/tokeninfo?id_token=<token>` to extract verified `email` and `name`.
   - **If `EMAIL_ONLY`:** User sees a simple form requiring `Name` and `Email` without needing to log in.
   - **If `BOTH`:** User can choose either *"Continue with Google"* or *"RSVP with Email"*.
3. **Submit / Update RSVP:**
   - User selects status (`Going`, `Maybe`, `Not Going`), optional dietary/notes field, and submits.
   - **Duplicate Handling:** If the same `email` + `event_id` already exists in Google Sheets, update the existing row instead of creating a duplicate entry.
   - Display confirmation screen with event summary and an *"Add to Google Calendar"* link.

---

## 3. System Architecture & Security Requirements

### 3.1 Zero-Secret Codebase (GitHub Actions Injection)
- **Strict Rule:** NO API keys, Sheet IDs, OAuth Client IDs, or Web App URLs may be hardcoded in source files or committed in `.env`.
- All environment variables must be stored in **GitHub Repository Secrets**:
  - `VITE_GOOGLE_CLIENT_ID`: Public OAuth 2.0 Client ID from Google Cloud Console.
  - `VITE_API_BASE_URL`: Deployed Google Apps Script Web App URL.
- During deployment, `.github/workflows/deploy.yml` injects these secrets into the build environment (`npm run build`) and deploys the `dist/` artifact to GitHub Pages.

### 3.2 Serverless Backend (Google Apps Script)
Because GitHub Pages serves static client-side code, direct Google Sheets API calls from the browser would expose credentials. Therefore, a Google Apps Script (`backend/Code.gs`) bound to the database Google Sheet handles all read/write logic:
- **Spreadsheet ID** is stored inside Apps Script `PropertiesService` (Script Properties), never in frontend code.
- **Endpoints (`doGet` & `doPost`):**
  - `GET ?action=getEvent&eventId=<id>`: Returns public event details & current headcount.
  - `POST action=submitRsvp`: Validates payload (and verifies Google ID token if `SSO_ONLY`), checks capacity, upserts row in `RSVPs` sheet.
  - `POST action=adminListEvents`: Verifies Admin Google ID token, returns all events & stats.
  - `POST action=adminCreateEvent`: Verifies Admin Google ID token, appends new row to `Events` sheet.
  - `POST action=adminUpdateEvent`: Verifies Admin Google ID token, updates `status` or `auth_mode`.

---

## 4. Database Schema (Google Sheets)

Create a Google Sheet with three tabs:

1. **`Admins`**
   - Columns: `email` | `role` | `added_at`
2. **`Events`**
   - Columns: `event_id` | `event_name` | `event_date` | `event_time` | `location` | `description` | `auth_mode` | `max_capacity` | `status` | `created_by` | `created_at`
3. **`RSVPs`**
   - Columns: `rsvp_id` | `event_id` | `attendee_name` | `attendee_email` | `auth_method` (`GOOGLE_SSO` | `EMAIL_GUEST`) | `rsvp_status` (`GOING` | `MAYBE` | `NOT_GOING`) | `notes` | `updated_at`

---

## 5. Technical Stack & Deliverables for Antigravity
1. **Frontend (`/src`):**
   - React + Vite + Tailwind CSS (configured with `base: './'` or repo subpath for GitHub Pages).
   - HashRouter (`/#/event/:eventId`, `/#/admin`) to prevent 404 refresh issues on GitHub Pages.
   - Google Identity Services (`@react-oauth/google` or native GSI script) integration.
2. **Backend (`/backend/Code.gs`):**
   - Complete, copy-pasteable Google Apps Script code with CORS headers handled properly (`ContentService` JSON responses), token verification, concurrency lock (`LockService.getScriptLock()`) to prevent race conditions during simultaneous RSVPs, and auto-sheet initialization.
3. **CI/CD (`/.github/workflows/deploy.yml`):**
   - Automated workflow triggering on push to `main`, injecting GitHub Secrets, building the frontend, and deploying to `gh-pages`.
4. **Documentation (`README.md`):**
   - Step-by-step setup guide for Google Cloud OAuth, Google Sheets + Apps Script deployment, and GitHub Secrets configuration.

---

## 6. Acceptance Criteria
- [ ] Zero secrets or credentials exist anywhere in the Git repository.
- [ ] Admin can log in via Google SSO, create an event, and choose between `SSO_ONLY`, `EMAIL_ONLY`, or `BOTH`.
- [ ] Public event URL renders properly on GitHub Pages (including direct page reloads via HashRouter).
- [ ] Submitting an RSVP writes/updates data cleanly in Google Sheets without duplicate rows for the same email.
- [ ] Unauthorized emails cannot access Admin endpoints even if they manipulate frontend state.

```

---

### 2. Fail `README.md`

Salin kandungan di bawah dan simpan sebagai `README.md` dalam direktori utama projek anda:

```markdown
# Multi-Event RSVP SaaS (Serverless)

A lightweight, serverless Multi-Event RSVP web application hosted on **GitHub Pages**, powered by **Google Sheets** as the database, **Google Apps Script** as the serverless API proxy, and **Google Identity Services (SSO)** for authentication.

## Key Features
- **Multi-Event Management:** Admins can create, open/close, and monitor multiple events from a single dashboard.
- **Flexible Attendee Auth:** Per-event configuration supporting **Google SSO Only**, **Email-Only (No Login)**, or **Both**.
- **100% Serverless & Zero-Cost:** Runs entirely on GitHub Pages + Google Workspace free tier.
- **Zero-Secret Repository:** All environment variables and API endpoints are injected at build time via **GitHub Actions Secrets**.

---

## Architecture Overview

```text
[Browser / GitHub Pages SPA]
       │
       ├──► Google Identity Services (Obtains Google ID Token)
       │
       └──► HTTPS POST/GET ──► [Google Apps Script Web App]
                                      │
                                      ├──► Verifies Google ID Token
                                      ├──► Applies LockService (Concurrency Safe)
                                      └──► Reads/Writes to [Google Sheets DB]

```

---

## Setup & Deployment Guide

### Step 1: Google Cloud Console (Google SSO Setup)

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create a new project.
2. Navigate to **APIs & Services > OAuth consent screen**, select **External**, and fill in the required app details.
3. Navigate to **Credentials > Create Credentials > OAuth client ID** (Application type: **Web application**).
4. Under **Authorized JavaScript origins**, add:
* `http://localhost:5173` (for local testing)
* `https://<your-github-username>.github.io` (for production)


5. Copy the generated **Client ID** (you will add this to GitHub Secrets later).

### Step 2: Google Sheets & Serverless Backend Setup

1. Create a new **Google Sheet** (e.g., `RSVP_SaaS_Database`).
2. Open **Extensions > Apps Script**.
3. Copy the contents of `backend/Code.gs` into the Apps Script editor and save.
4. Run the `setupSheets()` function once in the editor to automatically create the `Admins`, `Events`, and `RSVPs` tabs with headers.
5. Add your admin email address to the first row under the `email` column in the `Admins` tab.
6. Click **Deploy > New deployment**:
* **Select type:** Web app
* **Execute as:** Me (your Google account)
* **Who has access:** Anyone


7. Authorize the script permissions and copy the **Web App URL** (`https://script.google.com/macros/s/.../exec`).

### Step 3: Configure GitHub Actions Secrets

To ensure **zero secrets exist in your codebase**, store all configuration keys in GitHub Secrets:

1. Go to your GitHub repository **Settings > Secrets and variables > Actions**.
2. Click **New repository secret** and add the following secrets:
* `VITE_GOOGLE_CLIENT_ID`: Your Google OAuth Client ID from Step 1.
* `VITE_API_BASE_URL`: Your Google Apps Script Web App URL from Step 2.


3. Ensure `.env` and `.env.local` are listed in `.gitignore`.

### Step 4: Deploy to GitHub Pages

1. Go to repository **Settings > Pages**.
2. Under **Build and deployment > Source**, select **GitHub Actions**.
3. Push your code to the `main` branch. The `.github/workflows/deploy.yml` pipeline will automatically build the app with your injected secrets and deploy it to GitHub Pages.

---

## Local Development

1. Clone the repository:
```bash
git clone [https://github.com/](https://github.com/)<your-username>/<your-repo>.git
cd <your-repo>

```


2. Install dependencies:
```bash
npm install

```


3. Create an untracked `.env.local` file for local testing only:
```env
VITE_GOOGLE_CLIENT_ID=your_google_client_id_here
VITE_API_BASE_URL=your_gas_web_app_url_here

```


4. Start the development server:
```bash
npm run dev

```



---

## Security Notes

* **No Hardcoded Keys:** Never commit `.env` files or paste API URLs/Client IDs directly into source files.
* **Server-Side Token Verification:** The Google Apps Script backend verifies every Google SSO `id_token` directly with Google's `tokeninfo` endpoint before granting admin privileges or recording SSO-verified RSVPs.
* **Spreadsheet Isolation:** The Google Sheet ID is never exposed to the client; only the bound Apps Script has read/write access.

```

---

### Cara Menggunakan dengan Antigravity
1. Cipta folder projek baharu (contohnya `rsvp-saas`) dan buka dalam **Antigravity**.
2. Simpan kedua-dua fail **`idea.md`** dan **`README.md`** di atas ke dalam *root folder* tersebut.
3. Berikan *prompt* ringkas ini kepada Antigravity:
   > *"Read `idea.md` and `README.md`. Scaffold and implement the complete project structure including the frontend SPA, `backend/Code.gs`, `.gitignore`, and `.github/workflows/deploy.yml` strictly following all security and functional requirements in `idea.md`."*

```
