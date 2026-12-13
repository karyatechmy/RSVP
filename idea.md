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
