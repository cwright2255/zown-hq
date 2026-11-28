// What a detail page says about the person's own numbers (lib/metricInsights.js). jest.global-setup.js pins the zone to America/New_York.
// Today in these tests is Tuesday 24 November 2026. Every sentence is pinned in full, with when it is said and when it is not.
import {
  HEART_DOCTOR_BPM, LOW_STREAK_DAYS, MIN_GROUP_DAYS, MIN_WEEK_READINGS, WINDOW_DAYS, daysBelow, extremesInsight, heartInsights, hrvInsights,
  hydrationInsights, sleepInsights, sleepLinkInsight, splitAverages, weekOfSleep,
} from '../lib/metricInsights';
import { FACTS, HEART_BY_AGE, SOURCES } from '../lib/metricInfo';
import { readingByDay } from '../lib/dailyReadings';
import { shiftDateKey } from '../lib/localDate';

const TODAY = '2026-11-24';
const day = (offset) => shiftDateKey(TODAY, offset);

// `values` oldest first, the last one on `end`.
function record(field, values, end = TODAY, into = {}) {
  values.forEach((value, i) => {
    const key = shiftDateKey(end, -(values.length - 1 - i));
    into[key] = { ...(into[key] || {}), [field]: value };
  });
  return into;
}
const ids = (list) => list.map((i) => i.id);
const byId = (list, id) => list.find((i) => i.id === id);
const keysOf = (item) => item.contexts.map((c) => c.by);

// Ten days ending today: the first 6 (today back) slept 7.5 h, the 4 before slept 6 h.
function nights(longHrv, shortHrv, longHr, shortHr) {
  const history = {};
  for (let i = 0; i < 10; i += 1) {
    const long = i < 6;
    history[day(-i)] = { sleepHours: long ? 7.5 : 6, hrv: long ? longHrv : shortHrv, restingHeartRate: long ? longHr : shortHr };
  }
  return history;
}

describe('the constants', () => {
  it('are the ones the sentences say', () => {
    expect(WINDOW_DAYS).toBe(28);
    expect(MIN_GROUP_DAYS).toBe(3);
    expect(LOW_STREAK_DAYS).toBe(3);
    expect(MIN_WEEK_READINGS).toBe(3);
    expect(HEART_DOCTOR_BPM).toBe(80);
  });
});

describe('every sourced sentence', () => {
  it('names a page in SOURCES', () => {
    for (const fact of Object.values(FACTS)) expect(SOURCES[fact.by]).toBeDefined();
  });
});

describe('extremesInsight', () => {
  const phrase = (low, high) => `lowest ${low}, highest ${high}`;

  it('names the lowest and the highest reading of the last 4 weeks, with the day of each', () => {
    const values = readingByDay(record('restingHeartRate', [60, 57, 63, 58]), 'restingHeartRate');
    expect(extremesInsight('x', values, TODAY, { unit: 'bpm', phrase })).toEqual({
      id: 'x', text: 'lowest 57 bpm (Nov 22), highest 63 bpm (Nov 23)', tone: null, contexts: [],
    });
  });

  it('needs 3 readings, and says nothing when the lowest and the highest are the same as shown', () => {
    expect(extremesInsight('x', { [day(0)]: 60, [day(-1)]: 58 }, TODAY, { phrase })).toBeNull();
    expect(extremesInsight('x', { [day(0)]: 60, [day(-1)]: 60, [day(-2)]: 60 }, TODAY, { phrase })).toBeNull();
    expect(extremesInsight('x', { [day(0)]: 60.2, [day(-1)]: 59.8, [day(-2)]: 60.1 }, TODAY, { phrase })).toBeNull();
    expect(extremesInsight('x', { [day(0)]: 60, [day(-1)]: 58, [day(-2)]: 59 }, TODAY, { phrase })).not.toBeNull();
  });

  it('looks back 28 days and no further', () => {
    const values = { [day(-28)]: 40, [day(-1)]: 60, [day(0)]: 62, [day(-2)]: 61 };
    expect(extremesInsight('x', values, TODAY, { phrase }).text).toBe('lowest 60 (Nov 23), highest 62 (Nov 24)');
    expect(extremesInsight('x', { [day(-27)]: 40, ...values }, TODAY, { phrase }).text).toBe('lowest 40 (Oct 28), highest 62 (Nov 24)');
  });

  it('gives the later day when two days tie', () => {
    const values = { [day(-3)]: 55, [day(-2)]: 55, [day(-1)]: 60, [day(0)]: 60 };
    expect(extremesInsight('x', values, TODAY, { phrase }).text).toBe('lowest 55 (Nov 22), highest 60 (Nov 24)');
  });

  it('writes a decimal as asked', () => {
    const values = { [day(-2)]: 5.5, [day(-1)]: 7, [day(0)]: 8 };
    expect(extremesInsight('x', values, TODAY, { unit: 'h', decimals: 1, phrase }).text).toBe('lowest 5.5 h (Nov 22), highest 8.0 h (Nov 24)');
  });
});

