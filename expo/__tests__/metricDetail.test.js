// What a detail page shows (lib/metricDetail.js): the reading, the facts about it, the chart, and what the person's own numbers say ("For you").
// It names no source: they are listed under Settings. jest.global-setup.js pins the zone to America/New_York. Today in these tests is Tuesday 24 November 2026.
import { metricPage, ageOf, bandFor, placement, waterGuidelines, NO_INSIGHTS, NO_READING } from '../lib/metricDetail';
import { FACTS, HEART_BY_AGE, METRIC_KEYS } from '../lib/metricInfo';
import { shiftDateKey } from '../lib/localDate';
import { readingByDay } from '../lib/dailyReadings';

const TODAY = '2026-11-24';

// `values` oldest first, the last one on `end`.
function record(field, values, end = shiftDateKey(TODAY, -1), into = {}) {
  values.forEach((value, i) => {
    const day = shiftDateKey(end, -(values.length - 1 - i));
    into[day] = { ...(into[day] || {}), [field]: value };
  });
  return into;
}
const steady = (field, value, count = 28) => record(field, Array(count).fill(value));
const factOf = (page, id) => page.facts.find((f) => f.id === id);
const sectionOf = (page, id) => page.sections.find((s) => s.id === id);
const insightOf = (page, id) => page.insights.find((i) => i.id === id);
const apple = (extra) => ({ source: 'Apple Health', ...extra });

describe('helpers', () => {
  it('ageOf reads a number or numeric text above zero, and nothing else', () => {
    expect(ageOf(34)).toBe(34);
    expect(ageOf('34')).toBe(34);
    for (const bad of [null, undefined, '', '  ', 'abc', 0, -3, NaN, Infinity, true, {}, []]) expect(ageOf(bad)).toBeNull();
  });

  it('bandFor finds the row that covers the age, and a 65-year-old is in 56 to 65', () => {
    expect(bandFor(HEART_BY_AGE, 18).label).toBe('18 to 25');
    expect(bandFor(HEART_BY_AGE, 25).label).toBe('18 to 25');
    expect(bandFor(HEART_BY_AGE, 26).label).toBe('26 to 35');
    expect(bandFor(HEART_BY_AGE, 65).label).toBe('56 to 65');
    expect(bandFor(HEART_BY_AGE, 66).label).toBe('65 and over');
    expect(bandFor(HEART_BY_AGE, 101).label).toBe('65 and over');
    expect(bandFor(HEART_BY_AGE, 17)).toBeNull();
    expect(bandFor(HEART_BY_AGE, null)).toBeNull();
    expect(bandFor(null, 30)).toBeNull();
  });

  it('placement is said of the reading as it is shown', () => {
    expect(placement(61.6, 62, 73)).toBe('within');
    expect(placement(61.4, 62, 73)).toBe('below');
    expect(placement(73.4, 62, 73)).toBe('within');
    expect(placement(73.6, 62, 73)).toBe('above');
  });

  it('waterGuidelines gives the person\'s own, both when it is not known, and none under 19', () => {
    expect(waterGuidelines('Male', 30).map((g) => g.key)).toEqual(['Male']);
    expect(waterGuidelines('Female', '30').map((g) => g.key)).toEqual(['Female']);
    expect(waterGuidelines('Prefer not to say', 30).map((g) => g.key)).toEqual(['Female', 'Male']);
    expect(waterGuidelines(null, null).map((g) => g.key)).toEqual(['Female', 'Male']);
    expect(waterGuidelines('Male', 19).length).toBe(1);
    expect(waterGuidelines('Male', 18)).toEqual([]);
    expect(waterGuidelines(undefined, 15)).toEqual([]);
  });
});

