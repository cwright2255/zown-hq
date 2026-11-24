// What a detail page shows (lib/metricDetail.js). jest.global-setup.js pins the zone to America/New_York. Today in these tests is
// Tuesday 24 November 2026.
import { metricPage, ageOf, bandFor, placement, waterGuidelines, NO_READING } from '../lib/metricDetail';
import { HEART_BY_AGE, METRIC_KEYS, SOURCES } from '../lib/metricInfo';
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

  it('draws every page with nothing at all, with a dash and no made-up comparison', () => {
    for (const key of METRIC_KEYS) {
      const page = metricPage(key, { today: TODAY });
      expect(page.key).toBe(key);
      expect(page.title).toBeTruthy();
      expect(page.disclaimer).toMatch(/not medical advice/i);
      expect(page.sections.length).toBeGreaterThan(0);
      expect(page.sources.length).toBeGreaterThan(0);
      if (key !== 'hydration') {
        expect(page.hero.value).toBe(NO_READING);
        expect(page.hero.unit).toBe('');
        expect(page.hero.caption).toMatch(/No .*yet/);
        expect(page.facts.map((f) => f.id)).not.toContain('range');
      }
    }
  });

  it('gives each page its own sources, with a link', () => {
    for (const key of METRIC_KEYS) {
      const { sources } = metricPage(key, { today: TODAY });
      for (const s of sources) {
        expect(SOURCES[s.key].url).toBe(s.url);
        expect(s.url).toMatch(/^https:\/\//);
        expect(s.name).toBeTruthy();
      }
    }
    expect(metricPage('heart', { today: TODAY }).sources.map((s) => s.key)).toEqual(['cora']);
    expect(metricPage('hrv', { today: TODAY }).sources.map((s) => s.key)).toEqual(['myhrv']);
    expect(metricPage('sleep', { today: TODAY }).sources.map((s) => s.key)).toEqual(['cdcSleep', 'sleepFoundation', 'cora', 'myhrv']);
    expect(metricPage('hydration', { today: TODAY }).sources.map((s) => s.key)).toEqual(['hydrate', 'cdcWater', 'cora', 'myhrv', 'clevelandClinic']);
  });

  it('turns the names of the pages a block came from into the names to show', () => {
    const raises = sectionOf(metricPage('heart', { today: TODAY }), 'raises');
    expect(raises.by).toEqual(['Cora Health']);
    const need = sectionOf(metricPage('sleep', { today: TODAY }), 'need');
    expect(need.items.map((i) => i.by)).toEqual(['CDC', 'Sleep Foundation']);
    expect(need.by).toBeUndefined();
  });
});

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

  it('marks the person\'s own age in the table, and no row without an age', () => {
    const rows = (age) => sectionOf(metricPage('heart', { today: TODAY, recovery, age }), 'by-age').rows;
    expect(rows(30).map((r) => r.current)).toEqual([false, true, false, false, false, false]);
    expect(rows(70).map((r) => r.current)).toEqual([false, false, false, false, false, true]);
    expect(rows(null).some((r) => r.current)).toBe(false);
    expect(rows(15).some((r) => r.current)).toBe(false);
    expect(rows(30)[1].cells).toEqual(['26 to 35', '69 bpm', '62 to 75 bpm']);
    expect(sectionOf(metricPage('heart', { today: TODAY }), 'by-age').columns).toEqual(['Age', 'Average', 'Typical range']);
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
    const old = metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: 55, restingHeartRateAt: '2026-11-21T15:00:00Z' }) });
    expect(old.hero.caption).toBe('From Apple Health · 3 days ago');
    const untimed = metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: 55 }) });
    expect(untimed.hero.caption).toBe('Latest reading from Apple Health');
  });

  it('compares an older reading with what came before it, not with the days since', () => {
    const history = { ...steady('restingHeartRate', 60, 28) };
    // 5 days of 90 after the old reading must not count toward its usual.
    record('restingHeartRate', [90, 90, 90], TODAY, history);
    const page = metricPage('heart', {
      today: TODAY, history, recovery: apple({ restingHeartRate: 61, restingHeartRateAt: '2026-11-17T12:00:00Z' }),
    });
    expect(factOf(page, 'usual').value).toBe('↑ 1 vs your usual 60');
    expect(factOf(page, 'usual').tone).toBe('worse');
  });

  it('shows the usual alone with no reading, and says what it needs when there is none', () => {
    const noReading = metricPage('heart', { today: TODAY, history: steady('restingHeartRate', 62) });
    expect(factOf(noReading, 'usual')).toMatchObject({ label: 'Your usual', value: '62 bpm' });
    const noUsual = metricPage('heart', { today: TODAY, recovery, history: steady('restingHeartRate', 62, 5) });
    expect(factOf(noUsual, 'usual')).toMatchObject({ label: 'Your usual', value: NO_READING });
    expect(factOf(noUsual, 'usual').hint).toBe('Shows once there are 10 readings from the last 4 weeks');
  });

  it('turns away a reading that is zero, text or true', () => {
    for (const bad of [0, '0', 'abc', true, null, '']) {
      expect(metricPage('heart', { today: TODAY, recovery: apple({ restingHeartRate: bad }) }).hero.value).toBe(NO_READING);
    }
  });
});

