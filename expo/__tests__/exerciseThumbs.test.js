// services/exerciseThumbs.js: the pictures of exercises for the grey boxes. The function that answers is stood in for, and so is the phone's storage; what is
// checked is what is asked, what is kept and for how long, that a name that could not be asked is told apart from one with no picture, and that nothing throws.
const mockStore = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key) => (key in mockStore ? mockStore[key] : null)),
    setItem: jest.fn(async (key, value) => { mockStore[key] = value; }),
  },
}));
const mockCallProxy = jest.fn();
jest.mock('../services/callProxy', () => ({ callProxy: (...args) => mockCallProxy(...args) }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  THUMBS_KEY, PICTURE_KEPT_MS, NONE_KEPT_MS, NAMES_PER_CALL, MOST_KEPT, setClock, loadThumbs, knownThumbs, subscribeThumbs, forgetThumbs,
} from '../services/exerciseThumbs';

const pic = (id) => ({ square: `https://img.example.com/${id}-s.jpg`, landscape: `https://img.example.com/${id}-l.jpg`, portrait: `https://img.example.com/${id}-p.jpg` });
const DAY = 24 * 60 * 60 * 1000;
let now;

// The function answers for every name it is given from `table` (a name with no entry is "none").
const answerFrom = (table) => async (name, { names }) => {
  expect(name).toBe('getYmoveThumbnails');
  return { thumbnails: Object.fromEntries(names.map((n) => [n, n in table ? table[n] : null])) };
};

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  jest.clearAllMocks();
  mockCallProxy.mockReset();
  now = 1_800_000_000_000;
  setClock(() => now);
  forgetThumbs();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('asking for pictures', () => {
  it('asks the getYmoveThumbnails function with the names, and gives back what it sent', async () => {
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank'), 'Push-Up': pic('pushup') }));
    const got = await loadThumbs(['Plank', 'Push-Up', 'Zottman']);
    expect(mockCallProxy).toHaveBeenCalledTimes(1);
    expect(mockCallProxy).toHaveBeenCalledWith('getYmoveThumbnails', { names: ['Plank', 'Push-Up', 'Zottman'] });
    expect(got).toEqual({ Plank: pic('plank'), 'Push-Up': pic('pushup'), Zottman: null });
  });

  it('asks about ten names at a time, one call after another, and each name once', async () => {
    const names = Array.from({ length: 23 }, (_, i) => `Exercise ${i}`);
    let running = 0;
    let most = 0;
    mockCallProxy.mockImplementation(async (name, { names: batch }) => {
      running += 1;
      most = Math.max(most, running);
      await Promise.resolve();
      running -= 1;
      return { thumbnails: Object.fromEntries(batch.map((n) => [n, pic(n)])) };
    });
    const got = await loadThumbs([...names, 'Exercise 3', '  Exercise 4 ']);
    expect(NAMES_PER_CALL).toBe(10);
    expect(mockCallProxy.mock.calls.map((c) => c[1].names.length)).toEqual([10, 10, 3]);
    expect(most).toBe(1);
    expect(Object.keys(got)).toHaveLength(23);
  });

  it('does not ask twice about a name that another screen is asking about right now', async () => {
    let answer;
    mockCallProxy.mockImplementation(() => new Promise((resolve) => { answer = () => resolve({ thumbnails: { Plank: pic('plank') } }); }));
    const first = loadThumbs(['Plank']);
    await Promise.resolve();
    const second = loadThumbs(['Plank']);
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    answer();
    const [a, b] = await Promise.all([first, second]);
    expect(mockCallProxy).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ Plank: pic('plank') });
    expect(b).toEqual({ Plank: pic('plank') });
  });

  it('says so, after each call, to whoever is listening (so the first pictures show before the last are in)', async () => {
    const names = Array.from({ length: 12 }, (_, i) => `Exercise ${i}`);
    mockCallProxy.mockImplementation(async (n, { names: batch }) => ({ thumbnails: Object.fromEntries(batch.map((x) => [x, pic(x)])) }));
    const heard = [];
    const stop = subscribeThumbs(() => heard.push(Object.keys(knownThumbs(names)).length));
    await loadThumbs(names);
    stop();
    expect(heard).toEqual([10, 12]);
    await loadThumbs(['Another']);
    expect(heard).toEqual([10, 12]); // stopped listening
  });

  it('asks about nothing when given nothing usable', async () => {
    await expect(loadThumbs(undefined)).resolves.toEqual({});
    await expect(loadThumbs(['', '  ', 5, null])).resolves.toEqual({});
    expect(mockCallProxy).not.toHaveBeenCalled();
  });
});