describe('metricPage', () => {
  it('is null for a name that is not a page', () => {
    expect(metricPage('steps')).toBeNull();
    expect(metricPage()).toBeNull();
  });

  it('draws every page with nothing at all: a dash, no comparison and nothing to say', () => {
    for (const key of METRIC_KEYS) {
      const page = metricPage(key, { today: TODAY });
      expect(page.key).toBe(key);
      expect(page.title).toBeTruthy();
      expect(page.disclaimer).toMatch(/not medical advice/i);
      expect(page.sections).toEqual([]);
      expect(page.insightsNote).toBe(NO_INSIGHTS[key]);
      expect(page.insightsNote).toMatch(/^Nothing to point out yet/);
      if (key !== 'hydration') {
        expect(page.insights).toEqual([]);
        expect(page.hero.value).toBe(NO_READING);
        expect(page.hero.unit).toBe('');
        expect(page.hero.caption).toMatch(/No .*yet/);
        expect(page.facts.map((f) => f.id)).not.toContain('range');
      }
    }
  });

  it('does not stop at a store that is the wrong shape', () => {
    for (const bad of [null, 'x', 7, [], { 'not-a-day': { hrv: 5 } }]) {
      for (const key of METRIC_KEYS) {
        expect(metricPage(key, { today: TODAY, history: bad, recovery: bad, hydration: bad, dailyLoad: bad })).not.toBeNull();
      }
    }
  });

  it('keeps the source out of a fact: a fact is { id, label, value, hint, tone }', () => {
    const page = metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: 58 }), age: 30 });
    for (const fact of page.facts) expect(Object.keys(fact).filter((k) => !['id', 'label', 'value', 'hint', 'tone'].includes(k))).toEqual([]);
  });

  describe('the sources', () => {
    // Where the information came from is listed under Settings (lib/metricInfo.js SOURCE_PAGES), not on the page.
    const NAMED = /Cora Health|MyHRV|\bCDC\b|Sleep Foundation|\bHydrate\b|National Academies|American Heart|[Ss]ources/;
    const words = (value, out = []) => {
      if (typeof value === 'string') out.push(value);
      else if (Array.isArray(value)) value.forEach((v) => words(v, out));
      else if (value && typeof value === 'object') Object.values(value).forEach((v) => words(v, out));
      return out;
    };

    it('are not in the page: no list of them, and none named in any line, for any gender', () => {
      const history = { ...nightsOf(), ...steady('restingHeartRate', 62), ...steady('hrv', 55) };
      const water = { glasses: 3, target: 8, date: TODAY };
      for (const key of METRIC_KEYS) {
        for (const gender of ['Male', 'Female', null]) {
          for (const sleepHours of [6.2, 7.8]) {
            const page = metricPage(key, { today: TODAY, recovery: { source: 'WHOOP', restingHeartRate: 68, hrv: 48, sleepHours }, history, age: 30, gender, hydration: water });
            expect(page).not.toHaveProperty('sources');
            expect(words(page).filter((w) => NAMED.test(w))).toEqual([]);
          }
        }
      }
    });

    it('are not in a table: a table is its title, introduction, columns and rows', () => {
      const heart = sectionOf(metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: 58 }), age: 30 }), 'by-age');
      expect(Object.keys(heart).sort()).toEqual(['columns', 'id', 'intro', 'rows', 'title']);
      const hrv = sectionOf(metricPage('hrv', { today: TODAY, recovery: { source: 'WHOOP', hrv: 45 }, age: 34 }), 'by-age');
      expect(Object.keys(hrv).sort()).toEqual(['columns', 'id', 'intro', 'rows', 'title']);
    });

    it('are not in a sentence under "For you": it is the sentence alone', () => {
      const page = metricPage('hydration', { today: TODAY, hydration: { glasses: 3, target: 8, date: TODAY }, gender: 'Female', age: 30 });
      expect(insightOf(page, 'goal').contexts).toEqual([FACTS.waterGuideline.text]);
      expect(insightOf(page, 'average').contexts).toEqual([FACTS.waterAverage.text]);
    });
  });
});

// Ten days ending today: 6 nights of 7.5 h, then 4 of 6 h; HRV higher on the long nights, resting heart rate lower.
function nightsOf() {
  const history = {};
  for (let i = 0; i < 10; i += 1) history[shiftDateKey(TODAY, -i)] = { sleepHours: i < 6 ? 7.5 : 6, hrv: i < 6 ? 60 : 50, restingHeartRate: i < 6 ? 60 : 66 };
  return history;
}

