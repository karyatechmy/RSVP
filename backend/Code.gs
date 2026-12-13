/**
 * Multi-Event RSVP SaaS — Google Apps Script Serverless Backend
 *
 * Security Model:
 * - Spreadsheet ID is read from Script Properties (`SPREADSHEET_ID`) or the bound ActiveSpreadsheet.
 * - Optional `GOOGLE_CLIENT_ID` Script Property enforces strict OAuth `aud` claim verification.
 * - Admin endpoints verify the Google ID Token via Google's `tokeninfo` endpoint AND check the
 *   `Admins` whitelist sheet on every request.
 * - Write operations acquire `LockService.getScriptLock()` to prevent race conditions.
 */

var SHEET_NAMES = {
  ADMINS: 'Admins',
  EVENTS: 'Events',
  RSVPS: 'RSVPs',
};

var HEADERS = {
  Admins: ['email', 'role', 'added_at'],
  Events: [
    'event_id',
    'event_name',
    'event_date',
    'event_time',
    'location',
    'description',
    'auth_mode',
    'max_capacity',
    'status',
    'created_by',
    'created_at',
  ],
  RSVPs: [
    'rsvp_id',
    'event_id',
    'attendee_name',
    'attendee_email',
    'auth_method',
    'rsvp_status',
    'notes',
    'updated_at',
  ],
};

var VALID_AUTH_MODES = ['SSO_ONLY', 'EMAIL_ONLY', 'BOTH'];
var VALID_EVENT_STATUSES = ['ACTIVE', 'CLOSED'];
var VALID_RSVP_STATUSES = ['GOING', 'MAYBE', 'NOT_GOING'];

/**
 * Run this once manually from the Apps Script Editor to initialize all tabs and headers.
 */
function setupDatabase() {
  var ss = getSpreadsheet_();
  ensureDatabaseReady_(ss);
  Logger.log('Database initialized for spreadsheet: ' + ss.getName() + ' (' + ss.getId() + ')');
}

/**
 * HTTP GET handler
 * - ?action=health
 * - ?action=getEvent&eventId=<id>
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var action = params.action || 'health';

    if (action === 'health') {
      return jsonResponse_({ ok: true, service: 'Multi-Event RSVP SaaS API', timestamp: new Date().toISOString() });
    }

    var ss = getSpreadsheet_();
    ensureDatabaseReady_(ss);

    if (action === 'getEvent') {
      var eventId = (params.eventId || '').trim();
      if (!eventId) {
        return jsonResponse_({ ok: false, error: 'Missing required parameter: eventId' });
      }
      return jsonResponse_(handleGetEvent_(ss, eventId));
    }

    return jsonResponse_({ ok: false, error: 'Unknown GET action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || 'Internal server error' });
  }
}

/**
 * HTTP POST handler
 * Note: Frontend sends `Content-Type: text/plain;charset=utf-8` with JSON body
 * so browsers do not trigger CORS preflight OPTIONS requests (which GAS does not support).
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: 'Empty request body' });
    }

    var body = JSON.parse(e.postData.contents);
    var action = body.action;
    if (!action) {
      return jsonResponse_({ ok: false, error: 'Missing action in request body' });
    }

    var ss = getSpreadsheet_();
    ensureDatabaseReady_(ss);

    switch (action) {
      case 'submitRsvp':
        return jsonResponse_(withLock_(function () {
          return handleSubmitRsvp_(ss, body);
        }));

      case 'adminListEvents':
        return jsonResponse_(handleAdminListEvents_(ss, body));

      case 'adminCreateEvent':
        return jsonResponse_(withLock_(function () {
          return handleAdminCreateEvent_(ss, body);
        }));

      case 'adminUpdateEvent':
        return jsonResponse_(withLock_(function () {
          return handleAdminUpdateEvent_(ss, body);
        }));

      case 'adminGetRsvps':
        return jsonResponse_(handleAdminGetRsvps_(ss, body));

      default:
        return jsonResponse_({ ok: false, error: 'Unknown POST action: ' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || 'Internal server error' });
  }
}

/* ============================================================================
 * Public Handlers
 * ========================================================================== */

