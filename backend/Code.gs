/**
 * Multi-Event RSVP SaaS — Google Apps Script Serverless Backend
 *
 * Security Model:
 * - Spreadsheet ID is read from Script Properties (`SPREADSHEET_ID`) or the bound ActiveSpreadsheet.
 * - Optional `GOOGLE_CLIENT_ID` Script Property enforces strict OAuth `aud` claim verification.
 * - Wasapla API credentials (`WASAPLA_MATCHING_URL`, `WASAPLA_API_KEY`, `WASAPLA_DOMAIN`)
 *   are stored strictly in Script Properties, never in frontend code.
 * - Admin endpoints verify the Google ID Token via Google's `tokeninfo` endpoint AND check the
 *   `Admins` whitelist sheet on every request. Emails not present in `Admins` are rejected.
 * - Role-Based Access Control (RBAC):
 *   - `SUPER_ADMIN`: Sees all events, all analytics/trends, user multi-event participation,
 *     and can add/remove `ADMIN` emails in the `Admins` whitelist.
 *   - `ADMIN`: Only sees and manages events where `created_by === admin.email`.
 * - Write operations acquire `LockService.getScriptLock()` to prevent race conditions.
 */

var SHEET_NAMES = {
  ADMINS: 'Admins',
  EVENTS: 'Events',
  RSVPS: 'RSVPs',
  SPEAKERS: 'Speakers',
  SPEAKER_INVITES: 'SpeakerInvites',
  TOPIC_VOTES: 'TopicVotes',
  SPECIAL_QRS: 'SpecialQRs',
  USER_POINTS: 'UserPoints',
  USERS: 'Users',
  PRODUCTS: 'Products',
  ATTENDEE_VOTES: 'AttendeeVotes',
};

var HEADERS = {
  Admins: ['email', 'role', 'added_at', 'added_by'],
  Events: [
    'event_id',
    'event_name',
    'event_date',
    'event_end_date',
    'event_time',
    'event_end_time',
    'location',
    'maps_url',
    'description',
    'auth_mode',
    'max_capacity',
    'status',
    'created_by',
    'created_at',
    'image_url',
    'auto_reply_wa',
    'extra_link',
    'wa_autoreply_template',
    'wa_blast_template',
    'speakers',
  ],
  RSVPs: [
    'rsvp_id',
    'event_id',
    'attendee_name',
    'attendee_email',
    'attendee_phone',
    'attendee_picture',
    'auth_method',
    'rsvp_status',
    'notes',
    'updated_at',
    'wa_sent_at',
  ],
  Speakers: [
    'speaker_id',
    'name',
    'title',
    'bio',
    'image_url',
    'speaker_type',
    'topic_type',
    'presentation_title',
    'presentation_description',
    'presentation_slide_url',
    'presentation_video_url',
    'poster_url',
    'attendee_vote_enabled',
    'created_by',
    'created_at',
    'updated_at',
  ],
  SpeakerInvites: [
    'invite_id',
    'token_hash',
    'invite_type',
    'topic_type',
    'event_id',
    'label',
    'status',
    'expires_at',
    'used_at',
    'speaker_id',
    'created_by',
    'created_at',
  ],
  TopicVotes: [
    'vote_id',
    'speaker_id',
    'voter_email',
    'voter_role',
    'vote',
    'comment',
    'updated_at',
  ],
  SpecialQRs: [
    'qr_id',
    'event_id',
    'title',
    'points',
    'status',
    'created_by',
    'created_at',
  ],
  UserPoints: [
    'tx_id',
    'user_email',
    'user_name',
    'event_id',
    'source_type',
    'source_id',
    'points',
    'description',
    'created_at',
  ],
  Users: [
    'user_id',
    'email',
    'name',
    'phone',
    'organization',
    'job_title',
    'picture',
    'bio',
    'role',
    'total_points',
    'created_at',
    'updated_at',
  ],
  Products: [
    'product_id',
    'name',
    'description',
    'image_url',
    'url',
    'event_id',
    'status',
    'total_rate',
    'created_by',
    'created_at',
    'updated_at',
  ],
  AttendeeVotes: [
    'vote_id',
    'event_id',
    'voter_email',
    'voter_name',
    'target_type',
    'target_id',
    'rating',
    'created_at',
  ],
};

var VALID_USER_ROLES = ['USER', 'PANEL'];

var VALID_INVITE_TYPES = ['SPEAKER', 'GUEST'];
var VALID_TOPIC_TYPES = ['VOTE', 'KHAS'];
var VALID_VOTES = ['APPROVE', 'REJECT'];

var VALID_AUTH_MODES = ['SSO_ONLY', 'EMAIL_ONLY', 'BOTH'];
var VALID_EVENT_STATUSES = ['DRAFT', 'ACTIVE', 'CLOSED'];
var VALID_RSVP_STATUSES = ['GOING', 'MAYBE', 'NOT_GOING'];
var VALID_ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'PANEL', 'COMMITTEE'];

function isPanelOnlyRole_(role) {
  var r = String(role || '').trim().toUpperCase();
  return r === 'PANEL' || r === 'COMMITTEE';
}

/**
 * Run this once manually from the Apps Script Editor to initialize or migrate tabs and headers.
 */
function setupDatabase() {
  var ss = getSpreadsheet_();
  ensureDatabaseReady_(ss, true);
  var syncRes = syncRsvpsToUsers_(ss, null);
  invalidatePublicCache_();
  Logger.log(
    'Database initialized/migrated for spreadsheet: ' +
      ss.getName() +
      ' (' +
      ss.getId() +
      '). Synced users: ' +
      syncRes.createdUsers +
      ', awarded RSVP points: ' +
      syncRes.awardedPoints
  );
}

/**
 * HTTP GET handler
 * - ?action=health
 * - ?action=getEvent&eventId=<id>
 * - ?action=listPublicEvents
 */
function doGet(e) {
  var params = (e && e.parameter) || {};
  try {
    var action = params.action || 'health';

    if (action === 'health') {
      return jsonResponse_({ ok: true, service: 'Multi-Event RSVP SaaS API', timestamp: new Date().toISOString() });
    }

    var ss = getSpreadsheet_();
    ensureDatabaseReady_(ss);

    if (action === 'getEvent' || action === 'apiEvent') {
      var eventId = (params.eventId || '').trim();
      if (!eventId) {
        return jsonResponse_({ ok: false, error: 'Missing required parameter: eventId' });
      }
      return jsonResponse_(handleGetEvent_(ss, eventId));
    }

    if (action === 'listPublicEvents' || action === 'apiEvents') {
      var limit = parseInt(params.limit, 10) || 0;
      return jsonResponse_(handleListPublicEvents_(ss, limit));
    }

    if (action === 'apiSpeakers') {
      var speakerId = (params.speakerId || '').trim();
      return jsonResponse_(handleApiSpeakers_(ss, speakerId));
    }

    if (action === 'apiProfile') {
      var userId = (params.userId || '').trim();
      if (!userId) {
        return jsonResponse_({ ok: false, error: 'Missing required parameter: userId' });
      }
      return jsonResponse_(handleApiPublicProfile_(ss, userId));
    }

    if (action === 'publicRsvp' || action === 'apiPublicRsvp') {
      return jsonResponse_(handlePublicRsvpExport_(ss, params));
    }

    if (action === 'getSpeakerInvite') {
      var inviteToken = (params.token || '').trim();
      if (!inviteToken) {
        return jsonResponse_({ ok: false, error: 'Missing required parameter: token' });
      }
      return jsonResponse_(handleGetSpeakerInvite_(ss, inviteToken));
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

      case 'submitSpeakerInvite':
        return jsonResponse_(withLock_(function () {
          return handleSubmitSpeakerInvite_(ss, body);
        }));

      case 'userGetPoints':
        return jsonResponse_(withLock_(function () {
          return handleUserGetPoints_(ss, body);
        }));

      case 'userUpdateProfile':
        return jsonResponse_(withLock_(function () {
          return handleUserUpdateProfile_(ss, body);
        }));

      case 'userCheckinEvent':
        return jsonResponse_(withLock_(function () {
          return handleUserCheckinEvent_(ss, body);
        }));

      case 'userClaimSpecialQr':
        return jsonResponse_(withLock_(function () {
          return handleUserClaimSpecialQr_(ss, body);
        }));

      case 'userVoteTopic':
        return jsonResponse_(withLock_(function () {
          return handleUserVoteTopic_(ss, body);
        }));

      case 'getEventVoteStatus':
        return jsonResponse_(handleGetEventVoteStatus_(ss, body));

      case 'userVoteAttendeeItem':
        return jsonResponse_(withLock_(function () {
          return handleUserVoteAttendeeItem_(ss, body);
        }));

      case 'adminListEvents':
      case 'adminGetDashboard':
        return jsonResponse_(handleAdminGetDashboard_(ss, body));

      case 'adminPreviewEvent':
        return jsonResponse_(handleAdminPreviewEvent_(ss, body));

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

      case 'adminSendWasapla':
        return jsonResponse_(withLock_(function () {
          return handleAdminSendWasapla_(ss, body);
        }));

      case 'adminAddAdmin':
        return jsonResponse_(withLock_(function () {
          return handleAdminAddAdmin_(ss, body);
        }));

      case 'adminRemoveAdmin':
        return jsonResponse_(withLock_(function () {
          return handleAdminRemoveAdmin_(ss, body);
        }));

      case 'adminAddSpeaker':
        return jsonResponse_(withLock_(function () {
          return handleAdminAddSpeaker_(ss, body);
        }));

      case 'adminRemoveSpeaker':
        return jsonResponse_(withLock_(function () {
          return handleAdminRemoveSpeaker_(ss, body);
        }));

      case 'adminCreateSpeakerInvite':
        return jsonResponse_(withLock_(function () {
          return handleAdminCreateSpeakerInvite_(ss, body);
        }));

      case 'adminRevokeSpeakerInvite':
        return jsonResponse_(withLock_(function () {
          return handleAdminRevokeSpeakerInvite_(ss, body);
        }));

      case 'adminVoteTopic':
        return jsonResponse_(withLock_(function () {
          return handleAdminVoteTopic_(ss, body);
        }));

      case 'adminUpdateSpeakerTopicType':
        return jsonResponse_(withLock_(function () {
          return handleAdminUpdateSpeakerTopicType_(ss, body);
        }));

      case 'adminToggleTopicAttendeeVote':
        return jsonResponse_(withLock_(function () {
          return handleAdminToggleTopicAttendeeVote_(ss, body);
        }));

      case 'adminCreateSpecialQr':
        return jsonResponse_(withLock_(function () {
          return handleAdminCreateSpecialQr_(ss, body);
        }));

      case 'adminToggleSpecialQr':
        return jsonResponse_(withLock_(function () {
          return handleAdminToggleSpecialQr_(ss, body);
        }));

      case 'adminUpdateUserProfile':
        return jsonResponse_(withLock_(function () {
          return handleAdminUpdateUserProfile_(ss, body);
        }));

      case 'adminAdjustUserPoints':
        return jsonResponse_(withLock_(function () {
          return handleAdminAdjustUserPoints_(ss, body);
        }));

      case 'adminSyncRsvpUsers':
        return jsonResponse_(withLock_(function () {
          return handleAdminSyncRsvpUsers_(ss, body);
        }));

      case 'adminGetExportApiKeys':
        return jsonResponse_(handleAdminGetExportApiKeys_(ss, body));

      case 'adminGenerateExportApiKey':
        return jsonResponse_(withLock_(function () {
          return handleAdminGenerateExportApiKey_(ss, body);
        }));

      case 'adminRevokeExportApiKey':
        return jsonResponse_(withLock_(function () {
          return handleAdminRevokeExportApiKey_(ss, body);
        }));

      case 'adminAddProduct':
        return jsonResponse_(withLock_(function () {
          return handleAdminAddProduct_(ss, body);
        }));

      case 'adminToggleProduct':
        return jsonResponse_(withLock_(function () {
          return handleAdminToggleProduct_(ss, body);
        }));

      case 'adminRemoveProduct':
        return jsonResponse_(withLock_(function () {
          return handleAdminRemoveProduct_(ss, body);
        }));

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

function handleListPublicEvents_(ss, limit) {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('public_events_v1');
  if (cached) {
    try {
      var parsed = JSON.parse(cached);
      if (limit > 0 && parsed.events) {
        parsed.events = parsed.events.slice(0, limit);
      }
      return parsed;
    } catch (e) {}
  }

  var events = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var rsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var speakersData = getSpeakersMap_(ss);
  var topicApprovalMap = getTopicApprovalMap_(ss, speakersData.list);

  var countsByEvent = buildRsvpCountsMap_(rsvps);
  var list = [];

  for (var i = events.length - 1; i >= 0; i--) {
    var ev = events[i];
    if (String(ev.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
      continue;
    }
    var id = String(ev.event_id || '').trim();
    if (!id) continue;

    list.push({
      event_id: id,
      event_name: String(ev.event_name || ''),
      event_date: formatSheetDate_(ev.event_date),
      event_end_date: formatSheetDate_(ev.event_end_date),
      event_time: formatSheetTime_(ev.event_time),
      event_end_time: formatSheetTime_(ev.event_end_time),
      location: String(ev.location || ''),
      maps_url: String(ev.maps_url || ''),
      description: String(ev.description || ''),
      auth_mode: String(ev.auth_mode || 'BOTH'),
      max_capacity: Number(ev.max_capacity || 0),
      status: 'ACTIVE',
      image_url: String(ev.image_url || ''),
      speakers: resolvePublicEventSpeakers_(ev.speakers, speakersData.map, topicApprovalMap),
      counts: countsByEvent[id] || { going: 0, maybe: 0, notGoing: 0, total: 0 },
    });
  }

  sortEventsByNearestDate_(list);

  var result = { ok: true, events: list };
  try {
    cache.put('public_events_v1', JSON.stringify(result), 180);
  } catch (e) {}
  if (limit > 0) {
    return { ok: true, events: list.slice(0, limit) };
  }
  return result;
}

function parseEventDateTimeMs_(dateStr, timeStr, fallbackTime) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr).trim())) {
    return NaN;
  }
  var cleanDate = String(dateStr).trim();
  var parts = fallbackTime.split(':');
  var hh = parts[0];
  var mm = parts[1];
  var ss = parts[2];
  var match = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    hh = ('0' + match[1]).slice(-2);
    mm = ('0' + match[2]).slice(-2);
  }
  return new Date(cleanDate + 'T' + hh + ':' + mm + ':' + ss).getTime();
}

function sortEventsByNearestDate_(events) {
  var nowMs = Date.now();
  events.sort(function (a, b) {
    var aStart = parseEventDateTimeMs_(a.event_date, a.event_time, '00:00:00');
    var bStart = parseEventDateTimeMs_(b.event_date, b.event_time, '00:00:00');
    var aHasDate = !isNaN(aStart);
    var bHasDate = !isNaN(bStart);

    if (!aHasDate && !bHasDate) return 0;
    if (!aHasDate) return 1;
    if (!bHasDate) return -1;

    var aEndRaw = parseEventDateTimeMs_(a.event_end_date || a.event_date, a.event_end_time, '23:59:59');
    var bEndRaw = parseEventDateTimeMs_(b.event_end_date || b.event_date, b.event_end_time, '23:59:59');
    var aEnd = !isNaN(aEndRaw) ? aEndRaw : aStart;
    var bEnd = !isNaN(bEndRaw) ? bEndRaw : bStart;

    var aUpcoming = aEnd >= nowMs;
    var bUpcoming = bEnd >= nowMs;

    if (aUpcoming !== bUpcoming) {
      return aUpcoming ? -1 : 1;
    }
    if (aUpcoming) {
      return aStart - bStart;
    }
    return bStart - aStart;
  });
}

function handleApiSpeakers_(ss, speakerId) {
  var speakersData = getSpeakersMap_(ss);
  if (speakerId) {
    var sp = speakersData.map[speakerId];
    if (!sp) {
      return { ok: false, error: 'Speaker not found' };
    }
    return {
      ok: true,
      speaker: sanitizePublicSpeaker_(sp),
    };
  }
  return {
    ok: true,
    speakers: speakersData.list.map(sanitizePublicSpeaker_),
  };
}

function sanitizePublicSpeaker_(sp) {
  return {
    speaker_id: sp.speaker_id,
    name: sp.name,
    title: sp.title,
    bio: sp.bio,
    image_url: sp.image_url,
    speaker_type: sp.speaker_type,
    presentation_title: sp.presentation_title,
    presentation_description: sp.presentation_description,
    presentation_slide_url: sp.presentation_slide_url,
    presentation_video_url: sp.presentation_video_url,
    poster_url: sp.poster_url,
  };
}

function handleApiPublicProfile_(ss, userId) {
  var users = getSheetObjects_(ss, SHEET_NAMES.USERS);
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].user_id || '').trim() === userId) {
      return {
        ok: true,
        profile: {
          user_id: String(users[i].user_id || ''),
          name: String(users[i].name || ''),
          organization: String(users[i].organization || ''),
          job_title: String(users[i].job_title || ''),
          picture: String(users[i].picture || ''),
          bio: String(users[i].bio || ''),
          total_points: Number(users[i].total_points || 0),
        },
      };
    }
  }
  return { ok: false, error: 'Profile not found' };
}

function constantTimeEquals_(a, b) {
  var strA = String(a || '');
  var strB = String(b || '');
  var len = Math.max(strA.length, strB.length);
  var diff = strA.length ^ strB.length;
  for (var i = 0; i < len; i++) {
    var ca = i < strA.length ? strA.charCodeAt(i) : 0;
    var cb = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0 && strA.length > 0;
}

function sha256ShortHex_(input) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input || ''));
  return digest
    .map(function (b) {
      return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
    })
    .join('')
    .slice(0, 16);
}

function getSheetByGid_(ss, gidNum) {
  if (!ss) return null;
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getSheetId() === gidNum) {
      return sheets[i];
    }
  }
  return null;
}

