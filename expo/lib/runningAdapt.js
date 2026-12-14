// lib/runningAdapt.js
//
// Makes a run/walk program (data/runningPrograms.js) follow the person instead of the calendar.
//
// What the app keeps, per program, next to where the person is (currentWeek, completedSessionIndexes):
//
//   history: [{ runId, week, sessionIndex, at, fraction, counted, felt }]   the last few sessions, oldest first
//   movedAt: ISO time of the last time the person moved to another week (so older sessions stop counting)
//   dismissedSuggestion: the key of a suggestion the person said no to
//
//   fraction  how much of the planned time was run (0 to 1)
//   counted   whether it was enough to tick the session off (lib/runTracker.js sessionCounts)
//   felt      what the person said afterward: 'easy', 'right' or 'hard' (or null when they did not say)
//
// From that, two things are worked out. Nothing is guessed and no model is involved; the same history always gives the same answer.
//
//   easeFor         the NEXT session is made a little easier (up to two steps) when the last session was ended early or felt hard,
//                   and goes back to the written plan as soon as one goes well. The person can always run it as written.
//   suggestionFor   a change of week that the person is offered and decides on: back a week after a long break or two hard
//                   sessions in a row, up a week after two easy ones.
//
// Pure functions: no store, no screen.

export const ADAPT = Object.freeze({
  /** How many sessions are kept per program. */
  maxHistory: 8,
  /** The most steps a session can be eased. */
  maxEase: 2,
  /** Each step takes this share off every run and adds the walk share to every walk. */
  runCutPerStep: 0.15,
  walkAddPerStep: 0.2,
  /** Nothing is made shorter than this, and everything is rounded to this many seconds. */
  minRunSeconds: 30,
  minWalkSeconds: 30,
  roundTo: 5,
  /** Days without a session before going back a week is suggested. */
  gapDays: 14,
  /** Sessions in a row that felt hard, or easy, before a change of week is suggested. */
  streak: 2,
});

export const FEELINGS = Object.freeze(['easy', 'right', 'hard']);

const DAY_MS = 24 * 60 * 60 * 1000;

function timeOf(iso) {
  if (typeof iso !== 'string') return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
}

function wholeAtLeast(value, min) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min ? n : null;
}

/** One saved session, in its clean shape, or null when it is not a session. */
export function cleanEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const runId = raw.runId === undefined || raw.runId === null ? '' : String(raw.runId);
  const week = wholeAtLeast(raw.week, 1);
  const sessionIndex = wholeAtLeast(raw.sessionIndex, 0);
  const at = timeOf(raw.at) === null ? null : raw.at;
  const fractionRaw = Number(raw.fraction);
  if (!runId || week === null || sessionIndex === null || at === null || !Number.isFinite(fractionRaw)) return null;
  return {
    runId,
    week,
    sessionIndex,
    at,
    fraction: Math.round(Math.min(1, Math.max(0, fractionRaw)) * 100) / 100,
    counted: raw.counted !== false,
    felt: FEELINGS.includes(raw.felt) ? raw.felt : null,
  };
}

/** The saved sessions of a program, cleaned, oldest first, at most ADAPT.maxHistory. Anything that is not a session is dropped. */
export function cleanHistory(progress) {
  const list = progress && Array.isArray(progress.history) ? progress.history : [];
  const seen = new Set();
  const out = [];
  list.forEach((raw) => {
    const e = cleanEntry(raw);
    if (!e || seen.has(e.runId)) return;
    seen.add(e.runId);
    out.push(e);
  });
  out.sort((a, b) => timeOf(a.at) - timeOf(b.at));
  return out.slice(-ADAPT.maxHistory);
}

/** The history with one more session in it. A session with the same run id replaces the old one. */
export function addEffort(history, entry) {
  const e = cleanEntry(entry);
  const base = Array.isArray(history) ? history.map(cleanEntry).filter(Boolean) : [];
  if (!e) return base.slice(-ADAPT.maxHistory);
  const next = base.filter((x) => x.runId !== e.runId);
  next.push(e);
  next.sort((a, b) => timeOf(a.at) - timeOf(b.at));
  return next.slice(-ADAPT.maxHistory);
}

/** The history with what the person said about one session. An unknown run or an unknown answer changes nothing. */
export function rateEffort(history, runId, felt) {
  const base = Array.isArray(history) ? history.map(cleanEntry).filter(Boolean) : [];
  if (!FEELINGS.includes(felt)) return base;
  return base.map((e) => (e.runId === String(runId) ? { ...e, felt } : e));
}

/** Finds a saved session by the id of its run, across every program: { programId, entry } or null. */
export function findEffort(programProgress, runId) {
  if (!programProgress || typeof programProgress !== 'object' || runId === undefined || runId === null) return null;
  const wanted = String(runId);
  const ids = Object.keys(programProgress);
  for (let i = 0; i < ids.length; i += 1) {
    const entry = cleanHistory(programProgress[ids[i]]).find((e) => e.runId === wanted);
    if (entry) return { programId: ids[i], entry };
  }
  return null;
}

/** How much of the session was done, 0 to 1, from moving time and the planned time. 0 when there is no plan. */
export function fractionDone(plannedSeconds, doneSeconds) {
  const planned = Number(plannedSeconds);
  const done = Number(doneSeconds);
  if (!(planned > 0) || !Number.isFinite(done) || done <= 0) return 0;
  return Math.round(Math.min(1, done / planned) * 100) / 100;
}