function handleGetEvent_(ss, eventId) {
  var events = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var eventRow = null;
  for (var i = 0; i < events.length; i++) {
    if (String(events[i].event_id).trim() === eventId) {
      eventRow = events[i];
      break;
    }
  }

  if (!eventRow) {
    return { ok: false, error: 'Event not found' };
  }

  var counts = getEventRsvpCounts_(ss, eventId);

  return {
    ok: true,
    event: {
      event_id: String(eventRow.event_id),
      event_name: String(eventRow.event_name),
      event_date: formatSheetDate_(eventRow.event_date),
      event_time: formatSheetTime_(eventRow.event_time),
      location: String(eventRow.location || ''),
      description: String(eventRow.description || ''),
      auth_mode: String(eventRow.auth_mode || 'BOTH'),
      max_capacity: Number(eventRow.max_capacity || 0),
      status: String(eventRow.status || 'ACTIVE'),
    },
    counts: counts,
  };
}

function handleSubmitRsvp_(ss, body) {
  var eventId = String(body.eventId || '').trim();
  var rsvpStatus = String(body.rsvpStatus || '').trim().toUpperCase();
  var notes = String(body.notes || '').trim().slice(0, 500);

  if (!eventId) {
    return { ok: false, error: 'Missing eventId' };
  }
  if (VALID_RSVP_STATUSES.indexOf(rsvpStatus) === -1) {
    return { ok: false, error: 'Invalid rsvpStatus. Must be GOING, MAYBE, or NOT_GOING.' };
  }

  var events = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var eventRow = null;
  for (var i = 0; i < events.length; i++) {
    if (String(events[i].event_id).trim() === eventId) {
      eventRow = events[i];
      break;
    }
  }

  if (!eventRow) {
    return { ok: false, error: 'Event not found' };
  }
  if (String(eventRow.status).toUpperCase() !== 'ACTIVE') {
    return { ok: false, error: 'This event is closed and no longer accepting RSVPs.' };
  }

  var authMode = String(eventRow.auth_mode || 'BOTH').toUpperCase();
  var attendeeName = '';
  var attendeeEmail = '';
  var authMethod = '';

  if (body.idToken) {
    if (authMode === 'EMAIL_ONLY') {
      return { ok: false, error: 'This event only accepts Email guest RSVPs.' };
    }
    var verifiedUser = verifyGoogleIdToken_(body.idToken);
    attendeeEmail = verifiedUser.email.toLowerCase();
    attendeeName = String(body.attendeeName || verifiedUser.name || attendeeEmail.split('@')[0]).trim();
    authMethod = 'GOOGLE_SSO';
  } else {
    if (authMode === 'SSO_ONLY') {
      return { ok: false, error: 'Google Sign-In is required to RSVP for this event.' };
    }
    attendeeName = String(body.attendeeName || '').trim();
    attendeeEmail = String(body.attendeeEmail || '').trim().toLowerCase();
    if (!attendeeName || attendeeName.length < 2) {
      return { ok: false, error: 'Please enter your full name.' };
    }
    if (!isValidEmail_(attendeeEmail)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    authMethod = 'EMAIL_GUEST';
  }

  var rsvpSheet = ss.getSheetByName(SHEET_NAMES.RSVPS);
  var data = rsvpSheet.getDataRange().getValues();
  var existingRowIndex = -1;
  var existingPreviousStatus = '';
  var goingCount = 0;

  // Row 0 is headers:
  // [0]=rsvp_id, [1]=event_id, [2]=attendee_name, [3]=attendee_email, [4]=auth_method, [5]=rsvp_status, [6]=notes, [7]=updated_at
  for (var r = 1; r < data.length; r++) {
    var rowEventId = String(data[r][1]).trim();
    var rowEmail = String(data[r][3]).trim().toLowerCase();
    var rowStatus = String(data[r][5]).trim().toUpperCase();

    if (rowEventId === eventId) {
      if (rowStatus === 'GOING') {
        goingCount++;
      }
      if (rowEmail === attendeeEmail) {
        existingRowIndex = r + 1; // 1-based sheet row
        existingPreviousStatus = rowStatus;
      }
    }
  }

  var maxCapacity = Number(eventRow.max_capacity || 0);
  var isNewlyGoing = rsvpStatus === 'GOING' && existingPreviousStatus !== 'GOING';
  if (maxCapacity > 0 && isNewlyGoing && goingCount >= maxCapacity) {
    return { ok: false, error: 'Sorry, this event has reached its maximum capacity (' + maxCapacity + ').' };
  }

  var nowIso = new Date().toISOString();
  var rsvpId = existingRowIndex > 0 ? String(data[existingRowIndex - 1][0]) : Utilities.getUuid();
  var rowValues = [
    rsvpId,
    eventId,
    attendeeName,
    attendeeEmail,
    authMethod,
    rsvpStatus,
    notes,
    nowIso,
  ];

  if (existingRowIndex > 0) {
    rsvpSheet.getRange(existingRowIndex, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    rsvpSheet.appendRow(rowValues);
  }

  var updatedCounts = getEventRsvpCounts_(ss, eventId);

  return {
    ok: true,
    updated: existingRowIndex > 0,
    rsvp: {
      rsvp_id: rsvpId,
      event_id: eventId,
      attendee_name: attendeeName,
      attendee_email: attendeeEmail,
      auth_method: authMethod,
      rsvp_status: rsvpStatus,
      notes: notes,
      updated_at: nowIso,
    },
    counts: updatedCounts,
  };
}

/* ============================================================================
 * Admin Handlers (Protected by Google ID Token + Admins Whitelist)
 * ========================================================================== */

function handleAdminListEvents_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  var events = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var rsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);

  var countsByEvent = {};
  for (var i = 0; i < rsvps.length; i++) {
    var evId = String(rsvps[i].event_id).trim();
    if (!countsByEvent[evId]) {
      countsByEvent[evId] = { going: 0, maybe: 0, notGoing: 0, total: 0 };
    }
    var st = String(rsvps[i].rsvp_status).toUpperCase();
    if (st === 'GOING') countsByEvent[evId].going++;
    else if (st === 'MAYBE') countsByEvent[evId].maybe++;
    else if (st === 'NOT_GOING') countsByEvent[evId].notGoing++;
    countsByEvent[evId].total++;
  }

  var result = [];
  for (var j = events.length - 1; j >= 0; j--) {
    var ev = events[j];
    var id = String(ev.event_id).trim();
    result.push({
      event_id: id,
      event_name: String(ev.event_name),
      event_date: formatSheetDate_(ev.event_date),
      event_time: formatSheetTime_(ev.event_time),
      location: String(ev.location || ''),
      description: String(ev.description || ''),
      auth_mode: String(ev.auth_mode || 'BOTH'),
      max_capacity: Number(ev.max_capacity || 0),
      status: String(ev.status || 'ACTIVE'),
      created_by: String(ev.created_by || ''),
      created_at: String(ev.created_at || ''),
      counts: countsByEvent[id] || { going: 0, maybe: 0, notGoing: 0, total: 0 },
    });
  }

  return {
    ok: true,
    admin: admin,
    events: result,
    spreadsheetUrl: ss.getUrl(),
  };
}

