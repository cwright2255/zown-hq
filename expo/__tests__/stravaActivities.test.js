// What the Strava activities screen shows and says (lib/stravaActivities.js), and how the app asks for the activities
// (services/stravaActivityService.js). Tests run in New York time.
import {
  DAYS_PER_PAGE, MOST_PAGES, PRIVATE_NOTE, POWERED_BY, pageDays, cleanActivities, mergeActivities, groupByDay, dayHeading, timeOfDay,
  activityLine, stravaErrorText,
} from '../lib/stravaActivities';
import * as callProxyModule from '../services/callProxy';
import { fetchStravaActivities } from '../services/stravaActivityService';

const NOW = new Date('2026-12-13T15:00:00-05:00'); // Sun 13 Dec, 3 PM in New Jersey

const act = (extra) => ({
  id: '2026-12-13T12:00:00.000Z', type: 'Running', start: '2026-12-13T12:00:00.000Z', durationSeconds: 1800, distanceMeters: 5000,
  calories: 310, avgHeartRate: 152, maxHeartRate: 176, ...extra,
});

describe('the words that go with Strava\'s data', () => {
  it('say it is private, and credit Strava in the words its brand rules ask for', () => {
    expect(PRIVATE_NOTE).toBe('Only you can see these. Zown does not use them for XP, challenges, leaderboards, sharing or Coach Z.');
    expect(POWERED_BY).toBe('Powered by Strava');
  });
});

describe('pageDays', () => {
  it('is the last 14 days as the person lives them, newest first', () => {
    const days = pageDays(0, NOW);
    expect(days).toHaveLength(DAYS_PER_PAGE);
    expect(days[0]).toBe('2026-12-13');
    expect(days[13]).toBe('2026-11-30');
  });

  it('goes back another 14 days a page, with no day twice', () => {
    const all = [0, 1, 2].flatMap((p) => pageDays(p, NOW));
    expect(new Set(all).size).toBe(42);
    expect(pageDays(1, NOW)[0]).toBe('2026-11-29');
  });

  it('uses the person\'s own day: late in the evening in New Jersey it is still today', () => {
    expect(pageDays(0, new Date('2026-12-13T23:30:00-05:00'))[0]).toBe('2026-12-13');
  });

  it('treats a bad page as the first', () => {
    expect(pageDays(-3, NOW)[0]).toBe('2026-12-13');
    expect(pageDays('x', NOW)[0]).toBe('2026-12-13');
  });

  it('stays inside what the server accepts: the furthest page is no more than 120 days back and no request over 31 days', () => {
    expect(DAYS_PER_PAGE).toBeLessThanOrEqual(31);
    expect(MOST_PAGES * DAYS_PER_PAGE).toBeLessThanOrEqual(120);
  });
});

describe('cleanActivities', () => {
  it('keeps what the screen uses, newest first', () => {
    const out = cleanActivities([act({ id: 'a', start: '2026-12-12T09:00:00Z' }), act()]);
    expect(out.map((a) => a.start)).toEqual(['2026-12-13T12:00:00.000Z', '2026-12-12T09:00:00.000Z']);
    expect(Object.keys(out[0]).sort()).toEqual(['avgHeartRate', 'calories', 'distanceMeters', 'durationSeconds', 'id', 'maxHeartRate', 'start', 'type']);
  });

  it('leaves out what is not an activity, or has no start, or has neither a time nor a distance, or is there twice', () => {
    const out = cleanActivities([
      null, 'x', 5, {}, act({ id: 5 }), act({ start: 'nope' }), act({ start: undefined }),
      act({ id: 'none', durationSeconds: null, distanceMeters: null }), act({ id: 'dup' }), act({ id: 'dup' }),
    ]);
    expect(out.map((a) => a.id)).toEqual(['dup']);
    expect(cleanActivities(undefined)).toEqual([]);
    expect(cleanActivities({})).toEqual([]);
  });

  it('shows no number that cannot be right', () => {
    const [a] = cleanActivities([act({ calories: -1, avgHeartRate: 999, maxHeartRate: 'x', distanceMeters: NaN })]);
    expect(a).toMatchObject({ calories: null, avgHeartRate: null, maxHeartRate: null, distanceMeters: null, durationSeconds: 1800 });
  });

  it('names an activity with no type "Activity" and cuts a long one', () => {
    expect(cleanActivities([act({ type: '  ' })])[0].type).toBe('Activity');
    expect(cleanActivities([act({ type: 5 })])[0].type).toBe('Activity');
    expect(cleanActivities([act({ type: 'x'.repeat(80) })])[0].type).toHaveLength(40);
  });
});

describe('mergeActivities', () => {
  it('puts two lists together, each activity once (the newer copy wins), newest first', () => {
    const out = mergeActivities(
      [act({ id: 'old', start: '2026-12-01T09:00:00Z' }), act({ calories: 100 })],
      [act({ calories: 320 }), act({ id: 'mid', start: '2026-12-08T09:00:00Z' })],
    );
    expect(out.map((a) => a.id)).toEqual(['2026-12-13T12:00:00.000Z', 'mid', 'old']);
    expect(out[0].calories).toBe(320);
  });

  it('is empty for nothing', () => {
    expect(mergeActivities(undefined, null)).toEqual([]);
  });
});

