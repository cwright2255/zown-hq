// The reference facts on the detail pages (lib/metricInfo.js). They are written from the pages named in SOURCES, so the numbers are pinned
// here: a number that changes has to change on purpose, with the page it came from.
import {
  ADULT_AGE, FACTS, GLASS_ML, HEART_ADULT_RANGE, HEART_BY_AGE, HRV_BY_AGE, INFO, METRIC_KEYS, ML_PER_FL_OZ, NOT_MEDICAL_ADVICE,
  SLEEP_ADULT_HOURS, SOURCES, SOURCE_PAGES, US_ADULT_PLAIN_WATER_FL_OZ, WATER_GUIDELINE, WATER_GUIDELINE_AGE, isMetricKey, metricHref,
} from '../lib/metricInfo';

describe('the detail pages and their links', () => {
  it('are Heart, Sleep, Resting HRV and Hydration', () => {
    expect(METRIC_KEYS).toEqual(['heart', 'sleep', 'hrv', 'hydration']);
  });

  it('knows a page by its exact name only', () => {
    for (const key of METRIC_KEYS) expect(isMetricKey(key)).toBe(true);
    for (const bad of ['Heart', 'steps', '', null, undefined, 7, ['heart'], 'constructor', '__proto__']) expect(isMetricKey(bad)).toBe(false);
  });

  it('opens each page at /health/[metric] with its name', () => {
    for (const key of METRIC_KEYS) expect(metricHref(key)).toEqual({ pathname: '/health/[metric]', params: { metric: key } });
  });

  it('has no link for a name that is not a page', () => {
    expect(metricHref('steps')).toBeNull();
    expect(metricHref(undefined)).toBeNull();
  });
});

describe('SOURCES', () => {
  it('are the pages the facts were read from', () => {
    expect(Object.fromEntries(Object.entries(SOURCES).map(([key, s]) => [key, s.url]))).toEqual({
      cora: 'https://www.corahealth.app/heart-rate/80-bpm',
      myhrv: 'https://www.myhrv.com/posts/understanding-hrv-numbers',
      cdcSleep: 'https://www.cdc.gov/sleep/data-and-statistics/adults.html',
      sleepFoundation: 'https://www.sleepfoundation.org/how-sleep-works/sleep-facts-statistics',
      hydrate: 'https://www.hydrateai.app/hydration-calculator/',
      cdcWater: 'https://www.cdc.gov/nutrition/php/data-research/fast-facts-water-consumption.html',
    });
  });

  it('each have a name and a title to show', () => {
    for (const s of Object.values(SOURCES)) {
      expect(s.name).toBeTruthy();
      expect(s.title).toBeTruthy();
    }
  });
});

describe('SOURCE_PAGES', () => {
  // The detail pages do not show their sources; this is the list the Settings screen shows, so it has to hold every source a page used.
  const PAGE_OF_FACT = { heart: 'heart', hrv: 'hrv', sleep: 'sleep', water: 'hydration' };
  const idsOf = (key) => SOURCE_PAGES.find((p) => p.key === key).sources.map((e) => e.id);

  it('has one entry for each detail page, in the order of the pages', () => {
    expect(SOURCE_PAGES.map((p) => p.key)).toEqual(METRIC_KEYS);
  });

  it('lists these sources on these pages', () => {
    expect(Object.fromEntries(SOURCE_PAGES.map((p) => [p.key, p.sources.map((e) => e.id)]))).toEqual({
      heart: ['cora'],
      sleep: ['cdcSleep', 'sleepFoundation'],
      hrv: ['myhrv'],
      hydration: ['hydrate', 'cdcWater'],
    });
  });

  it('names only sources that exist, lists each one once, and leaves none out', () => {
    const ids = SOURCE_PAGES.flatMap((p) => p.sources.map((e) => e.id));
    for (const id of ids) expect(SOURCES[id]).toBeDefined();
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(Object.keys(SOURCES).sort());
  });

  it('says in a sentence what the page took from each', () => {
    for (const page of SOURCE_PAGES) {
      for (const entry of page.sources) {
        expect(entry.use.length).toBeGreaterThan(20);
        expect(entry.use).toMatch(/^[A-Z]/);
        expect(entry.use).toMatch(/\.$/);
      }
    }
  });

  it('has the source of every sentence and table on a page in that page\'s list', () => {
    for (const [name, fact] of Object.entries(FACTS)) {
      const page = PAGE_OF_FACT[name.match(/^[a-z]+/)[0]];
      expect(page).toBeDefined();
      expect(idsOf(page)).toContain(fact.by);
    }
    for (const key of METRIC_KEYS) for (const table of INFO[key].tables) for (const id of table.by) expect(idsOf(key)).toContain(id);
  });
});