describe('splitAverages', () => {
  const values = { [day(0)]: 60, [day(-1)]: 62, [day(-2)]: 61, [day(-3)]: 50, [day(-4)]: 52, [day(-5)]: 51 };
  const half = (d) => (values[d] >= 60 ? 'a' : 'b');

  it('averages each group over the last 28 days', () => {
    expect(splitAverages(values, TODAY, half)).toEqual({ a: { count: 3, average: 61 }, b: { count: 3, average: 51 } });
  });

  it('needs 3 days on each side', () => {
    expect(splitAverages({ ...values, [day(-5)]: 70 }, TODAY, (d) => (values[d] >= 60 || d === day(-5) ? 'a' : 'b'))).toBeNull();
    expect(splitAverages(values, TODAY, (d) => (d === day(0) ? null : half(d)))).toBeNull(); // a day left out is not counted
  });

  it('says nothing when the two averages are the same as shown', () => {
    const same = { [day(0)]: 60, [day(-1)]: 60, [day(-2)]: 60, [day(-3)]: 60.4, [day(-4)]: 60.2, [day(-5)]: 60.3 };
    expect(splitAverages(same, TODAY, (d) => (d >= day(-2) ? 'a' : 'b'))).toBeNull();
    expect(splitAverages(same, TODAY, (d) => (d >= day(-2) ? 'a' : 'b'), { decimals: 1 })).not.toBeNull();
  });

  it('leaves out a day with no reading and a day older than 28', () => {
    const old = { ...values, [day(-28)]: 99, [day(-9)]: 'x', [day(-10)]: null };
    expect(splitAverages(old, TODAY, half)).toEqual({ a: { count: 3, average: 61 }, b: { count: 3, average: 51 } });
  });
});

