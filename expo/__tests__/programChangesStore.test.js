// What the person has changed in their Training Programs (the exercises they swapped), kept on the phone and in the cloud
// (store/programChangesStore.js). The rules for a swap are tested in programChanges.test.js; this is what the store does with them: the actions, the
// copy saved on the phone, and the copy in the cloud (one document, written when things go quiet, the later change winning when the two disagree).
// The store keeps module-level sync state, so each test loads a fresh copy of it.
jest.mock('../src/config/firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn((...args) => ({ path: args.slice(1).join('/') })),
  getDoc: jest.fn(),
  setDoc: jest.fn(async () => undefined),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

const NOW = new Date('2026-12-10T12:00:00.000Z');
const PATH = 'users/u1/data/programChanges';
const PULL = { 'push-pull-legs': { 1: { 'Pull-Up': 'Lat Pulldown' } } };

let useStore;
let firestore;
let storage;
let warn;
let delay;
const load = () => {
  jest.resetModules();
  firestore = require('firebase/firestore');
  storage = require('@react-native-async-storage/async-storage').default;
  useStore = require('../store/programChangesStore').useProgramChangesStore;
  delay = require('../store/programChangesStore').PROGRAM_CHANGES_PUSH_DELAY_MS;
};
const store = () => useStore.getState();
const flush = async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); };
// Lets the quiet time pass, and what it sets going finish.
const quiet = async (ms = delay) => { await jest.advanceTimersByTimeAsync(ms); await flush(); };
const writes = () => firestore.setDoc.mock.calls;
const cloud = (over = {}) => ({
  exists: () => true,
  data: () => ({ changes: { v: 1, swaps: { 'upper-lower-strength': { 0: { 'Lat Pulldown': 'Pull-Up' } } } }, updatedAt: '2026-12-09T00:00:00.000Z', ...over }),
});

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  load();
  firestore.getDoc.mockResolvedValue({ exists: () => false });
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('to begin with', () => {
  it('there are no changes, and no sync', () => {
    expect(store().changes).toEqual({ v: 1, swaps: {} });
    expect(store().updatedAt).toBe('');
    expect(store().syncUid).toBeNull();
  });
});

describe('swapping and putting back', () => {
  it('holds a swap, and notes when the phone\'s copy last changed', () => {
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    expect(store().changes).toEqual({ v: 1, swaps: PULL });
    expect(store().updatedAt).toBe('2026-12-10T12:00:00.000Z');
    jest.setSystemTime(new Date('2026-12-11T09:30:00.000Z'));
    store().swap('push-pull-legs', 1, 'Barbell Curl', 'Dumbbell Curl');
    expect(store().updatedAt).toBe('2026-12-11T09:30:00.000Z');
    expect(store().changes.swaps['push-pull-legs'][1]).toEqual({ 'Pull-Up': 'Lat Pulldown', 'Barbell Curl': 'Dumbbell Curl' });
  });

  it('puts the program\'s own exercise back, by swapping to it or by restoring it', () => {
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Pull-Up');
    expect(store().changes.swaps).toEqual({});
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    store().restore('push-pull-legs', 1, 'Pull-Up');
    expect(store().changes.swaps).toEqual({});
    expect(store().updatedAt).toBe('2026-12-10T12:00:00.000Z');
  });

  it('notes the time of putting an exercise back, so that change is the later one when the phone and the cloud disagree', () => {
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    jest.setSystemTime(new Date('2026-12-12T08:15:00.000Z'));
    store().restore('push-pull-legs', 1, 'Pull-Up');
    expect(store().updatedAt).toBe('2026-12-12T08:15:00.000Z');
    jest.setSystemTime(new Date('2026-12-13T08:15:00.000Z'));
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Pull-Up');
    expect(store().updatedAt).toBe('2026-12-13T08:15:00.000Z');
  });

  it('holds nothing for an exercise that is not in the library', () => {
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Not An Exercise');
    expect(store().changes.swaps).toEqual({});
  });
});