describe('the Heart page', () => {
  const recovery = apple({ restingHeartRate: 58.4, restingHeartRateAt: '2026-11-24T14:00:00Z' });

  it('shows the reading, where it came from, how it compares with the usual and with the age range', () => {
    const page = metricPage('heart', { today: TODAY, recovery, history: steady('restingHeartRate', 62), age: 30 });
    expect(page.title).toBe('Resting heart rate');
    expect(page.hero).toEqual({ value: '58', unit: 'bpm', caption: 'From Apple Health · today' });
    const usual = factOf(page, 'usual');
    expect(usual).toMatchObject({ label: 'Against your usual', value: '↓ 4 vs your usual 62', tone: 'good' });
    expect(factOf(page, 'range')).toMatchObject({ label: 'Typical, ages 26 to 35', value: '62 to 75 bpm' });
    expect(factOf(page, 'range-place').value).toBe('Below that range');
    expect(page.trend).toMatchObject({ title: 'Resting heart rate trend', unit: 'bpm', decimals: 0 });
    expect(page.trend.values).toEqual(readingByDay(steady('restingHeartRate', 62), 'restingHeartRate'));
  });

  describe('the age table', () => {
    const rows = (age) => sectionOf(metricPage('heart', { today: TODAY, recovery, age }), 'by-age')?.rows;

    it('marks the person\'s own age', () => {
      expect(rows(30).map((r) => r.current)).toEqual([false, true, false, false, false, false]);
      expect(rows(70).map((r) => r.current)).toEqual([false, false, false, false, false, true]);
      expect(rows(30)[1].cells).toEqual(['26 to 35', '69 bpm', '62 to 75 bpm']);
    });

    it('is there only when it has the person\'s row to mark: none with no age, or an age it has no range for', () => {
      expect(rows(null)).toBeUndefined();
      expect(rows(15)).toBeUndefined();
      expect(metricPage('heart', { today: TODAY }).sections).toEqual([]);
    });

    it('is introduced by the words and the page it came from', () => {
      const table = sectionOf(metricPage('heart', { today: TODAY, recovery, age: 30 }), 'by-age');
      expect(table).toMatchObject({ title: 'Typical resting heart rate by age', columns: ['Age', 'Average', 'Typical range'] });
      expect(table.intro).toMatch(/60 and 100 beats per minute/);
    });
  });

  it('says a reading inside the range is within it, and shows no range for an age it has none for', () => {
    const inside = metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: 66 }), age: 30 });
    expect(factOf(inside, 'range-place').value).toBe('Within that range');
    const above = metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: 80 }), age: 30 });
    expect(factOf(above, 'range-place').value).toBe('Above that range');
    const young = metricPage('heart', { today: TODAY, recovery, age: 16 });
    expect(factOf(young, 'range')).toBeUndefined();
    expect(factOf(young, 'range-place')).toBeUndefined();
  });

  it('shows the range for the age with no reading, but not where the reading sits', () => {
    const page = metricPage('heart', { today: TODAY, age: 30 });
    expect(factOf(page, 'range').value).toBe('62 to 75 bpm');
    expect(factOf(page, 'range-place')).toBeUndefined();
  });

  it('says when a wearable gave the reading and how old an Apple reading is', () => {
    const wearable = metricPage('heart', { today: TODAY, recovery: { source: 'WHOOP', restingHeartRate: 55 } });
    expect(wearable.hero.caption).toBe('From WHOOP · today');
    const untimed = metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: 55 }) });
    expect(untimed.hero.caption).toBe('Latest reading from Apple Health');
  });

  describe('a reading from an earlier day (Apple Health gives its latest sample, whatever day that is)', () => {
    const old = (at, extra = {}) => metricPage('heart', {
      today: TODAY, history: steady('restingHeartRate', 62), age: 30, recovery: apple({ restingHeartRate: 55, restingHeartRateAt: at, ...extra }),
    });

    it('is a dash, with no unit, and the caption says when the last one was and where it was from, but not what it was', () => {
      expect(old('2026-11-21T15:00:00Z').hero).toEqual({ value: NO_READING, unit: '', caption: 'No reading today. The last one was 3 days ago, from Apple Health.' });
      expect(old('2026-11-23T15:00:00Z').hero.caption).toBe('No reading today. The last one was yesterday, from Apple Health.');
      expect(old('2026-11-16T15:00:00Z').hero.caption).toBe('No reading today. The last one was Nov 16, from Apple Health.');
      expect(old('2025-12-07T15:00:00Z').hero.caption).toBe('No reading today. The last one was Dec 7, from Apple Health.');
      expect(old('2026-11-21T15:00:00Z').hero.caption).not.toMatch(/55/);
    });

    it('is not set against the usual or the range, which are still shown without it', () => {
      const page = old('2026-11-21T15:00:00Z');
      expect(factOf(page, 'usual')).toMatchObject({ label: 'Your usual', value: '62 bpm' });
      expect(factOf(page, 'range')).toMatchObject({ value: '62 to 75 bpm' });
      expect(factOf(page, 'range-place')).toBeUndefined();
      expect(sectionOf(page, 'by-age').rows.some((row) => row.current)).toBe(true); // the person's own age row is still marked
    });

    it('is from the source it came from, whatever the source is called', () => {
      const page = metricPage('heart', { today: TODAY, recovery: { source: 'Garmin Connect', restingHeartRate: 55, restingHeartRateAt: '2026-11-20T15:00:00Z' } });
      expect(page.hero).toEqual({ value: NO_READING, unit: '', caption: 'No reading today. The last one was 4 days ago, from Garmin Connect.' });
    });

    it('is shown as the reading when it is from today, when its day is not known, and when its day is later than today', () => {
      expect(old('2026-11-24T14:00:00Z').hero).toEqual({ value: '55', unit: 'bpm', caption: 'From Apple Health · today' });
      expect(metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: 55 }) }).hero.value).toBe('55');
      expect(old('2026-11-26T14:00:00Z').hero.value).toBe('55'); // a phone clock a day or two ahead is not an old reading
    });

    it('is not shown when the person\'s clock cannot say which day is today, but still does not call it today', () => {
      const page = metricPage('heart', { today: 'soon', recovery: apple({ restingHeartRate: 55, restingHeartRateAt: '2026-11-20T15:00:00Z' }) });
      expect(page.hero.value).toBe(NO_READING);
      expect(page.hero.caption).toBe('No reading today. The latest one is from Apple Health.');
    });

    it('says what a person with no reading at all sees: no reading yet, and to connect a device', () => {
      expect(metricPage('heart', { today: TODAY }).hero.caption).toBe('No reading yet. Connect a device to see yours.');
      expect(metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: null, restingHeartRateAt: '2026-11-20T15:00:00Z' }) }).hero.caption).toBe('No reading yet. Connect a device to see yours.');
    });
  });

  it('shows the usual alone with no reading, and says what it needs and how far along it is when there is none', () => {
    const noReading = metricPage('heart', { today: TODAY, history: steady('restingHeartRate', 62) });
    expect(factOf(noReading, 'usual')).toMatchObject({ label: 'Your usual', value: '62 bpm' });
    const noUsual = metricPage('heart', { today: TODAY, recovery, history: steady('restingHeartRate', 60, 5) });
    expect(factOf(noUsual, 'usual')).toMatchObject({ label: 'Your usual', value: NO_READING });
    expect(factOf(noUsual, 'usual').hint).toBe('Shows once there are 10 readings from the last 4 weeks (you have 5)');
    expect(factOf(metricPage('heart', { today: TODAY }), 'usual').hint).toBe('Shows once there are 10 readings from the last 4 weeks (you have 0)');
  });

  it('counts the readings of the whole 4 weeks toward the usual, not only the last 2', () => {
    const history = record('restingHeartRate', [60, 60, 60, 60, 60, 60], shiftDateKey(TODAY, -20));
    expect(factOf(metricPage('heart', { today: TODAY, recovery, history }), 'usual').hint).toBe('Shows once there are 10 readings from the last 4 weeks (you have 6)');
    const older = record('restingHeartRate', [60, 60, 60], shiftDateKey(TODAY, -29)); // before the 4 weeks: not counted
    expect(factOf(metricPage('heart', { today: TODAY, recovery, history: older }), 'usual').hint).toBe('Shows once there are 10 readings from the last 4 weeks (you have 0)');
  });

  it('turns away a reading that is zero, text or true', () => {
    for (const bad of [0, '0', 'abc', true, null, '']) {
      expect(metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: bad }) }).hero.value).toBe(NO_READING);
    }
  });

  describe('for you', () => {
    const wearable = (bpm, extra = {}) => ({ source: 'WHOOP', restingHeartRate: bpm, ...extra });

    it('links a reading above the usual to last night\'s sleep and today\'s water, from this person\'s own numbers', () => {
      const page = metricPage('heart', {
        today: TODAY, history: steady('restingHeartRate', 62), recovery: wearable(68, { sleepHours: 6.2 }), hydration: { glasses: 3, target: 8, date: TODAY },
      });
      expect(insightOf(page, 'above-usual')).toEqual({
        id: 'above-usual',
        text: 'Your resting heart rate is above your usual. Last night you slept 6.2 hours, and you are at 3 of 8 glasses of water so far today.',
        tone: null,
        contexts: [FACTS.heartPoorSleep.text, FACTS.heartDehydration.text],
      });
    });

    it('takes last night\'s sleep from the daily record when the source gives none', () => {
      const history = { ...steady('restingHeartRate', 62), [TODAY]: { sleepHours: 5.5 } };
      const page = metricPage('heart', { today: TODAY, history, recovery: wearable(68), hydration: { glasses: 8, target: 8, date: TODAY } });
      expect(insightOf(page, 'above-usual').text).toBe('Your resting heart rate is above your usual. Last night you slept 5.5 hours.');
    });

    it('leaves water out when there is no water record, and says nothing about a reading that is not from today', () => {
      const none = metricPage('heart', { today: TODAY, history: steady('restingHeartRate', 62), recovery: wearable(68, { sleepHours: 6 }), hydration: null });
      expect(insightOf(none, 'above-usual').text).toBe('Your resting heart rate is above your usual. Last night you slept 6.0 hours.');
      const old = metricPage('heart', {
        today: TODAY, history: steady('restingHeartRate', 62), hydration: { glasses: 0, target: 8, date: TODAY },
        recovery: apple({ restingHeartRate: 68, restingHeartRateAt: '2026-11-21T15:00:00Z', sleepHours: 5 }),
      });
      expect(insightOf(old, 'above-usual')).toBeUndefined();
      const untimed = metricPage('heart', { today: TODAY, history: steady('restingHeartRate', 62), recovery: apple({ restingHeartRate: 68, sleepHours: 5 }) });
      expect(insightOf(untimed, 'above-usual')).toBeUndefined();
    });

    it('does not hold last night\'s 7 hours against someone under 18', () => {
      const page = metricPage('heart', { today: TODAY, history: steady('restingHeartRate', 62), recovery: wearable(68, { sleepHours: 5 }), age: 16, hydration: { glasses: 8, target: 8, date: TODAY } });
      expect(insightOf(page, 'above-usual')).toBeUndefined();
    });

    it('says a 7-day average above 80, from the daily record', () => {
      const page = metricPage('heart', { today: TODAY, history: record('restingHeartRate', [82, 84, 83, 82]) });
      expect(insightOf(page, 'doctor').text).toBe('Your 7-day average is 83 bpm, from 4 readings.');
      expect(insightOf(page, 'doctor').contexts).toEqual([FACTS.heartDoctor.text]);
    });

    it('says a 7-day average above the range for the age, and not with no age', () => {
      const history = record('restingHeartRate', [77, 78, 77]);
      expect(insightOf(metricPage('heart', { today: TODAY, history, age: 30 }), 'above-range').text)
        .toBe('Your 7-day average of 77 bpm is above the typical range for ages 26 to 35 (62 to 75 bpm).');
      expect(insightOf(metricPage('heart', { today: TODAY, history }), 'above-range')).toBeUndefined();
    });

    it('sets the long nights against the short ones, and names the lowest and highest days', () => {
      const page = metricPage('heart', { today: TODAY, history: nightsOf(), age: 30 });
      expect(insightOf(page, 'sleep-link').text).toBe('On the 6 days you slept 7 hours or more, your resting heart rate averaged 60 bpm; on the 4 days you slept less, 66 bpm (last 4 weeks).');
      expect(insightOf(page, 'extremes').text).toBe('Over the last 4 weeks your lowest resting heart rate was 60 bpm (Nov 24) and your highest 66 bpm (Nov 18).');
      expect(page.insights.map((i) => i.id)).toEqual(['sleep-link', 'extremes']);
    });
  });
});

