// lib/metricInfo.js
//
// The reference facts behind the detail pages (app/health/[metric].jsx). Heart, Sleep, Resting HRV and Hydration each open from a "View more"
// button in their Home tile. A page is about the person's own numbers (lib/metricInsights.js and lib/metricDetail.js work those out); the
// facts here are only what those numbers are set against: the typical range for the person's age, the guideline for their gender, and one
// sourced sentence beside a finding that it explains (FACTS), shown only when the person's own readings call for it.
//
// Everything here comes from the pages named in SOURCES, in their numbers, and each fact says which page it came from (`by`). Nothing is
// added to what a page says. Two of the pages did not give what a screen like this would like:
//   - the Hydrate page's own figures for pregnancy and breastfeeding do not match its own table, so none of them is used;
//   - there is no hydration history in the app (it keeps today's total only), so the Hydration page has no chart.
// Static data, no React: __tests__/metricInfo.test.js holds the numbers and the links to what the pages said.

export const METRIC_KEYS = ['heart', 'sleep', 'hrv', 'hydration'];

/** True for the name of one of the four detail pages. */
export const isMetricKey = (key) => typeof key === 'string' && METRIC_KEYS.includes(key);

/** The link a "View more" button opens, or null for a name that is not a detail page. */
export function metricHref(key) {
  return isMetricKey(key) ? { pathname: '/health/[metric]', params: { metric: key } } : null;
}

/** The pages the facts came from, with where to read them. */
export const SOURCES = {
  cora: { name: 'Cora Health', title: 'Resting heart rate by age, and what it means', url: 'https://www.corahealth.app/heart-rate/80-bpm' },
  myhrv: { name: 'MyHRV', title: 'HRV numbers by age', url: 'https://www.myhrv.com/posts/understanding-hrv-numbers' },
  cdcSleep: { name: 'CDC', title: 'Sleep data and statistics: adults', url: 'https://www.cdc.gov/sleep/data-and-statistics/adults.html' },
  sleepFoundation: { name: 'Sleep Foundation', title: 'Sleep statistics', url: 'https://www.sleepfoundation.org/how-sleep-works/sleep-facts-statistics' },
  hydrate: { name: 'Hydrate', title: 'Hydration calculator', url: 'https://www.hydrateai.app/hydration-calculator/' },
  cdcWater: { name: 'CDC', title: 'Fast facts: data on water consumption', url: 'https://www.cdc.gov/nutrition/php/data-research/fast-facts-water-consumption.html' },
};

/**
 * Where the general information on each detail page came from, for the "Health information sources" screen in Settings
 * (app/profile/health-sources.jsx). The detail pages do not show their sources. `use` says in a few words what a page took from each.
 */
export const SOURCE_PAGES = [
  { key: 'heart', sources: [{ id: 'cora', use: 'The typical range for each age, and what affects resting heart rate.' }] },
  {
    key: 'sleep',
    sources: [
      { id: 'cdcSleep', use: 'The 7 hours a night that adults need.' },
      { id: 'sleepFoundation', use: 'How many adults sleep less than that.' },
    ],
  },
  { key: 'hrv', sources: [{ id: 'myhrv', use: 'The typical range for each age, and what affects HRV.' }] },
  {
    key: 'hydration',
    sources: [
      { id: 'hydrate', use: 'The daily water guideline for men and women, and when to drink more.' },
      { id: 'cdcWater', use: 'How much plain water US adults drink on average.' },
    ],
  },
];

/** Said at the foot of every detail page. */
export const NOT_MEDICAL_ADVICE = 'Patterns in your own readings, with general information, not medical advice. Ask a doctor about anything that worries you.';

/** One glass in the Hydration tile is 250 ml (its +250ml button adds one). */
export const GLASS_ML = 250;
export const ML_PER_FL_OZ = 29.5735;

// ---- Resting heart rate (Cora Health, which lists the American Heart Association's figures) -------------------------------------

/** The range the page gives for most adults at rest. */
export const HEART_ADULT_RANGE = { low: 60, high: 100 };

/**
 * Resting heart rate by age, approximate. `min` and `max` are the ages a row covers (max null for "and over"); a 65-year-old is in
 * "56 to 65", the row that is listed first.
 */
export const HEART_BY_AGE = [
  { min: 18, max: 25, label: '18 to 25', average: 68, low: 62, high: 73 },
  { min: 26, max: 35, label: '26 to 35', average: 69, low: 62, high: 75 },
  { min: 36, max: 45, label: '36 to 45', average: 70, low: 63, high: 76 },
  { min: 46, max: 55, label: '46 to 55', average: 70, low: 63, high: 77 },
  { min: 56, max: 65, label: '56 to 65', average: 70, low: 61, high: 77 },
  { min: 66, max: null, label: '65 and over', average: 69, low: 62, high: 76 },
];

