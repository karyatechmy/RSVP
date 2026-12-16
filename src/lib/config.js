/**
 * Runtime configuration injected at build time via Vite / GitHub Actions Secrets.
 * Zero secrets or URLs are hardcoded in the repository.
 */
export const config = {
  googleClientId: (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim(),
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '').trim(),
};

export const USER_SESSION_KEY = 'rsvp_user_token';

export function hasApiConfig() {
  return Boolean(config.apiBaseUrl);
}

export function hasGoogleConfig() {
  return Boolean(config.googleClientId);
}