describe('the figures', () => {
  it('for resting heart rate by age are the ones Cora Health lists', () => {
    expect(HEART_ADULT_RANGE).toEqual({ low: 60, high: 100 });
    expect(HEART_BY_AGE.map((r) => [r.label, r.average, r.low, r.high])).toEqual([
      ['18 to 25', 68, 62, 73],
      ['26 to 35', 69, 62, 75],
      ['36 to 45', 70, 63, 76],
      ['46 to 55', 70, 63, 77],
      ['56 to 65', 70, 61, 77],
      ['65 and over', 69, 62, 76],
    ]);
  });

  it('for HRV by age are the RMSSD ranges MyHRV lists', () => {
    expect(HRV_BY_AGE.map((r) => [r.label, r.low, r.high])).toEqual([
      ['20 to 29', 40, 80],
      ['30 to 39', 35, 70],
      ['40 to 49', 30, 60],
      ['50 to 59', 25, 50],
      ['60 and over', 20, 45],
    ]);
  });

  it('for the age tables cover every age from the first row up, once, with only the last row open-ended', () => {
    for (const table of [HEART_BY_AGE, HRV_BY_AGE]) {
      table.forEach((row, i) => {
        if (i > 0) expect(row.min).toBe(table[i - 1].max + 1);
        if (i < table.length - 1) expect(row.max).not.toBeNull();
        expect(row.low).toBeLessThan(row.high);
      });
      expect(table[table.length - 1].max).toBeNull();
    }
  });

  it('for sleep, water and the glass are the ones the pages give', () => {
    expect(SLEEP_ADULT_HOURS).toBe(7);
    expect(ADULT_AGE).toBe(18);
    expect(WATER_GUIDELINE).toEqual({
      Female: { who: 'Women 19 and over', drinks: 74, cups: 9, withFood: 91 },
      Male: { who: 'Men 19 and over', drinks: 101, cups: 13, withFood: 125 },
    });
    expect(WATER_GUIDELINE_AGE).toBe(19);
    expect(US_ADULT_PLAIN_WATER_FL_OZ).toBe(44);
    expect(GLASS_ML).toBe(250);
    expect(ML_PER_FL_OZ).toBeCloseTo(29.5735, 4);
  });
});