describe('sleepLinkInsight', () => {
  const link = (history, over = {}) => sleepLinkInsight('link', {
    values: readingByDay(history, 'hrv'), sleepByDay: readingByDay(history, 'sleepHours'), today: TODAY, name: 'HRV', unit: 'ms',
    contextKey: 'hrvSleep', lowerIsExpected: true, ...over,
  });

  it('sets the days of 7 hours or more against the shorter ones', () => {
    expect(link(nights(60, 50, 60, 66))).toEqual({
      id: 'link',
      text: 'On the 6 days you slept 7 hours or more, your HRV averaged 60 ms; on the 4 days you slept less, 50 ms (last 4 weeks).',
      tone: null,
      contexts: [{ by: 'myhrv', text: FACTS.hrvSleep.text }],
    });
  });

  it('gives the sourced sentence only when the numbers go the way it says', () => {
    expect(link(nights(60, 50, 60, 66)).contexts).toHaveLength(1);
    expect(link(nights(50, 60, 60, 66)).contexts).toEqual([]); // HRV higher on the short nights
    const heart = (history) => link(history, { values: readingByDay(history, 'restingHeartRate'), name: 'resting heart rate', unit: 'bpm', contextKey: 'heartPoorSleep', lowerIsExpected: false });
    expect(heart(nights(60, 50, 60, 66)).contexts).toEqual([{ by: 'cora', text: FACTS.heartPoorSleep.text }]);
    expect(heart(nights(60, 50, 66, 60)).contexts).toEqual([]);
  });

  it('judges a night by the number it shows: 6.96 hours is 7.0', () => {
    // The daily record keeps a night to a tenth already; a sleep reading handed in by hand may not be.
    const history = nights(60, 50, 60, 66);
    const sleepByDay = {};
    for (let i = 0; i < 10; i += 1) sleepByDay[day(-i)] = i < 6 ? 7.5 : 6.96;
    const input = { values: readingByDay(history, 'hrv'), sleepByDay, today: TODAY, name: 'HRV', unit: 'ms', contextKey: 'hrvSleep', lowerIsExpected: true };
    expect(sleepLinkInsight('link', input)).toBeNull(); // every night is 7 hours or more
    const short = (...offsets) => ({ ...input, sleepByDay: { ...sleepByDay, ...Object.fromEntries(offsets.map((n) => [day(n), 6.94])) } });
    expect(sleepLinkInsight('link', short(-6, -7))).toBeNull(); // 6.94 is shown as 6.9, which is short: but 2 short nights are too few
    expect(sleepLinkInsight('link', short(-6, -7, -8))).not.toBeNull();
  });

  it('is null with fewer than 3 days on a side, or averages that are the same', () => {
    const few = nights(60, 50, 60, 66);
    delete few[day(-9)];
    delete few[day(-8)];
    expect(link(few)).toBeNull();
    expect(link(nights(60, 60, 60, 66))).toBeNull();
  });
});

