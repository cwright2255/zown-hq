// The Strava activities the signed-in person sees on their own screen: what getRookActivities (functions/src/index.js) asks ROOK for and
// hands back (functions/src/stravaActivities.js), and that a reading that comes only from Strava is not used for recovery. index.js is
// loaded with the Firebase packages replaced by small fakes, and fetch replaced, so nothing leaves the test.

jest.mock('firebase-admin/app', () => ({ initializeApp: jest.fn() }), { virtual: true });
jest.mock('firebase-admin/firestore', () => ({ getFirestore: () => global.__db, FieldValue: {} }), { virtual: true });
jest.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({}) }), { virtual: true });
jest.mock('firebase-admin/auth', () => ({ getAuth: () => ({}) }), { virtual: true });
jest.mock('firebase-admin/storage', () => ({ getStorage: () => ({ bucket: () => ({}) }) }), { virtual: true });
jest.mock('firebase-functions/v2/https', () => {
  class HttpsError extends Error {
    constructor(code, message, details) { super(message); this.code = code; this.details = details; }
  }
  return { onCall: (opts, handler) => Object.assign(handler, { __opts: opts }), onRequest: (opts, handler) => handler, HttpsError };
}, { virtual: true });
jest.mock('firebase-functions/v2/firestore', () => ({ onDocumentCreated: (opts, handler) => handler, onDocumentDeleted: (opts, handler) => handler }), { virtual: true });
jest.mock('firebase-functions/params', () => ({ defineSecret: (name) => ({ name, value: () => 'secret-' + name }) }), { virtual: true });
jest.mock('openai', () => ({ __esModule: true, default: class OpenAI {} }), { virtual: true });
jest.mock('../functions/src/accountErasure.js', () => ({ eraseUserAccount: jest.fn() }));

import {
  MOST_DAYS, MOST_DAYS_BACK, isStravaSource, onlyStrava, withoutStrava, stravaDays, stravaActivity, stravaActivities, eventsIn,
} from '../functions/src/stravaActivities.js';

const NOW = new Date('2026-12-13T23:30:00Z');

// One of ROOK's activity events, as its API reference spells the fields.
const event = (extra = {}) => ({
  client_uuid: 'client-1',
  user_id: 'u1',
  data_structure: 'activity_event',
  metadata: { datetime_string: '2026-12-13T12:00:00Z', sources_of_data_array: ['Strava'], user_id_string: 'u1' },
  activity: {
    activity_start_datetime_string: '2026-12-13T12:00:00.000Z',
    activity_end_datetime_string: '2026-12-13T12:30:00.000Z',
    activity_duration_seconds_int: 1800,
    activity_type_name_string: 'Running',
  },
  calories: { calories_expenditure_kcal_float: 310.4 },
  distance: { traveled_distance_meters_float: 5000.6 },
  heart_rate: { hr_avg_bpm_int: 152, hr_maximum_bpm_int: 176 },
  ...extra,
});

describe('isStravaSource, onlyStrava, withoutStrava', () => {
  it('know Strava by name, whatever the case or spaces', () => {
    expect(isStravaSource(['Strava'])).toBe(true);
    expect(isStravaSource([' strava '])).toBe(true);
    expect(isStravaSource(['Garmin', 'STRAVA'])).toBe(true);
    expect(isStravaSource(['Garmin'])).toBe(false);
    expect(isStravaSource([])).toBe(false);
    expect([undefined, null, 'Strava', {}, 5].map(isStravaSource)).toEqual([false, false, false, false, false]);
    expect(isStravaSource([null, 5, {}])).toBe(false);
  });

  it('say whether a list is Strava and nothing else', () => {
    expect(onlyStrava(['Strava'])).toBe(true);
    expect(onlyStrava(['Strava', 'strava'])).toBe(true);
    expect(onlyStrava(['Strava', 'Garmin'])).toBe(false);
    expect([[], undefined, null, 'Strava'].map(onlyStrava)).toEqual([false, false, false, false]);
  });

  it('take Strava out of a list of sources', () => {
    expect(withoutStrava(['Strava', 'Garmin', 'strava'])).toEqual(['Garmin']);
    expect(withoutStrava(['Strava'])).toEqual([]);
    expect(withoutStrava(undefined)).toEqual([]);
  });
});