describe('the Sleep page', () => {
  it('shows last night against the 7 hours adults need, and the nights in the last week', () => {
    const history = record('sleepHours', [7.5, 6, 8, 5.5, 7, 7.2, 7.4], TODAY);
    const page = metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 7.4 }, history, age: 40 });
    expect(page.hero).toEqual({ value: '7.4', unit: 'h', caption: 'Last night · from Oura' });
    expect(factOf(page, 'against-7')).toMatchObject({ value: '7 hours or more', tone: 'good', hint: 'At least 7 hours a night is the figure for adults' });
    expect(factOf(page, 'nights').value).toBe('5 of 7 nights at 7 h or more');
    expect(page.trend).toMatchObject({ title: 'Sleep trend', unit: 'h', decimals: 1 });
    expect(page.trend.values).toEqual(readingByDay(history, 'sleepHours'));
  });

  it('says how far under 7 hours a night is', () => {
    const page = metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 6.2 } });
    expect(factOf(page, 'against-7')).toMatchObject({ value: '0.8 h under', tone: 'worse', hint: 'Under 7 hours counts as not enough for adults' });
  });

  it('judges a night by the number it shows: 6.96 is shown as 7.0 and is 7 hours', () => {
    const page = metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 6.96 } });
    expect(page.hero.value).toBe('7.0');
    expect(factOf(page, 'against-7').value).toBe('7 hours or more');
    const under = metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 6.94 } });
    expect(under.hero.value).toBe('6.9');
    expect(factOf(under, 'against-7').value).toBe('0.1 h under');
  });

  it('reads last night from the daily record when the source gives no sleep, as the Health tab does', () => {
    const page = metricPage('sleep', { today: TODAY, history: { [TODAY]: { sleepHours: 7.1 } } });
    expect(page.hero).toEqual({ value: '7.1', unit: 'h', caption: 'Last night · from your daily record' });
    expect(factOf(page, 'nights').value).toBe('1 of 1 night at 7 h or more');
  });

  it('counts only the last 7 nights that have a reading', () => {
    const history = record('sleepHours', [9, 9, 9, 6, 6], TODAY); // today and 4 days back
    record('sleepHours', [9, 9], shiftDateKey(TODAY, -8), history); // older than a week: not counted
    const page = metricPage('sleep', { today: TODAY, history });
    expect(factOf(page, 'nights').value).toBe('3 of 5 nights at 7 h or more');
  });

  it('shows a dash and nothing to compare with no sleep', () => {
    const page = metricPage('sleep', { today: TODAY });
    expect(page.hero.value).toBe(NO_READING);
    expect(page.facts.map((f) => f.id)).toEqual(['usual']);
    expect(factOf(page, 'usual')).toMatchObject({ label: 'Your usual', value: NO_READING, hint: 'Shows once there are 10 readings from the last 4 weeks (you have 0)' });
  });

  it('does not hold the 7 hours for adults against a person under 18', () => {
    const page = metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 5 }, history: record('sleepHours', [5, 5, 5]), age: 16 });
    expect(page.facts.map((f) => f.id)).toEqual(['usual']);
    expect(page.insights).toEqual([]);
    expect(page.notes).toEqual(['The 7 hour figure is for adults, so it is not compared with your sleep.']);
    const adult = metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 5 }, age: 18 });
    expect(factOf(adult, 'against-7')).toBeDefined();
    expect(adult.notes).toEqual([]);
  });

  describe('against the person\'s usual', () => {
    const usualOf = (hours) => factOf(metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: hours }, history: steady('sleepHours', 7) }), 'usual');

    it('says longer than usual is better and shorter is worse, in tenths of an hour', () => {
      expect(usualOf(7.4)).toMatchObject({ label: 'Against your usual', value: '↑ 0.4 h vs your usual 7.0', tone: 'good', hint: 'Your usual is the average of the last 4 weeks' });
      expect(usualOf(6.2)).toMatchObject({ value: '↓ 0.8 h vs your usual 7.0', tone: 'worse' });
    });

    it('says about the usual for a night that matches it as shown', () => {
      expect(usualOf(7.04)).toMatchObject({ value: 'About your usual', tone: 'same' });
    });

    it('shows the usual alone with no reading, and not a usual from fewer than 10 nights', () => {
      expect(factOf(metricPage('sleep', { today: TODAY, history: steady('sleepHours', 7) }), 'usual')).toMatchObject({ label: 'Your usual', value: '7.0 h' });
      const few = factOf(metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 7.4 }, history: steady('sleepHours', 7, 9) }), 'usual');
      expect(few).toMatchObject({ value: NO_READING, hint: 'Shows once there are 10 readings from the last 4 weeks (you have 9)' });
    });

    it('is made from the nights before today, never including it', () => {
      const history = { ...steady('sleepHours', 7), [TODAY]: { sleepHours: 3 } };
      expect(factOf(metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 3 }, history }), 'usual').value).toBe('↓ 4.0 h vs your usual 7.0');
    });
  });

  describe('for you', () => {
    it('adds up the nights short of 7 hours in the last week, with the page it came from', () => {
      const page = metricPage('sleep', { today: TODAY, history: record('sleepHours', [6, 7.5, 5.5]) });
      expect(insightOf(page, 'shortfall').text).toBe('Across your last 3 nights you were 2.5 hours short of 7 hours a night, in total. Your shortest night was 5.5 hours (Nov 23).');
      expect(insightOf(page, 'shortfall').contexts).toEqual([FACTS.sleepNeed.text, FACTS.sleepCommon.text]);
    });

    it('links the nights to HRV and resting heart rate, for an adult with ages unknown too', () => {
      const page = metricPage('sleep', { today: TODAY, history: nightsOf() });
      expect(page.insights.map((i) => i.id)).toEqual(['shortfall', 'hrv-link', 'heart-link', 'extremes']);
      expect(insightOf(page, 'hrv-link').contexts).toEqual([FACTS.hrvSleep.text]);
      expect(insightOf(page, 'heart-link').contexts).toEqual([FACTS.heartPoorSleep.text]);
    });
  });
});