describe('heartInsights', () => {
  const base = { history: {}, today: TODAY, compared: null, sleepHours: null, glasses: NaN, target: NaN, band: null, adult: true };
  const week = (values) => record('restingHeartRate', values, TODAY);
  const worse = { text: '↑ 5 vs your usual 60', tone: 'worse', usual: 60 };

  it('says nothing with nothing to say', () => {
    expect(heartInsights(base)).toEqual([]);
    expect(heartInsights({ ...base, history: null })).toEqual([]);
  });

  describe('a 7-day average above 80', () => {
    it('is said with the readings it is from, beside the sentence about seeing a doctor', () => {
      const [item] = heartInsights({ ...base, history: week([82, 84, 83]) });
      expect(item).toEqual({
        id: 'doctor', text: 'Your 7-day average is 83 bpm, from 3 readings.', tone: 'worse', contexts: [{ by: 'cora', text: FACTS.heartDoctor.text }],
      });
    });

    it('is judged as shown: 80.4 is 80, and 80.6 is 81', () => {
      expect(ids(heartInsights({ ...base, history: week([80.4, 80.4, 80.4]) }))).not.toContain('doctor');
      expect(ids(heartInsights({ ...base, history: week([80.6, 80.6, 80.6]) }))).toContain('doctor');
    });

    it('needs 3 readings in the last 7 days', () => {
      expect(ids(heartInsights({ ...base, history: week([90, 90]) }))).not.toContain('doctor');
      expect(ids(heartInsights({ ...base, history: { [day(-9)]: { restingHeartRate: 90 }, [day(-8)]: { restingHeartRate: 90 }, [day(-7)]: { restingHeartRate: 90 } } }))).not.toContain('doctor');
    });
  });

  describe('a reading above the usual', () => {
    it('is linked to last night\'s short sleep and today\'s water, each with its sentence', () => {
      const item = byId(heartInsights({ ...base, compared: worse, sleepHours: 6.2, glasses: 3, target: 8 }), 'above-usual');
      expect(item.text).toBe('Your resting heart rate is above your usual. Last night you slept 6.2 hours, and you are at 3 of 8 glasses of water so far today.');
      expect(item.tone).toBeNull();
      expect(item.contexts).toEqual([{ by: 'cora', text: FACTS.heartPoorSleep.text }, { by: 'cora', text: FACTS.heartDehydration.text }]);
    });

    it('says each part alone when only that part applies', () => {
      const sleepOnly = byId(heartInsights({ ...base, compared: worse, sleepHours: 5, glasses: 8, target: 8 }), 'above-usual');
      expect(sleepOnly.text).toBe('Your resting heart rate is above your usual. Last night you slept 5.0 hours.');
      expect(sleepOnly.contexts).toEqual([{ by: 'cora', text: FACTS.heartPoorSleep.text }]);
      const waterOnly = byId(heartInsights({ ...base, compared: worse, sleepHours: 8, glasses: 2, target: 8 }), 'above-usual');
      expect(waterOnly.text).toBe('Your resting heart rate is above your usual. You are at 2 of 8 glasses of water so far today.');
      expect(waterOnly.contexts).toEqual([{ by: 'cora', text: FACTS.heartDehydration.text }]);
    });

    it('is not said when nothing in the person\'s own day goes with it', () => {
      expect(ids(heartInsights({ ...base, compared: worse, sleepHours: 7, glasses: 8, target: 8 }))).not.toContain('above-usual');
      expect(ids(heartInsights({ ...base, compared: worse }))).not.toContain('above-usual');
      expect(ids(heartInsights({ ...base, compared: worse, sleepHours: 6.96, glasses: 8, target: 8 }))).not.toContain('above-usual'); // 6.96 is shown as 7.0
    });

    it('is not said for a reading that is not above the usual', () => {
      for (const compared of [null, { text: '↓ 3 vs your usual 60', tone: 'good', usual: 60 }, { text: 'About your usual', tone: 'same', usual: 60 }]) {
        expect(ids(heartInsights({ ...base, compared, sleepHours: 5, glasses: 0, target: 8 }))).not.toContain('above-usual');
      }
    });

    it('leaves sleep out for someone under 18, whom the 7 hours is not held against', () => {
      const item = byId(heartInsights({ ...base, adult: false, compared: worse, sleepHours: 5, glasses: 2, target: 8 }), 'above-usual');
      expect(item.text).toBe('Your resting heart rate is above your usual. You are at 2 of 8 glasses of water so far today.');
      expect(ids(heartInsights({ ...base, adult: false, compared: worse, sleepHours: 5, glasses: 8, target: 8 }))).not.toContain('above-usual');
    });
  });

  it('sets the days of 7 hours or more against the shorter ones, for an adult', () => {
    const history = nights(60, 50, 60, 66);
    const item = byId(heartInsights({ ...base, history }), 'sleep-link');
    expect(item.text).toBe('On the 6 days you slept 7 hours or more, your resting heart rate averaged 60 bpm; on the 4 days you slept less, 66 bpm (last 4 weeks).');
    expect(keysOf(item)).toEqual(['cora']);
    expect(ids(heartInsights({ ...base, history, adult: false }))).not.toContain('sleep-link');
  });

  describe('a 7-day average above the range for the age', () => {
    const band = HEART_BY_AGE[1]; // 26 to 35, 62 to 75

    it('is said with the range, beside the sentence about walks', () => {
      const [item] = heartInsights({ ...base, history: week([77, 78, 77]), band });
      expect(item).toEqual({
        id: 'above-range',
        text: 'Your 7-day average of 77 bpm is above the typical range for ages 26 to 35 (62 to 75 bpm).',
        tone: 'worse',
        contexts: [{ by: 'cora', text: FACTS.heartWalks.text }],
      });
    });

    it('is not said at the top of the range, or with no range', () => {
      expect(ids(heartInsights({ ...base, history: week([75, 75, 75]), band }))).not.toContain('above-range');
      expect(ids(heartInsights({ ...base, history: week([75.4, 75.4, 75.4]), band }))).not.toContain('above-range'); // shown as 75
      expect(ids(heartInsights({ ...base, history: week([77, 77, 77]), band: null }))).not.toContain('above-range');
      expect(ids(heartInsights({ ...base, history: week([77, 77]), band }))).not.toContain('above-range');
    });
  });

  it('names the lowest and highest of the last 4 weeks', () => {
    const [item] = heartInsights({ ...base, history: record('restingHeartRate', [60, 57, 63, 58]) });
    expect(item.text).toBe('Over the last 4 weeks your lowest resting heart rate was 57 bpm (Nov 22) and your highest 63 bpm (Nov 23).');
    expect(item.contexts).toEqual([]);
  });

  it('puts them in this order', () => {
    const history = { ...nights(60, 50, 82, 90), ...record('restingHeartRate', [82, 84, 83]) };
    const all = heartInsights({ ...base, history, compared: worse, sleepHours: 6, glasses: 1, target: 8, band: HEART_BY_AGE[1] });
    expect(ids(all)).toEqual(['doctor', 'above-usual', 'sleep-link', 'above-range', 'extremes']);
  });
});