function handlePublicRsvpExport_(ss, params) {
  var rawKeys = PropertiesService.getScriptProperties().getProperty('RSVP_EXPORT_API_KEYS') || '';
  var validKeys = rawKeys
    .split(',')
    .map(function (k) {
      return k.trim();
    })
    .filter(Boolean);

  var providedKey = String(params.api_key || params.apiKey || '').trim();
  var keyValid = false;
  for (var k = 0; k < validKeys.length; k++) {
    if (constantTimeEquals_(providedKey, validKeys[k])) {
      keyValid = true;
    }
  }

  if (!keyValid) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: API key tiada atau tidak sah.',
    };
  }

  // Enforce per-key rate limit: max 1 request per hour (3600s) and max 24 requests per day
  var keyHash = sha256ShortHex_(providedKey);
  var nowMs = Date.now();
  var rateInfo = withLock_(function () {
    var cache = CacheService.getScriptCache();
    var lastKey = 'rsvp_exp_last_' + keyHash;
    var dayStr = Utilities.formatDate(new Date(nowMs), 'Asia/Kuala_Lumpur', 'yyyy-MM-dd');
    var dayKey = 'rsvp_exp_day_' + dayStr + '_' + keyHash;

    var lastMs = Number(cache.get(lastKey) || 0);
    if (lastMs > 0 && nowMs - lastMs < 3600000) {
      var retrySec = Math.ceil((3600000 - (nowMs - lastMs)) / 1000);
      return {
        allowed: false,
        status: 429,
        retryAfter: retrySec,
        nextAllowedAt: new Date(lastMs + 3600000).toISOString(),
        error: 'Had kadar dicapai: maksimum 1 request setiap 1 jam bagi setiap API key. Sila simpan JSON di storan anda.',
      };
    }

    var dayCount = Number(cache.get(dayKey) || 0);
    if (dayCount >= 24) {
      return {
        allowed: false,
        status: 429,
        retryAfter: 3600,
        nextAllowedAt: '',
        error: 'Had harian dicapai: maksimum 24 request sehari bagi setiap API key.',
      };
    }

    cache.put(lastKey, String(nowMs), 3600);
    cache.put(dayKey, String(dayCount + 1), 86400);
    return {
      allowed: true,
      remainingToday: Math.max(0, 24 - (dayCount + 1)),
      nextAllowedAt: new Date(nowMs + 3600000).toISOString(),
    };
  });

  if (!rateInfo.allowed) {
    return {
      ok: false,
      status: rateInfo.status,
      error: rateInfo.error,
      retry_after_seconds: rateInfo.retryAfter,
      next_allowed_at: rateInfo.nextAllowedAt,
    };
  }

  var eventFilter = String(params.eventId || '').trim();
  var cache = CacheService.getScriptCache();
  var exportCacheKey = 'public_rsvp_export_v3_' + (eventFilter || 'all').slice(0, 80);
  var cachedPayload = cache.get(exportCacheKey);
  var payloadData = null;

  if (cachedPayload) {
    try {
      payloadData = JSON.parse(cachedPayload);
    } catch (e) {
      payloadData = null;
    }
  }

  if (!payloadData) {
    var TARGET_SHEET_ID = '1zUtdqkKne6FON_G8LiKFlNcvHtfQJfAHMFu5YhdaX3g';
    var TARGET_GID = 1110932637;

    var targetSs = ss;
    var rsvpSheet = targetSs.getSheetByName(SHEET_NAMES.RSVPS);
    if (!rsvpSheet && ss.getId() !== TARGET_SHEET_ID) {
      try {
        targetSs = SpreadsheetApp.openById(TARGET_SHEET_ID);
        rsvpSheet = targetSs.getSheetByName(SHEET_NAMES.RSVPS);
      } catch (e) {}
    }
    if (!rsvpSheet) {
      rsvpSheet = getSheetByGid_(targetSs, TARGET_GID) || getSheetByGid_(ss, TARGET_GID);
    }

    var orgByEmail = {};
    try {
      var userRows = getSheetObjects_(targetSs, SHEET_NAMES.USERS);
      for (var u = 0; u < userRows.length; u++) {
        var uEmail = String(userRows[u].email || '').trim().toLowerCase();
        var uOrg = String(userRows[u].organization || '').trim();
        if (uEmail && uOrg) {
          orgByEmail[uEmail] = uOrg;
        }
      }
    } catch (e) {}

    var eventRows = [];
    try {
      eventRows = getSheetObjects_(targetSs, SHEET_NAMES.EVENTS);
    } catch (e) {}

    var allowedEventIds = {};
    var hasEventsTable = eventRows.length > 0;
    var countsByEvent = {};

    var attendees = [];
    var confirmed = 0;
    var maybe = 0;
    var notGoing = 0;

    if (rsvpSheet && rsvpSheet.getLastRow() >= 2) {
      var values = rsvpSheet.getDataRange().getValues();
      var headers = values[0].map(function (h) {
        return String(h || '').trim();
      });
      var colIdx = indexMap_(headers);

      for (var r = 1; r < values.length; r++) {
        var row = values[r];
        var evId = colIdx.event_id !== undefined ? String(row[colIdx.event_id] || '').trim() : '';
        if (eventFilter && evId !== eventFilter) continue;

        var rawName = colIdx.attendee_name !== undefined ? String(row[colIdx.attendee_name] || '').trim() : '';
        var rawEmail = colIdx.attendee_email !== undefined ? String(row[colIdx.attendee_email] || '').trim().toLowerCase() : '';
        var rawOrg = colIdx.organization !== undefined ? String(row[colIdx.organization] || '').trim() : '';
        var rawStatus = colIdx.rsvp_status !== undefined ? String(row[colIdx.rsvp_status] || '').trim().toUpperCase() : '';
        var rawUpdated = colIdx.updated_at !== undefined ? String(row[colIdx.updated_at] || '').trim() : '';

        if (!rawName && !rawStatus) continue;

        if (evId) {
          if (!countsByEvent[evId]) {
            countsByEvent[evId] = { going: 0, maybe: 0, notGoing: 0, total: 0 };
          }
          countsByEvent[evId].total++;
          if (rawStatus === 'GOING') countsByEvent[evId].going++;
          else if (rawStatus === 'MAYBE') countsByEvent[evId].maybe++;
          else if (rawStatus === 'NOT_GOING') countsByEvent[evId].notGoing++;
        }

        var mappedStatus =
          rawStatus === 'GOING'
            ? 'confirmed'
            : rawStatus === 'MAYBE'
            ? 'maybe'
            : rawStatus === 'NOT_GOING'
            ? 'not_going'
            : rawStatus.toLowerCase();

        if (mappedStatus === 'confirmed') confirmed++;
        else if (mappedStatus === 'maybe') maybe++;
        else if (mappedStatus === 'not_going') notGoing++;

        // Strict public whitelist: NO email, NO phone, NO notes, NO IC
        attendees.push({
          event_id: evId,
          attendee_name: rawName,
          organization: rawOrg || orgByEmail[rawEmail] || '',
          rsvp_status: mappedStatus,
          updated_at: rawUpdated,
        });
      }
    }

    var publicEventsRaw = [];
    var speakersData = getSpeakersMap_(targetSs);
    var topicApprovalMap = getTopicApprovalMap_(targetSs, speakersData.list);
    var portalBase =
      PropertiesService.getScriptProperties().getProperty('PUBLIC_PORTAL_URL') ||
      'https://karyatechmy.github.io/RSVP/';
    if (portalBase.slice(-1) !== '/') portalBase += '/';

    for (var ei = 0; ei < eventRows.length; ei++) {
      var ev = eventRows[ei];
      var evId2 = String(ev.event_id || '').trim();
      if (!evId2) continue;
      if (eventFilter && evId2 !== eventFilter) continue;
      var evStatus = String(ev.status || 'ACTIVE').trim().toUpperCase();
      if (evStatus === 'DRAFT') continue;

      allowedEventIds[evId2] = true;
      var startD = formatSheetDate_(ev.event_date);
      var endD = formatSheetDate_(ev.event_end_date);
      var startT = formatSheetTime_(ev.event_time);
      var endT = formatSheetTime_(ev.event_end_time);
      var evCounts = countsByEvent[evId2] || { going: 0, maybe: 0, notGoing: 0, total: 0 };
      var maxCap = Number(ev.max_capacity || 0);
      var approvedSpeakers = resolvePublicEventSpeakers_(
        ev.speakers,
        speakersData.map,
        topicApprovalMap
      ).map(sanitizePublicSpeaker_);

      publicEventsRaw.push({
        event_date: startD,
        event_end_date: endD,
        event_time: startT,
        event_end_time: endT,
        id: evId2,
        status: evStatus.toLowerCase(),
        nama_event: String(ev.event_name || ''),
        nama_lokasi: String(ev.location || ''),
        pin_lokasi: String(ev.maps_url || ''),
        tarikh: endD && endD !== startD ? startD + ' → ' + endD : startD,
        masa: startT && endT ? startT + ' - ' + endT : startT,
        kehadiran: evCounts.going + ' Hadir' + (maxCap > 0 ? ' / ' + maxCap + ' maks' : ''),
        ringkasan: String(ev.description || ''),
        banner: String(ev.image_url || ''),
        link_rsvp: portalBase + '#/event/' + encodeURIComponent(evId2),
        speakers: approvedSpeakers,
      });
    }

    sortEventsByNearestDate_(publicEventsRaw);
    var publicEvents = publicEventsRaw.map(function (item) {
      return {
        id: item.id,
        status: item.status,
        nama_event: item.nama_event,
        nama_lokasi: item.nama_lokasi,
        pin_lokasi: item.pin_lokasi,
        tarikh: item.tarikh,
        masa: item.masa,
        kehadiran: item.kehadiran,
        ringkasan: item.ringkasan,
        banner: item.banner,
        link_rsvp: item.link_rsvp,
        speakers: item.speakers,
      };
    });

    if (hasEventsTable) {
      attendees = attendees.filter(function (a) {
        return !a.event_id || Boolean(allowedEventIds[a.event_id]);
      });
      confirmed = 0;
      maybe = 0;
      notGoing = 0;
      for (var ai = 0; ai < attendees.length; ai++) {
        if (attendees[ai].rsvp_status === 'confirmed') confirmed++;
        else if (attendees[ai].rsvp_status === 'maybe') maybe++;
        else if (attendees[ai].rsvp_status === 'not_going') notGoing++;
      }
    }

    payloadData = {
      updated_at: new Date(nowMs).toISOString(),
      summary: {
        total: attendees.length,
        confirmed: confirmed,
        maybe: maybe,
        not_going: notGoing,
      },
      events: publicEvents,
      attendees: attendees,
    };

    try {
      cache.put(exportCacheKey, JSON.stringify(payloadData), 300);
    } catch (e) {}
  }

  return {
    ok: true,
    updated_at: payloadData.updated_at,
    summary: payloadData.summary,
    rate_limit: {
      limit_per_day: 24,
      min_interval_seconds: 3600,
      remaining_today: rateInfo.remainingToday,
      next_allowed_at: rateInfo.nextAllowedAt,
    },
    events: payloadData.events || [],
    attendees: payloadData.attendees || [],
  };
}

function getExportApiKeyList_() {
  var raw = PropertiesService.getScriptProperties().getProperty('RSVP_EXPORT_API_KEYS') || '';
  return raw
    .split(',')
    .map(function (k) {
      return k.trim();
    })
    .filter(Boolean);
}

function maskExportApiKey_(key) {
  var s = String(key || '');
  if (s.length <= 10) {
    return s.slice(0, 3) + '••••' + s.slice(-2);
  }
  return s.slice(0, 9) + '••••••••' + s.slice(-4);
}

function buildMaskedExportKeys_(keys) {
  return keys.map(function (k) {
    return {
      key_hash: sha256ShortHex_(k),
      masked_key: maskExportApiKey_(k),
    };
  });
}

function handleAdminGetExportApiKeys_(ss, body) {
  requireSuperAdmin_(ss, body.idToken);
  return {
    ok: true,
    keys: buildMaskedExportKeys_(getExportApiKeyList_()),
  };
}

function handleAdminGenerateExportApiKey_(ss, body) {
  requireSuperAdmin_(ss, body.idToken);
  var keys = getExportApiKeyList_();
  var rawKey = 'rsvp_exp_' + Utilities.getUuid().replace(/-/g, '').slice(0, 24);
  keys.push(rawKey);
  PropertiesService.getScriptProperties().setProperty('RSVP_EXPORT_API_KEYS', keys.join(','));
  return {
    ok: true,
    rawKey: rawKey,
    keys: buildMaskedExportKeys_(keys),
  };
}

function handleAdminRevokeExportApiKey_(ss, body) {
  requireSuperAdmin_(ss, body.idToken);
  var targetHash = String(body.keyHash || '').trim();
  if (!targetHash) {
    return { ok: false, error: 'keyHash diperlukan.' };
  }
  var keys = getExportApiKeyList_();
  var nextKeys = [];
  var removed = false;
  for (var i = 0; i < keys.length; i++) {
    if (!removed && sha256ShortHex_(keys[i]) === targetHash) {
      removed = true;
      continue;
    }
    nextKeys.push(keys[i]);
  }
  if (!removed) {
    return { ok: false, error: 'API Key tidak dijumpai.' };
  }
  PropertiesService.getScriptProperties().setProperty('RSVP_EXPORT_API_KEYS', nextKeys.join(','));
  return {
    ok: true,
    keys: buildMaskedExportKeys_(nextKeys),
  };
}

function handleGetEvent_(ss, eventId) {
  var cache = CacheService.getScriptCache();
  var cacheKey = 'event_' + eventId.slice(0, 120);
  var cached = cache.get(cacheKey);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {}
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

  var evStatus = String(eventRow.status || 'ACTIVE').toUpperCase();
  if (evStatus === 'DRAFT') {
    return { ok: false, error: 'Acara ini masih dalam mod draf dan belum diterbitkan.', isDraft: true };
  }

  var stats = getEventStatsAndPreview_(ss, eventId);
  var speakersData = getSpeakersMap_(ss);
  var topicApprovalMap = getTopicApprovalMap_(ss, speakersData.list);
  var publicSpeakers = resolvePublicEventSpeakers_(eventRow.speakers, speakersData.map, topicApprovalMap);
  var eventProducts = getCombinedEventProducts_(ss, eventId, publicSpeakers);
  var voteStats = buildAttendeeVoteStats_(ss, eventId, '');

  var result = {
    ok: true,
    event: {
      event_id: String(eventRow.event_id),
      event_name: String(eventRow.event_name),
      event_date: formatSheetDate_(eventRow.event_date),
      event_end_date: formatSheetDate_(eventRow.event_end_date),
      event_time: formatSheetTime_(eventRow.event_time),
      event_end_time: formatSheetTime_(eventRow.event_end_time),
      location: String(eventRow.location || ''),
      maps_url: String(eventRow.maps_url || ''),
      description: String(eventRow.description || ''),
      auth_mode: String(eventRow.auth_mode || 'BOTH'),
      max_capacity: Number(eventRow.max_capacity || 0),
      status: String(eventRow.status || 'ACTIVE'),
      image_url: String(eventRow.image_url || ''),
      auto_reply_wa: parseBool_(eventRow.auto_reply_wa),
      speakers: publicSpeakers,
      products: eventProducts,
    },
    speakerVoteCounts: voteStats.speakerVoteCounts,
    productVoteCounts: voteStats.productVoteCounts,
    speakerRatings: voteStats.speakerRatings,
    productRatings: voteStats.productRatings,
    counts: stats.counts,
    attendeesPreview: stats.attendeesPreview,
  };

  try {
    cache.put(cacheKey, JSON.stringify(result), 180);
  } catch (e) {}
  return result;
}

function handleSubmitRsvp_(ss, body) {
  var eventId = String(body.eventId || '').trim();
  var rsvpStatus = String(body.rsvpStatus || '').trim().toUpperCase();
  var notes = String(body.notes || '').trim().slice(0, 500);
  var attendeePhone = normalizePhone_(body.attendeePhone || '');

  if (!eventId) {
    return { ok: false, error: 'Missing eventId' };
  }
  if (VALID_RSVP_STATUSES.indexOf(rsvpStatus) === -1) {
    return { ok: false, error: 'Invalid rsvpStatus. Must be GOING, MAYBE, or NOT_GOING.' };
  }
  if (!isValidMalaysiaPhone_(attendeePhone)) {
    return { ok: false, error: 'Sila masukkan nombor telefon yang sah (format: 01212345678).' };
  }
  // Store in 60... format so Google Sheets does not strip the leading 0
  attendeePhone = formatWasaplaPhone_(attendeePhone);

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

  var evStatus = String(eventRow.status || 'ACTIVE').toUpperCase();
  if (evStatus === 'DRAFT') {
    return { ok: false, error: 'Acara ini masih dalam mod draf dan belum diterbitkan.', isDraft: true };
  }
  if (String(eventRow.status).toUpperCase() !== 'ACTIVE') {
    return { ok: false, error: 'This event is closed and no longer accepting RSVPs.' };
  }

  var authMode = String(eventRow.auth_mode || 'BOTH').toUpperCase();
  var attendeeName = '';
  var attendeeEmail = '';
  var attendeePicture = '';
  var authMethod = '';

  if (body.idToken) {
    if (authMode === 'EMAIL_ONLY') {
      return { ok: false, error: 'This event only accepts Email guest RSVPs.' };
    }
    var verifiedUser = verifyGoogleIdToken_(body.idToken);
    attendeeEmail = verifiedUser.email.toLowerCase();
    attendeeName = String(body.attendeeName || verifiedUser.name || attendeeEmail.split('@')[0]).trim();
    attendeePicture = String(verifiedUser.picture || '');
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
  var headers = data[0];
  var colIdx = indexMap_(headers);

  var existingRowIndex = -1;
  var existingPreviousStatus = '';
  var existingWaSentAt = '';
  var goingCount = 0;

  for (var r = 1; r < data.length; r++) {
    var rowEventId = String(data[r][colIdx.event_id] || '').trim();
    var rowEmail = String(data[r][colIdx.attendee_email] || '').trim().toLowerCase();
    var rowStatus = String(data[r][colIdx.rsvp_status] || '').trim().toUpperCase();

    if (rowEventId === eventId) {
      if (rowStatus === 'GOING') {
        goingCount++;
      }
      if (rowEmail === attendeeEmail) {
        existingRowIndex = r + 1;
        existingPreviousStatus = rowStatus;
        if (colIdx.wa_sent_at !== undefined) {
          existingWaSentAt = String(data[r][colIdx.wa_sent_at] || '');
        }
      }
    }
  }

  var maxCapacity = Number(eventRow.max_capacity || 0);
  var isNewlyGoing = rsvpStatus === 'GOING' && existingPreviousStatus !== 'GOING';
  if (maxCapacity > 0 && isNewlyGoing && goingCount >= maxCapacity) {
    return { ok: false, error: 'Sorry, this event has reached its maximum capacity (' + maxCapacity + ').' };
  }

  var nowIso = new Date().toISOString();
  var rsvpId = existingRowIndex > 0 ? String(data[existingRowIndex - 1][colIdx.rsvp_id]) : Utilities.getUuid();
  var waSentAt = existingWaSentAt;
  var waAutoSent = false;
  var waError = '';

  // Auto-reply WhatsApp via Wasapla.org if enabled on this event
  if (parseBool_(eventRow.auto_reply_wa) && hasWasaplaConfig_() && attendeePhone) {
    try {
      var customAutoTpl = String(eventRow.wa_autoreply_template || '').trim();
      var autoMsg = customAutoTpl
        ? applyMessageTemplate_(customAutoTpl, eventRow, attendeeName, rsvpStatus)
        : buildDefaultRsvpMessage_(eventRow, attendeeName, rsvpStatus);
      sendWasaplaMessage_(attendeePhone, autoMsg);
      waSentAt = nowIso;
      waAutoSent = true;
    } catch (waErr) {
      waError = waErr && waErr.message ? waErr.message : String(waErr);
      Logger.log('Wasapla auto-reply failed: ' + waError);
    }
  }

  var rowObj = {
    rsvp_id: rsvpId,
    event_id: eventId,
    attendee_name: attendeeName,
    attendee_email: attendeeEmail,
    attendee_phone: attendeePhone,
    attendee_picture: attendeePicture,
    auth_method: authMethod,
    rsvp_status: rsvpStatus,
    notes: notes,
    updated_at: nowIso,
    wa_sent_at: waSentAt,
  };

  var rowValues = headers.map(function (h) {
    return rowObj[h] !== undefined ? rowObj[h] : '';
  });

  if (existingRowIndex > 0) {
    rsvpSheet.getRange(existingRowIndex, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    rsvpSheet.appendRow(rowValues);
  }

  var stats = getEventStatsAndPreview_(ss, eventId);
  upsertUserProfile_(ss, attendeeEmail, {
    name_if_empty: attendeeName,
    phone_if_empty: attendeePhone,
    picture_if_empty: attendeePicture,
  });
  var pointAwarded = awardUserPointsIfNew_(
    ss,
    attendeeEmail,
    attendeeName,
    eventId,
    'RSVP',
    eventId,
    1,
    'RSVP (' + rsvpStatus + ') — ' + String(eventRow.event_name || eventId)
  );
  invalidatePublicCache_(eventId);

  return {
    ok: true,
    updated: existingRowIndex > 0,
    pointAwarded: pointAwarded,
    waAutoSent: waAutoSent,
    waError: waError || undefined,
    rsvp: rowObj,
    counts: stats.counts,
    attendeesPreview: stats.attendeesPreview,
  };
}

/* ============================================================================
 * Admin & Super Admin Handlers (Protected by Google ID Token + Admins Whitelist)
 * ========================================================================== */

function handleAdminPreviewEvent_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  var eventId = String(body.eventId || '').trim();
  if (!eventId) {
    return { ok: false, error: 'Missing eventId' };
  }

  var eventRow = findEventById_(ss, eventId);
  if (!eventRow) {
    return { ok: false, error: 'Event not found' };
  }
  assertEventAccess_(admin, String(eventRow.created_by || '').trim().toLowerCase());

  var stats = getEventStatsAndPreview_(ss, eventId);
  var speakersData = getSpeakersMap_(ss);

  return {
    ok: true,
    isPreview: true,
    event: {
      event_id: String(eventRow.event_id),
      event_name: String(eventRow.event_name),
      event_date: formatSheetDate_(eventRow.event_date),
      event_end_date: formatSheetDate_(eventRow.event_end_date),
      event_time: formatSheetTime_(eventRow.event_time),
      event_end_time: formatSheetTime_(eventRow.event_end_time),
      location: String(eventRow.location || ''),
      maps_url: String(eventRow.maps_url || ''),
      description: String(eventRow.description || ''),
      auth_mode: String(eventRow.auth_mode || 'BOTH'),
      max_capacity: Number(eventRow.max_capacity || 0),
      status: String(eventRow.status || 'ACTIVE'),
      created_by: String(eventRow.created_by || ''),
      image_url: String(eventRow.image_url || ''),
      auto_reply_wa: parseBool_(eventRow.auto_reply_wa),
      extra_link: String(eventRow.extra_link || ''),
      wa_autoreply_template: String(eventRow.wa_autoreply_template || ''),
      wa_blast_template: String(eventRow.wa_blast_template || ''),
      speakers: resolveEventSpeakers_(eventRow.speakers, speakersData.map),
    },
    counts: stats.counts,
    attendeesPreview: stats.attendeesPreview,
  };
}

function handleAdminGetDashboard_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  var isSuperAdmin = admin.role === 'SUPER_ADMIN';
  var isCommittee = isPanelOnlyRole_(admin.role);

  var allEvents = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var allRsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var countsByEvent = buildRsvpCountsMap_(allRsvps);
  var speakersData = getSpeakersMap_(ss);
  var topicsWithVotes = buildTopicsWithVotes_(ss, speakersData.list, admin.email);

  if (isCommittee) {
    return {
      ok: true,
      admin: admin,
      events: [],
      speakers: speakersData.list,
      topics: topicsWithVotes,
      speakerInvites: [],
      specialQRs: [],
      analytics: buildAnalytics_([], [], {}),
      spreadsheetUrl: '',
      wasaplaConfigured: false,
    };
  }

  // RBAC: SUPER_ADMIN sees all events; ADMIN only sees events they created
  var visibleEvents = [];
  var visibleEventMap = {};
  var visibleEventIds = {};

  for (var j = allEvents.length - 1; j >= 0; j--) {
    var ev = allEvents[j];
    var id = String(ev.event_id || '').trim();
    if (!id) continue;

    var createdBy = String(ev.created_by || '').trim().toLowerCase();
    if (!isSuperAdmin && createdBy !== admin.email) {
      continue;
    }

    var formattedEvent = {
      event_id: id,
      event_name: String(ev.event_name || ''),
      event_date: formatSheetDate_(ev.event_date),
      event_end_date: formatSheetDate_(ev.event_end_date),
      event_time: formatSheetTime_(ev.event_time),
      event_end_time: formatSheetTime_(ev.event_end_time),
      location: String(ev.location || ''),
      maps_url: String(ev.maps_url || ''),
      description: String(ev.description || ''),
      auth_mode: String(ev.auth_mode || 'BOTH'),
      max_capacity: Number(ev.max_capacity || 0),
      status: String(ev.status || 'ACTIVE'),
      created_by: createdBy,
      created_at: String(ev.created_at || ''),
      image_url: String(ev.image_url || ''),
      auto_reply_wa: parseBool_(ev.auto_reply_wa),
      extra_link: String(ev.extra_link || ''),
      wa_autoreply_template: String(ev.wa_autoreply_template || ''),
      wa_blast_template: String(ev.wa_blast_template || ''),
      speaker_ids: parseSpeakerIds_(ev.speakers),
      speakers: resolveEventSpeakers_(ev.speakers, speakersData.map),
      counts: countsByEvent[id] || { going: 0, maybe: 0, notGoing: 0, total: 0 },
    };

    visibleEvents.push(formattedEvent);
    visibleEventMap[id] = formattedEvent;
    visibleEventIds[id] = true;
  }

  // Scope RSVPs to visible events only
  var scopedRsvps = [];
  for (var r = 0; r < allRsvps.length; r++) {
    var rEvId = String(allRsvps[r].event_id || '').trim();
    if (visibleEventIds[rEvId]) {
      scopedRsvps.push(allRsvps[r]);
    }
  }

  var analytics = buildAnalytics_(visibleEvents, scopedRsvps, visibleEventMap);

  var response = {
    ok: true,
    admin: admin,
    events: visibleEvents,
    speakers: speakersData.list,
    products: getProductsWithVoteCounts_(ss),
    topics: topicsWithVotes,
    speakerInvites: getSpeakerInvitesForAdmin_(ss, admin),
    specialQRs: getSpecialQRsForEvents_(ss, visibleEventIds),
    analytics: analytics,
    spreadsheetUrl: isSuperAdmin ? ss.getUrl() : '',
    wasaplaConfigured: hasWasaplaConfig_(),
  };

  if (isSuperAdmin) {
    response.admins = buildAdminsDirectory_(ss, allEvents, countsByEvent);
    response.users = buildUserParticipations_(ss, scopedRsvps, visibleEventMap);
  }

  return response;
}

