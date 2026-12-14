// lib/stravaActivities.js
//
// The Strava activities screen (app/strava-activities.jsx): the days it asks the server about, how an activity is worded, and what is said
// when something goes wrong. Pure functions: nothing is saved, sent or shown from here.
//
// Strava's API agreement lets an app show a person's Strava data to that person only. So nothing in this file, the service that fetches
// the activities, or the screen may save them (no store, no storage, no Firestore), count them for XP, challenges or leaderboards,
// put them in a share, or hand them to the Coach or the Today brief. __tests__/stravaStaysApart.test.js fails if any other file in the
// app reaches for them.
import { dayKeyOf, localDateKey, shiftDateKey } from './localDate';
import { formatDistance } from './distanceUnits';
import { formatClock } from './runDetail';
import { paceLabel } from './runStats';

/** How many days one request asks about, and how many requests the screen allows (14 x 6 = 84 days back). */
export const DAYS_PER_PAGE = 14;
export const MOST_PAGES = 6;

/** The line under the screen's title, and the text Strava's brand rules ask for beside its data. */
export const PRIVATE_NOTE = 'Only you can see these. Zown does not use them for XP, challenges, leaderboards, sharing or Coach Z.';
export const POWERED_BY = 'Powered by Strava';

/** The days of one page, newest first, as the person's own calendar days: page 0 is today and the 13 before it. */
export function pageDays(page, now = new Date()) {
  const first = Math.max(0, Math.floor(Number(page) || 0)) * DAYS_PER_PAGE;
  const today = localDateKey(now);
  const out = [];
  for (let i = 0; i < DAYS_PER_PAGE; i += 1) out.push(shiftDateKey(today, -(first + i)));
  return out;
}

const num = (v, low, high) => (typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high ? v : null);

/**
 * What the server sent, made safe to show: only the fields the screen uses, each checked, anything that is not an activity left out.
 * (The server already does this; the phone does not trust it, since a made-up number is shown to a person as theirs.)
 */
export function cleanActivities(list) {
  const out = [];
  const seen = new Set();
  for (const a of Array.isArray(list) ? list : []) {
    if (!a || typeof a !== 'object' || typeof a.id !== 'string' || seen.has(a.id)) continue;
    const t = typeof a.start === 'string' ? Date.parse(a.start) : NaN;
    if (Number.isNaN(t)) continue;
    const durationSeconds = num(a.durationSeconds, 1, 7 * 86400);
    const distanceMeters = num(a.distanceMeters, 1, 5000000);
    if (durationSeconds === null && distanceMeters === null) continue;
    seen.add(a.id);
    out.push({
      id: a.id,
      type: typeof a.type === 'string' && a.type.trim() ? a.type.trim().slice(0, 40) : 'Activity',
      start: new Date(t).toISOString(),
      durationSeconds,
      distanceMeters,
      calories: num(a.calories, 1, 50000),
      avgHeartRate: num(a.avgHeartRate, 30, 250),
      maxHeartRate: num(a.maxHeartRate, 30, 250),
    });
  }
  return out.sort((x, y) => (x.start < y.start ? 1 : x.start > y.start ? -1 : 0));
}

/** Two lists of activities as one: each once (the newer copy wins), newest first. */
export function mergeActivities(current, incoming) {
  const byId = new Map();
  for (const a of cleanActivities(current)) byId.set(a.id, a);
  for (const a of cleanActivities(incoming)) byId.set(a.id, a);
  return [...byId.values()].sort((x, y) => (x.start < y.start ? 1 : x.start > y.start ? -1 : 0));
}

/** The activities grouped by the person's own calendar day, newest first: [{ day: '2026-12-13', items: [...] }]. */
export function groupByDay(list) {
  const days = new Map();
  for (const a of cleanActivities(list)) {
    const day = dayKeyOf(a.start);
    if (!day) continue;
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(a);
  }
  return [...days.entries()].sort((x, y) => (x[0] < y[0] ? 1 : -1)).map(([day, items]) => ({ day, items }));
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Today", "Yesterday", or "Mon, Dec 7". */
export function dayHeading(day, now = new Date()) {
  const today = localDateKey(now);
  if (day === today) return 'Today';
  if (day === shiftDateKey(today, -1)) return 'Yesterday';
  const [y, m, d] = String(day).split('-').map(Number);
  if (!y || !m || !d) return String(day);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]}, ${MONTHS[m - 1]} ${d}`;
}

/** "7:42 AM", in the phone's own time zone. */
export function timeOfDay(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/**
 * The words under an activity's name: "5.0 km · 27:30 · 5:30 /km · 310 kcal · 152 bpm avg". Each part is left out when ROOK had none;
 * a pace is shown only for a run, walk or hike with a distance and a time.
 */
export function activityLine(activity, units) {
  const parts = [];
  const km = activity.distanceMeters ? activity.distanceMeters / 1000 : 0;
  if (km > 0) parts.push(formatDistance(km, units, 2));
  if (activity.durationSeconds) parts.push(formatClock(activity.durationSeconds));
  if (km > 0 && activity.durationSeconds && /run|walk|hik/i.test(activity.type)) parts.push(paceLabel(activity.durationSeconds / km, units));
  if (activity.calories) parts.push(`${Math.round(activity.calories)} kcal`);
  if (activity.avgHeartRate) parts.push(`${Math.round(activity.avgHeartRate)} bpm avg`);
  return parts.join(' · ');
}

/** The words to show when loading did not work. */
export function stravaErrorText(error) {
  const code = String((error && error.code) || '').replace(/^functions\//, '');
  if (code === 'unauthenticated') return 'Sign in to see your Strava activities.';
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'Strava activities could not be loaded. Check your connection and try again.';
  return 'Something went wrong loading your Strava activities. Please try again in a moment.';
}
