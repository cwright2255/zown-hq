// functions/src/stravaActivities.js
//
// What getRookActivities (index.js) asks ROOK for and what it hands back: the Strava activities of the signed-in person, for their own
// Strava activities screen and nothing else.
//
// Strava's API agreement lets an app show a person's Strava data to that person only. So these activities are never written anywhere
// (not to Firestore, not to a log), never counted for XP, challenges or leaderboards, never put in a share, and never given to the Coach
// or the Today brief. The function returns them to the caller and forgets them. The same rule is why the recovery readings
// (getRookRecoveryData) ignore anything that comes only from Strava.
//
// The field names are the ones in ROOK's API reference for GET /v2/processed_data/physical_health/events/activity
// (physical_health.events.activity_event[]). Nothing here has been run against a real ROOK account.

/** Most days one request may ask about (the app asks for 14 at a time). */
export const MOST_DAYS = 31;
/** Furthest back a day may be, in days from today. */
export const MOST_DAYS_BACK = 120;

const DAY_MS = 86400000;

/** Whether ROOK says an event came from Strava: its list of sources has Strava in it. An event that does not say is not Strava's. */
export function isStravaSource(sources) {
  return Array.isArray(sources) && sources.some((s) => typeof s === 'string' && s.trim().toLowerCase() === 'strava');
}

/** Whether a list of sources is Strava and nothing else (an empty or missing list is not). */
export function onlyStrava(sources) {
  return Array.isArray(sources) && sources.length > 0 && sources.every((s) => typeof s === 'string' && s.trim().toLowerCase() === 'strava');
}

/** The sources that are not Strava, for a reading that should be named after its source. */
export function withoutStrava(sources) {
  return Array.isArray(sources) ? sources.filter((s) => !(typeof s === 'string' && s.trim().toLowerCase() === 'strava')) : [];
}

/**
 * The days the app asked about, as real calendar days ("2026-12-13"), each once, no later than a day after today (a clock east of
 * Greenwich is ahead of the server's) and no more than MOST_DAYS_BACK days ago; at most MOST_DAYS of them. Anything else in the list is
 * left out, so a made-up string never reaches ROOK's address.
 */
export function stravaDays(input, now = new Date()) {
  if (!Array.isArray(input)) return [];
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  const out = [];
  for (const day of input) {
    if (typeof day !== 'string') continue;
    const t = Date.parse(`${day}T00:00:00Z`);
    if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== day) continue;
    const ahead = (t - today) / DAY_MS;
    if (ahead > 1 || ahead < -MOST_DAYS_BACK) continue;
    if (!out.includes(day)) out.push(day);
    if (out.length >= MOST_DAYS) break;
  }
  return out;
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;

const whole = (v, low, high) => (typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high ? Math.round(v) : null);

function isoOf(value) {
  if (typeof value !== 'string' || value.length > 40) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/**
 * One of ROOK's activity events as the app is given it: { id, type, start, end, durationSeconds, distanceMeters, calories,
 * avgHeartRate, maxHeartRate }, or null when it is not from Strava, has no start time, or has neither a length of time nor a distance.
 * Only these fields leave the function; the rest of ROOK's event (its client and user ids, for one) does not.
 */
export function stravaActivity(event) {
  if (!event || typeof event !== 'object') return null;
  if (!isStravaSource(event.metadata && event.metadata.sources_of_data_array)) return null;
  const a = event.activity || {};
  const start = isoOf(a.activity_start_datetime_string);
  if (!start) return null;
  const end = isoOf(a.activity_end_datetime_string);
  let durationSeconds = whole(a.activity_duration_seconds_int, 1, 7 * 86400);
  if (durationSeconds === null && end) {
    const span = Math.round((Date.parse(end) - Date.parse(start)) / 1000);
    durationSeconds = span >= 1 && span <= 7 * 86400 ? span : null;
  }
  const distanceMeters = whole(event.distance && event.distance.traveled_distance_meters_float, 1, 5000000);
  if (durationSeconds === null && distanceMeters === null) return null;
  const rawType = typeof a.activity_type_name_string === 'string' ? a.activity_type_name_string.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim() : '';
  const hr = event.heart_rate || {};
  return {
    id: start,
    type: rawType ? rawType.slice(0, 40) : 'Activity',
    start,
    end: end && Date.parse(end) > Date.parse(start) ? end : null,
    durationSeconds,
    distanceMeters,
    calories: whole(event.calories && event.calories.calories_expenditure_kcal_float, 1, 50000),
    avgHeartRate: whole(hr.hr_avg_bpm_int, 30, 250),
    maxHeartRate: whole(hr.hr_maximum_bpm_int, 30, 250),
  };
}

/** The Strava activities in ROOK's events for one or more days: each once, newest first. */
export function stravaActivities(events) {
  const seen = new Set();
  const out = [];
  for (const event of Array.isArray(events) ? events : []) {
    const item = stravaActivity(event);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out.sort((x, y) => (x.start < y.start ? 1 : x.start > y.start ? -1 : 0));
}

/** ROOK's answer for one day holds its events as a list; a single event may come as an object, and a day with none as nothing. */
export function eventsIn(body) {
  const list = body && body.physical_health && body.physical_health.events && body.physical_health.events.activity_event;
  if (Array.isArray(list)) return list;
  return list && typeof list === 'object' ? [list] : [];
}
