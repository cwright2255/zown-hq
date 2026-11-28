// lib/metricDetail.js
//
// What a detail page (app/health/[metric].jsx) shows for Heart, Sleep, Resting HRV and Hydration: the person's own latest reading, how it
// compares with their own usual and with the typical range for their age, a chart of the last 7 or 28 days, what their own readings,
// water and training say together (lib/metricInsights.js, under "For you"), and the sources of the facts those lean on. Pure functions of
// what the Home tile already holds (healthStore.rookRecovery, readingsHistory and hydration, the logged workouts, runs and hikes as a
// per-day load, and the person's age and gender), so every line is checked in a test and nothing is made up: with no reading there is a
// dash, with too little to compare there is no comparison, a range is only shown against a measure it is a range of (RMSSD, not Apple's
// SDNN), and the sources listed are only the ones a line on the page used.
import { formatValue, lastDays, readingByDay, trendSeries } from './dailyReadings';
import { againstUsual, dayWords, readingDay, usualFor } from './healthInsights';
import { hrvKindOf, hrvTitle, sourceOf } from './healthDisplay';
import { BASELINE_DAYS, MIN_BASELINE_READINGS } from './readiness';
import { localDateKey, shiftDateKey } from './localDate';
import {
  ADULT_AGE, FACTS, GLASS_ML, HEART_BY_AGE, HRV_BY_AGE, INFO, ML_PER_FL_OZ, NOT_MEDICAL_ADVICE, SLEEP_ADULT_HOURS, SOURCES, WATER_GUIDELINE,
  WATER_GUIDELINE_AGE, isMetricKey,
} from './metricInfo';
import { heartInsights, hrvInsights, hydrationInsights, sleepInsights } from './metricInsights';

/** Shown where there is no reading. */
export const NO_READING = '—';

const DOT = '·';
const USUAL_WEEKS = Math.round(BASELINE_DAYS / 7);

/** Said in place of "For you" when none of the person's own numbers say anything yet, by page. */
export const NO_INSIGHTS = {
  heart: 'Nothing to point out yet. This fills in as more days of readings, sleep and water build up.',
  sleep: 'Nothing to point out yet. This fills in as more nights of sleep build up.',
  hrv: 'Nothing to point out yet. This fills in as more days of readings, sleep and training build up.',
  hydration: 'Nothing to point out yet. This fills in as you log water and your readings build up.',
};

// A reading is a number above zero (true would be 1, so it is turned away by name).
const reading = (v) => {
  const n = Number(v);
  return typeof v !== 'boolean' && v !== null && v !== '' && Number.isFinite(n) && n > 0 ? n : null;
};

/** The person's age as a number, or null when it is not known. */
export function ageOf(age) {
  const n = typeof age === 'string' && age.trim() !== '' ? Number(age) : age;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
}

/** The row of an age table (rows with `min` and `max`, max null for "and over") that covers `age`, or null. */
export function bandFor(rows, age) {
  const n = ageOf(age);
  if (n === null || !Array.isArray(rows)) return null;
  return rows.find((row) => n >= row.min && (row.max === null || n <= row.max)) ?? null;
}

/** 'below', 'within' or 'above' a range, for the reading as it is shown (a whole number). */
export function placement(value, low, high) {
  const shown = Math.round(value);
  if (shown < low) return 'below';
  return shown > high ? 'above' : 'within';
}

const PLACE_WORDS = { below: 'Below that range', within: 'Within that range', above: 'Above that range' };

/** The Water guideline rows that apply: the person's own when their gender is Male or Female, both otherwise, none under 19. */
export function waterGuidelines(gender, age) {
  const n = ageOf(age);
  if (n !== null && n < WATER_GUIDELINE_AGE) return [];
  if (gender === 'Male' || gender === 'Female') return [{ key: gender, ...WATER_GUIDELINE[gender] }];
  return [{ key: 'Female', ...WATER_GUIDELINE.Female }, { key: 'Male', ...WATER_GUIDELINE.Male }];
}

const flOzToMl = (oz) => Math.round(oz * ML_PER_FL_OZ);
const tenth = (n) => Math.round(n * 10) / 10;
const isAdult = (age) => { const n = ageOf(age); return n === null || n >= ADULT_AGE; };

// ---- pieces ------------------------------------------------------------------------------------------------------------------

function captionFor(recovery, field, today) {
  const source = sourceOf(recovery);
  const day = readingDay(recovery, field, today);
  const words = day ? dayWords(day, today) : null;
  return words ? `From ${source} ${DOT} ${words}` : `Latest reading from ${source}`;
}