describe('saved on the phone', () => {
  const saved = () => {
    const calls = storage.setItem.mock.calls.filter(([key]) => key === 'zown-program-changes-storage');
    return JSON.parse(calls[calls.length - 1][1]).state;
  };

  it('keeps the changes and the time of the last change, under its own key, and nothing about who is signed in', async () => {
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await flush();
    const state = saved();
    expect(Object.keys(state).sort()).toEqual(['changes', 'updatedAt']);
    expect(state.changes).toEqual({ v: 1, swaps: PULL });
    expect(state.updatedAt).toBe('2026-12-10T12:00:00.000Z');
  });

  it('keeps only what is right: a state that was put in some other way is checked before it is saved', async () => {
    useStore.setState({ changes: { v: 1, swaps: { 'push-pull-legs': { 1: { 'Pull-Up': 'lat pulldown', 'Barbell Curl': 'Not An Exercise' } } }, extra: 'x' }, updatedAt: '2026-12-10T12:00:00.000Z' });
    await flush();
    expect(saved().changes).toEqual({ v: 1, swaps: PULL });
  });

  it('reads it back, dropping what is wrong and never taking who was signed in from it', async () => {
    jest.resetModules();
    storage = require('@react-native-async-storage/async-storage').default;
    storage.getItem.mockResolvedValue(JSON.stringify({
      state: {
        changes: { v: 1, swaps: { 'push-pull-legs': { 1: { 'Pull-Up': 'Lat Pulldown', 'Face Pull': 'Not An Exercise' } }, 'Bad Id!': { 0: { 'Bench Press': 'Dumbbell Bench Press' } } } },
        updatedAt: '2026-12-08T00:00:00.000Z',
        syncUid: 'sneaky',
      },
      version: 0,
    }));
    useStore = require('../store/programChangesStore').useProgramChangesStore;
    await useStore.persist.rehydrate();
    expect(store().changes).toEqual({ v: 1, swaps: PULL });
    expect(store().updatedAt).toBe('2026-12-08T00:00:00.000Z');
    expect(store().syncUid).toBeNull();
  });

  it('starts empty when nothing was saved or what was saved is not changes', async () => {
    await useStore.persist.rehydrate();
    expect(store().changes).toEqual({ v: 1, swaps: {} });
    expect(store().updatedAt).toBe('');
    storage.getItem.mockResolvedValue(JSON.stringify({ state: { changes: 'x', updatedAt: 7 }, version: 0 }));
    await useStore.persist.rehydrate();
    expect(store().changes).toEqual({ v: 1, swaps: {} });
    expect(store().updatedAt).toBe('');
  });
});

