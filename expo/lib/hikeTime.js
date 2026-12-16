// lib/hikeTime.js
//
// How long a hike takes, and whether the daylight lasts for it. Pure functions
// (no network, no React), so each rule is tested on its own.
//
//   estimateHikeMinutes({ distanceKm, elevationGainM, profile })
//        { minutes, basis } or null. Naismith's rule: 5 km an hour on the level
//        plus an hour for every 600 m climbed. With the trail's height profile it
//        goes stretch by stretch and adds Langmuir's corrections for descents (a
//        gentle descent, 5 to 12 degrees, saves 10 minutes per 300 m; a steep
//        one, over 12 degrees, costs 10 minutes per 300 m). basis says what it
//        had to go on: 'profile', 'climb' (distance and total climb) or
//        'distance' (distance only, so the climb is not counted).
//        This is walking time: it does not include rests, photos or a heavy pack.
//   formatDuration(minutes)  '45 min', '1 h 40 min', '2 h'; rounded to 5 minutes from 20 minutes up.
//   daylightPlan({ now, minutes, sunrise, sunset, bufferMin })
//        whether starting now finishes before sunset, and when to start by.
//   daylightLeft(now, sunrise, sunset)  minutes of daylight left, or why none.
//   daylightAlert(minutesLeft, spoken)  the next spoken warning, if one is due.
//   formatClock(date, timeZone)  '4:35 PM' in the phone's clock style, in a time zone if one is given.

// Naismith: 5 km an hour, and 10 minutes for every 100 m climbed.
const KM_PER_HOUR = 5;
const MIN_PER_KM = 60 / KM_PER_HOUR;
const MIN_PER_M_CLIMB = 10 / 100;
// Langmuir: the descent correction is 10 minutes per 300 m, by how steep the ground is.
const MIN_PER_M_DESCENT = 10 / 300;
const GENTLE_DESCENT = Math.tan((5 * Math.PI) / 180);
const STEEP_DESCENT = Math.tan((12 * Math.PI) / 180);
// A height profile is read in stretches of at least this long (km), so the small ups and downs of a
// phone's height readings are not counted as climbing.
const MIN_STRETCH_KM = 0.1;

const num = (n) => typeof n === 'number' && Number.isFinite(n);

function profileMinutes(profile) {
  const points = profile.filter((p) => p && num(p.distanceKm) && num(p.elevationM));
  if (points.length < 2) return null;
  let minutes = 0;
  let from = points[0];
  for (let i = 1; i < points.length; i += 1) {
    const to = points[i];
    const run = to.distanceKm - from.distanceKm;
    const last = i === points.length - 1;
    if (run >= MIN_STRETCH_KM || (last && run > 0)) {
      const rise = to.elevationM - from.elevationM;
      minutes += run * MIN_PER_KM;
      if (rise > 0) {
        minutes += rise * MIN_PER_M_CLIMB;
      } else if (rise < 0) {
        const slope = -rise / (run * 1000);
        if (slope > STEEP_DESCENT) minutes += -rise * MIN_PER_M_DESCENT;
        else if (slope >= GENTLE_DESCENT) minutes -= -rise * MIN_PER_M_DESCENT;
      }
      from = to;
    }
  }
  return minutes > 0 ? minutes : null;
}

export function estimateHikeMinutes({ distanceKm, elevationGainM, profile } = {}) {
  if (Array.isArray(profile) && profile.length >= 2) {
    const minutes = profileMinutes(profile);
    if (minutes !== null) return { minutes, basis: 'profile' };
  }
  if (!num(distanceKm) || distanceKm <= 0) return null;
  if (num(elevationGainM) && elevationGainM >= 0) {
    return { minutes: distanceKm * MIN_PER_KM + elevationGainM * MIN_PER_M_CLIMB, basis: 'climb' };
  }
  return { minutes: distanceKm * MIN_PER_KM, basis: 'distance' };
}