/** The one row about the person's own usual: the reading against it, the usual alone, or why there is none yet and how far along it is. */
function usualFact(field, value, day, history, unit) {
  const usual = usualFor(history, field, day);
  const compared = value === null ? null : againstUsual(field, value, usual);
  if (compared) return { id: 'usual', label: 'Against your usual', value: compared.text, tone: compared.tone, hint: `Your usual is the average of the last ${USUAL_WEEKS} weeks` };
  if (usual !== null) return { id: 'usual', label: 'Your usual', value: `${Math.round(usual)} ${unit}`, hint: `The average of the last ${USUAL_WEEKS} weeks` };
  return { id: 'usual', label: 'Your usual', value: NO_READING, hint: buildingHint(field, day, history) };
}

/** "Shows once there are 10 readings from the last 4 weeks (you have 6)". */
function buildingHint(field, day, history) {
  const { count } = trendSeries(readingByDay(history, field), shiftDateKey(day, -1), BASELINE_DAYS);
  return `Shows once there are ${MIN_BASELINE_READINGS} readings from the last ${USUAL_WEEKS} weeks (you have ${count})`;
}

/** Rows for the range facts: the typical range for the person's age, and where their reading sits in it. */
function rangeFacts(band, value, unit, hint, by) {
  if (!band) return [];
  const facts = [{ id: 'range', label: `Typical, ages ${band.label}`, value: `${band.low} to ${band.high} ${unit}`, hint, by }];
  if (value !== null) facts.push({ id: 'range-place', label: 'Your reading', value: PLACE_WORDS[placement(value, band.low, band.high)] });
  return facts;
}

/** The tables a page has, from what the builder made (a table only exists when the person's own row is in it). */
function sectionsFor(key, tables) {
  return INFO[key].tables.filter((table) => tables[table.id]).map((table) => ({
    id: table.id, title: table.title, intro: table.intro, by: table.by.map((id) => SOURCES[id].name), ...tables[table.id],
  }));
}

/** The sources a page used, in the order of SOURCES: those of its facts, its tables and the sentences under its insights. */
function sourcesUsed(facts, tables, insights) {
  const used = new Set();
  facts.forEach((fact) => fact.by && used.add(fact.by));
  tables.forEach((table) => table.byKeys.forEach((id) => used.add(id)));
  insights.forEach((item) => item.contexts.forEach((c) => used.add(c.by)));
  return Object.keys(SOURCES).filter((id) => used.has(id)).map((id) => ({ key: id, ...SOURCES[id] }));
}

/** Water so far today: nothing when what is held is from another day. */
function glassesToday(hydration, today) {
  const stale = typeof hydration?.date === 'string' && hydration.date !== today;
  return { glasses: stale ? 0 : Math.max(0, Number(hydration?.glasses) || 0), target: Number(hydration?.target) || 8 };
}

/** True when a reading is from today (an Apple Health one with no time on it is not taken to be). */
const isFromToday = (recovery, field, today) => readingDay(recovery, field, today) === today;

// ---- the four pages ----------------------------------------------------------------------------------------------------------

function heartPage({ recovery, history, today, age, hydration }) {
  const bpm = reading(recovery?.restingHeartRate);
  const day = (bpm !== null && readingDay(recovery, 'restingHeartRate', today)) || today;
  const band = bandFor(HEART_BY_AGE, age);
  const shown = bpm === null ? null : Math.round(bpm);
  const usual = usualFor(history, 'restingHeartRate', day);
  const compared = bpm !== null && isFromToday(recovery, 'restingHeartRate', today) ? againstUsual('restingHeartRate', bpm, usual) : null;
  const { glasses, target } = hydration ? glassesToday(hydration, today) : { glasses: NaN, target: NaN };
  const lastNight = reading(recovery?.sleepHours) ?? reading(readingByDay(history, 'sleepHours')[today]);
  return {
    hero: {
      value: shown === null ? NO_READING : String(shown),
      unit: shown === null ? '' : 'bpm',
      caption: shown === null ? 'No reading yet. Connect a device to see yours.' : captionFor(recovery, 'restingHeartRate', today),
    },
    facts: [
      usualFact('restingHeartRate', bpm, day, history, 'bpm'),
      ...rangeFacts(band, bpm, 'bpm', 'Approximate; individual variation is wide', 'cora'),
    ],
    notes: [],
    trend: { title: 'Resting heart rate trend', values: readingByDay(history, 'restingHeartRate'), unit: 'bpm', decimals: 0, emptyNoun: 'readings' },
    insights: heartInsights({ history, today, compared, sleepHours: lastNight, glasses, target, band, adult: isAdult(age) }),
    tables: band ? {
      'by-age': {
        columns: ['Age', 'Average', 'Typical range'],
        rows: HEART_BY_AGE.map((row) => ({ cells: [row.label, `${row.average} bpm`, `${row.low} to ${row.high} bpm`], current: row === band })),
      },
    } : {},
  };
}