describe('groupByDay', () => {
  it('groups by the person\'s own day, newest first: a run at 9 PM in New Jersey is that evening, not the next UTC day', () => {
    const groups = groupByDay([
      act({ id: 'late', start: '2026-12-13T02:30:00Z' }), // 9:30 PM on Sat 12 Dec in New Jersey
      act({ id: 'noon', start: '2026-12-13T17:00:00Z' }),
      act({ id: 'morning', start: '2026-12-13T12:00:00Z' }),
    ]);
    expect(groups.map((g) => [g.day, g.items.map((a) => a.id)])).toEqual([
      ['2026-12-13', ['noon', 'morning']],
      ['2026-12-12', ['late']],
    ]);
  });

  it('is empty for nothing', () => {
    expect(groupByDay([])).toEqual([]);
    expect(groupByDay(undefined)).toEqual([]);
  });
});

describe('dayHeading and timeOfDay', () => {
  it('says Today, Yesterday, or the day and date', () => {
    expect(dayHeading('2026-12-13', NOW)).toBe('Today');
    expect(dayHeading('2026-12-12', NOW)).toBe('Yesterday');
    expect(dayHeading('2026-12-07', NOW)).toBe('Mon, Dec 7');
    expect(dayHeading('garbage', NOW)).toBe('garbage');
  });

  it('gives the time in the phone\'s own zone, with 12 for noon and midnight', () => {
    expect(timeOfDay('2026-12-13T12:42:00Z')).toBe('7:42 AM');
    expect(timeOfDay('2026-12-13T17:00:00Z')).toBe('12:00 PM');
    expect(timeOfDay('2026-12-13T05:05:00Z')).toBe('12:05 AM');
    expect(timeOfDay('2026-12-13T23:59:00Z')).toBe('6:59 PM');
    expect(timeOfDay('nope')).toBe('');
  });
});

describe('activityLine', () => {
  it('gives distance, time, pace, calories and heart rate, in the person\'s unit', () => {
    expect(activityLine(act(), 'metric')).toBe('5.00 km · 30:00 · 6:00 /km · 310 kcal · 152 bpm avg');
    expect(activityLine(act(), 'imperial')).toBe('3.11 mi · 30:00 · 9:39 /mi · 310 kcal · 152 bpm avg');
  });

  it('leaves out what is not there', () => {
    expect(activityLine(act({ calories: null, avgHeartRate: null }), 'metric')).toBe('5.00 km · 30:00 · 6:00 /km');
    expect(activityLine(act({ distanceMeters: null }), 'metric')).toBe('30:00 · 310 kcal · 152 bpm avg');
    expect(activityLine(act({ durationSeconds: null }), 'metric')).toBe('5.00 km · 310 kcal · 152 bpm avg');
  });

  it('shows a pace only for a run, a walk or a hike', () => {
    expect(activityLine(act({ type: 'Ride' }), 'metric')).not.toMatch(/\/km/);
    expect(activityLine(act({ type: 'Swim' }), 'metric')).not.toMatch(/\/km/);
    expect(activityLine(act({ type: 'Trail Run' }), 'metric')).toMatch(/6:00 \/km/);
    expect(activityLine(act({ type: 'Walk' }), 'metric')).toMatch(/\/km/);
    expect(activityLine(act({ type: 'Hike' }), 'metric')).toMatch(/\/km/);
  });
});

describe('stravaErrorText', () => {
  it('says what to do for each way it can fail', () => {
    expect(stravaErrorText({ code: 'functions/unauthenticated' })).toBe('Sign in to see your Strava activities.');
    expect(stravaErrorText({ code: 'functions/unavailable' })).toMatch(/could not be loaded/);
    expect(stravaErrorText({ code: 'deadline-exceeded' })).toMatch(/could not be loaded/);
  });

  it('has plain words for anything else, and never shows the error\'s own text', () => {
    const text = stravaErrorText({ code: 'functions/internal', message: 'ROOK activity request failed: 401 Basic secret' });
    expect(text).toBe('Something went wrong loading your Strava activities. Please try again in a moment.');
    [null, undefined, 'x', {}, new Error('boom')].forEach((e) => expect(stravaErrorText(e)).toBe(text));
  });
});

describe('fetchStravaActivities', () => {
  // callProxy is replaced on the module itself rather than with jest.mock, so the order the test files run in cannot matter.
  let callProxy;
  beforeEach(() => { callProxy = jest.spyOn(callProxyModule, 'callProxy'); });
  afterEach(() => { callProxy.mockRestore(); });

  it('asks the function by name for the days, and gives back the activities and how many days failed', async () => {
    callProxy.mockResolvedValue({ activities: [act()], failedDays: 2 });
    const out = await fetchStravaActivities(['2026-12-13']);
    expect(callProxy).toHaveBeenCalledWith('getRookActivities', { days: ['2026-12-13'] });
    expect(out.activities).toHaveLength(1);
    expect(out.failedDays).toBe(2);
  });

  it('does not show what is not an activity, and counts no failed days for a bad count', async () => {
    callProxy.mockResolvedValue({ activities: [act(), { id: 'x' }, null], failedDays: 'lots' });
    const out = await fetchStravaActivities(['2026-12-13']);
    expect(out.activities).toHaveLength(1);
    expect(out.failedDays).toBe(0);
    callProxy.mockResolvedValue(null);
    expect(await fetchStravaActivities(['2026-12-13'])).toEqual({ activities: [], failedDays: 0 });
  });

  it('lets a failure of the call through, for the screen to word', async () => {
    const error = Object.assign(new Error('x'), { code: 'functions/unavailable' });
    callProxy.mockRejectedValue(error);
    await expect(fetchStravaActivities(['2026-12-13'])).rejects.toBe(error);
  });
});
