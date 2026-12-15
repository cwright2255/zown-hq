// The getYmoveExercise function (functions/src/index.js): the one place the app's exercise videos from YMove are asked for, so that YMove's key is in the
// cloud and not in the app. index.js is loaded with the Firebase packages replaced by small fakes, and fetch replaced, so nothing leaves the test. How an
// exercise is matched and what is sent back is in ymoveExercise.test.js.

jest.mock('firebase-admin/app', () => ({ initializeApp: jest.fn() }), { virtual: true });
jest.mock('firebase-admin/firestore', () => ({ getFirestore: () => ({}), FieldValue: {} }), { virtual: true });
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
jest.mock('firebase-functions/params', () => ({ defineSecret: (name) => ({ name, value: () => (global.__ymoveSecret === undefined ? 'secret-' + name : global.__ymoveSecret) }) }), { virtual: true });
jest.mock('openai', () => ({ __esModule: true, default: class OpenAI {} }), { virtual: true });
jest.mock('../functions/src/accountErasure.js', () => ({ eraseUserAccount: jest.fn() }));

const AUTH = { uid: 'u1' };
const BASE = 'https://exercise-api.ymove.app/api/v2';

let fns;
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
const call = (data, auth = AUTH) => fns.getYmoveExercise({ auth, data });

const ANSWERS = (url) => {
  if (url.startsWith(`${BASE}/exercises?search=`)) {
    return json({ data: [{ id: 'ex-2', title: 'Barbell Bench Press', equipment: 'barbell', thumbnailUrl: 'https://img.example.com/2.jpg' }] });
  }
  if (url === `${BASE}/exercises/ex-2`) {
    return json({ data: { id: 'ex-2', title: 'Barbell Bench Press', videoUrl: 'https://cdn.example.com/2.mp4', thumbnailUrl: 'https://img.example.com/2.jpg', videos: [], instructions: ['x'] } });
  }
  return json({}, 404);
};

beforeEach(() => {
  jest.resetModules();
  delete global.__ymoveSecret;
  fns = require('../functions/src/index.js');
  global.fetch = jest.fn(async (url) => ANSWERS(url));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); delete global.fetch; delete global.__ymoveSecret; });

