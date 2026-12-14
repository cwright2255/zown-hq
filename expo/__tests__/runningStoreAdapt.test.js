jest.mock('../src/config/firebase', () => ({ db: {} }));

jest.mock('firebase/firestore', () => ({
  doc: jest.fn((...args) => ({ path: args.slice(1).join('/') })),
  getDoc: jest.fn(),
  setDoc: jest.fn(async () => undefined),
  collection: jest.fn(),
  getDocs: jest.fn(async () => ({ empty: true, docs: [] })),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

import { getDoc, setDoc } from 'firebase/firestore';
import { useRunningStore } from '../store/runningStore';
import { easeFor, suggestionFor } from '../lib/runningAdapt';

const store = () => useRunningStore.getState();
const progressOf = (id = 'c25k') => store().programProgress[id];
const effort = (n, extra = {}) => ({
  runId: `r${n}`, week: 1, sessionIndex: n - 1, at: new Date(Date.UTC(2026, 5, n)).toISOString(), fraction: 1, counted: true, ...extra,
});
const lastWrite = () => setDoc.mock.calls[setDoc.mock.calls.length - 1][1];

beforeEach(() => {
  useRunningStore.setState({ programProgress: {}, activeProgramId: null, runs: [], favoriteProgramIds: [] });
  setDoc.mockClear();
  getDoc.mockReset();
});

describe('completeProgramSession keeps what the plan has learned', () => {
  it('keeps the history and the rest when a week finishes', () => {
    store().startProgram('c25k', 'u1');
    store().completeProgramSession('c25k', 3, 'u1');
    store().recordProgramEffort('c25k', effort(1, { felt: 'hard' }), 'u1');
    store().rateProgramSession('c25k', 'r1', 'hard', 'u1');
    store().dismissProgramSuggestion('c25k', 'easy-1-r1', 'u1');
    store().completeProgramSession('c25k', 3, 'u1');
    store().completeProgramSession('c25k', 3, 'u1'); // third session: the week is done
    const p = progressOf();
    expect(p.currentWeek).toBe(2);
    expect(p.completedSessionIndexes).toEqual([]);
    expect(p.history).toHaveLength(1);
    expect(p.history[0]).toMatchObject({ runId: 'r1', felt: 'hard' });
    expect(p.dismissedSuggestion).toBe('easy-1-r1');
  });

  it('still starts and advances a program that has no history', () => {
    store().startProgram('c25k', 'u1');
    expect(progressOf()).toEqual({ currentWeek: 1, completedSessionIndexes: [] });
    store().completeProgramSession('c25k', 2, 'u1');
    expect(progressOf()).toEqual({ currentWeek: 1, completedSessionIndexes: [0] });
    store().completeProgramSession('c25k', 2, 'u1');
    expect(progressOf()).toEqual({ currentWeek: 2, completedSessionIndexes: [] });
  });
});

describe('recordProgramEffort', () => {
  it('adds the session to the program that was started', () => {
    store().startProgram('c25k', 'u1');
    store().recordProgramEffort('c25k', effort(1), 'u1');
    expect(progressOf().history).toEqual([{ ...effort(1), felt: null }]);
    expect(progressOf().currentWeek).toBe(1);
  });

  it('keeps one entry per run and the newest few', () => {
    store().startProgram('c25k', 'u1');
    for (let i = 1; i <= 12; i += 1) store().recordProgramEffort('c25k', effort(i), 'u1');
    store().recordProgramEffort('c25k', effort(12, { counted: false, fraction: 0.3 }), 'u1');
    const h = progressOf().history;
    expect(h).toHaveLength(8);
    expect(h[h.length - 1]).toMatchObject({ runId: 'r12', counted: false, fraction: 0.3 });
  });

  it('does nothing for a program that was never started', () => {
    store().recordProgramEffort('c25k', effort(1), 'u1');
    expect(store().programProgress).toEqual({});
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('does not keep something that is not a session', () => {
    store().startProgram('c25k', 'u1');
    store().recordProgramEffort('c25k', { runId: 'x' }, 'u1');
    store().recordProgramEffort('c25k', null, 'u1');
    expect(progressOf().history).toEqual([]);
  });

  it('is saved to the cloud with the rest of the progress', () => {
    store().startProgram('c25k', 'u1');
    setDoc.mockClear();
    store().recordProgramEffort('c25k', effort(1), 'u1');
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(setDoc.mock.calls[0][0].path).toBe('users/u1/data/running');
    expect(lastWrite().programProgress.c25k.history[0].runId).toBe('r1');
    expect(lastWrite().programProgress.c25k.currentWeek).toBe(1);
  });

  it('leaves other programs alone', () => {
    store().startProgram('c25k', 'u1');
    store().startProgram('speed-builder', 'u1');
    store().recordProgramEffort('c25k', effort(1), 'u1');
    expect(progressOf('speed-builder').history).toBeUndefined();
  });
});

describe('rateProgramSession', () => {
  beforeEach(() => {
    store().startProgram('c25k', 'u1');
    store().recordProgramEffort('c25k', effort(1), 'u1');
    store().recordProgramEffort('c25k', effort(2), 'u1');
  });

  it('keeps what the person said on that session', () => {
    store().rateProgramSession('c25k', 'r2', 'hard', 'u1');
    expect(progressOf().history.map((e) => e.felt)).toEqual([null, 'hard']);
  });

  it('lets them change their mind', () => {
    store().rateProgramSession('c25k', 'r2', 'hard', 'u1');
    store().rateProgramSession('c25k', 'r2', 'easy', 'u1');
    expect(progressOf().history[1].felt).toBe('easy');
  });

  it('ignores an unknown run, an unknown answer, or a program that was never started', () => {
    store().rateProgramSession('c25k', 'nope', 'hard', 'u1');
    store().rateProgramSession('c25k', 'r1', 'awful', 'u1');
    store().rateProgramSession('speed-builder', 'r1', 'hard', 'u1');
    expect(progressOf().history.map((e) => e.felt)).toEqual([null, null]);
    expect(store().programProgress['speed-builder']).toBeUndefined();
  });

  it('is saved to the cloud', () => {
    setDoc.mockClear();
    store().rateProgramSession('c25k', 'r1', 'right', 'u1');
    expect(lastWrite().programProgress.c25k.history[0].felt).toBe('right');
  });
});

describe('moveProgramToWeek', () => {
  beforeEach(() => {
    store().startProgram('c25k', 'u1');
    store().completeProgramSession('c25k', 3, 'u1');
    store().recordProgramEffort('c25k', effort(1, { week: 1 }), 'u1');
    store().rateProgramSession('c25k', 'r1', 'easy', 'u1');
  });

  it('moves to the week, starts it fresh, and keeps the history', () => {
    store().moveProgramToWeek('c25k', 3, 'u1');
    const p = progressOf();
    expect(p.currentWeek).toBe(3);
    expect(p.completedSessionIndexes).toEqual([]);
    expect(p.history).toHaveLength(1);
    expect(Number.isNaN(Date.parse(p.movedAt))).toBe(false);
  });

  it('works for going back as well', () => {
    store().moveProgramToWeek('c25k', 3, 'u1');
    store().moveProgramToWeek('c25k', 2, 'u1');
    expect(progressOf().currentWeek).toBe(2);
  });

  it('clears a turned-down suggestion', () => {
    store().dismissProgramSuggestion('c25k', 'easy-1-r1', 'u1');
    store().moveProgramToWeek('c25k', 2, 'u1');
    expect(progressOf().dismissedSuggestion).toBeNull();
  });

  it('refuses a week that is not a week, or a program that was never started', () => {
    store().moveProgramToWeek('c25k', 0, 'u1');
    store().moveProgramToWeek('c25k', -2, 'u1');
    store().moveProgramToWeek('c25k', 'soon', 'u1');
    store().moveProgramToWeek('c25k', undefined, 'u1');
    expect(progressOf().currentWeek).toBe(1);
    store().moveProgramToWeek('speed-builder', 2, 'u1');
    expect(store().programProgress['speed-builder']).toBeUndefined();
  });

  it('is saved to the cloud', () => {
    setDoc.mockClear();
    store().moveProgramToWeek('c25k', 2, 'u1');
    expect(lastWrite().programProgress.c25k.currentWeek).toBe(2);
    expect(lastWrite().programProgress.c25k.movedAt).toEqual(expect.any(String));
  });
});

describe('dismissProgramSuggestion', () => {
  it('keeps the key it was given', () => {
    store().startProgram('c25k', 'u1');
    store().dismissProgramSuggestion('c25k', 'back-4-123', 'u1');
    expect(progressOf().dismissedSuggestion).toBe('back-4-123');
  });

  it('ignores an empty key, one that is not text, or a program that was never started', () => {
    store().startProgram('c25k', 'u1');
    store().dismissProgramSuggestion('c25k', '', 'u1');
    store().dismissProgramSuggestion('c25k', 7, 'u1');
    store().dismissProgramSuggestion('speed-builder', 'x', 'u1');
    expect(progressOf().dismissedSuggestion).toBeUndefined();
    expect(store().programProgress['speed-builder']).toBeUndefined();
  });
});

describe('the whole loop, through the real store', () => {
  const finish = (n, week, sessionIndex, extra = {}) => {
    store().completeProgramSession('c25k', 3, 'u1');
    store().recordProgramEffort('c25k', effort(n, { week, sessionIndex, ...extra }), 'u1');
  };

  it('eases the next session after a hard one, and goes back to the written plan after a good one', () => {
    store().startProgram('c25k', 'u1');
    finish(1, 1, 0);
    store().rateProgramSession('c25k', 'r1', 'hard', 'u1');
    expect(easeFor(progressOf(), 1, 1).steps).toBe(1);
    finish(2, 1, 1);
    store().rateProgramSession('c25k', 'r2', 'right', 'u1');
    expect(easeFor(progressOf(), 1, 2).steps).toBe(0);
  });

  it('keeps the ease across the end of a week', () => {
    store().startProgram('c25k', 'u1');
    finish(1, 1, 0);
    finish(2, 1, 1);
    finish(3, 1, 2);
    store().rateProgramSession('c25k', 'r3', 'hard', 'u1');
    expect(progressOf().currentWeek).toBe(2);
    expect(easeFor(progressOf(), 2, 0).steps).toBe(1);
  });

  it('offers a week up after two easy ones and stops offering once it is taken', () => {
    store().startProgram('c25k', 'u1');
    finish(1, 1, 0);
    store().rateProgramSession('c25k', 'r1', 'easy', 'u1');
    finish(2, 1, 1);
    store().rateProgramSession('c25k', 'r2', 'easy', 'u1');
    const now = Date.UTC(2026, 5, 3);
    const offer = suggestionFor(progressOf(), { now, weekCount: 9 });
    expect(offer).toMatchObject({ kind: 'ahead', toWeek: 2 });
    store().moveProgramToWeek('c25k', offer.toWeek, 'u1');
    expect(suggestionFor(progressOf(), { now: Date.now(), weekCount: 9 })).toBeNull();
    expect(progressOf().currentWeek).toBe(2);
  });

  it('stays quiet after "Keep my plan"', () => {
    store().startProgram('c25k', 'u1');
    finish(1, 1, 0);
    store().rateProgramSession('c25k', 'r1', 'easy', 'u1');
    finish(2, 1, 1);
    store().rateProgramSession('c25k', 'r2', 'easy', 'u1');
    const now = Date.UTC(2026, 5, 3);
    const offer = suggestionFor(progressOf(), { now, weekCount: 9 });
    store().dismissProgramSuggestion('c25k', offer.key, 'u1');
    expect(suggestionFor(progressOf(), { now, weekCount: 9 })).toBeNull();
  });

  it('comes back from the cloud with everything in it', async () => {
    store().startProgram('c25k', 'u1');
    finish(1, 1, 0);
    store().rateProgramSession('c25k', 'r1', 'hard', 'u1');
    const saved = JSON.parse(JSON.stringify(lastWrite().programProgress));
    useRunningStore.setState({ programProgress: {} });
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({ runs: [], programProgress: saved, activeProgramId: 'c25k' }) });
    await store().loadRuns('u1');
    expect(progressOf().history[0]).toMatchObject({ runId: 'r1', felt: 'hard' });
    expect(easeFor(progressOf(), 1, 1).steps).toBe(1);
  });

  it('copes with progress saved before the plans adapted', async () => {
    getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ runs: [], programProgress: { c25k: { currentWeek: 3, completedSessionIndexes: [0] } } }),
    });
    await store().loadRuns('u1');
    expect(easeFor(progressOf(), 3, 1)).toEqual({ steps: 0, reason: null });
    expect(suggestionFor(progressOf(), { now: Date.now(), weekCount: 9 })).toBeNull();
    store().recordProgramEffort('c25k', effort(1, { week: 3 }), 'u1');
    expect(progressOf()).toMatchObject({ currentWeek: 3, completedSessionIndexes: [0] });
    expect(progressOf().history).toHaveLength(1);
  });
});