describe('keeping them', () => {
  it('keeps a picture for 30 days: no call while it is fresh, a call when it is not', async () => {
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank') }));
    await loadThumbs(['Plank']);
    now += PICTURE_KEPT_MS - 1;
    await loadThumbs(['Plank']);
    expect(mockCallProxy).toHaveBeenCalledTimes(1);
    now += 2;
    await loadThumbs(['Plank']);
    expect(mockCallProxy).toHaveBeenCalledTimes(2);
    expect(PICTURE_KEPT_MS).toBe(30 * DAY);
  });

  it('keeps "none" for 3 days only, so that an exercise YMove adds is found', async () => {
    mockCallProxy.mockImplementation(answerFrom({}));
    await expect(loadThumbs(['Zottman'])).resolves.toEqual({ Zottman: null });
    now += NONE_KEPT_MS - 1;
    await loadThumbs(['Zottman']);
    expect(mockCallProxy).toHaveBeenCalledTimes(1);
    now += 2;
    await loadThumbs(['Zottman']);
    expect(mockCallProxy).toHaveBeenCalledTimes(2);
    expect(NONE_KEPT_MS).toBe(3 * DAY);
  });

  it('keeps nothing for a name that could not be asked about, and asks again next time', async () => {
    mockCallProxy.mockResolvedValueOnce({ thumbnails: { 'Push-Up': pic('pushup') } }); // Plank left out: YMove could not be asked
    const got = await loadThumbs(['Plank', 'Push-Up']);
    expect(got).toEqual({ 'Push-Up': pic('pushup') });
    expect('Plank' in got).toBe(false);
    mockCallProxy.mockResolvedValueOnce({ thumbnails: { Plank: pic('plank') } });
    await expect(loadThumbs(['Plank', 'Push-Up'])).resolves.toEqual({ Plank: pic('plank'), 'Push-Up': pic('pushup') });
    expect(mockCallProxy).toHaveBeenLastCalledWith('getYmoveThumbnails', { names: ['Plank'] });
  });

  it('writes what it knows to the phone, and a fresh start reads it back without asking', async () => {
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank') }));
    await loadThumbs(['Plank', 'Zottman']);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(THUMBS_KEY, expect.any(String));
    const saved = JSON.parse(mockStore[THUMBS_KEY]);
    expect(saved.plank.v).toEqual(pic('plank'));
    expect(saved.zottman.v).toBeNull();
    // The app is closed and opened again: memory is empty, the phone's copy is read.
    forgetThumbs();
    mockCallProxy.mockClear();
    await expect(loadThumbs(['Plank', 'Zottman'])).resolves.toEqual({ Plank: pic('plank'), Zottman: null });
    expect(mockCallProxy).not.toHaveBeenCalled();
  });

  it('keeps one entry for a name written in any case, and finds it again by any case', async () => {
    mockCallProxy.mockImplementation(answerFrom({ 'Push-Up': pic('pushup') }));
    await loadThumbs(['Push-Up']);
    expect(Object.keys(JSON.parse(mockStore[THUMBS_KEY]))).toEqual(['push-up']);
    await expect(loadThumbs(['push-up'])).resolves.toEqual({ 'push-up': pic('pushup') });
    expect(mockCallProxy).toHaveBeenCalledTimes(1);
  });

  it('keeps only the newest names, so storage does not grow without end', async () => {
    const big = {};
    for (let i = 0; i < MOST_KEPT + 20; i += 1) big[`name ${i}`] = { at: now - i, v: pic(`n${i}`) };
    mockStore[THUMBS_KEY] = JSON.stringify(big);
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank') }));
    await loadThumbs(['Plank']);
    const saved = JSON.parse(mockStore[THUMBS_KEY]);
    expect(Object.keys(saved)).toHaveLength(MOST_KEPT);
    expect(saved.plank).toBeDefined();
    expect(saved['name 0']).toBeDefined(); // the newest stay
    expect(saved[`name ${MOST_KEPT + 19}`]).toBeUndefined(); // the oldest go
  });

  it('forgets an entry kept for longer than it is good for when it reads the phone\'s copy', async () => {
    mockStore[THUMBS_KEY] = JSON.stringify({ plank: { at: now - PICTURE_KEPT_MS - 1, v: pic('plank') }, squat: { at: now - 1000, v: pic('squat') } });
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank2') }));
    const got = await loadThumbs(['Plank', 'Squat']);
    expect(mockCallProxy).toHaveBeenCalledWith('getYmoveThumbnails', { names: ['Plank'] });
    expect(got).toEqual({ Plank: pic('plank2'), Squat: pic('squat') });
  });

  it('takes only https addresses from what the function sent, and treats an entry with none as "none"', async () => {
    mockCallProxy.mockResolvedValueOnce({ thumbnails: {
      Plank: { square: 'http://img.example.com/p.jpg', landscape: 'javascript:alert(1)', portrait: null },
      Squat: { square: 'https://img.example.com/s.jpg', landscape: 'not an address' },
    } });
    const got = await loadThumbs(['Plank', 'Squat']);
    expect(got.Plank).toBeNull();
    expect(got.Squat).toEqual({ square: 'https://img.example.com/s.jpg', landscape: null, portrait: null });
  });

  it('starts from nothing when what the phone kept cannot be read', async () => {
    mockStore[THUMBS_KEY] = '{not json';
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank') }));
    await expect(loadThumbs(['Plank'])).resolves.toEqual({ Plank: pic('plank') });
  });

  it('forgets everything in memory when told to (log out)', async () => {
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank') }));
    await loadThumbs(['Plank']);
    expect(knownThumbs(['Plank'])).toEqual({ Plank: pic('plank') });
    forgetThumbs();
    expect(knownThumbs(['Plank'])).toEqual({});
  });
});