describe('getYmoveExercise', () => {
  it('needs a signed-in caller, and asks YMove nothing for anyone else', async () => {
    await expect(call({ query: 'Barbell Bench Press' }, null)).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(call({ query: 'Barbell Bench Press' }, {})).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing', undefined],
    ['no name', {}],
    ['a name that is not text', { query: 42 }],
    ['an empty name', { query: '' }],
    ['a name of spaces', { query: '   ' }],
    ['a name that is far too long', { query: 'a'.repeat(121) }],
  ])('refuses %s before it asks YMove anything', async (_name, data) => {
    await expect(call(data)).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('sends back the id, the name, the video and its picture of the exercise it found, and nothing else YMove said about it', async () => {
    await expect(call({ query: '  Barbell Bench Press ' })).resolves.toEqual({
      id: 'ex-2', title: 'Barbell Bench Press', videoUrl: 'https://cdn.example.com/2.mp4', imageUrl: 'https://img.example.com/2.jpg',
    });
    expect(global.fetch.mock.calls.map(([url]) => url)).toEqual([`${BASE}/exercises?search=Barbell%20Bench%20Press&pageSize=10&includeVideos=false`, `${BASE}/exercises/ex-2`]);
  });

  it('asks YMove with the key it holds as a secret, in the X-API-Key header and nowhere else, and sends the key back to nobody', async () => {
    const answer = await call({ query: 'Barbell Bench Press' });
    expect(global.fetch.mock.calls.every(([, options]) => options.headers['X-API-Key'] === 'secret-YMOVE_API_KEY')).toBe(true);
    expect(global.fetch.mock.calls.every(([url]) => !url.includes('secret-YMOVE_API_KEY'))).toBe(true);
    expect(JSON.stringify(answer)).not.toContain('secret-YMOVE_API_KEY');
  });

  it('is nothing for an exercise YMove has no match for, so the app tries its other source', async () => {
    await expect(call({ query: 'Bicep Curl' })).resolves.toBeNull();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('is nothing, not an error, when YMove refuses or cannot be reached: a workout carries on without the video', async () => {
    global.fetch = jest.fn(async () => json({ error: 'limit' }, 429));
    await expect(call({ query: 'Barbell Bench Press' })).resolves.toBeNull();
    global.fetch = jest.fn(async () => { throw new Error('down'); });
    await expect(call({ query: 'Barbell Bench Press' })).resolves.toBeNull();
  });

  it('says it is not set up when the secret holds nothing, and asks YMove nothing', async () => {
    global.__ymoveSecret = '';
    await expect(call({ query: 'Barbell Bench Press' })).rejects.toMatchObject({ code: 'failed-precondition' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('holds the YMOVE_API_KEY secret, in the same region as the other functions, with limits on how many run at once and for how long', () => {
    expect(fns.getYmoveExercise.__opts.secrets.map((s) => s.name)).toEqual(['YMOVE_API_KEY']);
    expect(fns.getYmoveExercise.__opts).toMatchObject({ region: 'us-central1', maxInstances: 10, timeoutSeconds: 30 });
  });

  it('is held, with the YMOVE_API_KEY secret, only by this function, the pictures function and the three food functions', () => {
    const holders = Object.entries(fns).filter(([, fn]) => fn && fn.__opts && (fn.__opts.secrets || []).some((s) => s.name === 'YMOVE_API_KEY')).map(([name]) => name);
    expect(holders.sort()).toEqual(['getFoodFromDatabase', 'getYmoveExercise', 'getYmoveThumbnails', 'lookupFoodBarcode', 'searchFoodDatabase']);
  });
});

describe('getYmoveThumbnails', () => {
  const callThumbs = (data, auth = AUTH) => fns.getYmoveThumbnails({ auth, data });
  const SEARCH = `${BASE}/exercises?search=`;
  const T = (id, crop) => `https://exercise-api.ymove.app/api/v2/thumbnail/${id}?crop=${crop}`;
  const withThumbs = (id, title, equipment) => ({
    id, title, equipment, thumbnails: { default: T(id, 'default'), square: T(id, 'square'), portrait: T(id, 'portrait'), landscape: T(id, 'landscape') },
  });

  beforeEach(() => {
    global.fetch = jest.fn(async (url) => {
      if (url.startsWith(`${SEARCH}Plank&`)) return json({ data: [withThumbs('p1', 'Plank', null)] });
      if (url.startsWith(`${SEARCH}Zottman`)) return json({ data: [] });
      return json({}, 404);
    });
  });

  it('needs a signed-in caller, and asks YMove nothing for anyone else', async () => {
    await expect(callThumbs({ names: ['Plank'] }, null)).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(callThumbs({ names: ['Plank'] }, {})).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing', undefined],
    ['no names', {}],
    ['names that are not a list', { names: 'Plank' }],
    ['an empty list', { names: [] }],
    ['a list with no usable name', { names: ['', 7] }],
    ['more than ten names', { names: Array.from({ length: 11 }, (_, i) => `E${i}`) }],
  ])('refuses %s before it asks YMove anything', async (_name, data) => {
    await expect(callThumbs(data)).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('sends back, for each name, the three cuts of its picture or null, and nothing else', async () => {
    await expect(callThumbs({ names: [' Plank ', 'Zottman'] })).resolves.toEqual({
      thumbnails: { Plank: { square: T('p1', 'square'), landscape: T('p1', 'landscape'), portrait: T('p1', 'portrait') }, Zottman: null },
    });
  });

  it('leaves out a name YMove could not be asked about, and is not an error', async () => {
    global.fetch = jest.fn(async () => json({ error: 'limit' }, 429));
    await expect(callThumbs({ names: ['Plank'] })).resolves.toEqual({ thumbnails: {} });
  });

  it('says it is not set up when the secret holds nothing, and asks YMove nothing', async () => {
    global.__ymoveSecret = '';
    await expect(callThumbs({ names: ['Plank'] })).rejects.toMatchObject({ code: 'failed-precondition' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('asks with the secret in the X-API-Key header, and never sends it back', async () => {
    const answer = await callThumbs({ names: ['Plank'] });
    expect(global.fetch.mock.calls.every(([, options]) => options.headers['X-API-Key'] === 'secret-YMOVE_API_KEY')).toBe(true);
    expect(JSON.stringify(answer)).not.toContain('secret-YMOVE_API_KEY');
  });

  it('holds the YMOVE_API_KEY secret, in the same region as the other functions, with limits on how many run at once and for how long', () => {
    expect(fns.getYmoveThumbnails.__opts.secrets.map((s) => s.name)).toEqual(['YMOVE_API_KEY']);
    expect(fns.getYmoveThumbnails.__opts).toMatchObject({ region: 'us-central1', maxInstances: 10, timeoutSeconds: 30 });
  });
});