function sleepPage({ recovery, history, today, age }) {
  const byDay = readingByDay(history, 'sleepHours');
  const fromRecovery = reading(recovery?.sleepHours);
  const hours = fromRecovery ?? reading(byDay[today]);
  const adult = isAdult(age);
  const shown = hours === null ? null : tenth(hours);
  const facts = [];
  const notes = [];
  if (shown !== null && adult) {
    facts.push(shown >= SLEEP_ADULT_HOURS
      ? { id: 'against-7', label: 'Against 7 hours', value: '7 hours or more', tone: 'good', hint: 'At least 7 hours a night is the CDC figure for adults', by: 'cdcSleep' }
      : { id: 'against-7', label: 'Against 7 hours', value: `${(SLEEP_ADULT_HOURS - shown).toFixed(1)} h under`, tone: 'worse', hint: 'Under 7 hours counts as not enough for adults (CDC)', by: 'cdcSleep' });
  }
  facts.push(sleepUsualFact(shown, history, today));
  if (adult) {
    const nights = lastDays(today, 7).map((day) => reading(byDay[day])).filter((v) => v !== null);
    if (nights.length) {
      const enough = nights.filter((v) => tenth(v) >= SLEEP_ADULT_HOURS).length;
      facts.push({ id: 'nights', label: 'Last 7 days', value: `${enough} of ${nights.length} ${nights.length === 1 ? 'night' : 'nights'} at 7 h or more`, hint: 'Nights with a reading' });
    }
  } else {
    notes.push('The 7 hour figure is for adults, so it is not compared with your sleep.');
  }
  return {
    hero: {
      value: shown === null ? NO_READING : formatValue(shown, { decimals: 1 }),
      unit: shown === null ? '' : 'h',
      caption: shown === null ? 'No sleep reading yet. Connect a device to see yours.'
        : fromRecovery !== null ? `Last night ${DOT} from ${sourceOf(recovery)}` : `Last night ${DOT} from your daily record`,
    },
    facts,
    notes,
    trend: { title: 'Sleep trend', values: byDay, unit: 'h', decimals: 1, emptyNoun: 'readings' },
    insights: sleepInsights({ history, today, adult }),
    tables: {},
  };
}

/** Last night's sleep against the person's usual (the average of the last 4 weeks): longer is the better way to differ. */
function sleepUsualFact(shown, history, today) {
  const usual = usualFor(history, 'sleepHours', today);
  if (usual === null) return { id: 'usual', label: 'Your usual', value: NO_READING, hint: buildingHint('sleepHours', today, history) };
  const usually = tenth(usual);
  if (shown === null) return { id: 'usual', label: 'Your usual', value: `${usually.toFixed(1)} h`, hint: `The average of the last ${USUAL_WEEKS} weeks` };
  const delta = tenth(shown - usually);
  const hint = `Your usual is the average of the last ${USUAL_WEEKS} weeks`;
  if (delta === 0) return { id: 'usual', label: 'Against your usual', value: 'About your usual', tone: 'same', hint };
  const up = delta > 0;
  return { id: 'usual', label: 'Against your usual', value: `${up ? '↑' : '↓'} ${Math.abs(delta).toFixed(1)} h vs your usual ${usually.toFixed(1)}`, tone: up ? 'good' : 'worse', hint };
}

function hrvPage({ recovery, history, today, age, gender, dailyLoad }) {
  const ms = reading(recovery?.hrv);
  const day = (ms !== null && readingDay(recovery, 'hrv', today)) || today;
  const titled = hrvTitle(recovery) !== 'HRV';
  const kind = titled ? hrvKindOf(recovery) : null;
  const band = kind === 'RMSSD' ? bandFor(HRV_BY_AGE, age) : null;
  const shown = ms === null ? null : Math.round(ms);
  const notes = [];
  if (kind === 'SDNN' && shown !== null) notes.push('Your reading is SDNN, which is how Apple Health records HRV. The age ranges on this page are RMSSD, so they are not compared with it.');
  const hint = gender === 'Female' ? `RMSSD, rough population averages. ${SOURCES.myhrv.name}: ${FACTS.hrvWomen.text}` : 'RMSSD, rough population averages';
  return {
    subtitle: kind ?? '',
    hero: {
      value: shown === null ? NO_READING : String(shown),
      unit: shown === null ? '' : 'ms',
      caption: shown === null ? 'No reading yet. Connect a device to see yours.' : captionFor(recovery, 'hrv', today),
    },
    facts: [
      usualFact('hrv', ms, day, history, 'ms'),
      ...rangeFacts(band, ms, 'ms', hint, 'myhrv'),
    ],
    notes,
    trend: { title: `${hrvTitle(recovery)} trend`, values: readingByDay(history, 'hrv'), unit: 'ms', decimals: 0, emptyNoun: 'readings' },
    insights: hrvInsights({ history, today, value: ms, usual: usualFor(history, 'hrv', day), adult: isAdult(age), dailyLoad }),
    tables: band ? {
      'by-age': {
        columns: ['Age', 'Typical RMSSD'],
        rows: HRV_BY_AGE.map((row) => ({ cells: [row.label, `${row.low} to ${row.high} ms`], current: row === band })),
      },
    } : {},
  };
}