describe('startSync', () => {
  it('reads the one document for this person, and starts sync', async () => {
    await store().startSync('u1');
    expect(firestore.doc).toHaveBeenCalledWith({}, 'users', 'u1', 'data', 'programChanges');
    expect(firestore.getDoc).toHaveBeenCalledWith({ path: PATH });
    expect(store().syncUid).toBe('u1');
  });

  it('takes the cloud copy when it is newer than this phone\'s, all of it, checked', async () => {
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    jest.setSystemTime(new Date('2026-12-10T13:00:00.000Z'));
    firestore.getDoc.mockResolvedValue(cloud({ updatedAt: '2026-12-11T00:00:00.000Z' }));
    await store().startSync('u1');
    expect(store().changes).toEqual({ v: 1, swaps: { 'upper-lower-strength': { 0: { 'Lat Pulldown': 'Pull-Up' } } } });
    expect(store().updatedAt).toBe('2026-12-11T00:00:00.000Z');
  });

  it('keeps this phone\'s copy when it is newer than the cloud\'s, and writes it to the cloud', async () => {
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    firestore.getDoc.mockResolvedValue(cloud({ updatedAt: '2026-12-09T00:00:00.000Z' }));
    await store().startSync('u1');
    expect(store().changes.swaps).toEqual(PULL);
    await quiet();
    expect(writes()).toHaveLength(1);
    expect(writes()[0][0].path).toBe(PATH);
    expect(writes()[0][1].changes.swaps).toEqual(PULL);
  });

  it('takes a cloud copy on a phone that has nothing of its own', async () => {
    firestore.getDoc.mockResolvedValue(cloud());
    await store().startSync('u1');
    expect(Object.keys(store().changes.swaps)).toEqual(['upper-lower-strength']);
  });

  it('checks what the cloud holds: a damaged copy cannot put anything wrong in', async () => {
    firestore.getDoc.mockResolvedValue(cloud({ changes: { swaps: { 'push-pull-legs': { 1: { 'Pull-Up': 'Lat Pulldown', 'Face Pull': 7 } }, 'Bad Id!': 5 } } }));
    await store().startSync('u1');
    expect(store().changes).toEqual({ v: 1, swaps: PULL });
    firestore.getDoc.mockResolvedValue(cloud({ changes: 'junk', updatedAt: '2026-12-12T00:00:00.000Z' }));
    await store().startSync('u1');
    expect(store().changes).toEqual({ v: 1, swaps: {} });
  });

  it('ignores a cloud copy that has no time on it, or one that is not a document at all', async () => {
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    firestore.getDoc.mockResolvedValue(cloud({ updatedAt: undefined }));
    await store().startSync('u1');
    expect(store().changes.swaps).toEqual(PULL);
    firestore.getDoc.mockResolvedValue({ exists: () => true, data: () => null });
    await store().startSync('u1');
    expect(store().changes.swaps).toEqual(PULL);
  });

  it('does not write back what it has just taken from the cloud', async () => {
    firestore.getDoc.mockResolvedValue(cloud());
    await store().startSync('u1');
    await quiet();
    expect(writes()).toHaveLength(0);
  });

  it('starts anyway when the cloud can not be reached, and keeps the phone\'s copy', async () => {
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    firestore.getDoc.mockRejectedValue(new Error('offline'));
    await store().startSync('u1');
    expect(store().changes.swaps).toEqual(PULL);
    expect(store().syncUid).toBe('u1');
    expect(warn).toHaveBeenCalledWith('[programChangesStore] load error:', 'offline');
  });

  it('keeps the copy when the same person starts sync again', async () => {
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await store().startSync('u1');
    expect(store().changes.swaps).toEqual(PULL);
  });

  it('starts another person who signs in on this phone from their own copy, never the last person\'s', async () => {
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    firestore.getDoc.mockResolvedValue(cloud());
    await store().startSync('u2');
    expect(store().syncUid).toBe('u2');
    expect(Object.keys(store().changes.swaps)).toEqual(['upper-lower-strength']);
  });

  it('starts the next person from nothing when they have nothing in the cloud, and writes nothing for them', async () => {
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await quiet();
    firestore.setDoc.mockClear();
    await store().startSync('u2');
    await quiet();
    expect(store().changes.swaps).toEqual({});
    expect(store().updatedAt).toBe('');
    expect(writes()).toHaveLength(0);
  });

  it('does not let a write that was waiting for the first person put the next person\'s copy in the first one\'s', async () => {
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    firestore.getDoc.mockResolvedValue(cloud());
    await store().startSync('u2');
    await quiet();
    expect(writes().filter(([ref]) => ref.path === PATH)).toHaveLength(0);
    expect(writes().filter(([ref]) => ref.path === 'users/u2/data/programChanges')).toHaveLength(0);
  });

  it('does not write the next person\'s copy to the first person\'s document when a write for the first person is still queued', async () => {
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    let release;
    firestore.setDoc.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));
    await quiet(); // the first write is on its way and has not finished
    store().swap('push-pull-legs', 1, 'Barbell Curl', 'Dumbbell Curl');
    await quiet(); // so the second one waits behind it
    await store().startSync('u2');
    store().swap('push-pull-legs', 0, 'Lateral Raise', 'Dumbbell Lateral Raise'); // the next person's own change
    release();
    await quiet();
    const toFirst = writes().filter(([ref]) => ref.path === PATH);
    expect(toFirst).toHaveLength(1); // only the write that was already on its way
    expect(JSON.stringify(toFirst)).not.toContain('Lateral Raise');
    expect(writes().filter(([ref]) => ref.path === 'users/u2/data/programChanges')).toHaveLength(1);
  });

  it('does nothing without a user', async () => {
    await store().startSync(undefined);
    await store().startSync('');
    expect(firestore.getDoc).not.toHaveBeenCalled();
    expect(store().syncUid).toBeNull();
  });
});

