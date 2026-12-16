import { config } from './config';

function assertApiUrl() {
  if (!config.apiBaseUrl) {
    throw new Error(
      'API endpoint belum dikonfigurasi. Tetapkan VITE_API_BASE_URL dalam GitHub Secrets atau .env.local.'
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
    throw new Error('Respons pelayan tidak sah. Sila semak deployment Google Apps Script.');
  }
  if (!data.ok) {
    throw new Error(data.error || 'Permintaan gagal');
  }
  return data;
}

/**
 * Public GET: Fetch active public events list.
 */
export async function listPublicEvents() {
  const baseUrl = assertApiUrl();
  const url = `${baseUrl}?action=listPublicEvents`;
  const res = await fetch(url, { method: 'GET', redirect: 'follow' });
  return parseGasResponse(res);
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
 * Public GET: Validate a speaker/guest dynamic invite token and fetch prefill data.
 */
export async function getSpeakerInvite(token) {
  const baseUrl = assertApiUrl();
  const url = `${baseUrl}?action=getSpeakerInvite&token=${encodeURIComponent(token)}`;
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

export function adminGetDashboard(idToken) {
  return postAction('adminListEvents', { idToken });
}

export function adminListEvents(idToken) {
  return adminGetDashboard(idToken);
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

export function adminAddAdmin(idToken, email) {
  return postAction('adminAddAdmin', { idToken, email });
}

export function adminRemoveAdmin(idToken, email) {
  return postAction('adminRemoveAdmin', { idToken, email });
}

export function adminAddSpeaker(idToken, speaker) {
  return postAction('adminAddSpeaker', { idToken, speaker });
}

export function adminRemoveSpeaker(idToken, speakerId) {
  return postAction('adminRemoveSpeaker', { idToken, speakerId });
}

export function adminCreateSpeakerInvite(idToken, payload) {
  return postAction('adminCreateSpeakerInvite', { idToken, ...payload });
}

export function adminRevokeSpeakerInvite(idToken, inviteId) {
  return postAction('adminRevokeSpeakerInvite', { idToken, inviteId });
}

export function submitSpeakerInvite(token, speaker) {
  return postAction('submitSpeakerInvite', { token, speaker });
}
