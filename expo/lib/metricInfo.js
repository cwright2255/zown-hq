// lib/metricInfo.js
//
// What the detail pages (app/health/[metric].jsx) say about a reading besides the person's own numbers: the typical ranges, what moves
// the reading, and when to ask a doctor. Heart, Sleep, Resting HRV and Hydration each open from a "View more" button in their Home tile.
//
// Everything here comes from the pages named in SOURCES, in their numbers, and each block says which page it came from (`by`). Nothing is
// added to what a page says. Two of the pages did not give what a screen like this would like:
//   - the Hydrate page's own figures for pregnancy and breastfeeding do not match its own table, so only the words are used for those;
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
  clevelandClinic: { name: 'Cleveland Clinic', title: 'Basic metabolic panel (BMP)', url: 'https://my.clevelandclinic.org/health/diagnostics/22020-basic-metabolic-panel-bmp' },
};

/** Said at the foot of every detail page. */
export const NOT_MEDICAL_ADVICE = 'General information from the pages below, not medical advice. Ask a doctor about anything that worries you.';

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

// A page is a list of blocks. `kind`: 'list' (items of { text, by? }), 'text' (one paragraph), or 'table' (built from the person's own
// age by lib/metricDetail.js). `by` names the SOURCES a block came from.
export const INFO = {
  heart: {
    title: 'Resting heart rate',
    sources: ['cora'],
    sections: [
      { id: 'by-age', title: 'Typical resting heart rate by age', kind: 'table', by: ['cora'],
        intro: 'Most adults at rest are between 60 and 100 beats per minute. By age, these are approximate (the American Heart Association averages as Cora Health lists them), and individual variation is wide.' },
      { id: 'raises', title: 'What raises it', kind: 'list', by: ['cora'], items: [
        { text: 'Low fitness: the strongest long-term driver.' },
        { text: 'Poor sleep: one poor night can raise it 3 to 8 beats per minute.' },
        { text: 'Chronic stress: can keep it elevated for weeks.' },
        { text: 'Caffeine: 3 or more cups of coffee a day can keep it 3 to 7 beats per minute higher.' },
        { text: 'Alcohol: 4 to 5 nights a week can keep it 5 to 8 beats per minute above your rested baseline.' },
        { text: 'Dehydration: 1 to 2% can raise it 5 to 10 beats per minute.' },
        { text: 'Excess weight tends to raise it.' },
        { text: 'Some medications: stimulants (ADHD medications, decongestants), thyroid hormone and certain asthma medications. Review with a prescriber if it applies to you.' },
        { text: 'Acute factors like these can shift a reading by 5 to 15 beats per minute from one day to the next.' },
      ] },
      { id: 'lowers', title: 'What lowers it', kind: 'list', by: ['cora'], items: [
        { text: 'Aerobic exercise, particularly Zone 2 cardio, over months.' },
        { text: 'Enough sleep: 7 to 9 hours a night.' },
        { text: 'Beta-blockers, a prescription medication, also lower it.' },
      ] },
      { id: 'ways', title: 'Ways to bring it down', kind: 'list', by: ['cora'], items: [
        { text: '20 to 30 minute brisk walks, 5 days a week: measurable improvement within 8 weeks.' },
        { text: 'Protect sleep quality and length.' },
        { text: 'Look at chronic stress.' },
        { text: 'Cut back on alcohol, or stop.' },
        { text: 'Get a physical if you have not had one recently: a raised resting rate can sometimes reflect thyroid problems, anemia or other treatable conditions.' },
        { text: 'Exercise, sleep, and less alcohol and stimulants together may bring an 8 to 12 beats per minute drop within 6 to 8 weeks.' },
      ] },
      { id: 'doctor', title: 'When to see a doctor', kind: 'list', by: ['cora'], items: [
        { text: 'Your resting rate stays above 80 beats per minute and you have fatigue, shortness of breath at rest, palpitations or other symptoms.' },
        { text: 'Changes to your lifestyle over 8 to 12 weeks bring no drop.' },
      ] },
    ],
  },

  sleep: {
    title: 'Sleep',
    sources: ['cdcSleep', 'sleepFoundation', 'cora', 'myhrv'],
    sections: [
      { id: 'need', title: 'How much you need', kind: 'list', items: [
        { text: 'Adults need at least 7 hours of sleep a night. Under 7 hours counts as not enough.', by: 'cdcSleep' },
        { text: 'More than one-third of adults sleep less than 7 hours a night.', by: 'sleepFoundation' },
      ] },
      { id: 'night', title: 'Inside a night', kind: 'list', by: ['sleepFoundation'], items: [
        { text: 'A night is four to six sleep cycles of about 90 minutes each.' },
        { text: 'REM sleep is 20% to 25% of total sleep in healthy adults.' },
        { text: 'Deep sleep (stage 3) is described as the most critical stage for regenerating the body and brain, and it decreases with age.' },
        { text: 'Adults spend about two hours a night dreaming, mostly in REM sleep.' },
        { text: 'This page shows hours slept. It does not split the night into stages.' },
      ] },
      { id: 'affects', title: 'What affects sleep', kind: 'list', by: ['sleepFoundation'], items: [
        { text: 'Screens that give off blue light before bed are linked to taking longer to fall asleep.' },
        { text: 'About 65 degrees F is the best room temperature for sleep.' },
        { text: 'Eating within two hours of bedtime is linked to later bedtimes, trouble falling and staying asleep, and obesity.' },
        { text: 'More than two alcoholic drinks a day (men) or more than one (women) can lower sleep quality by 39%.' },
      ] },
      { id: 'others', title: 'Sleep and your other readings', kind: 'list', items: [
        { text: 'One poor night can raise your resting heart rate 3 to 8 beats per minute.', by: 'cora' },
        { text: 'Poor or insufficient sleep lowers HRV; 7 to 9 hours with good sleep efficiency supports a higher one.', by: 'myhrv' },
      ] },
    ],
  },

  hrv: {
    title: 'Resting HRV',
    sources: ['myhrv'],
    sections: [
      { id: 'by-age', title: 'Typical HRV by age (RMSSD)', kind: 'table', by: ['myhrv'],
        intro: 'Rough population averages, in milliseconds. Women often have different patterns than men.' },
      { id: 'measure', title: 'Which HRV is yours', kind: 'text', by: ['myhrv'],
        text: 'Apple Health records HRV as SDNN, a different calculation from RMSSD. If your reading is labeled SDNN, do not compare it directly with the RMSSD ranges above. The watch typically measures during specific breathing sessions or overnight.' },
      { id: 'baseline', title: 'Compare with your own baseline', kind: 'list', by: ['myhrv'], items: [
        { text: 'Track your own trends, not population averages.' },
        { text: 'A personal baseline takes 2 to 3 weeks of consistent tracking.' },
        { text: 'Daily swings of 10% to 20% from your baseline are normal.' },
        { text: 'Three or more low days in a row, below your baseline, may point to built-up stress or overtraining.' },
        { text: 'Measure the same way at the same time, ideally right after waking, and stay with one device: readings from different devices are not comparable.' },
      ] },
      { id: 'lowers', title: 'What lowers it', kind: 'list', by: ['myhrv'], items: [
        { text: 'Poor or insufficient sleep.' },
        { text: 'Alcohol.' },
        { text: 'A high training load, or hard exercise the day before.' },
        { text: 'Acute stress.' },
        { text: 'Illness or infection.' },
        { text: 'Surgery and the early recovery after it.' },
        { text: 'Dehydration.' },
        { text: 'Late or heavy meals before bed.' },
        { text: 'Travel and jet lag.' },
      ] },
      { id: 'supports', title: 'What supports a higher one', kind: 'list', by: ['myhrv'], items: [
        { text: 'Quality sleep: 7 to 9 hours with good sleep efficiency.' },
        { text: 'Regular aerobic exercise, with enough recovery.' },
        { text: 'Stress management, such as meditation.' },
        { text: 'Breathing exercises and HRV biofeedback.' },
        { text: 'Good nutrition.' },
        { text: 'Cold exposure, once you are used to it.' },
        { text: 'Social connection and positive emotions.' },
        { text: 'Trained athletes typically have a higher HRV.' },
      ] },
    ],
  },

  hydration: {
    title: 'Hydration',
    sources: ['hydrate', 'cdcWater', 'cora', 'myhrv', 'clevelandClinic'],
    sections: [
      { id: 'guideline', title: 'How much water', kind: 'table', by: ['hydrate'],
        intro: 'The National Academies guideline, per day. These are typical intakes of healthy people, not hard minimums.' },
      { id: 'changes', title: 'What changes the amount', kind: 'list', by: ['hydrate'], items: [
        { text: 'Body weight: the official guideline does not change with weight.' },
        { text: 'Exercise and heat: hot days and big workouts add more on the day.' },
        { text: 'Very active people in hot weather often need about 6 liters (about 200 fl oz) or more of total water a day. Drink to thirst, and add water when you sweat.' },
        { text: 'Pregnancy and breastfeeding raise the guideline.' },
        { text: 'If you have a kidney or heart condition, or take medicine that affects fluids, ask a doctor.' },
      ] },
      { id: 'why', title: 'Why it matters', kind: 'list', by: ['cdcWater'], items: [
        { text: 'Getting enough water every day is important for health.' },
        { text: 'Drinking water helps prevent dehydration, which may lead to confused thinking, mood changes, overheating, constipation and kidney stones.' },
      ] },
      { id: 'others', title: 'Water and your other readings', kind: 'list', items: [
        { text: 'Dehydration of 1 to 2% can raise your resting heart rate 5 to 10 beats per minute.', by: 'cora' },
        { text: 'Dehydration is one of the things that lower HRV.', by: 'myhrv' },
      ] },
      { id: 'blood', title: 'What a blood test shows', kind: 'table', by: ['clevelandClinic'],
        intro: 'A basic metabolic panel is a blood test a doctor orders. It can check your fluid and electrolyte balance and help diagnose dehydration, among other conditions. Sodium and chloride help your cells keep the right balance of fluid; BUN and creatinine are waste products your kidneys remove. The app does not measure any of these.',
        columns: ['Test', 'General range'],
        rows: [
          { cells: ['Sodium', '136 to 144 mmol/L'] },
          { cells: ['Chloride', '98 to 107 mmol/L'] },
          { cells: ['BUN', '7 to 21 mg/dL'] },
          { cells: ['Creatinine', '0.58 to 0.96 mg/dL'] },
        ],
        note: 'Labs may use different ranges.' },
    ],
  },
};