describe('the cloud copy', () => {
  it('is not written before sync has started', async () => {
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await quiet(delay * 4);
    expect(writes()).toHaveLength(0);
  });

  it('is one document, with the changes and the time of the last change', async () => {
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await quiet();
    expect(writes()).toHaveLength(1);
    const [ref, body] = writes()[0];
    expect(ref.path).toBe(PATH);
    expect(Object.keys(body).sort()).toEqual(['changes', 'updatedAt']);
    expect(body.changes).toEqual({ v: 1, swaps: PULL });
    expect(body.updatedAt).toBe('2026-12-10T12:00:00.000Z');
  });

  it('is written once things have gone quiet, not for every change', async () => {
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await quiet(delay - 500);
    store().swap('push-pull-legs', 1, 'Barbell Curl', 'Dumbbell Curl');
    await quiet(delay - 500);
    expect(writes()).toHaveLength(0);
    await quiet(500);
    expect(writes()).toHaveLength(1);
    expect(Object.keys(writes()[0][1].changes.swaps['push-pull-legs'][1])).toEqual(['Pull-Up', 'Barbell Curl']);
  });

  it('waits 2 seconds', async () => {
    expect(delay).toBe(2000);
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await quiet(delay - 1);
    expect(writes()).toHaveLength(0);
    await quiet(1);
    expect(writes()).toHaveLength(1);
  });

  it('is not written again when nothing new has been said', async () => {
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await quiet();
    // Changes that leave the changes as they were: putting back what was never swapped, a swap to something that is not an exercise.
    store().restore('push-pull-legs', 2, 'Squat');
    store().swap('push-pull-legs', 1, 'Barbell Curl', 'Not An Exercise');
    await quiet();
    expect(writes()).toHaveLength(1);
  });

  it('is not created for someone who has changed nothing', async () => {
    await store().startSync('u1');
    await quiet(delay * 3);
    expect(writes()).toHaveLength(0);
  });

  it('is written for someone who put everything back after it was written, so the putting back is not lost', async () => {
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await quiet();
    store().restore('push-pull-legs', 1, 'Pull-Up');
    await quiet();
    expect(writes()).toHaveLength(2);
    expect(writes()[1][1].changes.swaps).toEqual({});
  });

  it('is sent without anything Firestore refuses: no undefined, whatever was in the state', async () => {
    await store().startSync('u1');
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await quiet();
    const hasUndefined = (o) => (o !== null && typeof o === 'object' ? Object.values(o).some((v) => v === undefined || hasUndefined(v)) : false);
    expect(hasUndefined(writes()[0][1])).toBe(false);
  });

  it('is tried again at the next change after a write fails, and a failure does not break the app', async () => {
    await store().startSync('u1');
    firestore.setDoc.mockRejectedValueOnce(new Error('quota'));
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await quiet();
    expect(warn).toHaveBeenCalledWith('[programChangesStore] sync error:', 'quota');
    store().swap('push-pull-legs', 1, 'Barbell Curl', 'Dumbbell Curl');
    await quiet();
    expect(writes()).toHaveLength(2);
    expect(writes()[1][1].changes.swaps['push-pull-legs'][1]).toEqual({ 'Pull-Up': 'Lat Pulldown', 'Barbell Curl': 'Dumbbell Curl' });
  });

  it('is written one write at a time, in order', async () => {
    await store().startSync('u1');
    let finish;
    firestore.setDoc.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    store().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    await quiet();
    store().swap('push-pull-legs', 1, 'Barbell Curl', 'Dumbbell Curl');
    await quiet();
    expect(writes()).toHaveLength(1);
    finish();
    await flush();
    expect(writes()).toHaveLength(2);
    expect(writes()[1][1].changes.swaps['push-pull-legs'][1]).toEqual({ 'Pull-Up': 'Lat Pulldown', 'Barbell Curl': 'Dumbbell Curl' });
  });
});