describe('the Sleep page', () => {
  it('shows last night against the 7 hours adults need, and the nights in the last week', () => {
    const history = record('sleepHours', [7.5, 6, 8, 5.5, 7, 7.2, 7.4], TODAY);
    const page = metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 7.4 }, history, age: 40 });
    expect(page.hero).toEqual({ value: '7.4', unit: 'h', caption: 'Last night · from Oura' });
    expect(factOf(page, 'against-7')).toMatchObject({ value: '7 hours or more', tone: 'good' });
    expect(factOf(page, 'nights').value).toBe('5 of 7 nights at 7 h or more');
    expect(page.trend).toMatchObject({ title: 'Sleep trend', unit: 'h', decimals: 1 });
    expect(page.trend.values).toEqual(readingByDay(history, 'sleepHours'));
  });

  it('says how far under 7 hours a night is', () => {
    const page = metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 6.2 } });
    expect(factOf(page, 'against-7')).toMatchObject({ value: '0.8 h under', tone: 'worse' });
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

  it('shows a dash with no sleep and no comparison', () => {
    const page = metricPage('sleep', { today: TODAY });
    expect(page.hero.value).toBe(NO_READING);
    expect(page.facts).toEqual([]);
  });

  it('does not hold the 7 hours for adults against a person under 18', () => {
    const page = metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 5 }, history: record('sleepHours', [5, 5, 5]), age: 16 });
    expect(page.facts).toEqual([]);
    expect(page.notes).toEqual(['The 7 hour figure is for adults, so it is not compared with your sleep.']);
    const adult = metricPage('sleep', { today: TODAY, recovery: { source: 'Oura', sleepHours: 5 }, age: 18 });
    expect(factOf(adult, 'against-7')).toBeDefined();
    expect(adult.notes).toEqual([]);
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
    expect(page.trend).toMatchObject({ title: 'HRV (RMSSD) trend', unit: 'ms', decimals: 0 });
    expect(page.notes).toEqual([]);
  });

  it('does not set Apple Health\'s SDNN against the RMSSD ranges, and says why', () => {
    const page = metricPage('hrv', { today: TODAY, recovery: apple({ hrv: 52, hrvAt: '2026-11-24T10:00:00Z' }), history: steady('hrv', 50), age: 34 });
    expect(page.subtitle).toBe('SDNN');
    expect(page.trend.title).toBe('HRV (SDNN) trend');
    expect(factOf(page, 'range')).toBeUndefined();
    expect(factOf(page, 'range-place')).toBeUndefined();
    expect(sectionOf(page, 'by-age').rows.some((r) => r.current)).toBe(false);
    expect(page.notes).toEqual(['Your reading is SDNN, which is how Apple Health records HRV. The age ranges on this page are RMSSD, so they are not compared with it.']);
    // Still compared with the person's own usual: same measure, same device.
    expect(factOf(page, 'usual').value).toBe('↑ 2 vs your usual 50');
  });

  it('has no note for an SDNN source with no reading, and no range for a source it cannot name', () => {
    expect(metricPage('hrv', { today: TODAY, recovery: apple({}) }).notes).toEqual([]);
    const unnamed = metricPage('hrv', { today: TODAY, recovery: { hrv: 50 }, age: 34 });
    expect(unnamed.subtitle).toBe('');
    expect(unnamed.trend.title).toBe('HRV trend');
    expect(factOf(unnamed, 'range')).toBeUndefined();
  });

  it('has no range for an age under 20', () => {
    const page = metricPage('hrv', { today: TODAY, recovery: { source: 'WHOOP', hrv: 70 }, age: 19 });
    expect(factOf(page, 'range')).toBeUndefined();
    expect(sectionOf(page, 'by-age').rows.some((r) => r.current)).toBe(false);
    expect(sectionOf(page, 'by-age').columns).toEqual(['Age', 'Typical RMSSD']);
    expect(factOf(metricPage('hrv', { today: TODAY, recovery: { source: 'WHOOP', hrv: 70 }, age: 20 }), 'range').value).toBe('40 to 80 ms');
  });
});