function handleAdminCreateEvent_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  if (isPanelOnlyRole_(admin.role)) {
    return { ok: false, error: 'Akses ditolak: PANEL/COMMITTEE tidak dibenarkan mencipta acara.' };
  }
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
  var imageUrl = String(payload.image_url || '').trim();
  var mapsUrl = String(payload.maps_url || '').trim();
  var autoReplyWa = parseBool_(payload.auto_reply_wa);
  var extraLink = String(payload.extra_link || '').trim();
  var waAutoreplyTemplate = String(payload.wa_autoreply_template || '').trim();
  var waBlastTemplate = String(payload.wa_blast_template || '').trim();
  var speakerIds = parseSpeakerIds_(payload.speakers);
  var nowIso = new Date().toISOString();

  var eventSheet = ss.getSheetByName(SHEET_NAMES.EVENTS);
  var headers = eventSheet.getDataRange().getValues()[0];
  var eventObj = {
    event_id: eventId,
    event_name: eventName,
    event_date: String(payload.event_date || '').trim(),
    event_end_date: String(payload.event_end_date || '').trim(),
    event_time: String(payload.event_time || '').trim(),
    event_end_time: String(payload.event_end_time || '').trim(),
    location: String(payload.location || '').trim(),
    maps_url: mapsUrl,
    description: String(payload.description || '').trim(),
    auth_mode: authMode,
    max_capacity: maxCapacity,
    status: status,
    created_by: admin.email,
    created_at: nowIso,
    image_url: imageUrl,
    auto_reply_wa: autoReplyWa ? 'TRUE' : 'FALSE',
    extra_link: extraLink,
    wa_autoreply_template: waAutoreplyTemplate,
    wa_blast_template: waBlastTemplate,
    speakers: JSON.stringify(speakerIds),
  };

  var rowValues = headers.map(function (h) {
    return eventObj[h] !== undefined ? eventObj[h] : '';
  });
  eventSheet.appendRow(rowValues);

  eventObj.auto_reply_wa = autoReplyWa;
  eventObj.counts = { going: 0, maybe: 0, notGoing: 0, total: 0 };
  invalidatePublicCache_(eventId);

  return {
    ok: true,
    event: eventObj,
  };
}

function handleAdminUpdateEvent_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  var eventId = String(body.eventId || '').trim();
  var updates = body.updates || {};

  if (!eventId) {
    return { ok: false, error: 'Missing eventId' };
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.EVENTS);
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var colMap = indexMap_(headers);
  var targetRow = -1;

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][colMap.event_id]).trim() === eventId) {
      targetRow = r + 1;
      break;
    }
  }

  if (targetRow === -1) {
    return { ok: false, error: 'Event not found' };
  }

  var rowArr = data[targetRow - 1];
  var createdBy = colMap.created_by !== undefined ? String(rowArr[colMap.created_by] || '').trim().toLowerCase() : '';
  assertEventAccess_(admin, createdBy);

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

  if (updates.auto_reply_wa !== undefined) {
    updates.auto_reply_wa = parseBool_(updates.auto_reply_wa) ? 'TRUE' : 'FALSE';
  }

  if (updates.extra_link !== undefined) {
    updates.extra_link = String(updates.extra_link || '').trim();
  }

  if (updates.wa_autoreply_template !== undefined) {
    updates.wa_autoreply_template = String(updates.wa_autoreply_template || '').trim();
  }

  if (updates.wa_blast_template !== undefined) {
    updates.wa_blast_template = String(updates.wa_blast_template || '').trim();
  }

  if (updates.speakers !== undefined) {
    updates.speakers = JSON.stringify(parseSpeakerIds_(updates.speakers));
  }

  var editableFields = [
    'event_name',
    'event_date',
    'event_end_date',
    'event_time',
    'event_end_time',
    'location',
    'maps_url',
    'description',
    'auth_mode',
    'max_capacity',
    'status',
    'image_url',
    'auto_reply_wa',
    'extra_link',
    'wa_autoreply_template',
    'wa_blast_template',
    'speakers',
  ];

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
  invalidatePublicCache_(eventId);

  return { ok: true, eventId: eventId };
}

function handleAdminGetRsvps_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  var eventId = String(body.eventId || '').trim();
  if (!eventId) {
    return { ok: false, error: 'Missing eventId' };
  }

  var eventRow = findEventById_(ss, eventId);
  if (!eventRow) {
    return { ok: false, error: 'Event not found' };
  }

  var evStatus = String(eventRow.status || 'ACTIVE').toUpperCase();
  if (evStatus === 'DRAFT') {
    return { ok: false, error: 'Acara ini masih dalam mod draf dan belum diterbitkan.', isDraft: true };
  }
  assertEventAccess_(admin, String(eventRow.created_by || '').trim().toLowerCase());

  var rsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var list = [];
  for (var i = rsvps.length - 1; i >= 0; i--) {
    if (String(rsvps[i].event_id).trim() === eventId) {
      list.push({
        rsvp_id: String(rsvps[i].rsvp_id),
        event_id: String(rsvps[i].event_id),
        attendee_name: String(rsvps[i].attendee_name),
        attendee_email: String(rsvps[i].attendee_email),
        attendee_phone: String(rsvps[i].attendee_phone || ''),
        attendee_picture: String(rsvps[i].attendee_picture || ''),
        auth_method: String(rsvps[i].auth_method),
        rsvp_status: String(rsvps[i].rsvp_status),
        notes: String(rsvps[i].notes || ''),
        updated_at: String(rsvps[i].updated_at || ''),
        wa_sent_at: String(rsvps[i].wa_sent_at || ''),
      });
    }
  }

  return { ok: true, rsvps: list };
}

function handleAdminSendWasapla_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);

  if (!hasWasaplaConfig_()) {
    return {
      ok: false,
      error:
        'Wasapla API belum dikonfigurasi. Sila tambah WASAPLA_MATCHING_URL, WASAPLA_API_KEY, dan WASAPLA_DOMAIN dalam Script Properties di Google Apps Script.',
    };
  }

  var eventId = String(body.eventId || '').trim();
  var rsvpIds = body.rsvpIds || [];
  var customMessage = String(body.customMessage || '').trim();

  if (!eventId || !Array.isArray(rsvpIds) || rsvpIds.length === 0) {
    return { ok: false, error: 'Missing eventId or selected rsvpIds.' };
  }

  var eventRow = findEventById_(ss, eventId);
  if (!eventRow) {
    return { ok: false, error: 'Event not found' };
  }

  var evStatus = String(eventRow.status || 'ACTIVE').toUpperCase();
  if (evStatus === 'DRAFT') {
    return { ok: false, error: 'Acara ini masih dalam mod draf dan belum diterbitkan.', isDraft: true };
  }
  assertEventAccess_(admin, String(eventRow.created_by || '').trim().toLowerCase());

  var rsvpSheet = ss.getSheetByName(SHEET_NAMES.RSVPS);
  var data = rsvpSheet.getDataRange().getValues();
  var headers = data[0];
  var colIdx = indexMap_(headers);

  var targetSet = {};
  for (var k = 0; k < rsvpIds.length; k++) {
    targetSet[String(rsvpIds[k])] = true;
  }

  var results = [];
  var nowIso = new Date().toISOString();

  for (var r = 1; r < data.length; r++) {
    var rowId = String(data[r][colIdx.rsvp_id] || '').trim();
    var rowEvId = String(data[r][colIdx.event_id] || '').trim();

    if (rowEvId === eventId && targetSet[rowId]) {
      var name = String(data[r][colIdx.attendee_name] || '');
      var phone = normalizePhone_(data[r][colIdx.attendee_phone] || '');
      var status = String(data[r][colIdx.rsvp_status] || 'GOING');

      if (!phone) {
        results.push({ rsvp_id: rowId, ok: false, error: 'Tiada nombor telefon' });
        continue;
      }

      var savedBlastTpl = String(eventRow.wa_blast_template || '').trim();
      var effectiveTemplate = customMessage || savedBlastTpl;
      var msg = effectiveTemplate
        ? applyMessageTemplate_(effectiveTemplate, eventRow, name, status)
        : buildSelectedMessage_(eventRow, name);

      try {
        sendWasaplaMessage_(phone, msg);
        if (colIdx.wa_sent_at !== undefined) {
          rsvpSheet.getRange(r + 1, colIdx.wa_sent_at + 1).setValue(nowIso);
        }
        results.push({ rsvp_id: rowId, ok: true, wa_sent_at: nowIso });
      } catch (err) {
        results.push({ rsvp_id: rowId, ok: false, error: err.message });
      }
    }
  }

  return { ok: true, results: results };
}

function handleAdminAddAdmin_(ss, body) {
  var superAdmin = requireSuperAdmin_(ss, body.idToken);
  var email = String(body.email || '').trim().toLowerCase();

  if (!isValidEmail_(email)) {
    return { ok: false, error: 'Sila masukkan alamat emel Google / Gmail yang sah.' };
  }

  var adminSheet = ss.getSheetByName(SHEET_NAMES.ADMINS);
  var existing = getSheetObjects_(ss, SHEET_NAMES.ADMINS);
  for (var i = 0; i < existing.length; i++) {
    if (String(existing[i].email || '').trim().toLowerCase() === email) {
      return { ok: false, error: 'Emel ' + email + ' sudah wujud dalam senarai Admin.' };
    }
  }

  var headers = adminSheet.getDataRange().getValues()[0];
  var nowIso = new Date().toISOString();
  var targetRole = String(body.role || 'ADMIN').trim().toUpperCase();
  if (targetRole !== 'ADMIN' && targetRole !== 'PANEL' && targetRole !== 'COMMITTEE') {
    return { ok: false, error: 'Peranan tidak sah. Pilih ADMIN atau PANEL.' };
  }
  var adminObj = {
    email: email,
    role: targetRole,
    added_at: nowIso,
    added_by: superAdmin.email,
  };

  var rowValues = headers.map(function (h) {
    return adminObj[h] !== undefined ? adminObj[h] : '';
  });
  adminSheet.appendRow(rowValues);
  invalidateAllPublicEventCaches_(ss);

  var allEvents = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var allRsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var countsByEvent = buildRsvpCountsMap_(allRsvps);

  return {
    ok: true,
    admins: buildAdminsDirectory_(ss, allEvents, countsByEvent),
  };
}

function handleAdminRemoveAdmin_(ss, body) {
  var superAdmin = requireSuperAdmin_(ss, body.idToken);
  var targetEmail = String(body.email || '').trim().toLowerCase();

  if (!targetEmail) {
    return { ok: false, error: 'Emel diperlukan.' };
  }
  if (targetEmail === superAdmin.email) {
    return { ok: false, error: 'Tidak boleh memadam akaun SUPER_ADMIN sendiri.' };
  }

  var adminSheet = ss.getSheetByName(SHEET_NAMES.ADMINS);
  var data = adminSheet.getDataRange().getValues();
  var headers = data[0];
  var colIdx = indexMap_(headers);
  var deleted = false;

  for (var r = 1; r < data.length; r++) {
    var rowEmail = String(data[r][colIdx.email] || '').trim().toLowerCase();
    var rowRole = String(data[r][colIdx.role] || 'ADMIN').trim().toUpperCase();
    if (rowEmail === targetEmail) {
      if (rowRole === 'SUPER_ADMIN') {
        return { ok: false, error: 'Akaun SUPER_ADMIN tidak boleh dipadam melalui papan pemuka.' };
      }
      adminSheet.deleteRow(r + 1);
      deleted = true;
      break;
    }
  }

  if (!deleted) {
    return { ok: false, error: 'Admin tidak dijumpai: ' + targetEmail };
  }

  invalidateAllPublicEventCaches_(ss);

  var allEvents = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var allRsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var countsByEvent = buildRsvpCountsMap_(allRsvps);

  return {
    ok: true,
    admins: buildAdminsDirectory_(ss, allEvents, countsByEvent),
  };
}

function handleAdminAddSpeaker_(ss, body) {
  var superAdmin = requireSuperAdmin_(ss, body.idToken);
  var payload = body.speaker || {};

  var name = String(payload.name || '').trim();
  if (!name) {
    return { ok: false, error: 'Nama Speaker / Tetamu diperlukan.' };
  }

  var title = String(payload.title || '').trim();
  var bio = String(payload.bio || '').trim().slice(0, 500);
  var imageUrl = String(payload.image_url || '').trim();

  var rawSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
  var speakerId = (rawSlug || 'speaker') + '-' + Utilities.getUuid().slice(0, 6);
  var nowIso = new Date().toISOString();

  var speakerType = String(payload.speaker_type || (payload.presentation_title ? 'SPEAKER' : 'GUEST')).trim().toUpperCase();
  var defaultTopicType = payload.presentation_title ? 'VOTE' : 'KHAS';
  var reqTopicType = String(payload.topic_type || defaultTopicType).trim().toUpperCase();

  var sheet = ss.getSheetByName(SHEET_NAMES.SPEAKERS);
  var headers = sheet.getDataRange().getValues()[0];
  var obj = {
    speaker_id: speakerId,
    name: name,
    title: title,
    bio: bio,
    image_url: imageUrl,
    speaker_type: speakerType,
    topic_type: VALID_TOPIC_TYPES.indexOf(reqTopicType) !== -1 ? reqTopicType : defaultTopicType,
    presentation_title: String(payload.presentation_title || '').trim(),
    presentation_description: String(payload.presentation_description || '').trim(),
    presentation_slide_url: String(payload.presentation_slide_url || '').trim(),
    presentation_video_url: String(payload.presentation_video_url || '').trim(),
    poster_url: String(payload.poster_url || '').trim(),
    created_by: superAdmin.email,
    created_at: nowIso,
    updated_at: nowIso,
  };

  var rowValues = headers.map(function (h) {
    return obj[h] !== undefined ? obj[h] : '';
  });
  sheet.appendRow(rowValues);
  invalidatePublicCache_();

  return {
    ok: true,
    speakers: getSpeakersMap_(ss).list,
  };
}

function handleAdminRemoveSpeaker_(ss, body) {
  requireSuperAdmin_(ss, body.idToken);
  var speakerId = String(body.speakerId || '').trim();
  if (!speakerId) {
    return { ok: false, error: 'speakerId diperlukan.' };
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.SPEAKERS);
  var data = sheet.getDataRange().getValues();
  var colIdx = indexMap_(data[0]);
  var deleted = false;

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][colIdx.speaker_id] || '').trim() === speakerId) {
      sheet.deleteRow(r + 1);
      deleted = true;
      break;
    }
  }

  if (!deleted) {
    return { ok: false, error: 'Speaker tidak dijumpai.' };
  }

  invalidatePublicCache_();

  return {
    ok: true,
    speakers: getSpeakersMap_(ss).list,
  };
}

function hashToken_(token) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token || ''));
  return digest
    .map(function (b) {
      return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
    })
    .join('');
}