function handleAdminCreateEvent_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  var payload = body.event || {};

  var eventName = String(payload.event_name || '').trim();
  if (!eventName) {
    return { ok: false, error: 'Event name is required.' };
  }

  var rawSlug = String(payload.event_id || eventName).trim().toLowerCase();
  var eventId = rawSlug
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  if (!eventId) {
    eventId = 'event-' + Utilities.getUuid().slice(0, 8);
  }

  var existingEvents = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  for (var i = 0; i < existingEvents.length; i++) {
    if (String(existingEvents[i].event_id).trim().toLowerCase() === eventId) {
      return { ok: false, error: 'Event ID "' + eventId + '" already exists. Please choose another slug.' };
    }
  }

  var authMode = String(payload.auth_mode || 'BOTH').toUpperCase();
  if (VALID_AUTH_MODES.indexOf(authMode) === -1) {
    return { ok: false, error: 'Invalid auth_mode. Must be SSO_ONLY, EMAIL_ONLY, or BOTH.' };
  }

  var status = String(payload.status || 'ACTIVE').toUpperCase();
  if (VALID_EVENT_STATUSES.indexOf(status) === -1) {
    return { ok: false, error: 'Invalid status. Must be ACTIVE or CLOSED.' };
  }

  var maxCapacity = Math.max(0, parseInt(payload.max_capacity, 10) || 0);
  var nowIso = new Date().toISOString();

  var rowValues = [
    eventId,
    eventName,
    String(payload.event_date || '').trim(),
    String(payload.event_time || '').trim(),
    String(payload.location || '').trim(),
    String(payload.description || '').trim(),
    authMode,
    maxCapacity,
    status,
    admin.email,
    nowIso,
  ];

  ss.getSheetByName(SHEET_NAMES.EVENTS).appendRow(rowValues);

  return {
    ok: true,
    event: {
      event_id: eventId,
      event_name: eventName,
      event_date: String(payload.event_date || '').trim(),
      event_time: String(payload.event_time || '').trim(),
      location: String(payload.location || '').trim(),
      description: String(payload.description || '').trim(),
      auth_mode: authMode,
      max_capacity: maxCapacity,
      status: status,
      created_by: admin.email,
      created_at: nowIso,
      counts: { going: 0, maybe: 0, notGoing: 0, total: 0 },
    },
  };
}