const isHard = (e) => e.counted === false || e.felt === 'hard';
const isEasy = (e) => e.counted !== false && e.felt === 'easy';

/** The sessions since the person last moved to another week. */
function recentOf(progress) {
  const history = cleanHistory(progress);
  const movedAt = timeOf(progress && progress.movedAt);
  return movedAt === null ? history : history.filter((e) => timeOf(e.at) > movedAt);
}

function currentWeekOf(progress) {
  return wholeAtLeast(progress && progress.currentWeek, 1) || 1;
}

/** Clamps whatever came in (a route parameter, say) to a whole number of steps from 0 to ADAPT.maxEase. */
export function clampEase(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(ADAPT.maxEase, Math.max(0, Math.round(n)));
}

function roundSeconds(seconds) {
  return Math.round(seconds / ADAPT.roundTo) * ADAPT.roundTo;
}

/**
 * The same session made easier by `steps`: every run is shorter and every walk longer. A session with no walks in it (a plain
 * continuous run) only gets shorter, since walks are never added. Never makes a run shorter than 30 seconds, and never changes
 * what the intervals say. 0 steps (or nothing to ease) gives the same intervals back.
 */
export function easeIntervals(intervals, steps) {
  if (!Array.isArray(intervals)) return intervals;
  const n = clampEase(steps);
  if (n === 0) return intervals;
  return intervals.map((iv) => {
    const seconds = Number(iv && iv.seconds);
    if (!(seconds > 0)) return iv;
    if (iv.type === 'run') {
      const cut = roundSeconds(seconds * (1 - ADAPT.runCutPerStep * n));
      return { ...iv, seconds: Math.min(seconds, Math.max(ADAPT.minRunSeconds, cut)) };
    }
    if (iv.type === 'walk') {
      const longer = roundSeconds(seconds * (1 + ADAPT.walkAddPerStep * n));
      return { ...iv, seconds: Math.max(seconds, ADAPT.minWalkSeconds, longer) };
    }
    return iv;
  });
}

/**
 * How much easier the session at (week, sessionIndex) should be: { steps, reason }.
 * Only the session the person is up to is eased (the current week, the first one not done); every other session is as written.
 *   one step   the last session was ended early or was said to feel hard
 *   two steps  the one before it was too
 */
export function easeFor(progress, weekNumber, sessionIndex) {
  const none = { steps: 0, reason: null };
  if (!progress || typeof progress !== 'object') return none;
  const done = Array.isArray(progress.completedSessionIndexes) ? progress.completedSessionIndexes.length : 0;
  if (weekNumber !== currentWeekOf(progress) || sessionIndex !== done) return none;
  const recent = recentOf(progress);
  const last = recent[recent.length - 1];
  if (!last || !isHard(last)) return none;
  const before = recent[recent.length - 2];
  const twice = !!before && isHard(before);
  if (twice) {
    return {
      steps: 2,
      reason: 'Your last two sessions were hard, so this one has less running and more walking.',
    };
  }
  return {
    steps: 1,
    reason: last.counted === false
      ? 'You ended your last session early, so this one has a little less running.'
      : 'Your last session felt hard, so this one has a little less running.',
  };
}

/**
 * A change of week to offer the person, or null: { kind: 'back' | 'ahead', toWeek, text, key }.
 *   back    a break of ADAPT.gapDays days or more, or ADAPT.streak hard sessions in a row
 *   ahead   ADAPT.streak sessions in a row that felt easy
 * `now` is a time in milliseconds and `weekCount` how many weeks the program has. A suggestion the person turned down stays quiet
 * until something new happens (another session, another week).
 */
export function suggestionFor(progress, { now = Date.now(), weekCount = null } = {}) {
  if (!progress || typeof progress !== 'object') return null;
  const week = currentWeekOf(progress);
  if (Number.isFinite(weekCount) && weekCount > 0 && week > weekCount) return null; // the program is finished
  const history = cleanHistory(progress);
  const movedAt = timeOf(progress.movedAt);
  const times = history.map((e) => timeOf(e.at));
  if (movedAt !== null) times.push(movedAt);
  if (times.length === 0) return null; // nothing to go on
  const lastActive = Math.max(...times);
  const recent = recentOf(progress);
  const last = recent[recent.length - 1];
  const before = recent[recent.length - 2];

  let found = null;
  const daysAway = Math.floor((now - lastActive) / DAY_MS);
  if (daysAway >= ADAPT.gapDays && week > 1) {
    found = {
      kind: 'back',
      toWeek: week - 1,
      text: `It has been ${daysAway} days since your last session. Repeat week ${week - 1} to ease back in.`,
      key: `back-${week}-${lastActive}`,
    };
  } else if (last && before && isHard(last) && isHard(before) && week > 1) {
    found = {
      kind: 'back',
      toWeek: week - 1,
      text: `Your last two sessions were hard. Going back to week ${week - 1} can help you build up again.`,
      key: `hard-${week}-${last.runId}`,
    };
  } else if (last && before && isEasy(last) && isEasy(before) && (!Number.isFinite(weekCount) || week < weekCount)) {
    found = {
      kind: 'ahead',
      toWeek: week + 1,
      text: `Your last two sessions felt easy. You can move up to week ${week + 1}, which skips the rest of week ${week}, or stay where you are.`,
      key: `easy-${week}-${last.runId}`,
    };
  }
  if (!found) return null;
  return progress.dismissedSuggestion === found.key ? null : found;
}