function hydrationPage({ recovery, history, today, hydration, gender, age, dailyLoad }) {
  const { glasses, target } = glassesToday(hydration, today);
  const guidelines = waterGuidelines(gender, age);
  const facts = guidelines.map((g) => ({
    id: `guideline-${g.key.toLowerCase()}`,
    label: `Guideline for ${g.who.toLowerCase()}`,
    value: `${g.drinks} fl oz (${formatValue(flOzToMl(g.drinks))} ml)`,
    hint: `From drinks, National Academies; ${g.withFood} fl oz counting the water in food. Not a hard minimum`,
    by: 'hydrate',
  }));
  const notes = ['The app keeps today\'s total only, so there is no history chart for hydration yet.'];
  if (!guidelines.length) notes.push('The guideline figures are for adults 19 and over, so none is shown against your water.');
  const own = guidelines.length === 1 ? guidelines[0] : null;
  const worse = (field) => {
    const value = reading(recovery?.[field]);
    return value !== null && isFromToday(recovery, field, today) && againstUsual(field, value, usualFor(history, field, today))?.tone === 'worse';
  };
  return {
    hero: {
      value: `${glasses} / ${target}`,
      unit: 'glasses',
      caption: `${formatValue(glasses * GLASS_ML)} ml of ${formatValue(target * GLASS_ML)} ml today`,
    },
    facts,
    notes,
    trend: null,
    insights: hydrationInsights({
      glasses,
      target,
      glassMl: GLASS_ML,
      guideline: own ? { who: own.who, ml: flOzToMl(own.drinks) } : null,
      workedOutToday: dailyLoad[today] > 0,
      heartAbove: worse('restingHeartRate'),
      hrvBelow: worse('hrv'),
    }),
    tables: {},
  };
}

const BUILDERS = { heart: heartPage, sleep: sleepPage, hrv: hrvPage, hydration: hydrationPage };

/**
 * Everything a detail page draws.
 * @param {'heart'|'sleep'|'hrv'|'hydration'} key
 * @param {{ recovery?: object|null, history?: object, today?: string, age?: number|string|null, gender?: string|null,
 *   hydration?: object|null, dailyLoad?: object }} input
 *   recovery healthStore.rookRecovery, history healthStore.readingsHistory, hydration healthStore.hydration, dailyLoad the calories of
 *   the logged workouts, runs and hikes by day (aggregateDailyLoad), age and gender the user's
 * @returns {null | { key, title, subtitle, hero: { value, unit, caption }, facts: { id, label, value, hint?, tone? }[], notes: string[],
 *   trend: { title, values, unit, decimals, emptyNoun } | null, insights: { id, text, tone, contexts: { by, text }[] }[],
 *   insightsNote: string, sections: object[], sources: object[], disclaimer: string }}
 *   null for a name that is not a detail page
 */
export function metricPage(key, input = {}) {
  if (!isMetricKey(key)) return null;
  const today = input.today ?? localDateKey(new Date());
  const dailyLoad = input.dailyLoad && typeof input.dailyLoad === 'object' ? input.dailyLoad : {};
  const built = BUILDERS[key]({ recovery: null, history: {}, hydration: null, age: null, gender: null, ...input, today, dailyLoad });
  const sections = sectionsFor(key, built.tables);
  return {
    key,
    title: INFO[key].title,
    subtitle: built.subtitle ?? '',
    hero: built.hero,
    facts: built.facts.map(({ by, ...fact }) => fact),
    notes: built.notes,
    trend: built.trend,
    insights: built.insights.map((item) => ({ ...item, contexts: item.contexts.map((c) => ({ by: SOURCES[c.by].name, text: c.text })) })),
    insightsNote: NO_INSIGHTS[key],
    sections,
    sources: sourcesUsed(built.facts, INFO[key].tables.filter((table) => built.tables[table.id]).map((table) => ({ byKeys: table.by })), built.insights),
    disclaimer: NOT_MEDICAL_ADVICE,
  };
}