describe('when it cannot ask', () => {
  it('gives back what it has, and does not throw, when the function fails', async () => {
    mockCallProxy.mockRejectedValue(new Error('functions/not-found'));
    await expect(loadThumbs(['Plank'])).resolves.toEqual({});
    expect(console.warn).toHaveBeenCalledWith('[exerciseThumbs] getYmoveThumbnails failed:', 'functions/not-found');
  });

  it('stops after the first failure instead of trying every call, and says so once', async () => {
    mockCallProxy.mockRejectedValue(new Error('offline'));
    await loadThumbs(Array.from({ length: 25 }, (_, i) => `Exercise ${i}`));
    expect(mockCallProxy).toHaveBeenCalledTimes(1);
    await loadThumbs(['Another']);
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it('keeps what it had read before a later call failed', async () => {
    const names = Array.from({ length: 15 }, (_, i) => `Exercise ${i}`);
    mockCallProxy
      .mockResolvedValueOnce({ thumbnails: Object.fromEntries(names.slice(0, 10).map((n) => [n, pic(n)])) })
      .mockRejectedValueOnce(new Error('offline'));
    const got = await loadThumbs(names);
    expect(Object.keys(got)).toHaveLength(10);
  });

  it('treats an answer that is not what it expects as nothing known', async () => {
    mockCallProxy.mockResolvedValue('nonsense');
    await expect(loadThumbs(['Plank'])).resolves.toEqual({});
    mockCallProxy.mockResolvedValue({ thumbnails: 'nonsense' });
    await expect(loadThumbs(['Plank'])).resolves.toEqual({});
  });

  it('does not throw when the phone will not keep what it learned', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank') }));
    await expect(loadThumbs(['Plank'])).resolves.toEqual({ Plank: pic('plank') });
  });
});