export function formatDuration(minutes) {
  if (!num(minutes) || minutes <= 0) return '';
  const total = minutes >= 20 ? Math.round(minutes / 5) * 5 : Math.max(1, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

const MIN = 60000;
const isDate = (d) => d instanceof Date && !Number.isNaN(d.valueOf());

/**
 * status:
 *   'ok'     finishes with the buffer to spare
 *   'tight'  finishes before sunset, but with less than the buffer to spare
 *   'short'  would finish after sunset: startBy is the latest start that would not
 *   'dark'   it is night now (before sunrise or after sunset): nextStart is the sunrise to wait for
 *   'polar-day' | 'polar-night'  the sun does not set or does not rise today
 * finishAt is when it finishes if started now; spareMin is the minutes between that and sunset.
 */
export function daylightPlan({ now, minutes, sunrise, sunset, bufferMin = 30 } = {}) {
  if (!isDate(now) || !num(minutes) || minutes <= 0) return null;
  if (!isDate(sunrise) || !isDate(sunset)) return { status: 'polar' };
  const finishAt = new Date(now.valueOf() + minutes * MIN);
  const startBy = new Date(sunset.valueOf() - (minutes + bufferMin) * MIN);
  if (now.valueOf() < sunrise.valueOf() || now.valueOf() >= sunset.valueOf()) {
    return { status: 'dark', nextStart: now.valueOf() < sunrise.valueOf() ? sunrise : null, sunset, startBy: null, finishAt: null, spareMin: null };
  }
  const spareMin = Math.round((sunset.valueOf() - finishAt.valueOf()) / MIN);
  let status = 'ok';
  if (spareMin < 0) status = 'short';
  else if (spareMin < bufferMin) status = 'tight';
  return { status, sunset, startBy, finishAt, spareMin, nextStart: null };
}

export function daylightLeft(now, sunrise, sunset) {
  if (!isDate(now) || !isDate(sunrise) || !isDate(sunset)) return { status: 'unknown', minutes: null };
  if (now.valueOf() < sunrise.valueOf()) return { status: 'before-sunrise', minutes: null };
  if (now.valueOf() >= sunset.valueOf()) return { status: 'after-sunset', minutes: null };
  return { status: 'daylight', minutes: Math.max(1, Math.round((sunset.valueOf() - now.valueOf()) / MIN)) };
}

export const DAYLIGHT_ALERTS = [60, 30, 15];

/**
 * The warning to speak, or null. `spoken` is the set of thresholds (minutes) already dealt with. A hike that starts
 * with 20 minutes left hears one warning, for 20 minutes, not the 60 and the 30 as well.
 * @returns {{ message: string, spoken: number[] } | null}
 */
export function daylightAlert(left, spoken = []) {
  if (!left) return null;
  if (left.status === 'after-sunset') {
    if (spoken.includes(0)) return null;
    return { message: 'The sun has set. Use your light and take your time.', spoken: [0, ...DAYLIGHT_ALERTS] };
  }
  if (left.status !== 'daylight' || !num(left.minutes)) return null;
  const crossed = DAYLIGHT_ALERTS.filter((t) => left.minutes <= t);
  if (crossed.length === 0) return null;
  const lowest = Math.min(...crossed);
  if (spoken.includes(lowest)) return null;
  return {
    message: `About ${left.minutes} ${left.minutes === 1 ? 'minute' : 'minutes'} of daylight left.`,
    spoken: crossed,
  };
}

// The time of day as the phone shows it (12 or 24 hour as its settings say). With a time zone name
// ('America/Denver') it is the clock there; a name the phone does not know falls back to the phone's own.
export function formatClock(date, timeZone) {
  if (!isDate(date)) return '';
  const options = { hour: 'numeric', minute: '2-digit' };
  if (typeof timeZone === 'string' && timeZone) {
    try {
      return date.toLocaleTimeString([], { ...options, timeZone });
    } catch (e) {
      // fall through to the phone's own time zone
    }
  }
  return date.toLocaleTimeString([], options);
}