function handleGetSpeakerInvite_(ss, token) {
  var cleanToken = String(token || '').trim();
  if (cleanToken.length < 16) {
    return { ok: false, error: 'Pautan jemputan tidak sah.' };
  }

  var tokenHash = hashToken_(cleanToken);
  var invites = getSheetObjects_(ss, SHEET_NAMES.SPEAKER_INVITES);
  var inviteRow = null;
  for (var i = 0; i < invites.length; i++) {
    if (String(invites[i].token_hash || '').trim() === tokenHash) {
      inviteRow = invites[i];
      break;
    }
  }

  if (!inviteRow) {
    return { ok: false, error: 'Pautan jemputan tidak sah atau tidak wujud.' };
  }

  var status = String(inviteRow.status || 'ACTIVE').toUpperCase();
  if (status === 'REVOKED') {
    return { ok: false, error: 'Pautan jemputan ini telah dibatalkan oleh Admin.' };
  }

  var expiresAt = String(inviteRow.expires_at || '');
  if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
    return { ok: false, error: 'Pautan jemputan ini telah tamat tempoh.' };
  }

  var eventInfo = null;
  var eventId = String(inviteRow.event_id || '').trim();
  if (eventId) {
    var evRow = findEventById_(ss, eventId);
    if (evRow) {
      eventInfo = {
        event_id: String(evRow.event_id),
        event_name: String(evRow.event_name || ''),
        event_date: formatSheetDate_(evRow.event_date),
        event_end_date: formatSheetDate_(evRow.event_end_date),
        event_time: formatSheetTime_(evRow.event_time),
        event_end_time: formatSheetTime_(evRow.event_end_time),
        location: String(evRow.location || ''),
      };
    }
  }

  var existingSpeaker = null;
  var speakerId = String(inviteRow.speaker_id || '').trim();
  if (speakerId) {
    var speakersData = getSpeakersMap_(ss);
    if (speakersData.map[speakerId]) {
      existingSpeaker = speakersData.map[speakerId];
    }
  }

  return {
    ok: true,
    invite: {
      invite_id: String(inviteRow.invite_id),
      invite_type: String(inviteRow.invite_type || 'SPEAKER').toUpperCase(),
      topic_type: String(inviteRow.topic_type || 'VOTE').toUpperCase(),
      label: String(inviteRow.label || ''),
      status: status,
      expires_at: expiresAt,
      event: eventInfo,
    },
    speaker: existingSpeaker,
  };
}

function handleSubmitSpeakerInvite_(ss, body) {
  var cleanToken = String(body.token || '').trim();
  if (cleanToken.length < 16) {
    return { ok: false, error: 'Token jemputan tidak sah.' };
  }

  var tokenHash = hashToken_(cleanToken);
  var inviteSheet = ss.getSheetByName(SHEET_NAMES.SPEAKER_INVITES);
  var invData = inviteSheet.getDataRange().getValues();
  var invHeaders = invData[0];
  var invCol = indexMap_(invHeaders);
  var inviteRowNum = -1;

  for (var r = 1; r < invData.length; r++) {
    if (String(invData[r][invCol.token_hash] || '').trim() === tokenHash) {
      inviteRowNum = r + 1;
      break;
    }
  }

  if (inviteRowNum === -1) {
    return { ok: false, error: 'Pautan jemputan tidak sah atau tidak wujud.' };
  }

  var invRowArr = invData[inviteRowNum - 1];
  var status = String(invRowArr[invCol.status] || 'ACTIVE').toUpperCase();
  if (status === 'REVOKED') {
    return { ok: false, error: 'Pautan jemputan ini telah dibatalkan oleh Admin.' };
  }

  var expiresAt = String(invRowArr[invCol.expires_at] || '');
  if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
    return { ok: false, error: 'Pautan jemputan ini telah tamat tempoh.' };
  }

  var inviteType = String(invRowArr[invCol.invite_type] || 'SPEAKER').toUpperCase();
  var inviteTopicType = invCol.topic_type !== undefined
    ? String(invRowArr[invCol.topic_type] || 'VOTE').toUpperCase()
    : 'VOTE';
  var linkedEventId = String(invRowArr[invCol.event_id] || '').trim();
  var existingSpeakerId = String(invRowArr[invCol.speaker_id] || '').trim();
  var createdBy = String(invRowArr[invCol.created_by] || '').trim();

  var payload = body.speaker || {};
  var name = String(payload.name || '').trim();
  if (!name || name.length < 2) {
    return { ok: false, error: 'Sila masukkan nama penuh anda.' };
  }

  var title = String(payload.title || '').trim();
  var bio = String(payload.bio || '').trim().slice(0, 500);
  var imageUrl = String(payload.image_url || '').trim();

  var presTitle = inviteType === 'SPEAKER' ? String(payload.presentation_title || '').trim() : '';
  var presDesc = inviteType === 'SPEAKER' ? String(payload.presentation_description || '').trim().slice(0, 1500) : '';
  var presSlide = inviteType === 'SPEAKER' ? String(payload.presentation_slide_url || '').trim() : '';
  var presVideo = inviteType === 'SPEAKER' ? String(payload.presentation_video_url || '').trim() : '';
  var posterUrl = inviteType === 'SPEAKER' ? String(payload.poster_url || '').trim() : '';

  if (inviteType === 'SPEAKER' && !presTitle) {
    return { ok: false, error: 'Sila masukkan tajuk pembentangan anda.' };
  }

  var spSheet = ss.getSheetByName(SHEET_NAMES.SPEAKERS);
  var spData = spSheet.getDataRange().getValues();
  var spHeaders = spData[0];
  var spCol = indexMap_(spHeaders);
  var spRowNum = -1;

  if (existingSpeakerId) {
    for (var s = 1; s < spData.length; s++) {
      if (String(spData[s][spCol.speaker_id] || '').trim() === existingSpeakerId) {
        spRowNum = s + 1;
        break;
      }
    }
  }

  var nowIso = new Date().toISOString();
  var speakerId = existingSpeakerId;
  if (!speakerId || spRowNum === -1) {
    var rawSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
    speakerId = (rawSlug || 'speaker') + '-' + Utilities.getUuid().slice(0, 6);
  }

  var reqTopicType = String(payload.topic_type || inviteTopicType || 'VOTE').trim().toUpperCase();
  var finalTopicType = VALID_TOPIC_TYPES.indexOf(reqTopicType) !== -1 ? reqTopicType : 'VOTE';

  var speakerObj = {
    speaker_id: speakerId,
    name: name,
    title: title,
    bio: bio,
    image_url: imageUrl,
    speaker_type: inviteType,
    topic_type: inviteType === 'SPEAKER' ? finalTopicType : 'KHAS',
    presentation_title: presTitle,
    presentation_description: presDesc,
    presentation_slide_url: presSlide,
    presentation_video_url: presVideo,
    poster_url: posterUrl,
    created_by: createdBy || 'invite',
    created_at: spRowNum > 0 ? String(spData[spRowNum - 1][spCol.created_at] || nowIso) : nowIso,
    updated_at: nowIso,
  };

  var spRowValues = spHeaders.map(function (h) {
    return speakerObj[h] !== undefined ? speakerObj[h] : '';
  });

  if (spRowNum > 0) {
    spSheet.getRange(spRowNum, 1, 1, spRowValues.length).setValues([spRowValues]);
  } else {
    spSheet.appendRow(spRowValues);
  }

  // Update invite record
  invRowArr[invCol.status] = 'SUBMITTED';
  invRowArr[invCol.used_at] = nowIso;
  invRowArr[invCol.speaker_id] = speakerId;
  inviteSheet.getRange(inviteRowNum, 1, 1, invRowArr.length).setValues([invRowArr]);

  if (linkedEventId) {
    attachSpeakerToEvent_(ss, linkedEventId, speakerId);
  }

  invalidatePublicCache_(linkedEventId);

  return {
    ok: true,
    updated: spRowNum > 0,
    speaker: speakerObj,
  };
}

function attachSpeakerToEvent_(ss, eventId, speakerId) {
  var sheet = ss.getSheetByName(SHEET_NAMES.EVENTS);
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var colMap = indexMap_(headers);
  if (colMap.speakers === undefined) return;

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][colMap.event_id] || '').trim() === eventId) {
      var ids = parseSpeakerIds_(data[r][colMap.speakers]);
      if (ids.indexOf(speakerId) === -1) {
        ids.push(speakerId);
        sheet.getRange(r + 1, colMap.speakers + 1).setValue(JSON.stringify(ids));
      }
      break;
    }
  }
}

function handleAdminCreateSpeakerInvite_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  if (isPanelOnlyRole_(admin.role)) {
    return { ok: false, error: 'Akses ditolak: PANEL/COMMITTEE tidak dibenarkan menjana pautan jemputan.' };
  }
  var inviteType = String(body.inviteType || 'SPEAKER').trim().toUpperCase();
  if (VALID_INVITE_TYPES.indexOf(inviteType) === -1) {
    return { ok: false, error: 'Jenis jemputan tidak sah (SPEAKER atau GUEST).' };
  }
  var topicType = String(body.topicType || (inviteType === 'GUEST' ? 'KHAS' : 'VOTE')).trim().toUpperCase();
  if (VALID_TOPIC_TYPES.indexOf(topicType) === -1) {
    topicType = 'VOTE';
  }

  var eventId = String(body.eventId || '').trim();
  if (eventId) {
    var evRow = findEventById_(ss, eventId);
    if (!evRow) {
      return { ok: false, error: 'Acara tidak dijumpai.' };
    }
    assertEventAccess_(admin, String(evRow.created_by || '').trim().toLowerCase());
  } else if (admin.role !== 'SUPER_ADMIN') {
    return { ok: false, error: 'ADMIN mesti memilih acara milik sendiri untuk menjana pautan jemputan.' };
  }

  var label = String(body.label || '').trim().slice(0, 120);
  var expiresDays = Math.min(90, Math.max(1, parseInt(body.expiresInDays, 10) || 7));
  var now = new Date();
  var expiresAt = new Date(now.getTime() + expiresDays * 86400000).toISOString();
  var nowIso = now.toISOString();

  var rawToken =
    Utilities.getUuid().replace(/-/g, '') +
    Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  var tokenHash = hashToken_(rawToken);
  var inviteId = 'inv-' + Utilities.getUuid().slice(0, 8);

  var sheet = ss.getSheetByName(SHEET_NAMES.SPEAKER_INVITES);
  var headers = sheet.getDataRange().getValues()[0];
  var obj = {
    invite_id: inviteId,
    token_hash: tokenHash,
    invite_type: inviteType,
    topic_type: topicType,
    event_id: eventId,
    label: label,
    status: 'ACTIVE',
    expires_at: expiresAt,
    used_at: '',
    speaker_id: '',
    created_by: admin.email,
    created_at: nowIso,
  };

  var rowValues = headers.map(function (h) {
    return obj[h] !== undefined ? obj[h] : '';
  });
  sheet.appendRow(rowValues);

  return {
    ok: true,
    rawToken: rawToken,
    invite: {
      invite_id: inviteId,
      invite_type: inviteType,
      topic_type: topicType,
      event_id: eventId,
      label: label,
      status: 'ACTIVE',
      expires_at: expiresAt,
      used_at: '',
      speaker_id: '',
      created_by: admin.email,
      created_at: nowIso,
    },
    invites: getSpeakerInvitesForAdmin_(ss, admin),
  };
}

function handleAdminRevokeSpeakerInvite_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  var inviteId = String(body.inviteId || '').trim();
  if (!inviteId) {
    return { ok: false, error: 'inviteId diperlukan.' };
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.SPEAKER_INVITES);
  var data = sheet.getDataRange().getValues();
  var colIdx = indexMap_(data[0]);

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][colIdx.invite_id] || '').trim() === inviteId) {
      var owner = String(data[r][colIdx.created_by] || '').trim().toLowerCase();
      if (admin.role !== 'SUPER_ADMIN' && owner !== admin.email) {
        return { ok: false, error: 'Akses ditolak: Anda hanya boleh membatalkan jemputan sendiri.' };
      }
      sheet.getRange(r + 1, colIdx.status + 1).setValue('REVOKED');
      return {
        ok: true,
        invites: getSpeakerInvitesForAdmin_(ss, admin),
      };
    }
  }

  return { ok: false, error: 'Jemputan tidak dijumpai.' };
}

function getSpeakerInvitesForAdmin_(ss, admin) {
  var rows = getSheetObjects_(ss, SHEET_NAMES.SPEAKER_INVITES);
  var isSuperAdmin = admin.role === 'SUPER_ADMIN';
  var list = [];

  for (var i = rows.length - 1; i >= 0; i--) {
    var row = rows[i];
    var owner = String(row.created_by || '').trim().toLowerCase();
    if (!isSuperAdmin && owner !== admin.email) continue;
    list.push({
      invite_id: String(row.invite_id || ''),
      invite_type: String(row.invite_type || 'SPEAKER').toUpperCase(),
      topic_type: String(row.topic_type || 'VOTE').toUpperCase(),
      event_id: String(row.event_id || ''),
      label: String(row.label || ''),
      status: String(row.status || 'ACTIVE').toUpperCase(),
      expires_at: String(row.expires_at || ''),
      used_at: String(row.used_at || ''),
      speaker_id: String(row.speaker_id || ''),
      created_by: owner,
      created_at: String(row.created_at || ''),
    });
  }

  return list;
}

function getSpeakersMap_(ss) {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('speakers_map_v1');
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {}
  }

  var rows = getSheetObjects_(ss, SHEET_NAMES.SPEAKERS);
  var list = [];
  var map = {};
  for (var i = rows.length - 1; i >= 0; i--) {
    var row = rows[i];
    var id = String(row.speaker_id || '').trim();
    if (!id) continue;
    var item = {
      speaker_id: id,
      name: String(row.name || ''),
      title: String(row.title || ''),
      bio: String(row.bio || ''),
      image_url: String(row.image_url || ''),
      speaker_type: String(row.speaker_type || 'SPEAKER').toUpperCase(),
      topic_type: String(row.topic_type || 'VOTE').toUpperCase(),
      presentation_title: String(row.presentation_title || ''),
      presentation_description: String(row.presentation_description || ''),
      presentation_slide_url: String(row.presentation_slide_url || ''),
      presentation_video_url: String(row.presentation_video_url || ''),
      poster_url: String(row.poster_url || ''),
      attendee_vote_enabled:
        row.attendee_vote_enabled === '' || row.attendee_vote_enabled === undefined
          ? true
          : parseBool_(row.attendee_vote_enabled),
      created_by: String(row.created_by || ''),
      created_at: String(row.created_at || ''),
      updated_at: String(row.updated_at || ''),
    };
    list.push(item);
    map[id] = item;
  }
  var res = { list: list, map: map };
  try {
    cache.put('speakers_map_v1', JSON.stringify(res), 300);
  } catch (e) {}
  return res;
}

function parseSpeakerIds_(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
  }
  var str = String(raw).trim();
  if (!str) return [];
  if (str.charAt(0) === '[') {
    try {
      var arr = JSON.parse(str);
      if (Array.isArray(arr)) {
        return arr.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
      }
    } catch (e) {}
  }
  return str.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
}

function resolveEventSpeakers_(raw, speakersMap) {
  var ids = parseSpeakerIds_(raw);
  var result = [];
  for (var i = 0; i < ids.length; i++) {
    if (speakersMap[ids[i]]) {
      result.push(speakersMap[ids[i]]);
    }
  }
  return result;
}

function resolvePublicEventSpeakers_(raw, speakersMap, approvalMap) {
  var list = resolveEventSpeakers_(raw, speakersMap);
  var result = [];
  for (var i = 0; i < list.length; i++) {
    var sp = list[i];
    var topicType = String(sp.topic_type || 'VOTE').toUpperCase();
    var hasTopic = Boolean(String(sp.presentation_title || '').trim());
    if (!hasTopic || topicType === 'KHAS') {
      result.push(sp);
      continue;
    }
    var status = approvalMap && approvalMap[sp.speaker_id];
    if (status && status.is_approved) {
      result.push(sp);
    }
  }
  return result;
}

function getEventStatsAndPreview_(ss, eventId) {
  var rsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var counts = { going: 0, maybe: 0, notGoing: 0, total: 0 };
  var preview = [];

  for (var i = 0; i < rsvps.length; i++) {
    var r = rsvps[i];
    if (String(r.event_id || '').trim() !== eventId) continue;
    var st = String(r.rsvp_status || '').toUpperCase();
    if (st === 'GOING') {
      counts.going++;
      var name = String(r.attendee_name || '').trim();
      var email = String(r.attendee_email || '').trim();
      var initial = (name || email || '?').charAt(0).toUpperCase();
      var authMethod = String(r.auth_method || '');
      var picture = authMethod === 'GOOGLE_SSO' ? String(r.attendee_picture || '').trim() : '';

      preview.push({
        name: name || 'Peserta',
        picture: picture,
        initial: initial,
        auth_method: authMethod,
        updated_at: String(r.updated_at || ''),
      });
    } else if (st === 'MAYBE') {
      counts.maybe++;
    } else if (st === 'NOT_GOING') {
      counts.notGoing++;
    }
    counts.total++;
  }

  preview.sort(function (a, b) {
    return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
  });

  return { counts: counts, attendeesPreview: preview };
}

function getEventAttendeesPreview_(ss, eventId) {
  return getEventStatsAndPreview_(ss, eventId).attendeesPreview;
}

/* ============================================================================
 * Analytics, Trends & Directory Builders
 * ========================================================================== */

function buildRsvpCountsMap_(rsvps) {
  var countsByEvent = {};
  for (var i = 0; i < rsvps.length; i++) {
    var evId = String(rsvps[i].event_id || '').trim();
    if (!evId) continue;
    if (!countsByEvent[evId]) {
      countsByEvent[evId] = { going: 0, maybe: 0, notGoing: 0, total: 0 };
    }
    var st = String(rsvps[i].rsvp_status || '').toUpperCase();
    if (st === 'GOING') countsByEvent[evId].going++;
    else if (st === 'MAYBE') countsByEvent[evId].maybe++;
    else if (st === 'NOT_GOING') countsByEvent[evId].notGoing++;
    countsByEvent[evId].total++;
  }
  return countsByEvent;
}

function buildAdminsDirectory_(ss, allEvents, countsByEvent) {
  var admins = getSheetObjects_(ss, SHEET_NAMES.ADMINS);
  var eventsCountByAdmin = {};
  var rsvpCountByAdmin = {};

  for (var i = 0; i < allEvents.length; i++) {
    var ev = allEvents[i];
    var owner = String(ev.created_by || '').trim().toLowerCase();
    var evId = String(ev.event_id || '').trim();
    if (!owner) continue;
    eventsCountByAdmin[owner] = (eventsCountByAdmin[owner] || 0) + 1;
    var evTotal = countsByEvent[evId] ? countsByEvent[evId].total : 0;
    rsvpCountByAdmin[owner] = (rsvpCountByAdmin[owner] || 0) + evTotal;
  }

  var list = [];
  for (var a = 0; a < admins.length; a++) {
    var email = String(admins[a].email || '').trim().toLowerCase();
    if (!email) continue;
    var role = String(admins[a].role || 'ADMIN').trim().toUpperCase();
    list.push({
      email: email,
      role: role,
      added_at: String(admins[a].added_at || ''),
      added_by: String(admins[a].added_by || ''),
      events_created: eventsCountByAdmin[email] || 0,
      total_rsvps: rsvpCountByAdmin[email] || 0,
    });
  }

  return list;
}

