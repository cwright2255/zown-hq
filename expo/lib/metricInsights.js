// lib/metricInsights.js
//
// What a detail page says about the person's own numbers: the sentences under "For you" on the Heart, Sleep, Resting HRV and Hydration
// pages. Each one is worked out from the daily record (healthStore.readingsHistory), today's reading, today's water and the workouts, runs
// and hikes the person has logged, and each is only said when there is enough to say it: a comparison of two groups of days needs at least
// MIN_GROUP_DAYS days on each side and averages that differ as they are shown; a streak needs LOW_STREAK_DAYS days; a finding about
// today needs the reading and the usual to compare it with. With too little there is no sentence, never a guess.
//
// A finding can carry a sourced sentence from lib/metricInfo.js (FACTS) that explains it, and only when the person's own numbers point the
// way the sentence says: the sleep and heart rate sentence from Cora Health follows only a finding where the shorter nights had the higher
// heart rate. The findings are patterns in the person's own readings, not causes.
//
// Pure functions: no React, no stores. An insight is { id, text, tone, contexts } with `tone` 'good', 'worse' or null and `contexts` a
// list of { by, text }, `by` being a key of SOURCES.
import { formatValue, lastDays, readingByDay, shortDay, trendSeries } from './dailyReadings';
import { shiftDateKey } from './localDate';
import { FACTS, SLEEP_ADULT_HOURS } from './metricInfo';

/** The days looked back over for a pattern, and the days needed on each side before two groups of days are compared. */
export const WINDOW_DAYS = 28;
export const MIN_GROUP_DAYS = 3;
/** Days in a row below the usual before it is said. */
export const LOW_STREAK_DAYS = 3;
/** Readings in the last 7 days before their average is held against a range. */
export const MIN_WEEK_READINGS = 3;
/** The 7-day average resting heart rate above which Cora Health says to see a doctor if there are symptoms. */
export const HEART_DOCTOR_BPM = 80;

const tenth = (n) => Math.round(n * 10) / 10;
const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const context = (key) => ({ by: FACTS[key].by, text: FACTS[key].text });
const insight = (id, text, { tone = null, contexts = [] } = {}) => ({ id, text, tone, contexts });

/** The average of a reading over the last 7 days: { average, count }, or null with fewer than MIN_WEEK_READINGS. */
function week(values, today) {
  const { average, count } = trendSeries(values, today, 7);
  return count >= MIN_WEEK_READINGS ? { average, count } : null;
}

/**
 * The person's lowest and highest reading over the last 28 days, with the day of each, when there are enough readings and the two differ
 * as shown. `phrase(low, high)` makes the sentence from the two written values ("57 bpm (Nov 9)").
 */
export function extremesInsight(id, values, today, { unit = '', decimals = 0, phrase }) {
  const { points, count } = trendSeries(values, today, WINDOW_DAYS);
  if (count < MIN_GROUP_DAYS) return null;
  const have = points.filter((p) => p.value !== null);
  const low = have.reduce((best, p) => (p.value <= best.value ? p : best));
  const high = have.reduce((best, p) => (p.value >= best.value ? p : best));
  if (formatValue(low.value, { decimals }) === formatValue(high.value, { decimals })) return null;
  const written = (p) => `${formatValue(p.value, { decimals, unit })} (${shortDay(p.day)})`;
  return insight(id, phrase(written(low), written(high)));
}

/**
 * The average of a reading on two kinds of day over the last 28 days. `groupOf(day)` says 'a', 'b' or null (left out). Null unless each
 * group has MIN_GROUP_DAYS days and the two averages differ as they are shown.
 * @returns {{ a: { count, average }, b: { count, average } } | null}
 */
export function splitAverages(values, today, groupOf, { decimals = 0 } = {}) {
  const groups = { a: [], b: [] };
  for (const day of lastDays(today, WINDOW_DAYS)) {
    const value = values[day];
    if (!Number.isFinite(value)) continue;
    const group = groupOf(day);
    if (group === 'a' || group === 'b') groups[group].push(value);
  }
  if (groups.a.length < MIN_GROUP_DAYS || groups.b.length < MIN_GROUP_DAYS) return null;
  const a = { count: groups.a.length, average: mean(groups.a) };
  const b = { count: groups.b.length, average: mean(groups.b) };
  if (formatValue(a.average, { decimals }) === formatValue(b.average, { decimals })) return null;
  return { a, b };
}