describe('the Resting HRV page', () => {
  it('compares a wearable\'s RMSSD with the range for the age', () => {
    const page = metricPage('hrv', { today: TODAY, recovery: { source: 'WHOOP', hrv: 45.4 }, history: steady('hrv', 50), age: 34 });
    expect(page.title).toBe('Resting HRV');
    expect(page.subtitle).toBe('RMSSD');
    expect(page.hero).toEqual({ value: '45', unit: 'ms', caption: 'From WHOOP · today' });
    expect(factOf(page, 'usual')).toMatchObject({ value: '↓ 5 vs your usual 50', tone: 'worse' });
    expect(factOf(page, 'range')).toMatchObject({ label: 'Typical, ages 30 to 39', value: '35 to 70 ms', hint: 'RMSSD, rough population averages' });
    expect(factOf(page, 'range-place').value).toBe('Within that range');
    expect(sectionOf(page, 'by-age').rows.map((r) => r.current)).toEqual([false, true, false, false, false]);
    expect(sectionOf(page, 'by-age')).toMatchObject({ title: 'Typical HRV by age (RMSSD)', columns: ['Age', 'Typical RMSSD'] });
    expect(page.trend).toMatchObject({ title: 'HRV (RMSSD) trend', unit: 'ms', decimals: 0 });
    expect(page.notes).toEqual([]);
  });

  it('does not set Apple Health\'s SDNN against the RMSSD ranges, and says why', () => {
    const page = metricPage('hrv', { today: TODAY, recovery: apple({ hrv: 52, hrvAt: '2026-11-24T10:00:00Z' }), history: steady('hrv', 50), age: 34 });
    expect(page.subtitle).toBe('SDNN');
    expect(page.trend.title).toBe('HRV (SDNN) trend');
    expect(factOf(page, 'range')).toBeUndefined();
    expect(factOf(page, 'range-place')).toBeUndefined();
    expect(sectionOf(page, 'by-age')).toBeUndefined();
    expect(page.notes).toEqual(['Your reading is SDNN, which is how Apple Health records HRV. The age ranges on this page are RMSSD, so they are not compared with it.']);
    // Still compared with the person's own usual: same measure, same device.
    expect(factOf(page, 'usual').value).toBe('↑ 2 vs your usual 50');
  });

  describe('a reading from an earlier day', () => {
    const old = (at, extra = {}) => metricPage('hrv', {
      today: TODAY, history: steady('hrv', 50), age: 34, recovery: { source: 'WHOOP', hrv: 52, hrvAt: at, ...extra },
    });

    it('is a dash, with no unit, and the caption says when the last one was and where it was from, but not what it was', () => {
      expect(old('2026-11-21T15:00:00Z').hero).toEqual({ value: NO_READING, unit: '', caption: 'No reading today. The last one was 3 days ago, from WHOOP.' });
      expect(old('2025-12-07T15:00:00Z').hero.caption).toBe('No reading today. The last one was Dec 7, from WHOOP.');
      expect(old('2026-11-21T15:00:00Z').hero.caption).not.toMatch(/52/);
    });

    it('is not set against the usual, and has no note about SDNN, which was about a reading that is not shown', () => {
      const page = metricPage('hrv', { today: TODAY, history: steady('hrv', 50), recovery: apple({ hrv: 52, hrvAt: '2026-11-21T15:00:00Z' }), age: 34 });
      expect(page.hero.value).toBe(NO_READING);
      expect(page.notes).toEqual([]);
      expect(factOf(page, 'usual')).toMatchObject({ label: 'Your usual', value: '50 ms' });
      expect(factOf(page, 'range-place')).toBeUndefined();
    });

    it('is not set against the range, which is still shown without it', () => {
      const page = old('2026-11-21T15:00:00Z');
      expect(factOf(page, 'range')).toMatchObject({ value: '35 to 70 ms' });
      expect(factOf(page, 'range-place')).toBeUndefined();
    });

    it('is shown as the reading when it is from today, and the caption names its day', () => {
      expect(old('2026-11-24T14:00:00Z').hero).toEqual({ value: '52', unit: 'ms', caption: 'From WHOOP · today' });
    });

    it('is not said to be "this reading" in "For you", which is said of today\'s reading', () => {
      expect(insightOf(old('2026-11-24T14:00:00Z', { hrv: 30 }), 'swing').text).toBe('This reading is 40% below your usual of 50 ms.');
      expect(insightOf(old('2026-11-21T15:00:00Z', { hrv: 30 }), 'swing')).toBeUndefined();
    });
  });

  it('has no note for an SDNN source with no reading, and no range for a source it cannot name', () => {
    expect(metricPage('hrv', { today: TODAY, recovery: apple({}) }).notes).toEqual([]);
    const unnamed = metricPage('hrv', { today: TODAY, recovery: { hrv: 50 }, age: 34 });
    expect(unnamed.subtitle).toBe('');
    expect(unnamed.trend.title).toBe('HRV trend');
    expect(factOf(unnamed, 'range')).toBeUndefined();
  });

  it('has no range or table for an age under 20', () => {
    const page = metricPage('hrv', { today: TODAY, recovery: { source: 'WHOOP', hrv: 70 }, age: 19 });
    expect(factOf(page, 'range')).toBeUndefined();
    expect(sectionOf(page, 'by-age')).toBeUndefined();
    expect(factOf(metricPage('hrv', { today: TODAY, recovery: { source: 'WHOOP', hrv: 70 }, age: 20 }), 'range').value).toBe('40 to 80 ms');
  });

  it('adds the sentence about women to the range, for a woman only', () => {
    const woman = metricPage('hrv', { today: TODAY, recovery: { source: 'WHOOP', hrv: 45 }, age: 34, gender: 'Female' });
    expect(factOf(woman, 'range').hint).toBe('RMSSD, rough population averages. Women often have different patterns than men.');
    for (const gender of ['Male', 'Prefer not to say', null]) {
      expect(factOf(metricPage('hrv', { today: TODAY, recovery: { source: 'WHOOP', hrv: 45 }, age: 34, gender }), 'range').hint).toBe('RMSSD, rough population averages');
    }
    expect(factOf(metricPage('hrv', { today: TODAY, recovery: { source: 'WHOOP', hrv: 45 }, gender: 'Female' }), 'range')).toBeUndefined(); // no range, so no sentence
  });

  describe('for you', () => {
    // 25 days of 55, then 50, 51 and today's 49: the usual for today is 55 and the last 3 days are below it.
    const history = record('hrv', Array(25).fill(55), shiftDateKey(TODAY, -3));
    record('hrv', [50, 51, 49], TODAY, history);
    const recovery = { source: 'WHOOP', hrv: 49 };

    it('says how far the reading is from the usual, and the days in a row below it', () => {
      const page = metricPage('hrv', { today: TODAY, recovery, history });
      expect(insightOf(page, 'swing').text).toBe('This reading is 10% below your usual of 55 ms.');
      expect(insightOf(page, 'low-streak')).toMatchObject({ text: 'Your HRV has been below your usual of 55 ms for 3 days in a row.', tone: 'worse' });
      expect(insightOf(page, 'swing').contexts).toEqual([FACTS.hrvSwing.text]);
    });

    it('sets the days after training against the others, from the logged workouts, runs and hikes', () => {
      const trained = [-14, -12, -10, -8].map((n) => shiftDateKey(TODAY, n));
      const dailyLoad = Object.fromEntries(trained.map((d) => [d, 250]));
      const withLoad = {};
      for (let i = 0; i <= 14; i += 1) withLoad[shiftDateKey(TODAY, -i)] = { hrv: trained.includes(shiftDateKey(TODAY, -i - 1)) ? 50 : 60 };
      const page = metricPage('hrv', { today: TODAY, history: withLoad, dailyLoad });
      expect(insightOf(page, 'training-link').text).toBe('On the 4 days after you trained, your HRV averaged 50 ms; on the 11 days after a day with no workout, run or hike logged, 60 ms (last 4 weeks).');
      expect(insightOf(metricPage('hrv', { today: TODAY, history: withLoad }), 'training-link')).toBeUndefined();
    });

    it('does not hold the 7 hours against someone under 18', () => {
      const page = metricPage('hrv', { today: TODAY, history: nightsOf(), recovery: { source: 'WHOOP', hrv: 60 }, age: 16 });
      expect(insightOf(page, 'sleep-link')).toBeUndefined();
      expect(insightOf(metricPage('hrv', { today: TODAY, history: nightsOf(), recovery: { source: 'WHOOP', hrv: 60 }, age: 30 }), 'sleep-link')).toBeDefined();
    });
  });
});