describe('weekOfSleep', () => {
  it('adds up the hours short of 7 over the nights with a reading, and finds the shortest', () => {
    const w = weekOfSleep(readingByDay(record('sleepHours', [6, 7.5, 5.5]), 'sleepHours'), TODAY);
    expect(w.nights.map((n) => n.hours)).toEqual([6, 7.5, 5.5]);
    expect(w.under).toBe(2.5);
    expect(w.shortest).toEqual({ day: day(0), hours: 5.5 });
  });

  it('looks at the last 7 nights only, and needs 2', () => {
    expect(weekOfSleep({ [day(-7)]: 4, [day(0)]: 6 }, TODAY)).toBeNull();
    expect(weekOfSleep({ [day(-6)]: 4, [day(0)]: 6 }, TODAY).under).toBe(4);
    expect(weekOfSleep({}, TODAY)).toBeNull();
  });

  it('counts a night as it is shown, and the later of two equally short nights', () => {
    const w = weekOfSleep({ [day(0)]: 6.96, [day(-1)]: 5, [day(-2)]: 5 }, TODAY);
    expect(w.under).toBe(4); // 6.96 is shown as 7.0, which is not short
    expect(w.shortest.day).toBe(day(-1));
  });
});

describe('sleepInsights', () => {
  const base = { history: {}, today: TODAY, adult: true };

  it('says nothing with nothing to say, and nothing for someone under 18', () => {
    expect(sleepInsights(base)).toEqual([]);
    expect(sleepInsights({ ...base, adult: false, history: record('sleepHours', [5, 5, 5, 5]) })).toEqual([]);
  });

  it('adds up what the last week was short, with the shortest night and the two sentences about it', () => {
    const [item] = sleepInsights({ ...base, history: record('sleepHours', [6, 7.5, 5.5]) });
    expect(item).toEqual({
      id: 'shortfall',
      text: 'Across your last 3 nights you were 2.5 hours short of 7 hours a night, in total. Your shortest night was 5.5 hours (Nov 24).',
      tone: null,
      contexts: [{ by: 'cdcSleep', text: FACTS.sleepNeed.text }, { by: 'sleepFoundation', text: FACTS.sleepCommon.text }],
    });
  });

  it('says so when every night reached 7 hours, with 3 nights to say it of', () => {
    const [item] = sleepInsights({ ...base, history: record('sleepHours', [7, 8, 7.5]) });
    expect(item).toEqual({
      id: 'shortfall', text: 'You reached 7 hours on all 3 of your last 3 nights.', tone: 'good', contexts: [{ by: 'cdcSleep', text: FACTS.sleepNeed.text }],
    });
    expect(sleepInsights({ ...base, history: record('sleepHours', [7, 8]) })).toEqual([]);
    expect(sleepInsights({ ...base, history: record('sleepHours', [5]) })).toEqual([]);
  });

  it('links HRV and resting heart rate to the nights, each with its sentence when the numbers go that way', () => {
    const all = sleepInsights({ ...base, history: nights(60, 50, 60, 66) });
    expect(byId(all, 'hrv-link').text).toBe('On the 6 days you slept 7 hours or more, your HRV averaged 60 ms; on the 4 days you slept less, 50 ms (last 4 weeks).');
    expect(keysOf(byId(all, 'hrv-link'))).toEqual(['myhrv']);
    expect(byId(all, 'heart-link').text).toBe('On the 6 days you slept 7 hours or more, your resting heart rate averaged 60 bpm; on the 4 days you slept less, 66 bpm (last 4 weeks).');
    expect(keysOf(byId(all, 'heart-link'))).toEqual(['cora']);
    const reverse = sleepInsights({ ...base, history: nights(50, 60, 66, 60) });
    expect(byId(reverse, 'hrv-link').contexts).toEqual([]);
    expect(byId(reverse, 'heart-link').contexts).toEqual([]);
  });

  it('names the shortest and longest night of the last 4 weeks', () => {
    const history = record('sleepHours', [5.5, 8, 7], day(-10));
    expect(byId(sleepInsights({ ...base, history }), 'extremes').text).toBe('Over the last 4 weeks your shortest night was 5.5 h (Nov 12) and your longest 8.0 h (Nov 13).');
    // Nights from before the last week are in it, though not in the week's total.
    expect(ids(sleepInsights({ ...base, history }))).toEqual(['extremes']);
  });
});