function buildUserParticipations_(ss, scopedRsvps, visibleEventMap) {
  var userMap = {};
  var usersSheetRows = getSheetObjects_(ss, SHEET_NAMES.USERS);
  var pointsRows = getSheetObjects_(ss, SHEET_NAMES.USER_POINTS);

  var pointsByEmail = {};
  for (var p = 0; p < pointsRows.length; p++) {
    var pEmail = String(pointsRows[p].user_email || '').trim().toLowerCase();
    if (!pEmail) continue;
    pointsByEmail[pEmail] = (pointsByEmail[pEmail] || 0) + Number(pointsRows[p].points || 0);
  }

  for (var uIdx = 0; uIdx < usersSheetRows.length; uIdx++) {
    var ur = usersSheetRows[uIdx];
    var uEmail = String(ur.email || '').trim().toLowerCase();
    if (!uEmail) continue;
    var urRole = String(ur.role || 'USER').trim().toUpperCase();
    if (VALID_USER_ROLES.indexOf(urRole) === -1) urRole = 'USER';
    userMap[uEmail] = {
      user_id: String(ur.user_id || ''),
      attendee_email: uEmail,
      attendee_name: String(ur.name || ''),
      attendee_phone: String(ur.phone || ''),
      organization: String(ur.organization || ''),
      job_title: String(ur.job_title || ''),
      picture: String(ur.picture || ''),
      bio: String(ur.bio || ''),
      role: urRole,
      total_points: pointsByEmail[uEmail] !== undefined ? pointsByEmail[uEmail] : Number(ur.total_points || 0),
      event_ids_map: {},
      events: [],
      going_count: 0,
      maybe_count: 0,
      not_going_count: 0,
      auth_methods_map: {},
      last_rsvp_at: String(ur.updated_at || ur.created_at || ''),
    };
  }

  for (var i = 0; i < scopedRsvps.length; i++) {
    var row = scopedRsvps[i];
    var email = String(row.attendee_email || '').trim().toLowerCase();
    if (!email) continue;

    var evId = String(row.event_id || '').trim();
    var ev = visibleEventMap[evId];
    var status = String(row.rsvp_status || '').toUpperCase();
    var updatedAt = String(row.updated_at || '');
    var authMethod = String(row.auth_method || '');

    if (!userMap[email]) {
      userMap[email] = {
        user_id: '',
        attendee_email: email,
        attendee_name: String(row.attendee_name || ''),
        attendee_phone: String(row.attendee_phone || ''),
        organization: '',
        job_title: '',
        picture: '',
        bio: '',
        role: 'USER',
        total_points: pointsByEmail[email] || 0,
        event_ids_map: {},
        events: [],
        going_count: 0,
        maybe_count: 0,
        not_going_count: 0,
        auth_methods_map: {},
        last_rsvp_at: updatedAt,
      };
    }

    var u = userMap[email];
    if (!u.attendee_name && row.attendee_name) u.attendee_name = String(row.attendee_name);
    if (!u.attendee_phone && row.attendee_phone) u.attendee_phone = String(row.attendee_phone);
    if (authMethod) u.auth_methods_map[authMethod] = true;
    if (updatedAt && (!u.last_rsvp_at || updatedAt > u.last_rsvp_at)) {
      u.last_rsvp_at = updatedAt;
    }

    if (status === 'GOING') u.going_count++;
    else if (status === 'MAYBE') u.maybe_count++;
    else if (status === 'NOT_GOING') u.not_going_count++;

    if (!u.event_ids_map[evId]) {
      u.event_ids_map[evId] = true;
      u.events.push({
        event_id: evId,
        event_name: ev ? ev.event_name : evId,
        event_date: ev ? ev.event_date : '',
        rsvp_status: status,
        auth_method: authMethod,
        updated_at: updatedAt,
      });
    }
  }

  var list = [];
  for (var key in userMap) {
    if (!userMap.hasOwnProperty(key)) continue;
    var item = userMap[key];
    var authMethods = [];
    for (var m in item.auth_methods_map) {
      if (item.auth_methods_map.hasOwnProperty(m)) authMethods.push(m);
    }
    list.push({
      user_id: item.user_id,
      attendee_email: item.attendee_email,
      attendee_name: item.attendee_name,
      attendee_phone: item.attendee_phone,
      organization: item.organization,
      job_title: item.job_title,
      picture: item.picture,
      bio: item.bio,
      total_points: item.total_points,
      event_count: item.events.length,
      going_count: item.going_count,
      maybe_count: item.maybe_count,
      not_going_count: item.not_going_count,
      auth_methods: authMethods,
      last_rsvp_at: item.last_rsvp_at,
      events: item.events,
    });
  }

  list.sort(function (a, b) {
    var cmp = String(b.last_rsvp_at || '').localeCompare(String(a.last_rsvp_at || ''));
    if (cmp !== 0) return cmp;
    return b.event_count - a.event_count;
  });

  return list;
}

function buildAnalytics_(visibleEvents, scopedRsvps, visibleEventMap) {
  var totalGoing = 0;
  var totalMaybe = 0;
  var totalNotGoing = 0;
  var ssoCount = 0;
  var emailCount = 0;
  var waSentCount = 0;
  var dailyMap = {};
  var userEventSets = {};

  for (var i = 0; i < scopedRsvps.length; i++) {
    var r = scopedRsvps[i];
    var st = String(r.rsvp_status || '').toUpperCase();
    var auth = String(r.auth_method || '').toUpperCase();
    var email = String(r.attendee_email || '').trim().toLowerCase();
    var evId = String(r.event_id || '').trim();

    if (st === 'GOING') totalGoing++;
    else if (st === 'MAYBE') totalMaybe++;
    else if (st === 'NOT_GOING') totalNotGoing++;

    if (auth === 'GOOGLE_SSO') ssoCount++;
    else if (auth === 'EMAIL_GUEST') emailCount++;

    if (String(r.wa_sent_at || '').trim()) {
      waSentCount++;
    }

    if (email && evId) {
      if (!userEventSets[email]) userEventSets[email] = {};
      userEventSets[email][evId] = true;
    }

    var dateKey = extractDateKey_(r.updated_at);
    if (dateKey) {
      if (!dailyMap[dateKey]) {
        dailyMap[dateKey] = { date: dateKey, going: 0, maybe: 0, notGoing: 0, total: 0 };
      }
      if (st === 'GOING') dailyMap[dateKey].going++;
      else if (st === 'MAYBE') dailyMap[dateKey].maybe++;
      else if (st === 'NOT_GOING') dailyMap[dateKey].notGoing++;
      dailyMap[dateKey].total++;
    }
  }

  var dailyTrend = [];
  for (var d in dailyMap) {
    if (dailyMap.hasOwnProperty(d)) {
      dailyTrend.push(dailyMap[d]);
    }
  }
  dailyTrend.sort(function (a, b) {
    return a.date.localeCompare(b.date);
  });

  var uniqueUsers = 0;
  var multiEventUsers = 0;
  var maxEventsJoined = 0;
  var distribution = { one: 0, two: 0, threePlus: 0 };

  for (var u in userEventSets) {
    if (!userEventSets.hasOwnProperty(u)) continue;
    uniqueUsers++;
    var cnt = 0;
    for (var eid in userEventSets[u]) {
      if (userEventSets[u].hasOwnProperty(eid)) cnt++;
    }
    if (cnt > 1) multiEventUsers++;
    if (cnt > maxEventsJoined) maxEventsJoined = cnt;
    if (cnt === 1) distribution.one++;
    else if (cnt === 2) distribution.two++;
    else if (cnt >= 3) distribution.threePlus++;
  }

  var eventBreakdown = [];
  for (var e = 0; e < visibleEvents.length; e++) {
    var ev = visibleEvents[e];
    eventBreakdown.push({
      event_id: ev.event_id,
      event_name: ev.event_name,
      status: ev.status,
      going: ev.counts.going,
      maybe: ev.counts.maybe,
      notGoing: ev.counts.notGoing,
      total: ev.counts.total,
      max_capacity: ev.max_capacity,
    });
  }

  return {
    summary: {
      totalEvents: visibleEvents.length,
      activeEvents: visibleEvents.filter(function (ev) { return ev.status === 'ACTIVE'; }).length,
      totalRsvps: scopedRsvps.length,
      totalGoing: totalGoing,
      totalMaybe: totalMaybe,
      totalNotGoing: totalNotGoing,
      uniqueParticipants: uniqueUsers,
      multiEventParticipants: multiEventUsers,
      maxEventsJoined: maxEventsJoined,
      avgEventsPerUser: uniqueUsers > 0 ? Math.round((scopedRsvps.length / uniqueUsers) * 100) / 100 : 0,
      waSentCount: waSentCount,
    },
    authBreakdown: {
      googleSso: ssoCount,
      emailGuest: emailCount,
    },
    multiEventDistribution: distribution,
    dailyTrend: dailyTrend,
    eventBreakdown: eventBreakdown,
  };
}

function extractDateKey_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  return '';
}

/* ============================================================================
 * Wasapla.org API v2.0 Integration
 * ========================================================================== */

function hasWasaplaConfig_() {
  var props = PropertiesService.getScriptProperties();
  return Boolean(
    props.getProperty('WASAPLA_MATCHING_URL') &&
    props.getProperty('WASAPLA_API_KEY') &&
    props.getProperty('WASAPLA_DOMAIN')
  );
}

function formatWasaplaPhone_(phone) {
  var clean = String(phone || '').replace(/[^0-9]/g, '');
  if (!clean) return '';
  if (clean.charAt(0) === '0') {
    return '6' + clean;
  }
  if (clean.charAt(0) === '1' && clean.length >= 9 && clean.length <= 10) {
    return '60' + clean;
  }
  return clean;
}

function resolveWasaplaSendUrl_(rawUrl) {
  var clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (/\.php$/i.test(clean)) {
    return clean;
  }
  clean = clean.replace(/\/send$/i, '');
  return clean + '/send';
}

function normalizeWasaplaDomain_(rawDomain) {
  return String(rawDomain || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .toLowerCase();
}

function sendWasaplaMessage_(phone, message) {
  var props = PropertiesService.getScriptProperties();
  var matchingUrl = props.getProperty('WASAPLA_MATCHING_URL');
  var apiKey = String(props.getProperty('WASAPLA_API_KEY') || '').trim();
  var domain = normalizeWasaplaDomain_(props.getProperty('WASAPLA_DOMAIN'));

  var url = resolveWasaplaSendUrl_(matchingUrl);
  if (!url || !apiKey || !domain) {
    throw new Error('Wasapla Script Properties incomplete');
  }

  var formattedPhone = formatWasaplaPhone_(phone);
  if (!formattedPhone) {
    throw new Error('Nombor telefon tidak sah untuk Wasapla');
  }

  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'X-Api-Key': apiKey,
      'X-App-Domain': domain,
    },
    payload: JSON.stringify({
      phone: formattedPhone,
      message: message,
    }),
  });

  var code = res.getResponseCode();
  var text = res.getContentText() || '';
  var parsed = {};
  try {
    parsed = JSON.parse(text);
  } catch (e) {}

  if (code < 200 || code >= 300 || parsed.success === false || parsed.ok === false) {
    var detail = parsed.error || parsed.message || text.slice(0, 200);
    throw new Error('Wasapla HTTP ' + code + (detail ? ': ' + detail : ''));
  }
  return parsed;
}

function formatEventScheduleText_(eventRow) {
  var startDate = formatSheetDate_(eventRow.event_date);
  var endDate = formatSheetDate_(eventRow.event_end_date);
  var startTime = formatSheetTime_(eventRow.event_time);
  var endTime = formatSheetTime_(eventRow.event_end_time);

  if (!startDate) return '';
  if (endDate && endDate !== startDate) {
    var s = startDate + (startTime ? ' (' + startTime + ')' : '');
    var e = endDate + (endTime ? ' (' + endTime + ')' : '');
    return s + ' - ' + e;
  }
  var timePart = '';
  if (startTime && endTime) timePart = ' • ' + startTime + ' - ' + endTime;
  else if (startTime) timePart = ' • ' + startTime;
  return startDate + timePart;
}

function buildDefaultRsvpMessage_(eventRow, attendeeName, rsvpStatus) {
  var scheduleStr = formatEventScheduleText_(eventRow);
  var lines = [
    'Hai ' + attendeeName + '! Terima kasih atas RSVP anda.',
    '',
    'Acara: ' + eventRow.event_name,
    'Status: ' + rsvpStatus,
  ];
  if (scheduleStr) lines.push('Tarikh: ' + scheduleStr);
  if (eventRow.location) lines.push('Lokasi: ' + eventRow.location);
  return lines.join('\n');
}

function buildSelectedMessage_(eventRow, attendeeName) {
  var scheduleStr = formatEventScheduleText_(eventRow);
  var lines = [
    'Tahniah ' + attendeeName + '! Penyertaan anda telah *TERPILIH* untuk:',
    '',
    '*' + eventRow.event_name + '*',
  ];
  if (scheduleStr) lines.push('Tarikh: ' + scheduleStr);
  if (eventRow.location) lines.push('Lokasi: ' + eventRow.location);
  lines.push('', 'Jumpa anda di sana!');
  return lines.join('\n');
}

function applyMessageTemplate_(template, eventRow, attendeeName, rsvpStatus) {
  var startTime = formatSheetTime_(eventRow.event_time);
  var endTime = formatSheetTime_(eventRow.event_end_time);
  var timeDisplay = startTime && endTime ? startTime + ' - ' + endTime : startTime;
  var startDate = formatSheetDate_(eventRow.event_date);
  var endDate = formatSheetDate_(eventRow.event_end_date);
  var dateDisplay = endDate && endDate !== startDate ? startDate + ' - ' + endDate : startDate;

  return template
    .replace(/\{name\}/gi, attendeeName)
    .replace(/\{event\}/gi, String(eventRow.event_name || ''))
    .replace(/\{date\}/gi, dateDisplay)
    .replace(/\{time\}/gi, timeDisplay)
    .replace(/\{location\}/gi, String(eventRow.location || ''))
    .replace(/\{status\}/gi, rsvpStatus)
    .replace(/\{link\}/gi, String(eventRow.extra_link || ''));
}

/* ============================================================================
 * Auth & Security Helpers
 * ========================================================================== */

function verifyGoogleIdToken_(idToken) {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing Google ID token.');
  }

  var cache = CacheService.getScriptCache();
  var tokenKey = '';
  try {
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken);
    tokenKey = 'tok_' + digest.map(function (b) {
      return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
    }).join('').slice(0, 32);
    var cachedRaw = cache.get(tokenKey);
    if (cachedRaw) {
      var cachedUser = JSON.parse(cachedRaw);
      if (cachedUser && cachedUser.exp && cachedUser.exp > Math.floor(Date.now() / 1000)) {
        return {
          email: cachedUser.email,
          name: cachedUser.name,
          picture: cachedUser.picture,
        };
      }
    }
  } catch (e) {}

  var url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken);
  var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  var code = response.getResponseCode();

  if (code !== 200) {
    throw new Error('Token Google tidak sah atau telah tamat tempoh.');
  }

  var payload = JSON.parse(response.getContentText());
  var isVerified = payload.email_verified === true || payload.email_verified === 'true';
  if (!isVerified || !payload.email) {
    throw new Error('Emel akaun Google tidak disahkan.');
  }

  var expectedClientId = PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID');
  if (expectedClientId && payload.aud !== expectedClientId) {
    throw new Error('Google ID token audience mismatch.');
  }

  var result = {
    email: String(payload.email).toLowerCase(),
    name: String(payload.name || ''),
    picture: String(payload.picture || ''),
  };

  if (tokenKey) {
    try {
      var expSec = Number(payload.exp || 0);
      var ttl = Math.min(300, Math.max(30, expSec - Math.floor(Date.now() / 1000)));
      cache.put(
        tokenKey,
        JSON.stringify({ email: result.email, name: result.name, picture: result.picture, exp: expSec }),
        ttl
      );
    } catch (e) {}
  }

  return result;
}

function requireAdmin_(ss, idToken) {
  var user = verifyGoogleIdToken_(idToken);
  var admins = getSheetObjects_(ss, SHEET_NAMES.ADMINS);

  for (var i = 0; i < admins.length; i++) {
    var adminEmail = String(admins[i].email || '').trim().toLowerCase();
    var role = String(admins[i].role || 'ADMIN').trim().toUpperCase();
    if (adminEmail && adminEmail === user.email && VALID_ADMIN_ROLES.indexOf(role) !== -1) {
      return {
        email: user.email,
        name: user.name,
        picture: user.picture,
        role: role,
      };
    }
  }

  throw new Error('Akses ditolak: ' + user.email + ' tidak berdaftar dalam senarai Admins. Sila hubungi SUPER_ADMIN.');
}

function requireSuperAdmin_(ss, idToken) {
  var admin = requireAdmin_(ss, idToken);
  if (admin.role !== 'SUPER_ADMIN') {
    throw new Error('Akses ditolak: Hanya SUPER_ADMIN dibenarkan melakukan tindakan ini.');
  }
  return admin;
}

function assertEventAccess_(admin, eventCreatedByEmail) {
  if (admin.role === 'SUPER_ADMIN') return;
  if (isPanelOnlyRole_(admin.role)) {
    throw new Error('Akses ditolak: PANEL/COMMITTEE tidak dibenarkan menguruskan acara.');
  }
  if (!eventCreatedByEmail || eventCreatedByEmail !== admin.email) {
    throw new Error('Akses ditolak: ADMIN hanya boleh menguruskan acara yang dicipta oleh anda sendiri.');
  }
}

/* ============================================================================
 * Spreadsheet & Utility Helpers
 * ========================================================================== */

function findEventById_(ss, eventId) {
  var events = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  for (var i = 0; i < events.length; i++) {
    if (String(events[i].event_id).trim() === eventId) {
      return events[i];
    }
  }
  return null;
}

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

function invalidateAllPublicEventCaches_(ss) {
  try {
    var cache = CacheService.getScriptCache();
    var keys = ['public_events_v1', 'speakers_map_v1'];
    var events = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
    for (var i = 0; i < events.length; i++) {
      var id = String(events[i].event_id || '').trim();
      if (id) {
        keys.push('event_' + id.slice(0, 120));
      }
    }
    cache.removeAll(keys);
  } catch (e) {}
}

function invalidatePublicCache_(eventId) {
  try {
    var cache = CacheService.getScriptCache();
    var keys = ['public_events_v1', 'speakers_map_v1'];
    if (eventId) {
      keys.push('event_' + String(eventId).slice(0, 120));
    }
    cache.removeAll(keys);
  } catch (e) {}
}

function ensureDatabaseReady_(ss, force) {
  var cache = CacheService.getScriptCache();
  var schemaCacheKey = 'db_schema_ready_v13';
  if (!force && cache.get(schemaCacheKey) === '1') {
    return;
  }

  var tabNames = [
    SHEET_NAMES.ADMINS,
    SHEET_NAMES.EVENTS,
    SHEET_NAMES.RSVPS,
    SHEET_NAMES.SPEAKERS,
    SHEET_NAMES.SPEAKER_INVITES,
    SHEET_NAMES.TOPIC_VOTES,
    SHEET_NAMES.SPECIAL_QRS,
    SHEET_NAMES.USER_POINTS,
    SHEET_NAMES.USERS,
    SHEET_NAMES.PRODUCTS,
    SHEET_NAMES.ATTENDEE_VOTES,
  ];
  for (var i = 0; i < tabNames.length; i++) {
    var name = tabNames[i];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    var expectedHeaders = HEADERS[name];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    } else {
      var currentHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      var missing = [];
      for (var c = 0; c < expectedHeaders.length; c++) {
        if (currentHeaders.indexOf(expectedHeaders[c]) === -1) {
          missing.push(expectedHeaders[c]);
        }
      }
      if (missing.length > 0) {
        var startCol = currentHeaders.length + 1;
        sheet.getRange(1, startCol, 1, missing.length).setValues([missing]).setFontWeight('bold');
      }
    }
  }

  seedDefaultProductIfEmpty_(ss);

  try {
    cache.put(schemaCacheKey, '1', 21600);
  } catch (e) {}
}

function indexMap_(headers) {
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    map[String(headers[i]).trim()] = i;
  }
  return map;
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

function normalizePhone_(phone) {
  return String(phone || '').replace(/[\s\-\(\)\+]/g, '').trim();
}