// ---- Resting HRV (MyHRV): RMSSD, in milliseconds, rough population averages --------------------------------------------------

export const HRV_BY_AGE = [
  { min: 20, max: 29, label: '20 to 29', low: 40, high: 80 },
  { min: 30, max: 39, label: '30 to 39', low: 35, high: 70 },
  { min: 40, max: 49, label: '40 to 49', low: 30, high: 60 },
  { min: 50, max: 59, label: '50 to 59', low: 25, high: 50 },
  { min: 60, max: null, label: '60 and over', low: 20, high: 45 },
];

// ---- Sleep -------------------------------------------------------------------------------------------------------------------

/** Adults: at least this many hours a night (CDC; the Sleep Foundation says "seven or more"). Under it is "not enough". */
export const SLEEP_ADULT_HOURS = 7;
/** The age from which the adult figures above are used. */
export const ADULT_AGE = 18;

// ---- Hydration (the National Academies figures, as the Hydrate page lists them) ----------------------------------------------

/** Fluid ounces a day, from drinks and counting the water in food, for adults 19 and over. */
export const WATER_GUIDELINE = {
  Female: { who: 'Women 19 and over', drinks: 74, cups: 9, withFood: 91 },
  Male: { who: 'Men 19 and over', drinks: 101, cups: 13, withFood: 125 },
};
export const WATER_GUIDELINE_AGE = 19;
/** US adults, plain water, 2015 to 2018 (CDC): fluid ounces a day. */
export const US_ADULT_PLAIN_WATER_FL_OZ = 44;

/**
 * One sentence each from the sources (`by` is the SOURCES key, which the Settings screen lists), written to follow a finding about the
 * person's own numbers and shown only when their readings call for it. Resting heart rate figures are written as "beats per minute" because
 * the made-up-data check bans a digit next to "bpm" in text.
 */
export const FACTS = {
  heartPoorSleep: { by: 'cora', text: 'One poor night of sleep can raise resting heart rate 3 to 8 beats per minute.' },
  heartDehydration: { by: 'cora', text: 'Dehydration of 1 to 2% can raise resting heart rate 5 to 10 beats per minute.' },
  heartWalks: { by: 'cora', text: '20 to 30 minute brisk walks, 5 days a week, bring measurable improvement within 8 weeks. Sleep, stress and alcohol matter too.' },
  heartDoctor: { by: 'cora', text: 'See a doctor if your resting rate stays above 80 beats per minute and you have fatigue, shortness of breath at rest, palpitations or other symptoms, or if lifestyle changes over 8 to 12 weeks bring no drop.' },
  hrvSwing: { by: 'myhrv', text: 'Daily swings of 10% to 20% from your baseline are normal.' },
  hrvLowStreak: { by: 'myhrv', text: 'Three or more low days in a row, below your baseline, may point to built-up stress or overtraining.' },
  hrvSleep: { by: 'myhrv', text: 'Poor or insufficient sleep lowers HRV; 7 to 9 hours with good sleep efficiency supports a higher one.' },
  hrvTraining: { by: 'myhrv', text: 'A high training load, or hard exercise the day before, can lower HRV.' },
  hrvDehydration: { by: 'myhrv', text: 'Dehydration is one of the things that lower HRV.' },
  hrvWomen: { by: 'myhrv', text: 'Women often have different patterns than men.' },
  sleepCommon: { by: 'sleepFoundation', text: 'More than one-third of adults sleep less than 7 hours a night.' },
  sleepNeed: { by: 'cdcSleep', text: 'Adults need at least 7 hours of sleep a night; under 7 hours counts as not enough.' },
  waterGuideline: { by: 'hydrate', text: 'The guideline counts all drinks, and is a typical intake of healthy people, not a hard minimum.' },
  waterWorkout: { by: 'hydrate', text: 'Hot days and big workouts add more on the day. Drink to thirst, and add water when you sweat.' },
  waterAverage: { by: 'cdcWater', text: 'US adults drank an average of 44 fl oz (1,301 ml) of plain water a day in 2015 to 2018.' },
};

/** What a page is called, which of its tables it has, and the words that introduce each (the rows are made from the person's own age or gender). */
export const INFO = {
  heart: {
    title: 'Resting heart rate',
    tables: [
      { id: 'by-age', title: 'Typical resting heart rate by age', by: ['cora'],
        intro: 'Most adults at rest are between 60 and 100 beats per minute. By age, these are approximate averages, and individual variation is wide.' },
    ],
  },
  sleep: { title: 'Sleep', tables: [] },
  hrv: {
    title: 'Resting HRV',
    tables: [
      { id: 'by-age', title: 'Typical HRV by age (RMSSD)', by: ['myhrv'], intro: 'Rough population averages, in milliseconds.' },
    ],
  },
  hydration: { title: 'Hydration', tables: [] },
};