describe('the Hydration page', () => {
  it('shows today in glasses and in millilitres, against the guideline for a man', () => {
    const page = metricPage('hydration', { today: TODAY, hydration: { glasses: 3, target: 8, date: TODAY }, gender: 'Male', age: 30 });
    expect(page.hero).toEqual({ value: '3 / 8', unit: 'glasses', caption: '750 ml of 2,000 ml today' });
    expect(factOf(page, 'guideline-male')).toMatchObject({ label: 'Guideline for men 19 and over', value: '101 fl oz (2,987 ml)' });
    expect(factOf(page, 'guideline-female')).toBeUndefined();
    expect(factOf(page, 'us-average')).toMatchObject({ value: '44 fl oz (1,301 ml)', hint: 'CDC, 2015 to 2018' });
    expect(sectionOf(page, 'guideline').rows.map((r) => r.current)).toEqual([false, true]);
  });

  it('shows the guideline for a woman', () => {
    const page = metricPage('hydration', { today: TODAY, hydration: { glasses: 8, target: 8 }, gender: 'Female', age: 30 });
    expect(factOf(page, 'guideline-female')).toMatchObject({ label: 'Guideline for women 19 and over', value: '74 fl oz (2,188 ml)' });
    expect(sectionOf(page, 'guideline').rows.map((r) => r.current)).toEqual([true, false]);
    expect(sectionOf(page, 'guideline').rows[0].cells).toEqual(['Women 19 and over', '74 fl oz (9 cups)', '91 fl oz']);
    expect(sectionOf(page, 'guideline').rows[1].cells).toEqual(['Men 19 and over', '101 fl oz (13 cups)', '125 fl oz']);
  });

  it('shows both guidelines and marks neither when the gender is not known', () => {
    for (const gender of [null, undefined, 'Prefer not to say']) {
      const page = metricPage('hydration', { today: TODAY, gender, age: 30 });
      expect(page.facts.map((f) => f.id)).toEqual(['guideline-female', 'guideline-male', 'us-average']);
      expect(sectionOf(page, 'guideline').rows.some((r) => r.current)).toBe(false);
    }
  });

  it('shows no guideline for someone under 19, and says the figures are for adults', () => {
    const page = metricPage('hydration', { today: TODAY, gender: 'Male', age: 16 });
    expect(page.facts.map((f) => f.id)).toEqual(['us-average']);
    expect(page.notes).toContain('The guideline figures on this page are for adults 19 and over.');
    expect(metricPage('hydration', { today: TODAY, gender: 'Male', age: 30 }).notes).not.toContain('The guideline figures on this page are for adults 19 and over.');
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

  it('has the blood test block with its general ranges', () => {
    const blood = sectionOf(metricPage('hydration', { today: TODAY }), 'blood');
    expect(blood.columns).toEqual(['Test', 'General range']);
    expect(blood.rows.map((r) => r.cells)).toEqual([
      ['Sodium', '136 to 144 mmol/L'],
      ['Chloride', '98 to 107 mmol/L'],
      ['BUN', '7 to 21 mg/dL'],
      ['Creatinine', '0.58 to 0.96 mg/dL'],
    ]);
    expect(blood.rows.some((r) => r.current)).toBe(false);
    expect(blood.note).toBe('Labs may use different ranges.');
    expect(blood.intro).toMatch(/does not measure any of these/);
  });
});