function testWasapla() {
  var props = PropertiesService.getScriptProperties();
  var rawUrl = String(props.getProperty('WASAPLA_MATCHING_URL') || '').trim();
  var apiKey = String(props.getProperty('WASAPLA_API_KEY') || '').trim();
  var domain = normalizeWasaplaDomain_(props.getProperty('WASAPLA_DOMAIN'));
  var sendUrl = resolveWasaplaSendUrl_(rawUrl);

  Logger.log('WASAPLA_MATCHING_URL (raw): ' + rawUrl);
  Logger.log('Resolved Send URL: ' + sendUrl);
  Logger.log('WASAPLA_DOMAIN (X-App-Domain): ' + domain);
  Logger.log('WASAPLA_API_KEY prefix: ' + (apiKey ? apiKey.slice(0, 12) + '...' : '(EMPTY)'));

  if (!sendUrl || !apiKey || !domain) {
    Logger.log('ERROR: Script Properties tidak lengkap.');
    return;
  }

  if (!/\.php$/i.test(sendUrl)) {
    var statusUrl = sendUrl.replace(/\/send$/i, '') + '/status';
    var res = UrlFetchApp.fetch(statusUrl, {
      method: 'get',
      muteHttpExceptions: true,
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'X-Api-Key': apiKey,
        'X-App-Domain': domain,
      },
    });
    Logger.log('GET ' + statusUrl + ' -> HTTP ' + res.getResponseCode());
    Logger.log('Response: ' + res.getContentText());
  } else {
    Logger.log('Endpoint menggunakan PHP (' + sendUrl + '). Sila semak dengan adminSendWasapla atau curl POST.');
  }
}

function isValidMalaysiaPhone_(phone) {
  return /^01\d{8,9}$/.test(phone) || /^0\d{8,11}$/.test(phone) || /^60\d{9,11}$/.test(phone);
}

function parseBool_(val) {
  if (typeof val === 'boolean') return val;
  var str = String(val || '').trim().toUpperCase();
  return str === 'TRUE' || str === '1' || str === 'YES';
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

/* ============================================================================
 * Topic Voting (PANEL + COMMITTEE + ADMIN + SUPER_ADMIN)
 * ========================================================================== */

function getEligibleTopicVoters_(ss) {
  var rows = getSheetObjects_(ss, SHEET_NAMES.ADMINS);
  var seen = {};
  var voters = [];
  for (var i = 0; i < rows.length; i++) {
    var email = String(rows[i].email || '').trim().toLowerCase();
    var role = String(rows[i].role || 'ADMIN').trim().toUpperCase();
    if (!email || seen[email]) continue;
    if (VALID_ADMIN_ROLES.indexOf(role) === -1) continue;
    seen[email] = true;
    voters.push({ email: email, role: role });
  }
  var userRows = getSheetObjects_(ss, SHEET_NAMES.USERS);
  for (var u = 0; u < userRows.length; u++) {
    var uEmail = String(userRows[u].email || '').trim().toLowerCase();
    var uRole = String(userRows[u].role || 'USER').trim().toUpperCase();
    if (!uEmail || seen[uEmail]) continue;
    if (uRole !== 'PANEL') continue;
    seen[uEmail] = true;
    voters.push({ email: uEmail, role: 'PANEL' });
  }
  return voters;
}

function getVoterRoleForEmail_(ss, email) {
  var cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return '';
  var voters = getEligibleTopicVoters_(ss);
  for (var i = 0; i < voters.length; i++) {
    if (voters[i].email === cleanEmail) {
      return voters[i].role;
    }
  }
  return '';
}

function castTopicVoteForVoter_(ss, voterEmail, voterRole, body) {
  var speakerId = String(body.speakerId || '').trim();
  var vote = String(body.vote || '').trim().toUpperCase();
  var comment = String(body.comment || '').trim().slice(0, 300);

  if (!speakerId) {
    return { ok: false, error: 'speakerId diperlukan.' };
  }
  if (VALID_VOTES.indexOf(vote) === -1) {
    return { ok: false, error: 'Undian tidak sah (APPROVE atau REJECT).' };
  }

  var speakersData = getSpeakersMap_(ss);
  var speaker = speakersData.map[speakerId];
  if (!speaker) {
    return { ok: false, error: 'Topik / Speaker tidak dijumpai.' };
  }
  if (String(speaker.topic_type || 'VOTE').toUpperCase() === 'KHAS') {
    return { ok: false, error: 'Topik bertanda KHAS tidak memerlukan undian.' };
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.TOPIC_VOTES);
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var colIdx = indexMap_(headers);
  var existingRow = -1;

  for (var r = 1; r < data.length; r++) {
    var rowSp = String(data[r][colIdx.speaker_id] || '').trim();
    var rowVoter = String(data[r][colIdx.voter_email] || '').trim().toLowerCase();
    if (rowSp === speakerId && rowVoter === voterEmail) {
      existingRow = r + 1;
      break;
    }
  }

  var nowIso = new Date().toISOString();
  var voteId = existingRow > 0 ? String(data[existingRow - 1][colIdx.vote_id]) : 'vt-' + Utilities.getUuid().slice(0, 8);
  var obj = {
    vote_id: voteId,
    speaker_id: speakerId,
    voter_email: voterEmail,
    voter_role: voterRole,
    vote: vote,
    comment: comment,
    updated_at: nowIso,
  };

  var rowValues = headers.map(function (h) {
    return obj[h] !== undefined ? obj[h] : '';
  });

  if (existingRow > 0) {
    sheet.getRange(existingRow, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }

  invalidateAllPublicEventCaches_(ss);

  return {
    ok: true,
    topics: buildTopicsWithVotes_(ss, speakersData.list, voterEmail),
  };
}

function handleUserVoteTopic_(ss, body) {
  var tokenUser = verifyGoogleIdToken_(body.idToken);
  var voterRole = getVoterRoleForEmail_(ss, tokenUser.email);
  if (!voterRole) {
    return { ok: false, error: 'Akses ditolak: Hanya pengguna berperanan PANEL atau ADMIN dibenarkan mengundi.' };
  }
  return castTopicVoteForVoter_(ss, tokenUser.email, voterRole, body);
}

function getTopicApprovalMap_(ss, speakersList) {
  var eligibleVoters = getEligibleTopicVoters_(ss);
  var eligibleMap = {};
  for (var e = 0; e < eligibleVoters.length; e++) {
    eligibleMap[eligibleVoters[e].email] = eligibleVoters[e].role;
  }

  var votes = getSheetObjects_(ss, SHEET_NAMES.TOPIC_VOTES);
  var votesBySpeaker = {};
  for (var i = 0; i < votes.length; i++) {
    var v = votes[i];
    var spId = String(v.speaker_id || '').trim();
    var vEmail = String(v.voter_email || '').trim().toLowerCase();
    if (!spId || !vEmail) continue;
    if (!votesBySpeaker[spId]) votesBySpeaker[spId] = {};
    votesBySpeaker[spId][vEmail] = {
      email: vEmail,
      role: String(v.voter_role || eligibleMap[vEmail] || ''),
      vote: String(v.vote || '').toUpperCase(),
      comment: String(v.comment || ''),
      updated_at: String(v.updated_at || ''),
    };
  }

  var approvalMap = {};
  var eligibleCount = eligibleVoters.length;

  for (var j = 0; j < speakersList.length; j++) {
    var sp = speakersList[j];
    var spId2 = sp.speaker_id;
    var topicType = String(sp.topic_type || 'VOTE').toUpperCase();
    var spVotes = votesBySpeaker[spId2] || {};

    var approve = 0;
    var reject = 0;
    var votedEligibleCount = 0;
    var roster = [];

    for (var k = 0; k < eligibleVoters.length; k++) {
      var evoter = eligibleVoters[k];
      var cast = spVotes[evoter.email];
      if (cast && (cast.vote === 'APPROVE' || cast.vote === 'REJECT')) {
        votedEligibleCount++;
        if (cast.vote === 'APPROVE') approve++;
        else if (cast.vote === 'REJECT') reject++;
        roster.push({
          email: evoter.email,
          role: evoter.role,
          vote: cast.vote,
          comment: cast.comment,
          updated_at: cast.updated_at,
        });
      } else {
        roster.push({
          email: evoter.email,
          role: evoter.role,
          vote: '',
          comment: '',
          updated_at: '',
        });
      }
    }

    var allVoted = eligibleCount > 0 && votedEligibleCount >= eligibleCount;
    var isApproved = topicType === 'KHAS' ? true : allVoted && approve > reject;
    var approvalStatus =
      topicType === 'KHAS'
        ? 'KHAS'
        : allVoted
        ? approve > reject
          ? 'APPROVED'
          : 'REJECTED'
        : 'PENDING';

    approvalMap[spId2] = {
      eligible_count: eligibleCount,
      voted_count: votedEligibleCount,
      approve: approve,
      reject: reject,
      all_voted: allVoted,
      is_approved: isApproved,
      approval_status: approvalStatus,
      voter_roster: roster,
      spVotes: spVotes,
    };
  }

  return approvalMap;
}

function buildTopicsWithVotes_(ss, speakersList, voterEmail) {
  var approvalMap = getTopicApprovalMap_(ss, speakersList);
  var cleanVoterEmail = String(voterEmail || '').trim().toLowerCase();
  var result = [];

  for (var j = 0; j < speakersList.length; j++) {
    var sp = speakersList[j];
    if (!String(sp.presentation_title || '').trim()) {
      continue;
    }
    var meta = approvalMap[sp.speaker_id] || {
      eligible_count: 0,
      voted_count: 0,
      approve: 0,
      reject: 0,
      all_voted: false,
      is_approved: sp.topic_type === 'KHAS',
      approval_status: sp.topic_type === 'KHAS' ? 'KHAS' : 'PENDING',
      voter_roster: [],
      spVotes: {},
    };
    var myCast = cleanVoterEmail ? meta.spVotes[cleanVoterEmail] : null;
    var votersList = [];
    for (var key in meta.spVotes) {
      if (meta.spVotes.hasOwnProperty(key)) {
        votersList.push(meta.spVotes[key]);
      }
    }

    var attendeeVotes = getSheetObjects_(ss, SHEET_NAMES.ATTENDEE_VOTES);
    var attCounts = {};
    var attSums = {};
    for (var av = 0; av < attendeeVotes.length; av++) {
      var avRow = attendeeVotes[av];
      if (String(avRow.target_type || '').toUpperCase() !== 'PRODUCT') continue;
      var avTid = String(avRow.target_id || '').trim();
      if (avTid.indexOf('speaker:') !== 0) continue;
      var avSpId = avTid.slice(8);
      var avRating = Number(avRow.rating || 0);
      if (avRating < 1 || avRating > 5) avRating = 5;
      attCounts[avSpId] = (attCounts[avSpId] || 0) + 1;
      attSums[avSpId] = (attSums[avSpId] || 0) + avRating;
    }

    var attCnt = attCounts[sp.speaker_id] || 0;
    var attAvg = attCnt > 0 ? Math.round((attSums[sp.speaker_id] / attCnt) * 10) / 10 : 0;

    result.push({
      speaker_id: sp.speaker_id,
      name: sp.name,
      title: sp.title,
      image_url: sp.image_url,
      topic_type: sp.topic_type || 'VOTE',
      attendee_vote_enabled: sp.attendee_vote_enabled !== false,
      attendee_rating: { count: attCnt, avg: attAvg },
      presentation_title: sp.presentation_title,
      presentation_description: sp.presentation_description,
      presentation_slide_url: sp.presentation_slide_url,
      presentation_video_url: sp.presentation_video_url,
      poster_url: sp.poster_url,
      eligible_count: meta.eligible_count,
      voted_count: meta.voted_count,
      all_voted: meta.all_voted,
      is_approved: meta.is_approved,
      approval_status: meta.approval_status,
      voter_roster: meta.voter_roster,
      votes: {
        approve: meta.approve,
        reject: meta.reject,
        total: votersList.length,
        myVote: myCast ? myCast.vote : '',
        myComment: myCast ? myCast.comment : '',
        voters: votersList,
      },
    });
  }

  return result;
}

function handleAdminVoteTopic_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  return castTopicVoteForVoter_(ss, admin.email, admin.role, body);
}

function handleAdminUpdateSpeakerTopicType_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  if (isPanelOnlyRole_(admin.role)) {
    return { ok: false, error: 'Akses ditolak: PANEL/COMMITTEE tidak boleh menukar jenis topik.' };
  }
  var speakerId = String(body.speakerId || '').trim();
  var topicType = String(body.topicType || '').trim().toUpperCase();
  if (!speakerId || VALID_TOPIC_TYPES.indexOf(topicType) === -1) {
    return { ok: false, error: 'speakerId atau topicType (VOTE / KHAS) tidak sah.' };
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.SPEAKERS);
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var colIdx = indexMap_(headers);
  var updated = false;

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][colIdx.speaker_id] || '').trim() === speakerId) {
      sheet.getRange(r + 1, colIdx.topic_type + 1).setValue(topicType);
      updated = true;
      break;
    }
  }

  if (!updated) {
    return { ok: false, error: 'Speaker / Topik tidak dijumpai.' };
  }

  invalidateAllPublicEventCaches_(ss);
  var speakersData = getSpeakersMap_(ss);
  return {
    ok: true,
    speakers: speakersData.list,
    topics: buildTopicsWithVotes_(ss, speakersData.list, admin.email),
  };
}

/* ============================================================================
 * Special Event QRs & User Points System
 * ========================================================================== */

function getSpecialQRsForEvents_(ss, visibleEventIds) {
  var rows = getSheetObjects_(ss, SHEET_NAMES.SPECIAL_QRS);
  var list = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    var row = rows[i];
    var evId = String(row.event_id || '').trim();
    if (!visibleEventIds[evId]) continue;
    list.push({
      qr_id: String(row.qr_id || ''),
      event_id: evId,
      title: String(row.title || ''),
      points: Number(row.points || 0),
      status: String(row.status || 'ACTIVE').toUpperCase(),
      created_by: String(row.created_by || ''),
      created_at: String(row.created_at || ''),
    });
  }
  return list;
}

function handleAdminCreateSpecialQr_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  if (isPanelOnlyRole_(admin.role)) {
    return { ok: false, error: 'Akses ditolak.' };
  }
  var eventId = String(body.eventId || '').trim();
  var title = String(body.title || '').trim();
  var points = Math.max(1, Math.min(100, parseInt(body.points, 10) || 2));

  if (!eventId || !title) {
    return { ok: false, error: 'eventId dan tajuk QR diperlukan.' };
  }

  var evRow = findEventById_(ss, eventId);
  if (!evRow) {
    return { ok: false, error: 'Acara tidak dijumpai.' };
  }
  assertEventAccess_(admin, String(evRow.created_by || '').trim().toLowerCase());

  var qrId = 'spqr-' + Utilities.getUuid().slice(0, 10);
  var nowIso = new Date().toISOString();
  var sheet = ss.getSheetByName(SHEET_NAMES.SPECIAL_QRS);
  var headers = sheet.getDataRange().getValues()[0];
  var obj = {
    qr_id: qrId,
    event_id: eventId,
    title: title,
    points: points,
    status: 'ACTIVE',
    created_by: admin.email,
    created_at: nowIso,
  };

  var rowValues = headers.map(function (h) {
    return obj[h] !== undefined ? obj[h] : '';
  });
  sheet.appendRow(rowValues);

  var visibleIds = {};
  var allEvents = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  for (var i = 0; i < allEvents.length; i++) {
    var id = String(allEvents[i].event_id || '').trim();
    var owner = String(allEvents[i].created_by || '').trim().toLowerCase();
    if (admin.role === 'SUPER_ADMIN' || owner === admin.email) {
      visibleIds[id] = true;
    }
  }

  return {
    ok: true,
    qr: obj,
    specialQRs: getSpecialQRsForEvents_(ss, visibleIds),
  };
}

function handleAdminToggleSpecialQr_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  if (isPanelOnlyRole_(admin.role)) {
    return { ok: false, error: 'Akses ditolak.' };
  }
  var qrId = String(body.qrId || '').trim();
  var nextStatus = String(body.status || 'DISABLED').trim().toUpperCase();
  if (!qrId || (nextStatus !== 'ACTIVE' && nextStatus !== 'DISABLED')) {
    return { ok: false, error: 'qrId atau status tidak sah.' };
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.SPECIAL_QRS);
  var data = sheet.getDataRange().getValues();
  var colIdx = indexMap_(data[0]);
  var found = false;

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][colIdx.qr_id] || '').trim() === qrId) {
      var evId = String(data[r][colIdx.event_id] || '').trim();
      var evRow = findEventById_(ss, evId);
      if (evRow) {
        assertEventAccess_(admin, String(evRow.created_by || '').trim().toLowerCase());
      }
      sheet.getRange(r + 1, colIdx.status + 1).setValue(nextStatus);
      found = true;
      break;
    }
  }

  if (!found) {
    return { ok: false, error: 'QR khas tidak dijumpai.' };
  }

  var visibleIds = {};
  var allEvents = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  for (var i = 0; i < allEvents.length; i++) {
    var id = String(allEvents[i].event_id || '').trim();
    var owner = String(allEvents[i].created_by || '').trim().toLowerCase();
    if (admin.role === 'SUPER_ADMIN' || owner === admin.email) {
      visibleIds[id] = true;
    }
  }

  return {
    ok: true,
    specialQRs: getSpecialQRsForEvents_(ss, visibleIds),
  };
}

function awardUserPointsIfNew_(ss, email, name, eventId, sourceType, sourceId, points, description) {
  var cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !points) return 0;

  var sheet = ss.getSheetByName(SHEET_NAMES.USER_POINTS);
  var rows = getSheetObjects_(ss, SHEET_NAMES.USER_POINTS);

  for (var i = 0; i < rows.length; i++) {
    if (
      String(rows[i].user_email || '').trim().toLowerCase() === cleanEmail &&
      String(rows[i].source_type || '').toUpperCase() === sourceType &&
      String(rows[i].source_id || '').trim() === String(sourceId).trim()
    ) {
      return 0; // Already awarded
    }
  }

  var headers = sheet.getDataRange().getValues()[0];
  var obj = {
    tx_id: 'pt-' + Utilities.getUuid().slice(0, 10),
    user_email: cleanEmail,
    user_name: String(name || ''),
    event_id: String(eventId || ''),
    source_type: sourceType,
    source_id: String(sourceId || ''),
    points: Number(points),
    description: String(description || ''),
    created_at: new Date().toISOString(),
  };

  var rowValues = headers.map(function (h) {
    return obj[h] !== undefined ? obj[h] : '';
  });
  sheet.appendRow(rowValues);
  syncUserTotalPoints_(ss, cleanEmail);
  return Number(points);
}

function upsertUserProfile_(ss, email, updates) {
  var cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  var sheet = ss.getSheetByName(SHEET_NAMES.USERS);
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var colIdx = indexMap_(headers);
  var targetRow = -1;

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][colIdx.email] || '').trim().toLowerCase() === cleanEmail) {
      targetRow = r + 1;
      break;
    }
  }

  var nowIso = new Date().toISOString();
  updates = updates || {};

  if (targetRow > 0) {
    var rowArr = data[targetRow - 1];
    var existing = {};
    for (var c = 0; c < headers.length; c++) {
      existing[headers[c]] = rowArr[c];
    }

    if (updates.name !== undefined) existing.name = String(updates.name).trim();
    else if (updates.name_if_empty && !String(existing.name || '').trim()) existing.name = String(updates.name_if_empty).trim();

    if (updates.phone !== undefined) existing.phone = String(updates.phone).trim();
    else if (updates.phone_if_empty && !String(existing.phone || '').trim()) existing.phone = String(updates.phone_if_empty).trim();

    if (updates.picture !== undefined) existing.picture = String(updates.picture).trim();
    else if (updates.picture_if_empty && !String(existing.picture || '').trim()) existing.picture = String(updates.picture_if_empty).trim();

    if (updates.organization !== undefined) existing.organization = String(updates.organization).trim();
    if (updates.job_title !== undefined) existing.job_title = String(updates.job_title).trim();
    if (updates.bio !== undefined) existing.bio = String(updates.bio).trim().slice(0, 500);
    if (updates.role !== undefined) {
      var nextRole = String(updates.role || 'USER').trim().toUpperCase();
      if (VALID_USER_ROLES.indexOf(nextRole) !== -1) existing.role = nextRole;
    } else if (!String(existing.role || '').trim()) {
      existing.role = 'USER';
    }
    if (updates.total_points !== undefined) existing.total_points = Number(updates.total_points || 0);
    existing.updated_at = nowIso;

    var updatedValues = headers.map(function (h) {
      return existing[h] !== undefined ? existing[h] : '';
    });
    sheet.getRange(targetRow, 1, 1, updatedValues.length).setValues([updatedValues]);
    return existing;
  }

  var summary = getUserPointsSummary_(ss, cleanEmail);
  var initRole = String(updates.role || 'USER').trim().toUpperCase();
  if (VALID_USER_ROLES.indexOf(initRole) === -1) initRole = 'USER';
  var newObj = {
    user_id: 'usr-' + Utilities.getUuid().slice(0, 8),
    email: cleanEmail,
    name: String(updates.name !== undefined ? updates.name : (updates.name_if_empty || '')).trim(),
    phone: String(updates.phone !== undefined ? updates.phone : (updates.phone_if_empty || '')).trim(),
    organization: String(updates.organization || '').trim(),
    job_title: String(updates.job_title || '').trim(),
    picture: String(updates.picture !== undefined ? updates.picture : (updates.picture_if_empty || '')).trim(),
    bio: String(updates.bio || '').trim().slice(0, 500),
    role: initRole,
    total_points: updates.total_points !== undefined ? Number(updates.total_points || 0) : summary.totalPoints,
    created_at: nowIso,
    updated_at: nowIso,
  };

  var newValues = headers.map(function (h) {
    return newObj[h] !== undefined ? newObj[h] : '';
  });
  sheet.appendRow(newValues);
  return newObj;
}