/** A day's sleep as 'a' (7 hours or more), 'b' (under) or null (no reading), for splitAverages. */
const sleepGroup = (sleepByDay) => (day) => {
  const hours = sleepByDay[day];
  if (!Number.isFinite(hours)) return null;
  return tenth(hours) >= SLEEP_ADULT_HOURS ? 'a' : 'b';
};

/**
 * How a reading went on the days the person slept 7 hours or more against the days they slept less: "On the 9 days you slept 7 hours or
 * more, your HRV averaged 58 ms; on the 5 days you slept less, 52 ms (last 4 weeks)." The sourced sentence follows only when the numbers
 * go the way it says: the reading lower on the shorter nights (`lowerIsExpected` true, for HRV) or higher (false, for resting heart rate).
 */
export function sleepLinkInsight(id, { values, sleepByDay, today, name, unit, contextKey, lowerIsExpected }) {
  const split = splitAverages(values, today, sleepGroup(sleepByDay));
  if (!split) return null;
  const { a: enough, b: short } = split;
  const goesAsSaid = lowerIsExpected ? short.average < enough.average : short.average > enough.average;
  return insight(
    id,
    `On the ${enough.count} days you slept 7 hours or more, your ${name} averaged ${formatValue(enough.average, { unit })}; on the ${short.count} days you slept less, ${formatValue(short.average, { unit })} (last 4 weeks).`,
    { contexts: goesAsSaid ? [context(contextKey)] : [] },
  );
}

// ---- Resting heart rate ------------------------------------------------------------------------------------------------------

/**
 * @param {object} input
 *   history, today, and for today's reading: `compared` (againstUsual's answer, or null), `sleepHours` (last night, or null), `glasses`
 *   and `target` (water so far today), `band` (the person's row of HEART_BY_AGE, or null), `adult` (false for under 18)
 */
export function heartInsights({ history, today, compared, sleepHours, glasses, target, band, adult }) {
  const values = readingByDay(history, 'restingHeartRate');
  const w = week(values, today);
  const out = [];

  if (w && Math.round(w.average) > HEART_DOCTOR_BPM) {
    out.push(insight('doctor', `Your 7-day average is ${formatValue(w.average, { unit: 'bpm' })}, from ${w.count} readings.`, { tone: 'worse', contexts: [context('heartDoctor')] }));
  }

  if (compared && compared.tone === 'worse') {
    const parts = [];
    const contexts = [];
    if (adult && Number.isFinite(sleepHours) && tenth(sleepHours) < SLEEP_ADULT_HOURS) {
      parts.push(`last night you slept ${formatValue(tenth(sleepHours), { decimals: 1 })} hours`);
      contexts.push(context('heartPoorSleep'));
    }
    if (Number.isFinite(glasses) && Number.isFinite(target) && glasses < target) {
      parts.push(`you are at ${glasses} of ${target} glasses of water so far today`);
      contexts.push(context('heartDehydration'));
    }
    if (parts.length) {
      const said = parts.join(', and ');
      out.push(insight('above-usual', `Your resting heart rate is above your usual. ${said[0].toUpperCase()}${said.slice(1)}.`, { contexts }));
    }
  }

  if (adult) {
    const link = sleepLinkInsight('sleep-link', {
      values, sleepByDay: readingByDay(history, 'sleepHours'), today, name: 'resting heart rate', unit: 'bpm', contextKey: 'heartPoorSleep', lowerIsExpected: false,
    });
    if (link) out.push(link);
  }

  if (w && band && Math.round(w.average) > band.high) {
    out.push(insight(
      'above-range',
      `Your 7-day average of ${formatValue(w.average, { unit: 'bpm' })} is above the typical range for ages ${band.label} (${band.low} to ${band.high} bpm).`,
      { tone: 'worse', contexts: [context('heartWalks')] },
    ));
  }

  const extremes = extremesInsight('extremes', values, today, {
    unit: 'bpm',
    phrase: (low, high) => `Over the last 4 weeks your lowest resting heart rate was ${low} and your highest ${high}.`,
  });
  if (extremes) out.push(extremes);
  return out;
}

