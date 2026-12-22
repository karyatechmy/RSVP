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
 * Shared POST helper for RSVP API.
 * Uses `application/json` when talking to the CORS reverse proxy,
 * and falls back to `text/plain;charset=utf-8` only for direct GAS URLs.
 */
async function postAction(action, payload = {}) {
  const baseUrl = assertApiUrl();
  const isDirectGas = /^https:\/\/script\.google(usercontent)?\.com\//i.test(baseUrl);
  const res = await fetch(baseUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': isDirectGas ? 'text/plain;charset=utf-8' : 'application/json;charset=utf-8',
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

export function adminPreviewEvent(idToken, eventId) {
  return postAction('adminPreviewEvent', { idToken, eventId });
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

export function adminAddAdmin(idToken, email, role = 'ADMIN') {
  return postAction('adminAddAdmin', { idToken, email, role });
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

export function adminVoteTopic(idToken, speakerId, vote, comment = '') {
  return postAction('adminVoteTopic', { idToken, speakerId, vote, comment });
}

export function adminUpdateSpeakerTopicType(idToken, speakerId, topicType) {
  return postAction('adminUpdateSpeakerTopicType', { idToken, speakerId, topicType });
}

export function adminToggleTopicAttendeeVote(idToken, speakerId, enabled) {
  return postAction('adminToggleTopicAttendeeVote', { idToken, speakerId, enabled });
}

export function adminCreateSpecialQr(idToken, eventId, title, points) {
  return postAction('adminCreateSpecialQr', { idToken, eventId, title, points });
}

export function adminToggleSpecialQr(idToken, qrId, status) {
  return postAction('adminToggleSpecialQr', { idToken, qrId, status });
}

export function userGetPoints(idToken) {
  return postAction('userGetPoints', { idToken });
}

export function userUpdateProfile(idToken, profile) {
  return postAction('userUpdateProfile', { idToken, profile });
}

export function adminUpdateUserProfile(idToken, email, profile) {
  return postAction('adminUpdateUserProfile', { idToken, email, profile });
}

export function adminAdjustUserPoints(idToken, email, points, reason) {
  return postAction('adminAdjustUserPoints', { idToken, email, points, reason });
}

export function adminSyncRsvpUsers(idToken) {
  return postAction('adminSyncRsvpUsers', { idToken });
}

export function adminGetExportApiKeys(idToken) {
  return postAction('adminGetExportApiKeys', { idToken });
}

export function adminGenerateExportApiKey(idToken) {
  return postAction('adminGenerateExportApiKey', { idToken });
}

export function adminRevokeExportApiKey(idToken, keyHash) {
  return postAction('adminRevokeExportApiKey', { idToken, keyHash });
}

export function userCheckinEvent(idToken, eventId) {
  return postAction('userCheckinEvent', { idToken, eventId });
}

export function userClaimSpecialQr(idToken, qrId) {
  return postAction('userClaimSpecialQr', { idToken, qrId });
}

export function userVoteTopic(idToken, speakerId, vote, comment) {
  return postAction('userVoteTopic', { idToken, speakerId, vote, comment });
}

export function getEventVoteStatus(idToken, eventId) {
  return postAction('getEventVoteStatus', { idToken, eventId });
}

export function userVoteAttendeeItem(idToken, eventId, targetType, targetId, rating) {
  return postAction('userVoteAttendeeItem', { idToken, eventId, targetType, targetId, rating });
}

export function adminAddProduct(idToken, product) {
  return postAction('adminAddProduct', { idToken, product });
}

export function adminToggleProduct(idToken, productId, status) {
  return postAction('adminToggleProduct', { idToken, productId, status });
}

export function adminRemoveProduct(idToken, productId) {
  return postAction('adminRemoveProduct', { idToken, productId });
}