function syncUserTotalPoints_(ss, email) {
  var summary = getUserPointsSummary_(ss, email);
  upsertUserProfile_(ss, email, { total_points: summary.totalPoints });
  return summary.totalPoints;
}

function handleUserUpdateProfile_(ss, body) {
  var tokenUser = verifyGoogleIdToken_(body.idToken);
  var p = body.profile || {};
  var name = String(p.name || '').trim();
  if (!name || name.length < 2) {
    return { ok: false, error: 'Sila masukkan nama penuh yang sah.' };
  }

  var phone = normalizePhone_(p.phone || '');
  if (phone && isValidMalaysiaPhone_(phone)) {
    phone = formatWasaplaPhone_(phone);
  }

  var updated = upsertUserProfile_(ss, tokenUser.email, {
    name: name,
    phone: phone,
    organization: String(p.organization || '').trim(),
    job_title: String(p.job_title || '').trim(),
    bio: String(p.bio || '').trim(),
    picture_if_empty: tokenUser.picture,
  });

  return { ok: true, user: updated };
}

function handleAdminUpdateUserProfile_(ss, body) {
  requireSuperAdmin_(ss, body.idToken);
  var email = String(body.email || '').trim().toLowerCase();
  if (!isValidEmail_(email)) {
    return { ok: false, error: 'Emel pengguna tidak sah.' };
  }

  var p = body.profile || {};
  var phone = normalizePhone_(p.phone || '');
  if (phone && isValidMalaysiaPhone_(phone)) {
    phone = formatWasaplaPhone_(phone);
  }

  upsertUserProfile_(ss, email, {
    name: p.name !== undefined ? String(p.name).trim() : undefined,
    phone: p.phone !== undefined ? phone : undefined,
    organization: p.organization !== undefined ? String(p.organization).trim() : undefined,
    job_title: p.job_title !== undefined ? String(p.job_title).trim() : undefined,
    bio: p.bio !== undefined ? String(p.bio).trim() : undefined,
    role: p.role !== undefined ? String(p.role).trim().toUpperCase() : undefined,
  });

  var allEvents = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var allRsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var eventMap = {};
  for (var i = 0; i < allEvents.length; i++) {
    var id = String(allEvents[i].event_id || '').trim();
    if (id) {
      eventMap[id] = {
        event_id: id,
        event_name: String(allEvents[i].event_name || ''),
        event_date: formatSheetDate_(allEvents[i].event_date),
      };
    }
  }

  return {
    ok: true,
    users: buildUserParticipations_(ss, allRsvps, eventMap),
  };
}

function handleAdminAdjustUserPoints_(ss, body) {
  var superAdmin = requireSuperAdmin_(ss, body.idToken);
  var email = String(body.email || '').trim().toLowerCase();
  var points = parseInt(body.points, 10);
  var reason = String(body.reason || '').trim().slice(0, 200);

  if (!isValidEmail_(email)) {
    return { ok: false, error: 'Emel pengguna tidak sah.' };
  }
  if (isNaN(points) || points === 0 || Math.abs(points) > 10000) {
    return { ok: false, error: 'Jumlah mata mestilah bukan sifar (antara -10000 hingga 10000).' };
  }
  if (!reason) {
    return { ok: false, error: 'Sila masukkan sebab / keterangan pelarasan mata.' };
  }

  var userProf = upsertUserProfile_(ss, email, {});
  var sheet = ss.getSheetByName(SHEET_NAMES.USER_POINTS);
  var headers = sheet.getDataRange().getValues()[0];
  var obj = {
    tx_id: 'pt-' + Utilities.getUuid().slice(0, 10),
    user_email: email,
    user_name: userProf ? String(userProf.name || '') : '',
    event_id: '',
    source_type: 'ADMIN_ADJUST',
    source_id: 'adj-' + Utilities.getUuid().slice(0, 8),
    points: points,
    description: reason + ' (oleh ' + superAdmin.email + ')',
    created_at: new Date().toISOString(),
  };

  var rowValues = headers.map(function (h) {
    return obj[h] !== undefined ? obj[h] : '';
  });
  sheet.appendRow(rowValues);
  syncUserTotalPoints_(ss, email);

  var allEvents = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var allRsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var eventMap = {};
  for (var i = 0; i < allEvents.length; i++) {
    var id = String(allEvents[i].event_id || '').trim();
    if (id) {
      eventMap[id] = {
        event_id: id,
        event_name: String(allEvents[i].event_name || ''),
        event_date: formatSheetDate_(allEvents[i].event_date),
      };
    }
  }

  return {
    ok: true,
    users: buildUserParticipations_(ss, allRsvps, eventMap),
  };
}

function getUserPointsSummary_(ss, email) {
  var cleanEmail = String(email || '').trim().toLowerCase();
  var rows = getSheetObjects_(ss, SHEET_NAMES.USER_POINTS);
  var totalPoints = 0;
  var transactions = [];

  for (var i = rows.length - 1; i >= 0; i--) {
    var row = rows[i];
    if (String(row.user_email || '').trim().toLowerCase() === cleanEmail) {
      var pts = Number(row.points || 0);
      totalPoints += pts;
      transactions.push({
        tx_id: String(row.tx_id || ''),
        event_id: String(row.event_id || ''),
        source_type: String(row.source_type || ''),
        source_id: String(row.source_id || ''),
        points: pts,
        description: String(row.description || ''),
        created_at: String(row.created_at || ''),
      });
    }
  }

  return { totalPoints: totalPoints, transactions: transactions };
}

function handleUserGetPoints_(ss, body) {
  var tokenUser = verifyGoogleIdToken_(body.idToken);
  syncRsvpsToUsers_(ss, tokenUser.email);
  var userProfile = upsertUserProfile_(ss, tokenUser.email, {
    name_if_empty: tokenUser.name,
    picture_if_empty: tokenUser.picture,
  });
  var summary = getUserPointsSummary_(ss, tokenUser.email);
  var voterRole = getVoterRoleForEmail_(ss, tokenUser.email);
  var isVoter = Boolean(voterRole);
  var speakersData = getSpeakersMap_(ss);
  var approvalMap = getTopicApprovalMap_(ss, speakersData.list);
  var topics = isVoter ? buildTopicsWithVotes_(ss, speakersData.list, tokenUser.email) : [];

  var checkedInEventIds = [];
  for (var t = 0; t < summary.transactions.length; t++) {
    var tx = summary.transactions[t];
    if (String(tx.source_type || '').toUpperCase() === 'CHECKIN') {
      var txEvId = String(tx.event_id || tx.source_id || '').trim();
      if (txEvId && checkedInEventIds.indexOf(txEvId) === -1) {
        checkedInEventIds.push(txEvId);
      }
    }
  }

  if (isVoter) {
    var allEvRows = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
    for (var ae = 0; ae < allEvRows.length; ae++) {
      var aEvStatus = String(allEvRows[ae].status || 'ACTIVE').toUpperCase();
      var aEvId = String(allEvRows[ae].event_id || '').trim();
      if (aEvId && aEvStatus === 'ACTIVE' && checkedInEventIds.indexOf(aEvId) === -1) {
        checkedInEventIds.push(aEvId);
      }
    }
  }

  var checkedInEvents = [];
  for (var ce = 0; ce < checkedInEventIds.length; ce++) {
    var cEvId = checkedInEventIds[ce];
    var cEvRow = findEventById_(ss, cEvId);
    var cEvName = cEvRow ? String(cEvRow.event_name || cEvId) : cEvId;
    var cPublicSpeakers = cEvRow
      ? resolvePublicEventSpeakers_(cEvRow.speakers, speakersData.map, approvalMap)
      : [];
    var cProducts = getCombinedEventProducts_(ss, cEvId, cPublicSpeakers);
    var cStats = buildAttendeeVoteStats_(ss, cEvId, tokenUser.email);
    checkedInEvents.push({
      event_id: cEvId,
      event_name: cEvName,
      products: cProducts,
      productRatings: cStats.productRatings,
      myProductRatings: cStats.myProductRatings,
    });
  }

  return {
    ok: true,
    user: userProfile,
    totalPoints: summary.totalPoints,
    transactions: summary.transactions,
    checkedInEvents: checkedInEvents,
    isVoter: isVoter,
    voterRole: voterRole,
    topics: topics,
  };
}

function syncRsvpsToUsers_(ss, onlyEmail) {
  var targetEmail = onlyEmail ? String(onlyEmail).trim().toLowerCase() : '';
  var rsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var events = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var eventNames = {};
  for (var e = 0; e < events.length; e++) {
    var eid = String(events[e].event_id || '').trim();
    if (eid) eventNames[eid] = String(events[e].event_name || eid);
  }

  var usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
  var usersData = usersSheet.getDataRange().getValues();
  var usersHeaders = usersData[0];
  var usersCol = indexMap_(usersHeaders);

  var existingUsers = {};
  for (var u = 1; u < usersData.length; u++) {
    var ue = String(usersData[u][usersCol.email] || '').trim().toLowerCase();
    if (ue) existingUsers[ue] = u + 1;
  }

  var ptsSheet = ss.getSheetByName(SHEET_NAMES.USER_POINTS);
  var ptsData = ptsSheet.getDataRange().getValues();
  var ptsHeaders = ptsData[0];
  var ptsCol = indexMap_(ptsHeaders);

  var existingPointKeys = {};
  var pointsTotalByEmail = {};
  for (var p = 1; p < ptsData.length; p++) {
    var pe = String(ptsData[p][ptsCol.user_email] || '').trim().toLowerCase();
    if (!pe) continue;
    pointsTotalByEmail[pe] = (pointsTotalByEmail[pe] || 0) + Number(ptsData[p][ptsCol.points] || 0);
    var srcType = String(ptsData[p][ptsCol.source_type] || '').trim().toUpperCase();
    var srcId = String(ptsData[p][ptsCol.source_id] || '').trim();
    if (srcType && srcId) {
      existingPointKeys[pe + '|' + srcType + '|' + srcId] = true;
    }
  }

  var rsvpUsersMap = {};
  var newPointRows = [];
  var nowIso = new Date().toISOString();

  for (var r = 0; r < rsvps.length; r++) {
    var rv = rsvps[r];
    var email = String(rv.attendee_email || '').trim().toLowerCase();
    if (!email) continue;
    if (targetEmail && email !== targetEmail) continue;

    var evId = String(rv.event_id || '').trim();
    var status = String(rv.rsvp_status || 'GOING').trim().toUpperCase();
    var name = String(rv.attendee_name || '').trim();
    var phone = String(rv.attendee_phone || '').trim();
    var picture = String(rv.attendee_picture || '').trim();
    var updatedAt = String(rv.updated_at || nowIso);

    if (!rsvpUsersMap[email]) {
      rsvpUsersMap[email] = {
        email: email,
        name: name,
        phone: phone,
        picture: picture,
        created_at: updatedAt,
      };
    } else {
      if (!rsvpUsersMap[email].name && name) rsvpUsersMap[email].name = name;
      if (!rsvpUsersMap[email].phone && phone) rsvpUsersMap[email].phone = phone;
      if (!rsvpUsersMap[email].picture && picture) rsvpUsersMap[email].picture = picture;
    }

    if (evId) {
      var ptKey = email + '|RSVP|' + evId;
      if (!existingPointKeys[ptKey]) {
        existingPointKeys[ptKey] = true;
        pointsTotalByEmail[email] = (pointsTotalByEmail[email] || 0) + 1;
        var ptObj = {
          tx_id: 'pt-' + Utilities.getUuid().slice(0, 10),
          user_email: email,
          event_id: evId,
          source_type: 'RSVP',
          source_id: evId,
          points: 1,
          description: 'RSVP (' + status + ') — ' + (eventNames[evId] || evId),
          created_at: updatedAt,
        };
        newPointRows.push(
          ptsHeaders.map(function (h) {
            return ptObj[h] !== undefined ? ptObj[h] : '';
          })
        );
      }
    }
  }

  if (newPointRows.length > 0) {
    ptsSheet
      .getRange(ptsSheet.getLastRow() + 1, 1, newPointRows.length, ptsHeaders.length)
      .setValues(newPointRows);
  }

  var newUserRows = [];
  for (var mail in rsvpUsersMap) {
    if (!rsvpUsersMap.hasOwnProperty(mail)) continue;
    var info = rsvpUsersMap[mail];
    var totalPts = pointsTotalByEmail[mail] || 0;
    if (existingUsers[mail]) {
      var rowNum = existingUsers[mail];
      if (usersCol.total_points !== undefined) {
        usersSheet.getRange(rowNum, usersCol.total_points + 1).setValue(totalPts);
      }
    } else {
      var uObj = {
        user_id: 'usr-' + Utilities.getUuid().slice(0, 8),
        email: mail,
        name: info.name,
        phone: info.phone,
        organization: '',
        job_title: '',
        picture: info.picture,
        bio: '',
        role: 'USER',
        total_points: totalPts,
        created_at: info.created_at || nowIso,
        updated_at: nowIso,
      };
      newUserRows.push(
        usersHeaders.map(function (h) {
          return uObj[h] !== undefined ? uObj[h] : '';
        })
      );
    }
  }

  if (newUserRows.length > 0) {
    usersSheet
      .getRange(usersSheet.getLastRow() + 1, 1, newUserRows.length, usersHeaders.length)
      .setValues(newUserRows);
  }

  return {
    createdUsers: newUserRows.length,
    awardedPoints: newPointRows.length,
  };
}

function handleAdminSyncRsvpUsers_(ss, body) {
  requireSuperAdmin_(ss, body.idToken);
  var res = syncRsvpsToUsers_(ss, null);
  var allEvents = getSheetObjects_(ss, SHEET_NAMES.EVENTS);
  var allRsvps = getSheetObjects_(ss, SHEET_NAMES.RSVPS);
  var visibleEventMap = {};
  for (var i = 0; i < allEvents.length; i++) {
    var evId = String(allEvents[i].event_id || '').trim();
    if (evId) {
      visibleEventMap[evId] = {
        event_id: evId,
        event_name: String(allEvents[i].event_name || ''),
        event_date: formatSheetDate_(allEvents[i].event_date),
      };
    }
  }
  return {
    ok: true,
    createdUsers: res.createdUsers,
    awardedPoints: res.awardedPoints,
    users: buildUserParticipations_(ss, allRsvps, visibleEventMap),
  };
}

function handleUserCheckinEvent_(ss, body) {
  var user = verifyGoogleIdToken_(body.idToken);
  var eventId = String(body.eventId || '').trim();
  if (!eventId) {
    return { ok: false, error: 'Missing eventId' };
  }

  var evRow = findEventById_(ss, eventId);
  if (!evRow) {
    return { ok: false, error: 'Acara tidak dijumpai.' };
  }

  var awarded = awardUserPointsIfNew_(
    ss,
    user.email,
    user.name,
    eventId,
    'CHECKIN',
    eventId,
    2,
    'Check-in Kehadiran — ' + String(evRow.event_name || eventId)
  );

  var speakersData = getSpeakersMap_(ss);
  var evSpeakers = resolvePublicEventSpeakers_(
    evRow.speakers,
    speakersData.map,
    getTopicApprovalMap_(ss, speakersData.list)
  );
  var products = getCombinedEventProducts_(ss, eventId, evSpeakers);
  var voteStats = buildAttendeeVoteStats_(ss, eventId, user.email);

  var summary = getUserPointsSummary_(ss, user.email);
  return {
    ok: true,
    alreadyClaimed: awarded === 0,
    pointsAwarded: awarded,
    totalPoints: summary.totalPoints,
    transactions: summary.transactions,
    products: products,
    productRatings: voteStats.productRatings,
    myProductRatings: voteStats.myProductRatings,
    event: {
      event_id: String(evRow.event_id),
      event_name: String(evRow.event_name || ''),
    },
  };
}

function handleUserClaimSpecialQr_(ss, body) {
  var user = verifyGoogleIdToken_(body.idToken);
  var qrId = String(body.qrId || '').trim();
  if (!qrId) {
    return { ok: false, error: 'Kod QR tidak sah.' };
  }

  var qrs = getSheetObjects_(ss, SHEET_NAMES.SPECIAL_QRS);
  var targetQr = null;
  for (var i = 0; i < qrs.length; i++) {
    if (String(qrs[i].qr_id || '').trim() === qrId) {
      targetQr = qrs[i];
      break;
    }
  }

  if (!targetQr) {
    return { ok: false, error: 'Kod QR khas tidak dijumpai.' };
  }
  if (String(targetQr.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
    return { ok: false, error: 'Kod QR khas ini telah dinyahaktifkan oleh penganjur.' };
  }

  var pts = Number(targetQr.points || 0);
  var evId = String(targetQr.event_id || '').trim();
  var awarded = awardUserPointsIfNew_(
    ss,
    user.email,
    user.name,
    evId,
    'SPECIAL_QR',
    qrId,
    pts,
    'QR Khas: ' + String(targetQr.title || qrId)
  );

  var summary = getUserPointsSummary_(ss, user.email);
  return {
    ok: true,
    alreadyClaimed: awarded === 0,
    pointsAwarded: awarded,
    totalPoints: summary.totalPoints,
    transactions: summary.transactions,
    qr: {
      qr_id: qrId,
      event_id: evId,
      title: String(targetQr.title || ''),
      points: pts,
    },
  };
}

/* ============================================================================
 * Products & Attendee Voting (Checked-In Attendees Vote Speaker / Product)
 * ========================================================================== */

function seedDefaultProductIfEmpty_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
  if (!sheet || sheet.getLastRow() > 1) {
    return;
  }
  var nowIso = new Date().toISOString();
  var headers = HEADERS.Products;
  var defaultRow = {
    product_id: 'weeding-planner',
    name: 'Weeding Planner',
    description: 'Produk pertama untuk undian peserta yang hadir.',
    image_url: '',
    url: '',
    event_id: '',
    status: 'ACTIVE',
    created_by: 'SYSTEM',
    created_at: nowIso,
    updated_at: nowIso,
  };
  var values = headers.map(function (h) {
    return defaultRow[h] !== undefined ? defaultRow[h] : '';
  });
  sheet.appendRow(values);
}