// ---- Sleep -------------------------------------------------------------------------------------------------------------------

/**
 * The last 7 nights that have a reading: { nights: [{ day, hours }], under, shortest }, where `under` is the hours short of 7 added up
 * across them and `shortest` the shortest night. Null with fewer than 2 nights.
 */
export function weekOfSleep(sleepByDay, today) {
  const nights = lastDays(today, 7).filter((day) => Number.isFinite(sleepByDay[day])).map((day) => ({ day, hours: tenth(sleepByDay[day]) }));
  if (nights.length < 2) return null;
  const under = tenth(nights.reduce((sum, n) => sum + Math.max(0, SLEEP_ADULT_HOURS - n.hours), 0));
  const shortest = nights.reduce((best, n) => (n.hours <= best.hours ? n : best));
  return { nights, under, shortest };
}

/** @param {object} input history, today, `adult` (false for under 18, who get none: the 7 hour figure is for adults) */
export function sleepInsights({ history, today, adult }) {
  if (!adult) return [];
  const sleepByDay = readingByDay(history, 'sleepHours');
  const out = [];

  const w = weekOfSleep(sleepByDay, today);
  if (w) {
    const n = w.nights.length;
    if (w.under > 0) {
      out.push(insight(
        'shortfall',
        `Across your last ${n} nights you were ${formatValue(w.under, { decimals: 1 })} hours short of 7 hours a night, in total. Your shortest night was ${formatValue(w.shortest.hours, { decimals: 1 })} hours (${shortDay(w.shortest.day)}).`,
        { contexts: [context('sleepNeed'), context('sleepCommon')] },
      ));
    } else if (n >= MIN_WEEK_READINGS) {
      out.push(insight('shortfall', `You reached 7 hours on all ${n} of your last ${n} nights.`, { tone: 'good', contexts: [context('sleepNeed')] }));
    }
  }

  const hrv = sleepLinkInsight('hrv-link', {
    values: readingByDay(history, 'hrv'), sleepByDay, today, name: 'HRV', unit: 'ms', contextKey: 'hrvSleep', lowerIsExpected: true,
  });
  if (hrv) out.push(hrv);
  const heart = sleepLinkInsight('heart-link', {
    values: readingByDay(history, 'restingHeartRate'), sleepByDay, today, name: 'resting heart rate', unit: 'bpm', contextKey: 'heartPoorSleep', lowerIsExpected: false,
  });
  if (heart) out.push(heart);

  const extremes = extremesInsight('extremes', sleepByDay, today, {
    unit: 'h',
    decimals: 1,
    phrase: (low, high) => `Over the last 4 weeks your shortest night was ${low} and your longest ${high}.`,
  });
  if (extremes) out.push(extremes);
  return out;
}

// ---- Resting HRV -------------------------------------------------------------------------------------------------------------

/**
 * How many days in a row, ending today (or yesterday when there is no reading today), the reading was below `usual`, both as whole
 * numbers as they are shown. 0 without a usual.
 */
export function daysBelow(values, today, usual) {
  if (!Number.isFinite(usual)) return 0;
  const limit = Math.round(usual);
  let day = Number.isFinite(values[today]) ? today : shiftDateKey(today, -1);
  let count = 0;
  while (day && Number.isFinite(values[day]) && Math.round(values[day]) < limit && count < 400) {
    count += 1;
    day = shiftDateKey(day, -1);
  }
  return count;
}

/**
 * @param {object} input
 *   history, today, `value` (today's reading in ms, or null), `usual` (the person's usual, or null), `adult` (false for under 18),
 *   `dailyLoad` (calories by day from workouts, runs and hikes, or {})
 */
