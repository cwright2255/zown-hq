// lib/metricDetail.js
//
// What a detail page (app/health/[metric].jsx) shows for Heart, Sleep, Resting HRV and Hydration: the person's own latest reading, how it
// compares with their own usual and with the typical range for their age, a chart of the last 7 or 28 days, and the reference blocks in
// lib/metricInfo.js. Pure functions of what the Home tile already holds (healthStore.rookRecovery, readingsHistory and hydration, and
// the person's age and gender), so every line is checked in a test and nothing is made up: with no reading there is a dash, with too
// little to compare there is no comparison, and a range is only shown against a measure it is a range of (RMSSD, not Apple's SDNN).
import { readingByDay, formatValue, lastDays } from './dailyReadings';
import { againstUsual, dayWords, readingDay, usualFor } from './healthInsights';
import { hrvKindOf, hrvTitle, sourceOf } from './healthDisplay';
import { BASELINE_DAYS, MIN_BASELINE_READINGS } from './readiness';
import { localDateKey } from './localDate';
import {
  ADULT_AGE, GLASS_ML, HEART_BY_AGE, HRV_BY_AGE, INFO, ML_PER_FL_OZ, NOT_MEDICAL_ADVICE, SLEEP_ADULT_HOURS, SOURCES,
  US_ADULT_PLAIN_WATER_FL_OZ, WATER_GUIDELINE, WATER_GUIDELINE_AGE, isMetricKey,
} from './metricInfo';

/** Shown where there is no reading. */
export const NO_READING = '—';

const DOT = '·';
const USUAL_WEEKS = Math.round(BASELINE_DAYS / 7);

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
const nameOf = (key) => SOURCES[key].name;

// ---- pieces ------------------------------------------------------------------------------------------------------------------

function captionFor(recovery, field, today) {
  const source = sourceOf(recovery);
  const day = readingDay(recovery, field, today);
  const words = day ? dayWords(day, today) : null;
  return words ? `From ${source} ${DOT} ${words}` : `Latest reading from ${source}`;
}

/** The one row about the person's own usual: the reading against it, the usual alone, or why there is none yet. */
function usualFact(field, value, day, history, unit) {
  const usual = usualFor(history, field, day);
  const compared = value === null ? null : againstUsual(field, value, usual);
  if (compared) return { id: 'usual', label: 'Against your usual', value: compared.text, tone: compared.tone, hint: `Your usual is the average of the last ${USUAL_WEEKS} weeks` };
  if (usual !== null) return { id: 'usual', label: 'Your usual', value: `${Math.round(usual)} ${unit}`, hint: `The average of the last ${USUAL_WEEKS} weeks` };
  return { id: 'usual', label: 'Your usual', value: NO_READING, hint: `Shows once there are ${MIN_BASELINE_READINGS} readings from the last ${USUAL_WEEKS} weeks` };
}

/** Rows for the range facts: the typical range for the person's age, and where their reading sits in it. */
function rangeFacts(band, value, unit, prefix) {
  if (!band) return [];
  const facts = [{ id: 'range', label: `Typical, ages ${band.label}`, value: `${band.low} to ${band.high} ${unit}`, hint: prefix }];
  if (value !== null) facts.push({ id: 'range-place', label: 'Your reading', value: PLACE_WORDS[placement(value, band.low, band.high)] });
  return facts;
}

function sectionsFor(key, tables) {
  return INFO[key].sections.map((section) => {
    const out = { id: section.id, title: section.title, kind: section.kind };
    if (section.intro) out.intro = section.intro;
    if (section.by) out.by = section.by.map(nameOf);
    if (section.kind === 'list') out.items = section.items.map((item) => (item.by ? { text: item.text, by: nameOf(item.by) } : { text: item.text }));
    if (section.kind === 'text') out.text = section.text;
    if (section.kind === 'table') {
      const table = section.rows
        ? { columns: section.columns, rows: section.rows.map((row) => ({ cells: row.cells, current: false })), ...(section.note ? { note: section.note } : {}) }
        : tables[section.id];
      Object.assign(out, table);
    }
    return out;
  });
}

const sourcesFor = (key) => INFO[key].sources.map((id) => ({ key: id, ...SOURCES[id] }));

// ---- the four pages ----------------------------------------------------------------------------------------------------------

function heartPage({ recovery, history, today, age }) {
  const bpm = reading(recovery?.restingHeartRate);
  const day = (bpm !== null && readingDay(recovery, 'restingHeartRate', today)) || today;
  const band = bandFor(HEART_BY_AGE, age);
  const shown = bpm === null ? null : Math.round(bpm);
  return {
    hero: {
      value: shown === null ? NO_READING : String(shown),
      unit: shown === null ? '' : 'bpm',
      caption: shown === null ? 'No reading yet. Connect a device to see yours.' : captionFor(recovery, 'restingHeartRate', today),
    },
    facts: [
      usualFact('restingHeartRate', bpm, day, history, 'bpm'),
      ...rangeFacts(band, bpm, 'bpm', 'Approximate; individual variation is wide'),
    ],
    notes: [],
    trend: { title: 'Resting heart rate trend', values: readingByDay(history, 'restingHeartRate'), unit: 'bpm', decimals: 0, emptyNoun: 'readings' },
    tables: {
      'by-age': {
        columns: ['Age', 'Average', 'Typical range'],
        rows: HEART_BY_AGE.map((row) => ({ cells: [row.label, `${row.average} bpm`, `${row.low} to ${row.high} bpm`], current: row === band })),
      },
    },
  };
}

