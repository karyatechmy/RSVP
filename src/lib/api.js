import { config } from './config';

function assertApiUrl() {
  if (!config.apiBaseUrl) {
    throw new Error(
      'API endpoint is not configured. Set VITE_API_BASE_URL in GitHub Secrets or .env.local.'
    );
  }
  return config.apiBaseUrl;
}

async function parseGasResponse(response) {
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Unexpected response from server. Please check your Apps Script deployment.');
  }
  if (!data.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

/**
 * Public GET: Fetch event metadata and current RSVP counts.
 */
export async function getEvent(eventId) {
  const baseUrl = assertApiUrl();
  const url = `${baseUrl}?action=getEvent&eventId=${encodeURIComponent(eventId)}`;
  const res = await fetch(url, { method: 'GET', redirect: 'follow' });
  return parseGasResponse(res);
}

/**
 * Shared POST helper for Google Apps Script.
 * Uses `text/plain;charset=utf-8` so browsers do not send CORS preflight OPTIONS.
 */
async function postAction(action, payload = {}) {
  const baseUrl = assertApiUrl();
  const res = await fetch(baseUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({ action, ...payload }),
  });
  return parseGasResponse(res);
}

export function submitRsvp(payload) {
  return postAction('submitRsvp', payload);
}

export function adminListEvents(idToken) {
  return postAction('adminListEvents', { idToken });
}

export function adminCreateEvent(idToken, event) {
  return postAction('adminCreateEvent', { idToken, event });
}

export function adminUpdateEvent(idToken, eventId, updates) {
  return postAction('adminUpdateEvent', { idToken, eventId, updates });
}

export function adminGetRsvps(idToken, eventId) {
  return postAction('adminGetRsvps', { idToken, eventId });
}

export function adminSendWasapla(idToken, eventId, rsvpIds, customMessage = '') {
  return postAction('adminSendWasapla', { idToken, eventId, rsvpIds, customMessage });
}