describe('daysBelow', () => {
  const values = { [day(-3)]: 56, [day(-2)]: 52, [day(-1)]: 50, [day(0)]: 51 };

  it('counts the days in a row, ending today, below the usual as shown', () => {
    expect(daysBelow(values, TODAY, 55.4)).toBe(3);
    expect(daysBelow(values, TODAY, 55.5)).toBe(3); // a usual of 55.5 is shown as 56, and 56 is not below 56
    expect(daysBelow(values, TODAY, 56.5)).toBe(4); // shown as 57
  });

  it('compares as shown: a reading that rounds to the usual is not below it', () => {
    expect(daysBelow({ [day(0)]: 55 }, TODAY, 55.4)).toBe(0); // the usual is shown as 55
    expect(daysBelow({ [day(0)]: 54 }, TODAY, 55.4)).toBe(1);
  });

  it('starts from yesterday when there is no reading today', () => {
    expect(daysBelow({ [day(-3)]: 56, [day(-2)]: 52, [day(-1)]: 50 }, TODAY, 55)).toBe(2);
  });

  it('stops at a day with no reading', () => {
    expect(daysBelow({ [day(0)]: 50, [day(-2)]: 50 }, TODAY, 55)).toBe(1);
  });

  it('is 0 with no usual, or when today is not below it', () => {
    expect(daysBelow(values, TODAY, null)).toBe(0);
    expect(daysBelow(values, TODAY, undefined)).toBe(0);
    expect(daysBelow({ ...values, [day(0)]: 56 }, TODAY, 55)).toBe(0);
    expect(daysBelow({}, TODAY, 55)).toBe(0);
  });
});