describe('stravaDays', () => {
  it('keeps real calendar days, each once, in the order sent', () => {
    expect(stravaDays(['2026-12-13', '2026-12-12', '2026-12-13'], NOW)).toEqual(['2026-12-13', '2026-12-12']);
  });

  it('leaves out anything that is not a real day, so nothing made up reaches ROOK\'s address', () => {
    const bad = ['', 'today', '2026-12-1', '2026/12/12', '2026-02-30', '2026-13-01', '2026-12-12T01:00:00Z', '2026-12-12&user_id=someone-else',
      ' 2026-12-12', '2026-12-12\n', 20261212, null, undefined, {}, [], true];
    expect(stravaDays(bad, NOW)).toEqual([]);
    expect(stravaDays(['2026-12-12&user_id=x', '2026-12-11'], NOW)).toEqual(['2026-12-11']);
  });

  it('is empty when it is not a list', () => {
    [undefined, null, '2026-12-13', 5, {}, { 0: '2026-12-13', length: 1 }].forEach((d) => expect(stravaDays(d, NOW)).toEqual([]));
  });

  it('allows a day ahead of the server\'s date (a clock east of Greenwich) but no further', () => {
    expect(stravaDays(['2026-12-14', '2026-12-15'], NOW)).toEqual(['2026-12-14']);
  });

  it('does not go further back than the limit', () => {
    expect(stravaDays(['2026-08-15', '2026-08-14'], NOW)).toEqual(['2026-08-15']);
    expect(MOST_DAYS_BACK).toBe(120);
  });

  it('takes at most one request\'s worth of days', () => {
    const many = Array.from({ length: 50 }, (_, i) => new Date(Date.UTC(2026, 11, 13 - i)).toISOString().slice(0, 10));
    expect(stravaDays(many, NOW)).toHaveLength(MOST_DAYS);
    expect(stravaDays(many, NOW)[0]).toBe('2026-12-13');
  });
});

describe('stravaActivity', () => {
  it('gives the fields the screen uses, tidied, and no others', () => {
    const out = stravaActivity(event());
    expect(out).toEqual({
      id: '2026-12-13T12:00:00.000Z',
      type: 'Running',
      start: '2026-12-13T12:00:00.000Z',
      end: '2026-12-13T12:30:00.000Z',
      durationSeconds: 1800,
      distanceMeters: 5001,
      calories: 310,
      avgHeartRate: 152,
      maxHeartRate: 176,
    });
  });

  it('does not pass on ROOK\'s ids or anything else in the event', () => {
    const text = JSON.stringify(stravaActivity(event()));
    expect(text).not.toMatch(/client-1|u1|client_uuid|user_id|data_structure|metadata/);
  });

  it('is null for an event that does not say it is from Strava, or is from another source', () => {
    expect(stravaActivity(event({ metadata: { sources_of_data_array: ['Garmin'] } }))).toBeNull();
    expect(stravaActivity(event({ metadata: { sources_of_data_array: [] } }))).toBeNull();
    expect(stravaActivity(event({ metadata: {} }))).toBeNull();
    expect(stravaActivity(event({ metadata: undefined }))).toBeNull();
  });

  it('is null without a usable start time, or with neither a length of time nor a distance', () => {
    expect(stravaActivity(event({ activity: { activity_duration_seconds_int: 600 } }))).toBeNull();
    expect(stravaActivity(event({ activity: { activity_start_datetime_string: 'not a date', activity_duration_seconds_int: 600 } }))).toBeNull();
    expect(stravaActivity(event({ activity: { activity_start_datetime_string: '2026-12-13T12:00:00Z' }, distance: {} }))).toBeNull();
  });

  it('works out the time from the start and end when ROOK gives no duration', () => {
    const out = stravaActivity(event({
      activity: { activity_start_datetime_string: '2026-12-13T12:00:00Z', activity_end_datetime_string: '2026-12-13T12:10:00Z' },
    }));
    expect(out.durationSeconds).toBe(600);
  });

  it('keeps an activity with a distance and no time, and one with a time and no distance', () => {
    expect(stravaActivity(event({ activity: { activity_start_datetime_string: '2026-12-13T12:00:00Z' } })).durationSeconds).toBeNull();
    expect(stravaActivity(event({ distance: {} })).distanceMeters).toBeNull();
  });

  it('leaves out a number that cannot be right instead of showing it', () => {
    const out = stravaActivity(event({
      calories: { calories_expenditure_kcal_float: -5 },
      heart_rate: { hr_avg_bpm_int: 900, hr_maximum_bpm_int: 'fast' },
      distance: { traveled_distance_meters_float: Infinity },
    }));
    expect(out).toMatchObject({ calories: null, avgHeartRate: null, maxHeartRate: null, distanceMeters: null });
  });

  it('names a type with no name "Activity", and tidies a long or odd one', () => {
    expect(stravaActivity(event({ activity: { ...event().activity, activity_type_name_string: '' } })).type).toBe('Activity');
    expect(stravaActivity(event({ activity: { ...event().activity, activity_type_name_string: 5 } })).type).toBe('Activity');
    expect(stravaActivity(event({ activity: { ...event().activity, activity_type_name_string: '  Trail\u0000  Run\n' } })).type).toBe('Trail Run');
    expect(stravaActivity(event({ activity: { ...event().activity, activity_type_name_string: 'x'.repeat(90) } })).type).toHaveLength(40);
  });

  it('has no end when the end is not after the start', () => {
    expect(stravaActivity(event({ activity: { ...event().activity, activity_end_datetime_string: '2026-12-13T11:00:00Z' } })).end).toBeNull();
  });

  it.each([[null], [undefined], ['x'], [5], [[]]])('is null for %j', (value) => {
    expect(stravaActivity(value)).toBeNull();
  });
});

