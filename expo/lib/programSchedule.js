// lib/programSchedule.js
//
// Puts a Training Program (data/workoutPrograms.js) on the calendar on the days of the week the person chose, for the AI coach's
// "schedule_program" action (lib/coachActions.js). The coach only says which program, which days and when to start; the dates are worked out
// here, so a 9-week program is never written out by hand by the model (27 dates is where a model slips).
//
// How the sessions are laid out:
//   - The sessions left to do are listed in program order (week 1 day 1, week 1 day 2, ...). Each takes the next chosen weekday, counting from
//     the start date, so Monday / Wednesday / Friday gives Push, Pull, Legs, Push, Pull, Legs ... through every week, and a program that starts
//     on a Wednesday goes Wednesday, Friday, then Monday.
//   - Without a start week the program is picked up where the person is (lib/trainingProgramProgress.js): days already finished are left out.
//     With a start week it runs from the start of that week, finished or not ("start it over").
//   - The chosen days have to be as many as the program trains in a week, so a three-day program is never squeezed into two days or spread
//     over five.
//   - Every session has its own fixed id (prog-<program>-w<week>-d<day>), so asking again for the same program moves its sessions instead of
//     adding them a second time.
//
// Pure functions: no store, no screen.
import { completedProgramDays, programProgress } from './trainingProgramProgress';

export const PROGRAM_DEFAULT_TIME = '07:00';

/** How far ahead the first session can be, in days. */
export const MAX_START_AHEAD_DAYS = 180;

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MAX_NOTES = 480;

const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Monday first, which is how a week reads on the calendar.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const WEEKDAY_NAMES = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

const pad2 = (n) => String(n).padStart(2, '0');
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/**
 * The weekdays named in a list ("Mon", "wednesday") or in a sentence-like string ("Mon, Wed and Fri").
 * @returns {{ days: number[], invalid: number }} days as 0 (Sunday) to 6, Monday first and each once; invalid counts the names that were not a weekday
 */
export function parseWeekdays(value) {
  const parts = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,/&]|\band\b/i) : [];
  const found = new Set();
  let invalid = 0;
  parts.forEach((part) => {
    if (typeof part !== 'string') {
      invalid += 1;
      return;
    }
    const key = part.trim().toLowerCase().replace(/\.$/, '');
    if (!key) return;
    if (has(WEEKDAY_NAMES, key)) found.add(WEEKDAY_NAMES[key]);
    else invalid += 1;
  });
  return { days: WEEK_ORDER.filter((d) => found.has(d)), invalid };
}

/** "Mon/Wed/Fri" for days from parseWeekdays. */
export function weekdayLabel(days) {
  return (days || []).map((d) => SHORT[d]).join('/');
}