describe('the Hydration page', () => {
  it('shows today in glasses and in millilitres, against the guideline for a man', () => {
    const page = metricPage('hydration', { today: TODAY, hydration: { glasses: 3, target: 8, date: TODAY }, gender: 'Male', age: 30 });
    expect(page.hero).toEqual({ value: '3 / 8', unit: 'glasses', caption: '750 ml of 2,000 ml today' });
    expect(factOf(page, 'guideline-male')).toMatchObject({
      label: 'Guideline for men 19 and over',
      value: '101 fl oz (2,987 ml)',
      hint: 'From drinks; 125 fl oz counting the water in food. Not a hard minimum',
    });
    expect(factOf(page, 'guideline-female')).toBeUndefined();
    expect(page.facts.map((f) => f.id)).toEqual(['guideline-male']);
    expect(page.sections).toEqual([]);
  });

  it('shows the guideline for a woman', () => {
    const page = metricPage('hydration', { today: TODAY, hydration: { glasses: 8, target: 8 }, gender: 'Female', age: 30 });
    expect(factOf(page, 'guideline-female')).toMatchObject({
      label: 'Guideline for women 19 and over', value: '74 fl oz (2,188 ml)', hint: 'From drinks; 91 fl oz counting the water in food. Not a hard minimum',
    });
  });

  it('shows both guidelines when the gender is not known, and does not hold either against the goal', () => {
    for (const gender of [null, undefined, 'Prefer not to say']) {
      const page = metricPage('hydration', { today: TODAY, gender, age: 30 });
      expect(page.facts.map((f) => f.id)).toEqual(['guideline-female', 'guideline-male']);
      expect(page.insights.map((i) => i.id)).not.toContain('goal');
    }
  });

  it('shows no guideline for someone under 19, and says the figures are for adults', () => {
    const page = metricPage('hydration', { today: TODAY, gender: 'Male', age: 16 });
    expect(page.facts).toEqual([]);
    expect(page.notes).toContain('The guideline figures are for adults 19 and over, so none is shown against your water.');
    expect(metricPage('hydration', { today: TODAY, gender: 'Male', age: 30 }).notes).toEqual(['The app keeps today\'s total only, so there is no history chart for hydration yet.']);
  });

  it('says there is no history chart, because the app keeps today\'s total only', () => {
    const page = metricPage('hydration', { today: TODAY });
    expect(page.trend).toBeNull();
    expect(page.notes).toContain('The app keeps today\'s total only, so there is no history chart for hydration yet.');
  });

  it('reads a missing or odd store the way the Home tile does: 0 glasses of 8', () => {
    for (const hydration of [null, undefined, {}, { glasses: 'x', target: 0 }, { glasses: null, target: null }]) {
      const page = metricPage('hydration', { today: TODAY, hydration });
      expect(page.hero).toEqual({ value: '0 / 8', unit: 'glasses', caption: '0 ml of 2,000 ml today' });
    }
    expect(metricPage('hydration', { today: TODAY, hydration: { glasses: 5, target: 10 } }).hero.caption).toBe('1,250 ml of 2,500 ml today');
  });

  it('does not count another day\'s water as today\'s', () => {
    const page = metricPage('hydration', { today: TODAY, hydration: { glasses: 5, target: 8, date: '2026-11-23' } });
    expect(page.hero).toEqual({ value: '0 / 8', unit: 'glasses', caption: '0 ml of 2,000 ml today' });
    expect(metricPage('hydration', { today: TODAY, hydration: { glasses: 5, target: 8, date: TODAY } }).hero.value).toBe('5 / 8');
  });

  describe('for you', () => {
    const water = { glasses: 3, target: 8, date: TODAY };

    it('sets the goal against the person\'s own guideline, and what has been logged', () => {
      const page = metricPage('hydration', { today: TODAY, hydration: water, gender: 'Female', age: 30 });
      expect(page.insights.map((i) => i.id)).toEqual(['goal', 'average']);
      expect(insightOf(page, 'goal').text).toBe('Your goal of 2,000 ml is 188 ml under the 2,188 ml guideline for women 19 and over, which counts all drinks.');
      expect(insightOf(page, 'average')).toMatchObject({ text: 'You have logged 750 ml so far today.', contexts: [FACTS.waterAverage.text] });
      const man = metricPage('hydration', { today: TODAY, hydration: water, gender: 'Male', age: 30 });
      expect(insightOf(man, 'goal').text).toBe('Your goal of 2,000 ml is 987 ml under the 2,987 ml guideline for men 19 and over, which counts all drinks.');
    });

    it('says when a workout, run or hike is logged today, and not for one on another day', () => {
      const page = metricPage('hydration', { today: TODAY, hydration: water, dailyLoad: { [TODAY]: 320 } });
      expect(insightOf(page, 'workout').text).toBe('You have a workout, run or hike logged today.');
      expect(insightOf(metricPage('hydration', { today: TODAY, hydration: water, dailyLoad: { [shiftDateKey(TODAY, -1)]: 320 } }), 'workout')).toBeUndefined();
      expect(insightOf(metricPage('hydration', { today: TODAY, hydration: water, dailyLoad: { [TODAY]: 0 } }), 'workout')).toBeUndefined();
    });

    it('links a resting heart rate above the usual, and an HRV below it, to water under the goal', () => {
      const history = { ...steady('restingHeartRate', 62), ...Object.fromEntries(Object.entries(steady('hrv', 55)).map(([d, v]) => [d, { ...(steady('restingHeartRate', 62)[d]), ...v }])) };
      const both = metricPage('hydration', { today: TODAY, hydration: water, history, recovery: { source: 'WHOOP', restingHeartRate: 68, hrv: 48 } });
      expect(insightOf(both, 'readings').text).toBe('Today your resting heart rate is above your usual and your HRV is below your usual, and you are at 3 of 8 glasses so far.');
      expect(insightOf(both, 'readings').contexts).toEqual([FACTS.heartDehydration.text, FACTS.hrvDehydration.text]);
      const heartOnly = metricPage('hydration', { today: TODAY, hydration: water, history, recovery: { source: 'WHOOP', restingHeartRate: 68, hrv: 60 } });
      expect(insightOf(heartOnly, 'readings').text).toBe('Today your resting heart rate is above your usual, and you are at 3 of 8 glasses so far.');
      const fine = metricPage('hydration', { today: TODAY, hydration: water, history, recovery: { source: 'WHOOP', restingHeartRate: 58, hrv: 60 } });
      expect(insightOf(fine, 'readings')).toBeUndefined();
      const done = metricPage('hydration', { today: TODAY, hydration: { glasses: 8, target: 8, date: TODAY }, history, recovery: { source: 'WHOOP', restingHeartRate: 68, hrv: 48 } });
      expect(insightOf(done, 'readings')).toBeUndefined();
    });

    it('does not link a reading from another day to today\'s water', () => {
      const old = apple({ restingHeartRate: 70, restingHeartRateAt: '2026-11-20T15:00:00Z' });
      const page = metricPage('hydration', { today: TODAY, hydration: water, history: steady('restingHeartRate', 62), recovery: old });
      expect(insightOf(page, 'readings')).toBeUndefined();
    });
  });
});
