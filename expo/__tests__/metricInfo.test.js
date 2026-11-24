// The reference facts on the detail pages (lib/metricInfo.js). They are written from the pages named in SOURCES, so the numbers are pinned
// here: a number that changes has to change on purpose, with the page it came from.
import {
  ADULT_AGE, GLASS_ML, HEART_ADULT_RANGE, HEART_BY_AGE, HRV_BY_AGE, INFO, METRIC_KEYS, ML_PER_FL_OZ, NOT_MEDICAL_ADVICE,
  SLEEP_ADULT_HOURS, SOURCES, US_ADULT_PLAIN_WATER_FL_OZ, WATER_GUIDELINE, WATER_GUIDELINE_AGE, isMetricKey, metricHref,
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
      clevelandClinic: 'https://my.clevelandclinic.org/health/diagnostics/22020-basic-metabolic-panel-bmp',
    });
  });

  it('each have a name and a title to show', () => {
    for (const s of Object.values(SOURCES)) {
      expect(s.name).toBeTruthy();
      expect(s.title).toBeTruthy();
    }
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

describe('INFO', () => {
  it('has a page for each name, each with a title and sections', () => {
    expect(Object.keys(INFO).sort()).toEqual([...METRIC_KEYS].sort());
    for (const key of METRIC_KEYS) {
      expect(INFO[key].title).toBeTruthy();
      expect(INFO[key].sections.length).toBeGreaterThan(0);
    }
  });

  it('gives every section on a page its own id, a title and a kind it can be drawn as', () => {
    for (const key of METRIC_KEYS) {
      const ids = INFO[key].sections.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const s of INFO[key].sections) {
        expect(s.title).toBeTruthy();
        expect(['list', 'text', 'table']).toContain(s.kind);
        if (s.kind === 'list') expect(s.items.length).toBeGreaterThan(0);
        if (s.kind === 'text') expect(s.text).toBeTruthy();
      }
    }
  });

  it('has no two items alike in a list, since the page keys each by its words', () => {
    for (const key of METRIC_KEYS) {
      for (const s of INFO[key].sections.filter((section) => section.kind === 'list')) {
        const texts = s.items.map((item) => item.text);
        expect(new Set(texts).size).toBe(texts.length);
      }
    }
  });

  it('names the page each block came from, and lists that page under the sources of the page it is on', () => {
    for (const key of METRIC_KEYS) {
      const used = new Set();
      for (const s of INFO[key].sections) {
        const keys = [...(s.by || []), ...(s.items || []).map((i) => i.by).filter(Boolean)];
        // A block names its page itself, or each of its items does.
        expect(keys.length).toBeGreaterThan(0);
        for (const k of keys) {
          expect(SOURCES[k]).toBeDefined();
          used.add(k);
        }
      }
      for (const k of INFO[key].sources) expect(SOURCES[k]).toBeDefined();
      expect([...used].sort()).toEqual([...INFO[key].sources].sort());
    }
  });

  it('carries the figures the pages give for what moves a reading', () => {
    const text = (key) => JSON.stringify(INFO[key].sections);
    expect(text('heart')).toContain('3 to 8 beats per minute');
    expect(text('heart')).toContain('5 to 10 beats per minute');
    expect(text('heart')).toContain('8 to 12 beats per minute');
    expect(text('heart')).toContain('above 80 beats per minute');
    expect(text('sleep')).toContain('20% to 25%');
    expect(text('sleep')).toContain('39%');
    expect(text('hrv')).toContain('10% to 20%');
    expect(text('hrv')).toContain('2 to 3 weeks');
    expect(text('hydration')).toContain('1 to 2%');
    expect(text('hydration')).toContain('136 to 144 mmol/L');
  });

  it('says it is not medical advice', () => {
    expect(NOT_MEDICAL_ADVICE).toMatch(/not medical advice/i);
  });
});