/** "07:00", "7:30 pm" or "6pm" as { hour, minute }, or null. */
export function parseClock(value) {
  const text = String(value == null ? '' : value).trim();
  const bare = text.match(/^(\d{1,2})\s*([ap]m)$/i);
  const m = (bare ? `${bare[1]}:00 ${bare[2]}` : text).match(/^(\d{1,2}):(\d{2})\s*([ap]m)?$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const meridiem = m[3] ? m[3].toLowerCase() : null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
  }
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

/** "07:30" for a { hour, minute }. */
export const clockKey = ({ hour, minute }) => `${pad2(hour)}:${pad2(minute)}`;

/** "7:30 AM". */
export function clockLabel({ hour, minute }) {
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${pad2(minute)} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** "Dec 7". */
export function shortDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

// "2026-12-07" as the local midnight of a real calendar day, or null.
function parseDay(value) {
  const m = String(value == null ? '' : value).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? d : null;
}

/** How many days a week the program trains. */
export function programDaysPerWeek(program) {
  const first = Array.isArray(program?.weeks) ? program.weeks[0] : null;
  return first && Array.isArray(first.days) ? first.days.length : 0;
}

/** The id of one session's calendar event. */
export const programSessionId = (programId, week, dayIndex) => `prog-${programId}-w${week}-d${dayIndex}`;

const idPrefix = (programId) => `prog-${programId}-`;

/** True for the id of one of this program's sessions on the calendar. */
export function isProgramSessionId(programId, id) {
  const prefix = idPrefix(programId);
  return typeof id === 'string' && id.startsWith(prefix) && /^w\d+-d\d+$/.test(id.slice(prefix.length));
}

function sessionNotes(program, week, day) {
  const exercises = (day.exercises || []).map((ex) => `${ex.name} ${ex.sets}x${ex.reps}`).join(', ');
  return `Week ${week} of ${program.weeks.length}. ${exercises}`.slice(0, MAX_NOTES);
}

/**
 * For a program's sessions already on the calendar: the notes each should have now. The notes list the day's exercises, so they fall behind when the person
 * swaps one (lib/programChanges.js). Returns [{ id, notes }] for the sessions whose notes differ; one already ticked off keeps what it had, as a record.
 * @param {object} program  the program as the person has it (with their swaps on it)
 * @param {object[]} events  the calendar's events
 */
export function programNotesUpdates(program, events) {
  const weeks = Array.isArray(program?.weeks) ? program.weeks : [];
  const updates = [];
  (events || []).forEach((e) => {
    if (!e || !program || !isProgramSessionId(program.id, e.id)) return;
    if (Array.isArray(e.doneDates) && e.doneDates.length > 0) return;
    const [, week, dayIndex] = e.id.slice(idPrefix(program.id).length).match(/^w(\d+)-d(\d+)$/);
    const found = weeks.find((w) => w.week === Number(week));
    const day = found && (found.days || [])[Number(dayIndex)];
    if (!day) return;
    const notes = sessionNotes(program, found.week, day);
    if (notes !== e.notes) updates.push({ id: e.id, notes });
  });
  return updates;
}

/**
 * Lays a program out on the chosen weekdays.
 * @param {object} o
 * @param {object} o.program           from data/workoutPrograms.js
 * @param {number[]} o.weekdays        0 (Sunday) to 6, from parseWeekdays
 * @param {string} [o.startDate]       "YYYY-MM-DD", the first day a session can be on; today when left out, and never earlier than today
 * @param {string} [o.time]            "HH:mm"; 07:00 when left out or not a time
 * @param {number} [o.startWeek]       run from the start of this week, finished days included; left out, it picks up where the person is
 * @param {object[]} [o.completedWorkouts]
 * @param {Date} [o.now]
 * @returns {{ ok: true, events: object[], fromWeek: number, sessions: number, time: string, firstStart: string, lastStart: string }
 *   | { ok: false, reason: 'no-days' | 'bad-start' | 'finished' }}
 */
export function buildProgramSchedule({ program, weekdays, startDate, time, startWeek, completedWorkouts, now = new Date() }) {
  const days = [...new Set(weekdays || [])].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!program || days.length === 0) return { ok: false, reason: 'no-days' };

  const weeks = Array.isArray(program.weeks) ? program.weeks : [];
  const progress = programProgress(program, completedWorkouts);
  const done = completedProgramDays(program, completedWorkouts);
  const asked = Number.isInteger(startWeek) && startWeek >= 1 && startWeek <= weeks.length;
  const fromWeek = asked ? startWeek : progress.started ? progress.week : 1;

  const sessions = [];
  weeks.filter((w) => w.week >= fromWeek).forEach((w) => {
    (w.days || []).forEach((day, dayIndex) => {
      if (!asked && done.has(`${w.week}:${dayIndex}`)) return;
      sessions.push({ week: w.week, dayIndex, day });
    });
  });
  if (sessions.length === 0) return { ok: false, reason: 'finished' };

  const clock = parseClock(time) || parseClock(PROGRAM_DEFAULT_TIME);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let cursor = today;
  if (startDate !== undefined && startDate !== null && startDate !== '') {
    const wanted = parseDay(startDate);
    if (!wanted) return { ok: false, reason: 'bad-start' };
    if (wanted.getTime() > today.getTime()) cursor = wanted;
  }
  if (Math.round((cursor.getTime() - today.getTime()) / DAY_MS) > MAX_START_AHEAD_DAYS) return { ok: false, reason: 'bad-start' };

  // A session whose time went by more than an hour ago is not put on the calendar (the same rule as every event the coach adds).
  const earliest = now.getTime() - HOUR_MS;
  const events = [];
  cursor = new Date(cursor);
  for (let i = 0; i < 400 && events.length < sessions.length; i += 1) {
    if (days.includes(cursor.getDay())) {
      const start = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), clock.hour, clock.minute, 0, 0);
      if (start.getTime() >= earliest) {
        const s = sessions[events.length];
        events.push({
          id: programSessionId(program.id, s.week, s.dayIndex),
          title: `${program.title}: ${s.day.day}, Week ${s.week}`,
          kind: 'workout',
          start: start.toISOString(),
          notes: sessionNotes(program, s.week, s.day),
          workoutName: '',
        });
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  if (events.length === 0) return { ok: false, reason: 'bad-start' };

  return {
    ok: true,
    events,
    fromWeek,
    sessions: events.length,
    time: clockKey(clock),
    firstStart: events[0].start,
    lastStart: events[events.length - 1].start,
  };
}

/**
 * What putting a program's sessions on the calendar does to the sessions of it that are already there.
 *   add          sessions that are not on the calendar yet
 *   move         sessions that are, on another day, or changed: they are replaced (their reminder choice is kept)
 *   same         sessions already exactly as wanted
 *   skippedDone  sessions already ticked off on the calendar: left alone
 *   removeIds    sessions still ahead that the new schedule no longer has (it picked up later, or on fewer weeks): taken off
 * Sessions of the program that are past and not ticked off stay as they are, as a record.
 * @param {object[]} existing  the calendar's events
 * @param {string} programId
 * @param {object[]} incoming  the events from buildProgramSchedule
 */
export function planProgramEvents(existing, programId, incoming, nowMs = Date.now()) {
  const mine = new Map((existing || []).filter((e) => e && isProgramSessionId(programId, e.id)).map((e) => [e.id, e]));
  const wanted = new Set((incoming || []).map((e) => e.id));
  const isDone = (e) => Array.isArray(e.doneDates) && e.doneDates.length > 0;

  const plan = { add: [], move: [], same: [], skippedDone: [], removeIds: [] };
  (incoming || []).forEach((e) => {
    const old = mine.get(e.id);
    if (!old) plan.add.push(e);
    else if (isDone(old)) plan.skippedDone.push(e);
    else if (new Date(old.start).getTime() === new Date(e.start).getTime() && old.title === e.title && old.notes === e.notes) plan.same.push(e);
    else plan.move.push(e);
  });
  mine.forEach((old, id) => {
    if (!wanted.has(id) && !isDone(old) && new Date(old.start).getTime() > nowMs) plan.removeIds.push(id);
  });
  return plan;
}