function handleAdminUpdateEvent_(ss, body) {
  requireAdmin_(ss, body.idToken);
  var eventId = String(body.eventId || '').trim();
  var updates = body.updates || {};

  if (!eventId) {
    return { ok: false, error: 'Missing eventId' };
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.EVENTS);
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var targetRow = -1;

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === eventId) {
      targetRow = r + 1;
      break;
    }
  }

  if (targetRow === -1) {
    return { ok: false, error: 'Event not found' };
  }

  if (updates.status !== undefined) {
    var nextStatus = String(updates.status).toUpperCase();
    if (VALID_EVENT_STATUSES.indexOf(nextStatus) === -1) {
      return { ok: false, error: 'Invalid status' };
    }
    updates.status = nextStatus;
  }

  if (updates.auth_mode !== undefined) {
    var nextAuthMode = String(updates.auth_mode).toUpperCase();
    if (VALID_AUTH_MODES.indexOf(nextAuthMode) === -1) {
      return { ok: false, error: 'Invalid auth_mode' };
    }
    updates.auth_mode = nextAuthMode;
  }

  if (updates.max_capacity !== undefined) {
    updates.max_capacity = Math.max(0, parseInt(updates.max_capacity, 10) || 0);
  }

  var editableFields = [
    'event_name',
    'event_date',
    'event_time',
    'location',
    'description',
    'auth_mode',
    'max_capacity',
    'status',
  ];

  var rowArr = data[targetRow - 1];
  for (var i = 0; i < editableFields.length; i++) {
    var field = editableFields[i];
    if (updates[field] !== undefined) {
      var colIdx = headers.indexOf(field);
      if (colIdx !== -1) {
        rowArr[colIdx] = updates[field];
      }
    }
  }

  sheet.getRange(targetRow, 1, 1, rowArr.length).setValues([rowArr]);

  return { ok: true, eventId: eventId };
}