function getProductsList_(ss, onlyActive, eventId) {
  var rows = getSheetObjects_(ss, SHEET_NAMES.PRODUCTS);
  var list = [];
  var targetEventId = String(eventId || '').trim();
  for (var i = 0; i < rows.length; i++) {
    var p = rows[i];
    var id = String(p.product_id || '').trim();
    if (!id) continue;
    var status = String(p.status || 'ACTIVE').trim().toUpperCase();
    if (onlyActive && status !== 'ACTIVE') continue;
    var prodEventId = String(p.event_id || '').trim();
    if (targetEventId && prodEventId && prodEventId !== targetEventId) continue;

    list.push({
      product_id: id,
      name: String(p.name || ''),
      description: String(p.description || ''),
      image_url: String(p.image_url || ''),
      url: String(p.url || ''),
      event_id: prodEventId,
      status: status,
      created_by: String(p.created_by || ''),
      created_at: String(p.created_at || ''),
      updated_at: String(p.updated_at || ''),
    });
  }
  return list;
}

function buildEventSpeakerProducts_(eventSpeakers) {
  var list = [];
  if (!Array.isArray(eventSpeakers)) return list;
  for (var i = 0; i < eventSpeakers.length; i++) {
    var sp = eventSpeakers[i];
    var topicType = String(sp.topic_type || 'VOTE').toUpperCase();
    if (topicType === 'KHAS') continue;
    if (sp.attendee_vote_enabled === false) continue;
    var presTitle = String(sp.presentation_title || '').trim();
    if (!presTitle) continue;
    list.push({
      product_id: 'speaker:' + sp.speaker_id,
      name: presTitle,
      description: String(sp.presentation_description || '').trim(),
      image_url: String(sp.poster_url || sp.image_url || '').trim(),
      url: String(sp.presentation_slide_url || sp.presentation_video_url || '').trim(),
      event_id: '',
      status: 'ACTIVE',
      source: 'SPEAKER',
      speaker_id: sp.speaker_id,
      speaker_name: String(sp.name || ''),
    });
  }
  return list;
}

function getCombinedEventProducts_(ss, eventId, publicSpeakers) {
  var speakerProducts = buildEventSpeakerProducts_(publicSpeakers);
  if (speakerProducts.length === 0) {
    var speakersData = getSpeakersMap_(ss);
    var approvalMap = getTopicApprovalMap_(ss, speakersData.list);
    var approvedList = [];
    var voteList = [];
    for (var i = 0; i < speakersData.list.length; i++) {
      var sp = speakersData.list[i];
      if (String(sp.topic_type || 'VOTE').toUpperCase() === 'KHAS') continue;
      if (sp.attendee_vote_enabled === false) continue;
      if (!String(sp.presentation_title || '').trim()) continue;
      voteList.push(sp);
      var st = approvalMap && approvalMap[sp.speaker_id];
      if (st && st.is_approved) {
        approvedList.push(sp);
      }
    }
    speakerProducts = buildEventSpeakerProducts_(approvedList.length > 0 ? approvedList : voteList);
  }

  var manualProducts = getProductsList_(ss, true, eventId);
  var combined = [];
  var seenNames = {};
  for (var a = 0; a < speakerProducts.length; a++) {
    seenNames[speakerProducts[a].name.toLowerCase()] = true;
    combined.push(speakerProducts[a]);
  }
  for (var b = 0; b < manualProducts.length; b++) {
    if (seenNames[manualProducts[b].name.toLowerCase()]) continue;
    manualProducts[b].source = 'MANUAL';
    combined.push(manualProducts[b]);
  }
  return combined;
}

function handleAdminToggleTopicAttendeeVote_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  if (isPanelOnlyRole_(admin.role)) {
    throw new Error('Akses ditolak.');
  }
  var speakerId = String(body.speakerId || '').trim();
  var enabled = Boolean(body.enabled);
  if (!speakerId) {
    return { ok: false, error: 'Missing speakerId' };
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.SPEAKERS);
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var idx = indexMap_(headers);
  var found = false;

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][idx.speaker_id] || '').trim() === speakerId) {
      if (idx.attendee_vote_enabled !== undefined) {
        sheet.getRange(r + 1, idx.attendee_vote_enabled + 1).setValue(enabled);
      }
      if (idx.updated_at !== undefined) {
        sheet.getRange(r + 1, idx.updated_at + 1).setValue(new Date().toISOString());
      }
      found = true;
      break;
    }
  }

  if (!found) {
    return { ok: false, error: 'Topik speaker tidak dijumpai.' };
  }

  invalidatePublicCache_();
  var speakersData = getSpeakersMap_(ss);
  return {
    ok: true,
    topics: buildTopicsWithVotes_(ss, speakersData.list, admin.email),
  };
}

function getProductsWithVoteCounts_(ss) {
  var manualProducts = getProductsList_(ss, false, '');
  var speakersData = getSpeakersMap_(ss);
  var approvalMap = getTopicApprovalMap_(ss, speakersData.list);
  var approvedSpeakers = [];
  for (var s = 0; s < speakersData.list.length; s++) {
    var sp = speakersData.list[s];
    var presTitle = String(sp.presentation_title || '').trim();
    if (!presTitle) continue;
    var topicType = String(sp.topic_type || 'VOTE').toUpperCase();
    if (topicType === 'KHAS') continue;
    var st = approvalMap && approvalMap[sp.speaker_id];
    if (st && st.is_approved) {
      approvedSpeakers.push(sp);
    }
  }
  var speakerProducts = buildEventSpeakerProducts_(approvedSpeakers);

  var products = [];
  var seenNames = {};
  for (var a = 0; a < speakerProducts.length; a++) {
    seenNames[speakerProducts[a].name.toLowerCase()] = true;
    products.push(speakerProducts[a]);
  }
  for (var b = 0; b < manualProducts.length; b++) {
    if (seenNames[manualProducts[b].name.toLowerCase()]) continue;
    manualProducts[b].source = 'MANUAL';
    products.push(manualProducts[b]);
  }

  var votes = getSheetObjects_(ss, SHEET_NAMES.ATTENDEE_VOTES);
  var counts = {};
  var sums = {};
  for (var i = 0; i < votes.length; i++) {
    if (String(votes[i].target_type || '').toUpperCase() === 'PRODUCT') {
      var tid = String(votes[i].target_id || '').trim();
      if (tid) {
        var rVal = Number(votes[i].rating || 0);
        if (rVal < 1 || rVal > 5) rVal = 5;
        counts[tid] = (counts[tid] || 0) + 1;
        sums[tid] = (sums[tid] || 0) + rVal;
      }
    }
  }
  for (var j = 0; j < products.length; j++) {
    var pid = products[j].product_id;
    var cnt = counts[pid] || 0;
    products[j].vote_count = cnt;
    products[j].avg_rating = cnt > 0 ? Math.round((sums[pid] / cnt) * 10) / 10 : 0;
  }
  return products;
}

function canUserRateEvent_(ss, email, eventId) {
  if (hasUserCheckedInEvent_(ss, email, eventId)) return true;
  if (getVoterRoleForEmail_(ss, email)) return true;
  return false;
}
function hasUserCheckedInEvent_(ss, email, eventId) {
  var normEmail = String(email || '').trim().toLowerCase();
  var targetEventId = String(eventId || '').trim();
  if (!normEmail || !targetEventId) return false;
  var rows = getSheetObjects_(ss, SHEET_NAMES.USER_POINTS);
  for (var i = 0; i < rows.length; i++) {
    var rowEmail = String(rows[i].user_email || '').trim().toLowerCase();
    var srcType = String(rows[i].source_type || '').trim().toUpperCase();
    var rowEventId = String(rows[i].event_id || '').trim();
    var srcId = String(rows[i].source_id || '').trim();
    if (
      rowEmail === normEmail &&
      srcType === 'CHECKIN' &&
      (rowEventId === targetEventId || srcId === targetEventId)
    ) {
      return true;
    }
  }
  return false;
}

function buildAttendeeVoteStats_(ss, eventId, viewerEmail) {
  var targetEventId = String(eventId || '').trim();
  var normViewer = String(viewerEmail || '').trim().toLowerCase();
  var rows = getSheetObjects_(ss, SHEET_NAMES.ATTENDEE_VOTES);
  var speakerVoteCounts = {};
  var productVoteCounts = {};
  var speakerRatingSums = {};
  var productRatingSums = {};
  var mySpeakerVotes = [];
  var myProductVotes = [];
  var mySpeakerRatings = {};
  var myProductRatings = {};

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r.event_id || '').trim() !== targetEventId) continue;
    var tType = String(r.target_type || '').trim().toUpperCase();
    var tId = String(r.target_id || '').trim();
    var vEmail = String(r.voter_email || '').trim().toLowerCase();
    if (!tId) continue;
    var rating = Number(r.rating || 0);
    if (rating < 1 || rating > 5) rating = 5;

    if (tType === 'SPEAKER') {
      speakerVoteCounts[tId] = (speakerVoteCounts[tId] || 0) + 1;
      speakerRatingSums[tId] = (speakerRatingSums[tId] || 0) + rating;
      if (normViewer && vEmail === normViewer) {
        if (mySpeakerVotes.indexOf(tId) === -1) mySpeakerVotes.push(tId);
        mySpeakerRatings[tId] = rating;
      }
    } else if (tType === 'PRODUCT') {
      productVoteCounts[tId] = (productVoteCounts[tId] || 0) + 1;
      productRatingSums[tId] = (productRatingSums[tId] || 0) + rating;
      if (normViewer && vEmail === normViewer) {
        if (myProductVotes.indexOf(tId) === -1) myProductVotes.push(tId);
        myProductRatings[tId] = rating;
      }
    }
  }

  var speakerRatings = {};
  for (var sKey in speakerVoteCounts) {
    var sCnt = speakerVoteCounts[sKey];
    speakerRatings[sKey] = {
      count: sCnt,
      sum: speakerRatingSums[sKey] || 0,
      avg: sCnt > 0 ? Math.round((speakerRatingSums[sKey] / sCnt) * 10) / 10 : 0,
    };
  }

  var productRatings = {};
  for (var pKey in productVoteCounts) {
    var pCnt = productVoteCounts[pKey];
    productRatings[pKey] = {
      count: pCnt,
      sum: productRatingSums[pKey] || 0,
      avg: pCnt > 0 ? Math.round((productRatingSums[pKey] / pCnt) * 10) / 10 : 0,
    };
  }

  return {
    speakerVoteCounts: speakerVoteCounts,
    productVoteCounts: productVoteCounts,
    speakerRatings: speakerRatings,
    productRatings: productRatings,
    mySpeakerVotes: mySpeakerVotes,
    myProductVotes: myProductVotes,
    mySpeakerRatings: mySpeakerRatings,
    myProductRatings: myProductRatings,
  };
}

function handleGetEventVoteStatus_(ss, body) {
  var user = verifyGoogleIdToken_(body.idToken);
  var eventId = String(body.eventId || '').trim();
  if (!eventId) {
    return { ok: false, error: 'Missing eventId' };
  }

  var evRow = findEventById_(ss, eventId);
  var publicSpeakers = [];
  if (evRow) {
    var speakersData = getSpeakersMap_(ss);
    var topicApprovalMap = getTopicApprovalMap_(ss, speakersData.list);
    publicSpeakers = resolvePublicEventSpeakers_(evRow.speakers, speakersData.map, topicApprovalMap);
  }

  var hasCheckedIn = canUserRateEvent_(ss, user.email, eventId);
  var stats = buildAttendeeVoteStats_(ss, eventId, user.email);
  var products = getCombinedEventProducts_(ss, eventId, publicSpeakers);

  return {
    ok: true,
    hasCheckedIn: hasCheckedIn,
    products: products,
    speakerVoteCounts: stats.speakerVoteCounts,
    productVoteCounts: stats.productVoteCounts,
    speakerRatings: stats.speakerRatings,
    productRatings: stats.productRatings,
    mySpeakerVotes: stats.mySpeakerVotes,
    myProductVotes: stats.myProductVotes,
    mySpeakerRatings: stats.mySpeakerRatings,
    myProductRatings: stats.myProductRatings,
  };
}

function handleUserVoteAttendeeItem_(ss, body) {
  var user = verifyGoogleIdToken_(body.idToken);
  var eventId = String(body.eventId || '').trim();
  var targetType = String(body.targetType || '').trim().toUpperCase();
  var targetId = String(body.targetId || '').trim();
  var rating = Number(body.rating || 0);

  if (!eventId || !targetId) {
    return { ok: false, error: 'Missing eventId or targetId' };
  }
  if (targetType !== 'SPEAKER' && targetType !== 'PRODUCT') {
    return { ok: false, error: 'targetType mesti SPEAKER atau PRODUCT.' };
  }
  if (isNaN(rating) || rating < 1 || rating > 5 || Math.floor(rating) !== rating) {
    return { ok: false, error: 'Penilaian bintang mesti antara 1 hingga 5.' };
  }

  var evRow = findEventById_(ss, eventId);
  if (!evRow) {
    return { ok: false, error: 'Acara tidak dijumpai.' };
  }

  if (!canUserRateEvent_(ss, user.email, eventId)) {
    return {
      ok: false,
      error: 'Hanya peserta yang telah check-in kehadiran acara ini atau Panel boleh mengundi.',
    };
  }

  if (targetType === 'SPEAKER') {
    var speakersData = getSpeakersMap_(ss);
    var spTarget = speakersData.map[targetId];
    if (!spTarget) {
      return { ok: false, error: 'Speaker tidak dijumpai.' };
    }
    if (String(spTarget.topic_type || 'VOTE').toUpperCase() === 'KHAS') {
      return { ok: false, error: 'Speaker Khas tidak dibuka untuk undian.' };
    }
  } else {
    var foundProd = false;
    if (targetId.indexOf('speaker:') === 0) {
      var spIdFromProd = targetId.slice(8);
      var spDataForProd = getSpeakersMap_(ss);
      var spProdObj = spDataForProd.map[spIdFromProd];
      if (
        spProdObj &&
        String(spProdObj.topic_type || 'VOTE').toUpperCase() !== 'KHAS' &&
        String(spProdObj.presentation_title || '').trim()
      ) {
        foundProd = true;
      }
    } else {
      var products = getProductsList_(ss, true, eventId);
      for (var p = 0; p < products.length; p++) {
        if (products[p].product_id === targetId) {
          foundProd = true;
          break;
        }
      }
    }
    if (!foundProd) {
      return { ok: false, error: 'Produk tidak dijumpai atau tidak aktif.' };
    }
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.ATTENDEE_VOTES);
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var idx = indexMap_(headers);
  var normEmail = user.email.toLowerCase();
  var existingRowIndex = -1;
  var existingRating = 0;

  for (var r = 1; r < data.length; r++) {
    if (
      String(data[r][idx.event_id] || '').trim() === eventId &&
      String(data[r][idx.voter_email] || '').trim().toLowerCase() === normEmail &&
      String(data[r][idx.target_type] || '').trim().toUpperCase() === targetType &&
      String(data[r][idx.target_id] || '').trim() === targetId
    ) {
      existingRowIndex = r + 1;
      existingRating = idx.rating !== undefined ? Number(data[r][idx.rating] || 0) : 0;
      break;
    }
  }

  var voted = false;
  if (existingRowIndex > 0) {
    if (existingRating === rating) {
      sheet.deleteRow(existingRowIndex);
      voted = false;
    } else {
      if (idx.rating !== undefined) {
        sheet.getRange(existingRowIndex, idx.rating + 1).setValue(rating);
      }
      voted = true;
    }
  } else {
    var newRow = {
      vote_id: Utilities.getUuid(),
      event_id: eventId,
      voter_email: normEmail,
      voter_name: user.name || '',
      target_type: targetType,
      target_id: targetId,
      rating: rating,
      created_at: new Date().toISOString(),
    };
    var rowValues = headers.map(function (h) {
      return newRow[h] !== undefined ? newRow[h] : '';
    });
    sheet.appendRow(rowValues);
    voted = true;
  }

  invalidatePublicCache_(eventId);
  var stats = buildAttendeeVoteStats_(ss, eventId, user.email);

  if (targetType === 'PRODUCT' && targetId.indexOf('speaker:') !== 0) {
    var prodSheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
    if (prodSheet && prodSheet.getLastRow() > 1) {
      var prodData = prodSheet.getDataRange().getValues();
      var prodIdx = indexMap_(prodData[0]);
      if (prodIdx.product_id !== undefined && prodIdx.total_rate !== undefined) {
        var totalRateSum =
          stats.productRatings[targetId] ? stats.productRatings[targetId].sum : 0;
        for (var pr = 1; pr < prodData.length; pr++) {
          if (String(prodData[pr][prodIdx.product_id] || '').trim() === targetId) {
            prodSheet.getRange(pr + 1, prodIdx.total_rate + 1).setValue(totalRateSum);
            break;
          }
        }
      }
    }
  }

  return {
    ok: true,
    voted: voted,
    hasCheckedIn: true,
    speakerVoteCounts: stats.speakerVoteCounts,
    productVoteCounts: stats.productVoteCounts,
    speakerRatings: stats.speakerRatings,
    productRatings: stats.productRatings,
    mySpeakerVotes: stats.mySpeakerVotes,
    myProductVotes: stats.myProductVotes,
    mySpeakerRatings: stats.mySpeakerRatings,
    myProductRatings: stats.myProductRatings,
  };
}

function handleAdminAddProduct_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  if (isPanelOnlyRole_(admin.role)) {
    throw new Error('Akses ditolak. Peranan PANEL tidak dibenarkan menambah produk.');
  }

  var input = body.product || {};
  var name = String(input.name || '').trim();
  if (!name) {
    return { ok: false, error: 'Nama produk wajib diisi.' };
  }

  var productId = slugify_(name) + '-' + Math.floor(1000 + Math.random() * 9000);
  var nowIso = new Date().toISOString();
  var sheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var newProduct = {
    product_id: productId,
    name: name,
    description: String(input.description || '').trim(),
    image_url: String(input.image_url || '').trim(),
    url: String(input.url || '').trim(),
    event_id: String(input.event_id || '').trim(),
    status: 'ACTIVE',
    created_by: admin.email,
    created_at: nowIso,
    updated_at: nowIso,
  };
  var rowValues = headers.map(function (h) {
    return newProduct[h] !== undefined ? newProduct[h] : '';
  });
  sheet.appendRow(rowValues);
  invalidatePublicCache_(newProduct.event_id);

  return {
    ok: true,
    product: newProduct,
    products: getProductsWithVoteCounts_(ss),
  };
}

function handleAdminToggleProduct_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  if (isPanelOnlyRole_(admin.role)) {
    throw new Error('Akses ditolak.');
  }

  var productId = String(body.productId || '').trim();
  var status = String(body.status || 'ACTIVE').trim().toUpperCase();
  if (!productId || (status !== 'ACTIVE' && status !== 'INACTIVE')) {
    return { ok: false, error: 'Parameter produk tidak sah.' };
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var idx = indexMap_(headers);
  var nowIso = new Date().toISOString();
  var found = false;
  var evId = '';

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][idx.product_id] || '').trim() === productId) {
      sheet.getRange(r + 1, idx.status + 1).setValue(status);
      if (idx.updated_at !== undefined) {
        sheet.getRange(r + 1, idx.updated_at + 1).setValue(nowIso);
      }
      evId = idx.event_id !== undefined ? String(data[r][idx.event_id] || '').trim() : '';
      found = true;
      break;
    }
  }

  if (!found) {
    return { ok: false, error: 'Produk tidak dijumpai.' };
  }

  invalidatePublicCache_(evId);
  return {
    ok: true,
    products: getProductsWithVoteCounts_(ss),
  };
}

function handleAdminRemoveProduct_(ss, body) {
  var admin = requireAdmin_(ss, body.idToken);
  if (isPanelOnlyRole_(admin.role)) {
    throw new Error('Akses ditolak.');
  }

  var productId = String(body.productId || '').trim();
  if (!productId) {
    return { ok: false, error: 'Missing productId' };
  }

  var sheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var idx = indexMap_(headers);
  var found = false;
  var evId = '';

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][idx.product_id] || '').trim() === productId) {
      evId = idx.event_id !== undefined ? String(data[r][idx.event_id] || '').trim() : '';
      sheet.deleteRow(r + 1);
      found = true;
      break;
    }
  }

  if (!found) {
    return { ok: false, error: 'Produk tidak dijumpai.' };
  }

  invalidatePublicCache_(evId);
  return {
    ok: true,
    products: getProductsWithVoteCounts_(ss),
  };
}