describe('FACTS', () => {
  it('each name the page they came from, and say something', () => {
    for (const [name, fact] of Object.entries(FACTS)) {
      expect(SOURCES[fact.by]).toBeDefined();
      expect(fact.text.length).toBeGreaterThan(20);
      // Each is a sentence on its own, with no source in front of it: it starts with a capital letter or a figure and ends with a full stop.
      expect(fact.text).toMatch(/^[A-Z0-9]/);
      expect(fact.text).toMatch(/\.$/);
      expect(name).toMatch(/^[a-z][A-Za-z]+$/);
    }
  });

  it('carry the figures the pages give', () => {
    expect(FACTS.heartPoorSleep.text).toContain('3 to 8 beats per minute');
    expect(FACTS.heartDehydration.text).toContain('1 to 2%');
    expect(FACTS.heartDehydration.text).toContain('5 to 10 beats per minute');
    expect(FACTS.heartWalks.text).toContain('20 to 30 minute brisk walks, 5 days a week');
    expect(FACTS.heartWalks.text).toContain('8 weeks');
    expect(FACTS.heartDoctor.text).toContain('above 80 beats per minute');
    expect(FACTS.heartDoctor.text).toContain('8 to 12 weeks');
    expect(FACTS.hrvSwing.text).toContain('10% to 20%');
    expect(FACTS.hrvLowStreak.text).toContain('Three or more low days in a row');
    expect(FACTS.hrvSleep.text).toContain('7 to 9 hours');
    expect(FACTS.sleepNeed.text).toContain('at least 7 hours');
    expect(FACTS.sleepCommon.text).toContain('More than one-third of adults');
    expect(FACTS.waterAverage.text).toContain('44 fl oz (1,301 ml)');
  });

  it('come from the page each is about', () => {
    expect(['heartPoorSleep', 'heartDehydration', 'heartWalks', 'heartDoctor'].map((k) => FACTS[k].by)).toEqual(['cora', 'cora', 'cora', 'cora']);
    expect(['hrvSwing', 'hrvLowStreak', 'hrvSleep', 'hrvTraining', 'hrvDehydration', 'hrvWomen'].map((k) => FACTS[k].by)).toEqual(Array(6).fill('myhrv'));
    expect([FACTS.sleepNeed.by, FACTS.sleepCommon.by]).toEqual(['cdcSleep', 'sleepFoundation']);
    expect([FACTS.waterGuideline.by, FACTS.waterWorkout.by, FACTS.waterAverage.by]).toEqual(['hydrate', 'hydrate', 'cdcWater']);
  });

  it('give the US average the same figure as the constant', () => {
    expect(US_ADULT_PLAIN_WATER_FL_OZ).toBe(44);
    expect(Math.round(US_ADULT_PLAIN_WATER_FL_OZ * ML_PER_FL_OZ)).toBe(1301);
  });
});

describe('INFO', () => {
  it('has a page for each name, with a title', () => {
    expect(Object.keys(INFO).sort()).toEqual([...METRIC_KEYS].sort());
    expect(METRIC_KEYS.map((key) => INFO[key].title)).toEqual(['Resting heart rate', 'Sleep', 'Resting HRV', 'Hydration']);
  });

  it('has a table only where the person\'s age gives a row to mark: Heart and Resting HRV', () => {
    expect(METRIC_KEYS.map((key) => INFO[key].tables.map((t) => t.id))).toEqual([['by-age'], [], ['by-age'], []]);
  });

  it('gives each table a title, an introduction and the page it came from', () => {
    for (const key of METRIC_KEYS) {
      for (const table of INFO[key].tables) {
        expect(table.title).toBeTruthy();
        expect(table.intro).toBeTruthy();
        expect(table.by.length).toBeGreaterThan(0);
        for (const source of table.by) expect(SOURCES[source]).toBeDefined();
      }
    }
    expect(INFO.heart.tables[0].by).toEqual(['cora']);
    expect(INFO.hrv.tables[0].by).toEqual(['myhrv']);
  });

  it('says it is not medical advice, and that the page is the person\'s own readings', () => {
    expect(NOT_MEDICAL_ADVICE).toMatch(/not medical advice/i);
    expect(NOT_MEDICAL_ADVICE).toMatch(/your own readings/);
  });

  it('does not point at a list of sources on the page, because there is none', () => {
    expect(NOT_MEDICAL_ADVICE).not.toMatch(/listed|source/i);
  });

  it('names no source in the words that introduce a table', () => {
    for (const key of METRIC_KEYS) for (const table of INFO[key].tables) expect(`${table.title} ${table.intro}`).not.toMatch(/Cora|MyHRV|CDC|Heart Association|Foundation|Hydrate|Academies/);
  });
});