export function hrvInsights({ history, today, value, usual, adult, dailyLoad = {} }) {
  const values = readingByDay(history, 'hrv');
  const out = [];

  if (Number.isFinite(value) && Number.isFinite(usual) && usual > 0) {
    const percent = Math.round(((value - usual) / usual) * 100);
    if (percent !== 0) {
      out.push(insight('swing', `This reading is ${Math.abs(percent)}% ${percent > 0 ? 'above' : 'below'} your usual of ${formatValue(usual, { unit: 'ms' })}.`, { contexts: [context('hrvSwing')] }));
    }
  }

  const streak = daysBelow(values, today, usual);
  if (streak >= LOW_STREAK_DAYS) {
    out.push(insight('low-streak', `Your HRV has been below your usual of ${formatValue(usual, { unit: 'ms' })} for ${streak} days in a row.`, { tone: 'worse', contexts: [context('hrvLowStreak')] }));
  }

  if (adult) {
    const sleep = sleepLinkInsight('sleep-link', {
      values, sleepByDay: readingByDay(history, 'sleepHours'), today, name: 'HRV', unit: 'ms', contextKey: 'hrvSleep', lowerIsExpected: true,
    });
    if (sleep) out.push(sleep);
  }

  const afterTraining = (day) => (dailyLoad[shiftDateKey(day, -1)] > 0 ? 'a' : 'b');
  const split = splitAverages(values, today, afterTraining);
  if (split) {
    out.push(insight(
      'training-link',
      `On the ${split.a.count} days after you trained, your HRV averaged ${formatValue(split.a.average, { unit: 'ms' })}; on the ${split.b.count} days after a day with no workout, run or hike logged, ${formatValue(split.b.average, { unit: 'ms' })} (last 4 weeks).`,
      { contexts: split.a.average < split.b.average ? [context('hrvTraining')] : [] },
    ));
  }

  const extremes = extremesInsight('extremes', values, today, {
    unit: 'ms',
    phrase: (low, high) => `Over the last 4 weeks your lowest HRV was ${low} and your highest ${high}.`,
  });
  if (extremes) out.push(extremes);
  return out;
}

// ---- Hydration ---------------------------------------------------------------------------------------------------------------

/**
 * @param {object} input
 *   glasses and target (today's water), `glassMl`, `guideline` ({ who, ml } for the person's own, or null when it is not known which
 *   applies), `workedOutToday` (a workout, run or hike is logged today), `heartAbove` and `hrvBelow` (today's resting heart rate is above,
 *   or HRV below, the person's usual)
 */
export function hydrationInsights({ glasses, target, glassMl, guideline, workedOutToday, heartAbove, hrvBelow }) {
  const out = [];
  const ml = glasses * glassMl;
  const goal = target * glassMl;

  if (guideline) {
    const gap = goal - guideline.ml;
    const amount = formatValue(guideline.ml, { unit: 'ml' });
    const against = gap === 0 ? `matches the ${amount}` : `is ${formatValue(Math.abs(gap), { unit: 'ml' })} ${gap < 0 ? 'under' : 'over'} the ${amount}`;
    out.push(insight('goal', `Your goal of ${formatValue(goal, { unit: 'ml' })} ${against} guideline for ${guideline.who.toLowerCase()}, which counts all drinks.`, { contexts: [context('waterGuideline')] }));
  }

  if (workedOutToday) {
    out.push(insight('workout', 'You have a workout, run or hike logged today.', { contexts: [context('waterWorkout')] }));
  }

  if (glasses < target && (heartAbove || hrvBelow)) {
    const parts = [];
    const contexts = [];
    if (heartAbove) {
      parts.push('your resting heart rate is above your usual');
      contexts.push(context('heartDehydration'));
    }
    if (hrvBelow) {
      parts.push('your HRV is below your usual');
      contexts.push(context('hrvDehydration'));
    }
    out.push(insight('readings', `Today ${parts.join(' and ')}, and you are at ${glasses} of ${target} glasses so far.`, { contexts }));
  }

  if (ml > 0) out.push(insight('average', `You have logged ${formatValue(ml, { unit: 'ml' })} so far today.`, { contexts: [context('waterAverage')] }));
  return out;
}