describe('hrvInsights', () => {
  const base = { history: {}, today: TODAY, value: null, usual: null, adult: true, dailyLoad: {} };

  it('says nothing with nothing to say', () => {
    expect(hrvInsights(base)).toEqual([]);
    expect(hrvInsights({ ...base, history: null, dailyLoad: undefined })).toEqual([]);
  });

  describe('the swing from the usual', () => {
    it('is said in whole percent, beside the sentence about normal swings', () => {
      const [above] = hrvInsights({ ...base, value: 61, usual: 55 });
      expect(above).toEqual({ id: 'swing', text: 'This reading is 11% above your usual of 55 ms.', tone: null, contexts: [{ by: 'myhrv', text: FACTS.hrvSwing.text }] });
      expect(byId(hrvInsights({ ...base, value: 44, usual: 55 }), 'swing').text).toBe('This reading is 20% below your usual of 55 ms.');
    });

    it('is not said without a reading and a usual, or for a swing that rounds to 0%', () => {
      expect(hrvInsights({ ...base, value: 61, usual: null })).toEqual([]);
      expect(hrvInsights({ ...base, value: null, usual: 55 })).toEqual([]);
      expect(hrvInsights({ ...base, value: 55, usual: 55 })).toEqual([]);
      expect(hrvInsights({ ...base, value: 55.2, usual: 55 })).toEqual([]);
      expect(hrvInsights({ ...base, value: 61, usual: 0 })).toEqual([]);
    });
  });

  describe('days in a row below the usual', () => {
    const lows = record('hrv', [56, 52, 50, 51]);

    it('is said from 3 days, beside the sentence about stress and overtraining', () => {
      const item = byId(hrvInsights({ ...base, history: lows, usual: 55.4 }), 'low-streak');
      expect(item).toEqual({
        id: 'low-streak', text: 'Your HRV has been below your usual of 55 ms for 3 days in a row.', tone: 'worse', contexts: [{ by: 'myhrv', text: FACTS.hrvLowStreak.text }],
      });
    });

    it('is not said for 2 days, or with no usual', () => {
      expect(ids(hrvInsights({ ...base, history: record('hrv', [56, 56, 50, 51]), usual: 55 }))).not.toContain('low-streak');
      expect(ids(hrvInsights({ ...base, history: lows, usual: null }))).not.toContain('low-streak');
    });
  });

  it('sets the days of 7 hours or more against the shorter ones, for an adult only', () => {
    const history = nights(60, 50, 60, 66);
    expect(byId(hrvInsights({ ...base, history }), 'sleep-link').text).toBe('On the 6 days you slept 7 hours or more, your HRV averaged 60 ms; on the 4 days you slept less, 50 ms (last 4 weeks).');
    expect(ids(hrvInsights({ ...base, history, adult: false }))).not.toContain('sleep-link');
  });

  describe('the days after training', () => {
    // Trained on Nov 10, 12, 14 and 16; HRV 50 the day after each, 60 on the other days.
    const trained = [day(-14), day(-12), day(-10), day(-8)];
    const dailyLoad = Object.fromEntries(trained.map((d) => [d, 300]));
    const history = {};
    for (let i = 0; i <= 14; i += 1) history[day(-i)] = { hrv: trained.includes(day(-i - 1)) ? 50 : 60 };

    it('sets the days after a workout, run or hike against the other days', () => {
      const item = byId(hrvInsights({ ...base, history, dailyLoad }), 'training-link');
      expect(item.text).toBe('On the 4 days after you trained, your HRV averaged 50 ms; on the 11 days after a day with no workout, run or hike logged, 60 ms (last 4 weeks).');
      expect(item.contexts).toEqual([{ by: 'myhrv', text: FACTS.hrvTraining.text }]);
    });

    it('gives the sourced sentence only when HRV was lower after training', () => {
      const flipped = {};
      for (let i = 0; i <= 14; i += 1) flipped[day(-i)] = { hrv: trained.includes(day(-i - 1)) ? 60 : 50 };
      expect(byId(hrvInsights({ ...base, history: flipped, dailyLoad }), 'training-link').contexts).toEqual([]);
    });

    it('needs 3 days after training and 3 after none, and ignores a load of zero', () => {
      expect(ids(hrvInsights({ ...base, history, dailyLoad: { [day(-14)]: 300, [day(-12)]: 300 } }))).not.toContain('training-link');
      expect(ids(hrvInsights({ ...base, history, dailyLoad: {} }))).not.toContain('training-link');
      expect(ids(hrvInsights({ ...base, history, dailyLoad: Object.fromEntries(trained.map((d) => [d, 0])) }))).not.toContain('training-link');
    });
  });

  it('names the lowest and highest of the last 4 weeks', () => {
    expect(byId(hrvInsights({ ...base, history: record('hrv', [60, 52, 66, 58]) }), 'extremes').text)
      .toBe('Over the last 4 weeks your lowest HRV was 52 ms (Nov 22) and your highest 66 ms (Nov 23).');
  });
});