function sleepPage({ recovery, history, today, age }) {
  const byDay = readingByDay(history, 'sleepHours');
  const fromRecovery = reading(recovery?.sleepHours);
  const hours = fromRecovery ?? reading(byDay[today]);
  const known = ageOf(age);
  const adult = known === null || known >= ADULT_AGE;
  const shown = hours === null ? null : Math.round(hours * 10) / 10;
  const facts = [];
  const notes = [];
  if (shown !== null && adult) {
    facts.push(shown >= SLEEP_ADULT_HOURS
      ? { id: 'against-7', label: 'Against 7 hours', value: '7 hours or more', tone: 'good', hint: 'At least 7 hours a night is the CDC figure for adults' }
      : { id: 'against-7', label: 'Against 7 hours', value: `${(SLEEP_ADULT_HOURS - shown).toFixed(1)} h under`, tone: 'worse', hint: 'Under 7 hours counts as not enough for adults (CDC)' });
  }
  if (adult) {
    const nights = lastDays(today, 7).map((day) => reading(byDay[day])).filter((v) => v !== null);
    if (nights.length) {
      const enough = nights.filter((v) => Math.round(v * 10) / 10 >= SLEEP_ADULT_HOURS).length;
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
    tables: {},
  };
}

function hrvPage({ recovery, history, today, age }) {
  const ms = reading(recovery?.hrv);
  const day = (ms !== null && readingDay(recovery, 'hrv', today)) || today;
  const titled = hrvTitle(recovery) !== 'HRV';
  const kind = titled ? hrvKindOf(recovery) : null;
  const band = kind === 'RMSSD' ? bandFor(HRV_BY_AGE, age) : null;
  const shown = ms === null ? null : Math.round(ms);
  const notes = [];
  if (kind === 'SDNN' && shown !== null) notes.push('Your reading is SDNN, which is how Apple Health records HRV. The age ranges on this page are RMSSD, so they are not compared with it.');
  return {
    subtitle: kind ?? '',
    hero: {
      value: shown === null ? NO_READING : String(shown),
      unit: shown === null ? '' : 'ms',
      caption: shown === null ? 'No reading yet. Connect a device to see yours.' : captionFor(recovery, 'hrv', today),
    },
    facts: [
      usualFact('hrv', ms, day, history, 'ms'),
      ...rangeFacts(band, ms, 'ms', 'RMSSD, rough population averages'),
    ],
    notes,
    trend: { title: `${hrvTitle(recovery)} trend`, values: readingByDay(history, 'hrv'), unit: 'ms', decimals: 0, emptyNoun: 'readings' },
    tables: {
      'by-age': {
        columns: ['Age', 'Typical RMSSD'],
        rows: HRV_BY_AGE.map((row) => ({ cells: [row.label, `${row.low} to ${row.high} ms`], current: row === band })),
      },
    },
  };
}

function hydrationPage({ hydration, gender, age }) {
  const glasses = Number(hydration?.glasses) || 0;
  const target = Number(hydration?.target) || 8;
  const guidelines = waterGuidelines(gender, age);
  const average = US_ADULT_PLAIN_WATER_FL_OZ;
  const facts = guidelines.map((g) => ({
    id: `guideline-${g.key.toLowerCase()}`,
    label: `Guideline for ${g.who.toLowerCase()}`,
    value: `${g.drinks} fl oz (${formatValue(flOzToMl(g.drinks))} ml)`,
    hint: 'From drinks, National Academies. Not a hard minimum',
  }));
  facts.push({
    id: 'us-average',
    label: 'US adult average, plain water',
    value: `${average} fl oz (${formatValue(flOzToMl(average))} ml)`,
    hint: 'CDC, 2015 to 2018',
  });
  const notes = ['The app keeps today\'s total only, so there is no history chart for hydration yet.'];
  if (!guidelines.length) notes.push('The guideline figures on this page are for adults 19 and over.');
  return {
    hero: {
      value: `${glasses} / ${target}`,
      unit: 'glasses',
      caption: `${formatValue(glasses * GLASS_ML)} ml of ${formatValue(target * GLASS_ML)} ml today`,
    },
    facts,
    notes,
    trend: null,
    tables: {
      guideline: {
        columns: ['', 'From drinks', 'With food'],
        rows: Object.keys(WATER_GUIDELINE).map((key) => {
          const g = WATER_GUIDELINE[key];
          return { cells: [g.who, `${g.drinks} fl oz (${g.cups} cups)`, `${g.withFood} fl oz`], current: guidelines.length === 1 && guidelines[0].key === key };
        }),
      },
    },
  };
}

const BUILDERS = { heart: heartPage, sleep: sleepPage, hrv: hrvPage, hydration: hydrationPage };

/**
 * Everything a detail page draws.
 * @param {'heart'|'sleep'|'hrv'|'hydration'} key
 * @param {{ recovery?: object|null, history?: object, today?: string, age?: number|string|null, gender?: string|null, hydration?: object|null }} input
 *   recovery healthStore.rookRecovery, history healthStore.readingsHistory, hydration healthStore.hydration, age and gender the user's
 * @returns {null | { key, title, subtitle, hero: { value, unit, caption }, facts: { id, label, value, hint?, tone? }[], notes: string[],
 *   trend: { title, values, unit, decimals, emptyNoun } | null, sections: object[], sources: object[], disclaimer: string }}
 *   null for a name that is not a detail page
 */
export function metricPage(key, input = {}) {
  if (!isMetricKey(key)) return null;
  const today = input.today ?? localDateKey(new Date());
  const built = BUILDERS[key]({ recovery: null, history: {}, hydration: null, age: null, gender: null, ...input, today });
  return {
    key,
    title: INFO[key].title,
    subtitle: built.subtitle ?? '',
    hero: built.hero,
    facts: built.facts,
    notes: built.notes,
    trend: built.trend,
    sections: sectionsFor(key, built.tables),
    sources: sourcesFor(key),
    disclaimer: NOT_MEDICAL_ADVICE,
  };
}