describe('stravaActivities and eventsIn', () => {
  it('keeps only the Strava ones, each once, newest first', () => {
    const early = event({ activity: { ...event().activity, activity_start_datetime_string: '2026-12-12T08:00:00Z', activity_end_datetime_string: '2026-12-12T08:30:00Z' } });
    const garmin = event({ metadata: { sources_of_data_array: ['Garmin'] } });
    const out = stravaActivities([early, event(), garmin, event(), null]);
    expect(out.map((a) => a.start)).toEqual(['2026-12-13T12:00:00.000Z', '2026-12-12T08:00:00.000Z']);
  });

  it('is empty for no list', () => {
    [undefined, null, 'x', {}, 5].forEach((v) => expect(stravaActivities(v)).toEqual([]));
  });

  it('reads the events out of ROOK\'s answer, as a list or a single event, and finds none in anything else', () => {
    expect(eventsIn({ physical_health: { events: { activity_event: [event(), event()] } } })).toHaveLength(2);
    expect(eventsIn({ physical_health: { events: { activity_event: event() } } })).toHaveLength(1);
    [undefined, null, {}, { physical_health: {} }, { physical_health: { events: {} } }, { physical_health: { events: { activity_event: 'x' } } }].forEach((b) => {
      expect(eventsIn(b)).toEqual([]);
    });
  });
});