describe('hydrationInsights', () => {
  const base = { glasses: 0, target: 8, glassMl: 250, guideline: null, workedOutToday: false, heartAbove: false, hrvBelow: false };
  const women = { who: 'Women 19 and over', ml: 2188 };
  const men = { who: 'Men 19 and over', ml: 2987 };

  it('says nothing with no water and nothing else to say', () => {
    expect(hydrationInsights(base)).toEqual([]);
  });

  describe('the goal against the guideline', () => {
    it('says how far under it is', () => {
      const [item] = hydrationInsights({ ...base, guideline: women });
      expect(item).toEqual({
        id: 'goal',
        text: 'Your goal of 2,000 ml is 188 ml under the 2,188 ml guideline for women 19 and over, which counts all drinks.',
        tone: null,
        contexts: [{ by: 'hydrate', text: FACTS.waterGuideline.text }],
      });
      expect(hydrationInsights({ ...base, guideline: men })[0].text).toBe('Your goal of 2,000 ml is 987 ml under the 2,987 ml guideline for men 19 and over, which counts all drinks.');
    });

    it('says how far over it is, and when it matches', () => {
      expect(hydrationInsights({ ...base, target: 10, guideline: women })[0].text).toBe('Your goal of 2,500 ml is 312 ml over the 2,188 ml guideline for women 19 and over, which counts all drinks.');
      expect(hydrationInsights({ ...base, target: 8, guideline: { who: 'Women 19 and over', ml: 2000 } })[0].text).toBe('Your goal of 2,000 ml matches the 2,000 ml guideline for women 19 and over, which counts all drinks.');
    });

    it('is not said when it is not known which guideline is the person\'s', () => {
      expect(hydrationInsights({ ...base, guideline: null })).toEqual([]);
    });
  });

  it('says a workout, run or hike is logged today, beside the sentence about sweat', () => {
    expect(hydrationInsights({ ...base, workedOutToday: true })).toEqual([
      { id: 'workout', text: 'You have a workout, run or hike logged today.', tone: null, contexts: [{ by: 'hydrate', text: FACTS.waterWorkout.text }] },
    ]);
  });

  describe('readings that are off the usual while the water is under the goal', () => {
    it('says a resting heart rate above the usual, with its sentence', () => {
      expect(byId(hydrationInsights({ ...base, glasses: 3, heartAbove: true }), 'readings')).toEqual({
        id: 'readings', text: 'Today your resting heart rate is above your usual, and you are at 3 of 8 glasses so far.', tone: null,
        contexts: [{ by: 'cora', text: FACTS.heartDehydration.text }],
      });
    });

    it('says an HRV below the usual, and both together', () => {
      const hrv = byId(hydrationInsights({ ...base, glasses: 3, hrvBelow: true }), 'readings');
      expect(hrv.text).toBe('Today your HRV is below your usual, and you are at 3 of 8 glasses so far.');
      expect(hrv.contexts).toEqual([{ by: 'myhrv', text: FACTS.hrvDehydration.text }]);
      const both = byId(hydrationInsights({ ...base, glasses: 0, heartAbove: true, hrvBelow: true }), 'readings');
      expect(both.text).toBe('Today your resting heart rate is above your usual and your HRV is below your usual, and you are at 0 of 8 glasses so far.');
      expect(keysOf(both)).toEqual(['cora', 'myhrv']);
    });

    it('is not said once the goal is reached, or when the readings are not off', () => {
      expect(ids(hydrationInsights({ ...base, glasses: 8, heartAbove: true, hrvBelow: true }))).not.toContain('readings');
      expect(ids(hydrationInsights({ ...base, glasses: 12, heartAbove: true }))).not.toContain('readings');
      expect(ids(hydrationInsights({ ...base, glasses: 3 }))).not.toContain('readings');
    });
  });

  it('says what has been logged so far today, beside the US average', () => {
    expect(hydrationInsights({ ...base, glasses: 3 })).toEqual([
      { id: 'average', text: 'You have logged 750 ml so far today.', tone: null, contexts: [{ by: 'cdcWater', text: FACTS.waterAverage.text }] },
    ]);
  });

  it('puts them in this order', () => {
    const all = hydrationInsights({ ...base, glasses: 3, guideline: women, workedOutToday: true, heartAbove: true });
    expect(ids(all)).toEqual(['goal', 'workout', 'readings', 'average']);
  });
});