function handleAdminGetRsvps_(ss, body) {
  requireAdmin_(ss, body.idToken);
  var eventId = String(body.eventId || '').trim();
  if (!eventId) {
    return { ok: false, error: 'Missing eventId' };
  }

  var rsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var list = [];
  for (var i = rsvps.length - 1; i >= 0; i--) {
    if (String(rsvps[i].event_id).trim() === eventId) {
      list.push({
        rsvp_id: String(rsvps[i].rsvp_id),
        event_id: String(rsvps[i].event_id),
        attendee_name: String(rsvps[i].attendee_name),
        attendee_email: String(rsvps[i].attendee_email),
        auth_method: String(rsvps[i].auth_method),
        rsvp_status: String(rsvps[i].rsvp_status),
        notes: String(rsvps[i].notes || ''),
        updated_at: String(rsvps[i].updated_at || ''),
      });
    }
  }

  return { ok: true, rsvps: list };
}

/* ============================================================================
 * Auth & Security Helpers
 * ========================================================================== */

function verifyGoogleIdToken_(idToken) {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing Google ID token.');
  }

  var url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken);
  var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  var code = response.getResponseCode();

  if (code !== 200) {
    throw new Error('Invalid or expired Google ID token.');
  }

  var payload = JSON.parse(response.getContentText());
  var isVerified = payload.email_verified === true || payload.email_verified === 'true';
  if (!isVerified || !payload.email) {
    throw new Error('Google account email is not verified.');
  }

  var expectedClientId = PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID');
  if (expectedClientId && payload.aud !== expectedClientId) {
    throw new Error('Google ID token audience mismatch.');
  }

  return {
    email: String(payload.email).toLowerCase(),
    name: String(payload.name || ''),
    picture: String(payload.picture || ''),
  };
}

function requireAdmin_(ss, idToken) {
  var user = verifyGoogleIdToken_(idToken);
  var admins = getSheetObjects_(ss, SHEET_NAMES.ADMINS);

  for (var i = 0; i < admins.length; i++) {
    var adminEmail = String(admins[i].email || '').trim().toLowerCase();
    if (adminEmail && adminEmail === user.email) {
      return {
        email: user.email,
        name: user.name,
        picture: user.picture,
        role: String(admins[i].role || 'ADMIN'),
      };
    }
  }

  throw new Error('Access denied: ' + user.email + ' is not in the Admins whitelist.');
}

/* ============================================================================
 * Spreadsheet & Utility Helpers
 * ========================================================================== */

function getSpreadsheet_() {
  var propId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (propId) {
    return SpreadsheetApp.openById(propId);
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }
  throw new Error('No spreadsheet found. Bind this script to a Google Sheet or set SPREADSHEET_ID in Script Properties.');
}

function ensureDatabaseReady_(ss) {
  var tabNames = [SHEET_NAMES.ADMINS, SHEET_NAMES.EVENTS, SHEET_NAMES.RSVPS];
  for (var i = 0; i < tabNames.length; i++) {
    var name = tabNames[i];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      var headers = HEADERS[name];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  }
}

function getSheetObjects_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) {
    return [];
  }
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var rows = [];

  for (var r = 1; r < data.length; r++) {
    var rowObj = {};
    var hasValue = false;
    for (var c = 0; c < headers.length; c++) {
      var val = data[r][c];
      if (val !== '' && val !== null && val !== undefined) {
        hasValue = true;
      }
      rowObj[headers[c]] = val;
    }
    if (hasValue) {
      rows.push(rowObj);
    }
  }
  return rows;
}

function getEventRsvpCounts_(ss, eventId) {
  var rsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var counts = { going: 0, maybe: 0, notGoing: 0, total: 0 };
  for (var i = 0; i < rsvps.length; i++) {
    if (String(rsvps[i].event_id).trim() === eventId) {
      var st = String(rsvps[i].rsvp_status).toUpperCase();
      if (st === 'GOING') counts.going++;
      else if (st === 'MAYBE') counts.maybe++;
      else if (st === 'NOT_GOING') counts.notGoing++;
      counts.total++;
    }
  }
  return counts;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function formatSheetDate_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(val || '');
}

function formatSheetTime_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'HH:mm');
  }
  return String(val || '');
}