describe('getRookActivities', () => {
  let fns;
  const reply = (status, body = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  const answerWith = (events) => reply(200, { physical_health: { events: { activity_event: events } } });
  const call = (data, auth = { uid: 'u1' }) => fns.getRookActivities({ auth, data });
  const datesAsked = () => global.fetch.mock.calls.map(([url]) => new URL(url).searchParams.get('date'));
  const DAYS = ['2026-12-13', '2026-12-12', '2026-12-11'];

  beforeEach(() => {
    jest.resetModules();
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    fns = require('../functions/src/index.js');
    global.fetch = jest.fn(async () => reply(204));
    global.__plans = { 'entitlements/u1': { tier: 'pro', status: 'active', expiresAt: null } };
    global.__writes = [];
    global.__db = {
      doc: (path) => ({
        get: async () => ({ exists: path in global.__plans, data: () => global.__plans[path] }),
        set: async (...a) => { global.__writes.push(['set', path, a]); },
        update: async (...a) => { global.__writes.push(['update', path, a]); },
      }),
      collection: () => { throw new Error('the function must not touch a collection'); },
      runTransaction: async () => { throw new Error('the function must not write'); },
    };
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers(); jest.restoreAllMocks();
    delete global.fetch; delete global.__db; delete global.__plans; delete global.__writes;
  });

  it('needs a signed-in caller', async () => {
    await expect(call({ days: DAYS }, null)).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('is part of Pro, as connecting Strava is: a Free person is turned away before ROOK is asked anything', async () => {
    global.__plans = {};
    await expect(call({ days: DAYS })).rejects.toMatchObject({
      code: 'permission-denied',
      details: { reason: 'plan_required', feature: 'wearableSync', needs: 'pro', tier: 'free' },
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('keeps the ROOK keys in this function, in one region, with a cap on copies and time', () => {
    const opts = fns.getRookActivities.__opts;
    expect(opts.secrets.map((s) => s.name).sort()).toEqual(['ROOK_CLIENT_SECRET', 'ROOK_CLIENT_UUID']);
    expect(opts.region).toBe('us-central1');
    expect(opts.maxInstances).toBe(10);
    expect(opts.timeoutSeconds).toBe(60);
  });

  it('asks ROOK about the signed-in person only, one request per day, with the keys from the server', async () => {
    await call({ days: DAYS });
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(datesAsked()).toEqual(DAYS);
    for (const [url, init] of global.fetch.mock.calls) {
      const u = new URL(url);
      expect(`${u.origin}${u.pathname}`).toBe('https://api.rook-connect.review/v2/processed_data/physical_health/events/activity');
      expect(u.searchParams.get('user_id')).toBe('u1');
      expect(init.headers.Authorization).toBe(`Basic ${Buffer.from('secret-ROOK_CLIENT_UUID:secret-ROOK_CLIENT_SECRET').toString('base64')}`);
    }
  });

  it('cannot be pointed at another person: a user id in the request is not used', async () => {
    await call({ days: DAYS, user_id: 'someone-else', userId: 'someone-else', uid: 'someone-else' });
    global.fetch.mock.calls.forEach(([url]) => expect(new URL(url).searchParams.get('user_id')).toBe('u1'));
  });

  it('does not let a made-up day through to ROOK', async () => {
    await call({ days: ['2026-12-13&user_id=someone-else', '2026-12-12'] });
    expect(datesAsked()).toEqual(['2026-12-12']);
  });

  it.each([[undefined], [{}], [{ days: [] }], [{ days: 'today' }], [{ days: ['nope'] }]])('refuses %j without calling ROOK', async (data) => {
    await expect(call(data)).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('gives back the Strava activities, newest first, and only Strava\'s', async () => {
    global.fetch.mockImplementation(async (url) => {
      const day = new URL(url).searchParams.get('date');
      if (day === '2026-12-13') return answerWith([event(), event({ metadata: { sources_of_data_array: ['Garmin'] }, activity: { ...event().activity, activity_start_datetime_string: '2026-12-13T07:00:00Z' } })]);
      if (day === '2026-12-12') return answerWith([event({ activity: { ...event().activity, activity_start_datetime_string: '2026-12-12T09:00:00Z', activity_end_datetime_string: '2026-12-12T09:20:00Z', activity_type_name_string: 'Ride' } })]);
      return reply(204);
    });
    const answer = await call({ days: DAYS });
    expect(answer.failedDays).toBe(0);
    expect(answer.activities.map((a) => [a.start, a.type])).toEqual([['2026-12-13T12:00:00.000Z', 'Running'], ['2026-12-12T09:00:00.000Z', 'Ride']]);
  });

  it('treats a day with nothing (204) and a day ROOK has no data for (422) as empty, not as a failure', async () => {
    global.fetch.mockImplementation(async (url) => (new URL(url).searchParams.get('date') === '2026-12-13' ? reply(422) : reply(204)));
    expect(await call({ days: DAYS })).toEqual({ activities: [], failedDays: 0 });
  });

  it('gives what it got, and says how many days failed, when some days fail', async () => {
    global.fetch.mockImplementation(async (url) => {
      const day = new URL(url).searchParams.get('date');
      if (day === '2026-12-12') return reply(500);
      if (day === '2026-12-11') throw new Error('network');
      return answerWith([event()]);
    });
    const answer = await call({ days: DAYS });
    expect(answer.failedDays).toBe(2);
    expect(answer.activities).toHaveLength(1);
  });

  it('fails when every day fails: internal for a refusal, unavailable for no connection', async () => {
    global.fetch.mockResolvedValue(reply(401, { detail: 'bad key' }));
    await expect(call({ days: DAYS })).rejects.toMatchObject({ code: 'internal', message: 'ROOK activity request failed: 401' });
    global.fetch.mockRejectedValue(new Error('ECONNRESET secret-ROOK_CLIENT_SECRET'));
    await expect(call({ days: DAYS })).rejects.toMatchObject({ code: 'unavailable', message: 'ROOK could not be reached' });
  });

  it('asks 31 days in groups of 7, not all at once', async () => {
    let live = 0;
    let most = 0;
    global.fetch.mockImplementation(async () => {
      live += 1; most = Math.max(most, live);
      await Promise.resolve();
      live -= 1;
      return reply(204);
    });
    const many = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 11, 13 - i)).toISOString().slice(0, 10));
    await call({ days: many });
    expect(global.fetch).toHaveBeenCalledTimes(MOST_DAYS);
    expect(most).toBeLessThanOrEqual(7);
  });

  it('writes nothing and logs nothing about an activity: the answer goes to the caller and is forgotten', async () => {
    global.fetch.mockResolvedValue(answerWith([event()]));
    await call({ days: DAYS });
    expect(global.__writes).toEqual([]);
    global.fetch.mockResolvedValue(reply(500, { activity: 'Running 5001 m' }));
    await call({ days: DAYS }).catch(() => {});
    const logged = JSON.stringify([...console.log.mock.calls, ...console.warn.mock.calls, ...console.error.mock.calls]);
    expect(logged).not.toMatch(/Running|5001|2026-12-13T12|secret-/);
  });
});

describe('getRookRecoveryData ignores a reading that comes only from Strava', () => {
  let fns;
  const reply = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
  const sleep = (sources, hrv = 61, resting = 54) => ({ sleep_health: { summary: { sleep_summary: {
    heart_rate: { hrv_avg_rmssd_float: hrv, hr_resting_bpm_int: resting },
    scores: { sleep_efficiency_1_100_score_int: 91 },
    duration: { sleep_duration_seconds_int: 27000 },
    metadata: { sources_of_data_array: sources },
  } } } });
  const physical = (sources, hrv = 70, resting = 50) => ({ physical_health: { summary: { physical_summary: {
    heart_rate: { hrv_avg_rmssd_float: hrv, hr_resting_bpm_int: resting },
    metadata: { sources_of_data_array: sources },
  } } } });
  const serve = (sleepBody, physicalBody) => global.fetch.mockImplementation(async (url) => reply(String(url).includes('sleep_health') ? sleepBody : physicalBody));
  const call = () => fns.getRookRecoveryData({ auth: { uid: 'u1' }, data: { date: '2026-12-13' } });

  beforeEach(() => {
    jest.resetModules();
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    fns = require('../functions/src/index.js');
    global.fetch = jest.fn();
    global.__plans = { 'entitlements/u1': { tier: 'pro', status: 'active', expiresAt: null } };
    global.__db = { doc: (path) => ({ get: async () => ({ exists: path in global.__plans, data: () => global.__plans[path] }) }) };
  });
  afterEach(() => { jest.useRealTimers(); delete global.fetch; delete global.__db; delete global.__plans; });

  it('gives nothing when both summaries are Strava\'s', async () => {
    serve(sleep(['Strava']), physical(['Strava']));
    expect(await call()).toBeNull();
  });

  it('gives nothing for a physical summary that is only Strava\'s', async () => {
    serve({}, physical(['Strava']));
    expect(await call()).toBeNull();
  });

  it('uses the other source\'s sleep reading and ignores Strava\'s physical one', async () => {
    serve(sleep(['Oura'], 61, null), physical(['Strava'], 99, 40));
    expect(await call()).toEqual({ hrv: 61, restingHeartRate: null, sleepEfficiency: 91, sleepHours: 7.5, source: 'Oura' });
  });

  it('names the source that is not Strava when both are listed', async () => {
    serve(sleep(['Strava', 'Garmin']), {});
    expect((await call()).source).toBe('Garmin');
  });

  it('is unchanged for a source that is not Strava', async () => {
    serve(sleep(['Oura']), physical(['Garmin']));
    expect(await call()).toEqual({ hrv: 61, restingHeartRate: 54, sleepEfficiency: 91, sleepHours: 7.5, source: 'Oura' });
  });
});
