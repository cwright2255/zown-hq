import {
  ADAPT, FEELINGS, cleanEntry, cleanHistory, addEffort, rateEffort, findEffort, fractionDone, clampEase,
  easeIntervals, easeFor, suggestionFor,
} from '../lib/runningAdapt';
import { RUNNING_PROGRAMS, getSessionIntervals } from '../data/runningPrograms';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 5, 1);
const at = (n) => new Date(START + n * DAY).toISOString();
const entry = (n, extra = {}) => ({
  runId: `r${n}`, week: 1, sessionIndex: 0, at: at(n), fraction: 1, counted: true, felt: null, ...extra,
});
const progress = (history, extra = {}) => ({ currentWeek: 2, completedSessionIndexes: [0], history, ...extra });
const nowAfter = (n, days = 1) => START + (n + days) * DAY;

describe('cleanEntry', () => {
  it('keeps a good entry as it is', () => {
    expect(cleanEntry(entry(1, { felt: 'hard' }))).toEqual(entry(1, { felt: 'hard' }));
  });

  it('turns a number run id into text, so ids from the run screen and from the URL meet', () => {
    expect(cleanEntry(entry(1, { runId: 42 })).runId).toBe('42');
  });

  it.each([
    ['nothing', null],
    ['text', 'hello'],
    ['no run id', entry(1, { runId: '' })],
    ['no run id at all', { ...entry(1), runId: undefined }],
    ['week 0', entry(1, { week: 0 })],
    ['a part week', entry(1, { week: 1.5 })],
    ['week as words', entry(1, { week: 'two' })],
    ['a negative session', entry(1, { sessionIndex: -1 })],
    ['a time that is not a time', entry(1, { at: 'yesterday-ish' })],
    ['no time', entry(1, { at: undefined })],
    ['a fraction that is not a number', entry(1, { fraction: 'lots' })],
  ])('drops an entry with %s', (_name, raw) => {
    expect(cleanEntry(raw)).toBeNull();
  });

  it('keeps the fraction between 0 and 1 and to two places', () => {
    expect(cleanEntry(entry(1, { fraction: 1.7 })).fraction).toBe(1);
    expect(cleanEntry(entry(1, { fraction: -0.4 })).fraction).toBe(0);
    expect(cleanEntry(entry(1, { fraction: 0.66666 })).fraction).toBe(0.67);
  });

  it('counts a session unless it says it did not', () => {
    expect(cleanEntry(entry(1, { counted: undefined })).counted).toBe(true);
    expect(cleanEntry(entry(1, { counted: true })).counted).toBe(true);
    expect(cleanEntry(entry(1, { counted: false })).counted).toBe(false);
  });

  it('only keeps an answer that is one of the three', () => {
    FEELINGS.forEach((f) => expect(cleanEntry(entry(1, { felt: f })).felt).toBe(f));
    expect(cleanEntry(entry(1, { felt: 'meh' })).felt).toBeNull();
    expect(cleanEntry(entry(1, { felt: 3 })).felt).toBeNull();
  });
});

describe('cleanHistory', () => {
  it('is empty for progress with no history, or history that is not a list', () => {
    expect(cleanHistory(null)).toEqual([]);
    expect(cleanHistory({})).toEqual([]);
    expect(cleanHistory({ history: 'x' })).toEqual([]);
    expect(cleanHistory({ history: { 0: entry(1) } })).toEqual([]);
  });

  it('drops what is not a session and keeps the rest', () => {
    const out = cleanHistory({ history: [entry(1), null, 7, { runId: 'x' }, entry(2)] });
    expect(out.map((e) => e.runId)).toEqual(['r1', 'r2']);
  });

  it('keeps one entry per run, the first', () => {
    const out = cleanHistory({ history: [entry(1, { felt: 'easy' }), entry(1, { felt: 'hard' })] });
    expect(out).toHaveLength(1);
    expect(out[0].felt).toBe('easy');
  });

  it('puts the oldest first, whatever order it was saved in', () => {
    const out = cleanHistory({ history: [entry(3), entry(1), entry(2)] });
    expect(out.map((e) => e.runId)).toEqual(['r1', 'r2', 'r3']);
  });

  it('keeps the newest few', () => {
    const many = Array.from({ length: 12 }, (_, i) => entry(i + 1));
    const out = cleanHistory({ history: many });
    expect(out).toHaveLength(ADAPT.maxHistory);
    expect(out[out.length - 1].runId).toBe('r12');
    expect(out[0].runId).toBe('r5');
  });

  it('does not change what it was given', () => {
    const raw = { history: [entry(2), entry(1)] };
    const copy = JSON.parse(JSON.stringify(raw));
    cleanHistory(raw);
    expect(raw).toEqual(copy);
  });
});

describe('addEffort', () => {
  it('adds a session at the end', () => {
    const out = addEffort([entry(1)], entry(2));
    expect(out.map((e) => e.runId)).toEqual(['r1', 'r2']);
  });

  it('starts a history from nothing', () => {
    expect(addEffort(undefined, entry(1))).toEqual([entry(1)]);
    expect(addEffort(null, entry(1))).toEqual([entry(1)]);
  });

  it('replaces a session with the same run id instead of adding it twice', () => {
    const out = addEffort([entry(1, { felt: 'easy' })], entry(1, { felt: 'hard' }));
    expect(out).toHaveLength(1);
    expect(out[0].felt).toBe('hard');
  });

  it('puts a late-arriving older session in its place by time', () => {
    const out = addEffort([entry(1), entry(3)], entry(2));
    expect(out.map((e) => e.runId)).toEqual(['r1', 'r2', 'r3']);
  });

  it('leaves the history as it was for something that is not a session', () => {
    expect(addEffort([entry(1)], { runId: 'x' })).toEqual([entry(1)]);
    expect(addEffort([entry(1)], null)).toEqual([entry(1)]);
  });

  it('never keeps more than the limit, dropping the oldest', () => {
    let history = [];
    for (let i = 1; i <= ADAPT.maxHistory + 5; i += 1) history = addEffort(history, entry(i));
    expect(history).toHaveLength(ADAPT.maxHistory);
    expect(history[0].runId).toBe('r6');
    expect(history[history.length - 1].runId).toBe(`r${ADAPT.maxHistory + 5}`);
  });

  it('does not change what it was given', () => {
    const base = [entry(1)];
    const copy = JSON.parse(JSON.stringify(base));
    addEffort(base, entry(2));
    expect(base).toEqual(copy);
  });
});

describe('rateEffort', () => {
  it('sets what the person said on that session only', () => {
    const out = rateEffort([entry(1), entry(2)], 'r2', 'hard');
    expect(out.map((e) => e.felt)).toEqual([null, 'hard']);
  });

  it('lets the person change their answer', () => {
    const once = rateEffort([entry(1)], 'r1', 'hard');
    expect(rateEffort(once, 'r1', 'right')[0].felt).toBe('right');
  });

  it('matches a run id given as a number', () => {
    expect(rateEffort([entry(1)], 1, 'easy')[0].felt).toBeNull(); // 'r1' is not '1'
    expect(rateEffort([entry(1, { runId: '1' })], 1, 'easy')[0].felt).toBe('easy');
  });

  it('changes nothing for an unknown run or an answer that is not one of the three', () => {
    expect(rateEffort([entry(1)], 'nope', 'hard')).toEqual([entry(1)]);
    expect(rateEffort([entry(1)], 'r1', 'terrible')).toEqual([entry(1)]);
    expect(rateEffort([entry(1)], 'r1', undefined)).toEqual([entry(1)]);
  });

  it('copes with no history', () => {
    expect(rateEffort(undefined, 'r1', 'hard')).toEqual([]);
  });
});

describe('findEffort', () => {
  const map = {
    c25k: { history: [entry(1), entry(2)] },
    'speed-builder': { history: [entry(3, { runId: 'sb-1' })] },
  };

  it('finds the program and the session by the run id', () => {
    const found = findEffort(map, 'sb-1');
    expect(found.programId).toBe('speed-builder');
    expect(found.entry.runId).toBe('sb-1');
    expect(findEffort(map, 'r2').programId).toBe('c25k');
  });

  it('finds a run id that arrives as a number', () => {
    expect(findEffort({ p: { history: [entry(1, { runId: '17' })] } }, 17).entry.runId).toBe('17');
  });

  it('is null for an unknown run, no run, or progress that is not there', () => {
    expect(findEffort(map, 'zzz')).toBeNull();
    expect(findEffort(map, null)).toBeNull();
    expect(findEffort(map, undefined)).toBeNull();
    expect(findEffort(null, 'r1')).toBeNull();
    expect(findEffort('text', 'r1')).toBeNull();
    expect(findEffort({ c25k: null, x: 3 }, 'r1')).toBeNull();
  });

  it('copes with something else sitting where the progress should be', () => {
    expect(findEffort({ runs: [], loadRuns: () => {} }, 'r1')).toBeNull();
  });
});

describe('fractionDone', () => {
  it('is the share of the plan that was done, to two places', () => {
    expect(fractionDone(1200, 600)).toBe(0.5);
    expect(fractionDone(900, 300)).toBe(0.33);
  });

  it('never goes over 1', () => {
    expect(fractionDone(600, 900)).toBe(1);
  });

  it('is 0 with no plan, no time, or nonsense', () => {
    expect(fractionDone(0, 100)).toBe(0);
    expect(fractionDone(600, 0)).toBe(0);
    expect(fractionDone(600, -5)).toBe(0);
    expect(fractionDone(undefined, 100)).toBe(0);
    expect(fractionDone(600, NaN)).toBe(0);
  });
});

describe('clampEase', () => {
  it('keeps a number of steps from 0 to the most', () => {
    expect(clampEase(0)).toBe(0);
    expect(clampEase('1')).toBe(1);
    expect(clampEase(2)).toBe(2);
    expect(clampEase(5)).toBe(ADAPT.maxEase);
    expect(clampEase(-2)).toBe(0);
  });

  it('gives 0 for anything that is not a number', () => {
    [undefined, null, 'abc', NaN, {}, []].forEach((v) => expect(clampEase(v)).toBe(0));
  });

  it('rounds a part step', () => {
    expect(clampEase('1.4')).toBe(1);
    expect(clampEase('1.6')).toBe(2);
  });
});

describe('easeIntervals', () => {
  const week1 = getSessionIntervals('c25k', 1, 0); // run 60 / walk 90, eight times

  it('gives the same plan back for 0 steps, nothing to ease, or nonsense', () => {
    expect(easeIntervals(week1, 0)).toBe(week1);
    expect(easeIntervals(week1, undefined)).toBe(week1);
    expect(easeIntervals(week1, 'abc')).toBe(week1);
    expect(easeIntervals(null, 1)).toBeNull();
    expect(easeIntervals(undefined, 1)).toBeUndefined();
  });

  it('shortens each run and lengthens each walk by one step', () => {
    const out = easeIntervals(week1, 1);
    expect(out).toHaveLength(week1.length);
    expect(out[0]).toEqual({ type: 'run', seconds: 50, cue: 'Run' });
    expect(out[1]).toEqual({ type: 'walk', seconds: 110, cue: 'Walk' });
  });

  it('does two steps for two', () => {
    const out = easeIntervals(week1, 2);
    expect(out[0].seconds).toBe(40);
    expect(out[1].seconds).toBe(125);
  });

  it('asks for no more than two steps however many are asked for', () => {
    expect(easeIntervals(week1, 9)).toEqual(easeIntervals(week1, 2));
  });

  it('only shortens a continuous run, since it has no walks to lengthen', () => {
    const week7 = getSessionIntervals('c25k', 7, 0); // 25 minutes
    expect(week7).toHaveLength(1);
    expect(easeIntervals(week7, 1)).toEqual([{ type: 'run', seconds: 1275, cue: 'Run' }]);
    expect(easeIntervals(week7, 2)).toEqual([{ type: 'run', seconds: 1050, cue: 'Run' }]);
  });

  it('never makes a run shorter than 30 seconds, or longer than it was', () => {
    const tiny = [{ type: 'run', seconds: 30, cue: 'Run' }, { type: 'run', seconds: 20, cue: 'Run' }];
    const out = easeIntervals(tiny, 2);
    expect(out[0].seconds).toBe(30);
    expect(out[1].seconds).toBe(20); // already under the floor: left alone, never lengthened
  });

  it('does not touch what it does not know', () => {
    const odd = [{ type: 'rest', seconds: 40, cue: 'Rest' }, { type: 'run', seconds: 0, cue: 'Run' }, null];
    expect(easeIntervals(odd, 2)).toEqual(odd);
  });

  it('does not change the plan it was given', () => {
    const copy = JSON.parse(JSON.stringify(week1));
    easeIntervals(week1, 2);
    expect(week1).toEqual(copy);
  });

  it('keeps every cue and the order of runs and walks', () => {
    const out = easeIntervals(week1, 2);
    expect(out.map((iv) => [iv.type, iv.cue])).toEqual(week1.map((iv) => [iv.type, iv.cue]));
  });

  describe('every session of every program', () => {
    const sessions = [];
    RUNNING_PROGRAMS.forEach((p) => p.weeks.forEach((w) => {
      for (let i = 0; i < (w.sessionsPerWeek || 1); i += 1) {
        const iv = getSessionIntervals(p.id, w.week, i);
        if (iv) sessions.push([`${p.id} week ${w.week} session ${i + 1}`, iv]);
      }
    }));

    it('has sessions to check', () => {
      expect(sessions.length).toBeGreaterThan(30);
    });

    it.each(sessions)('%s: easier means no longer runs, no shorter walks, the same shape', (_label, iv) => {
      [1, 2].forEach((steps) => {
        const out = easeIntervals(iv, steps);
        expect(out).toHaveLength(iv.length);
        out.forEach((e, i) => {
          expect(e.type).toBe(iv[i].type);
          expect(e.cue).toBe(iv[i].cue);
          if (e.type === 'run') {
            expect(e.seconds).toBeLessThanOrEqual(iv[i].seconds);
            expect(e.seconds).toBeGreaterThanOrEqual(ADAPT.minRunSeconds);
          } else {
            expect(e.seconds).toBeGreaterThanOrEqual(iv[i].seconds);
          }
          expect(e.seconds % ADAPT.roundTo).toBe(0);
        });
        const runBefore = iv.filter((x) => x.type === 'run').reduce((s, x) => s + x.seconds, 0);
        const runAfter = out.filter((x) => x.type === 'run').reduce((s, x) => s + x.seconds, 0);
        expect(runAfter).toBeLessThan(runBefore);
      });
    });

    it.each(sessions)('%s: two steps ease at least as much as one', (_label, iv) => {
      const one = easeIntervals(iv, 1);
      const two = easeIntervals(iv, 2);
      one.forEach((e, i) => {
        if (e.type === 'run') expect(two[i].seconds).toBeLessThanOrEqual(e.seconds);
        else expect(two[i].seconds).toBeGreaterThanOrEqual(e.seconds);
      });
    });
  });
});

describe('easeFor', () => {
  // Week 2, one session done: the session the person is up to is session index 1 of week 2.
  const NEXT = [2, 1];

  it('eases nothing when there is nothing to go on', () => {
    expect(easeFor(null, ...NEXT)).toEqual({ steps: 0, reason: null });
    expect(easeFor(undefined, ...NEXT)).toEqual({ steps: 0, reason: null });
    expect(easeFor('x', ...NEXT)).toEqual({ steps: 0, reason: null });
    expect(easeFor(progress([]), ...NEXT)).toEqual({ steps: 0, reason: null });
    expect(easeFor({ currentWeek: 2, completedSessionIndexes: [0] }, ...NEXT).steps).toBe(0);
  });

  it('eases one step after a session that felt hard, and says why', () => {
    const out = easeFor(progress([entry(1, { felt: 'hard' })]), ...NEXT);
    expect(out.steps).toBe(1);
    expect(out.reason).toMatch(/felt hard/);
  });

  it('eases one step after a session that was ended early, and says why', () => {
    const out = easeFor(progress([entry(1, { counted: false, fraction: 0.4 })]), ...NEXT);
    expect(out.steps).toBe(1);
    expect(out.reason).toMatch(/ended your last session early/);
  });

  it('eases two steps after two in a row', () => {
    const out = easeFor(progress([entry(1, { felt: 'hard' }), entry(2, { counted: false, fraction: 0.5 })]), ...NEXT);
    expect(out.steps).toBe(2);
    expect(out.reason).toMatch(/last two sessions were hard/);
  });

  it('stops at two steps however many in a row', () => {
    const history = [1, 2, 3, 4].map((n) => entry(n, { felt: 'hard' }));
    expect(easeFor(progress(history), ...NEXT).steps).toBe(2);
  });

  it('eases one step when only the last was hard', () => {
    const out = easeFor(progress([entry(1), entry(2, { felt: 'hard' })]), ...NEXT);
    expect(out.steps).toBe(1);
  });

  it('is back to the written plan once a session goes well', () => {
    expect(easeFor(progress([entry(1, { felt: 'hard' }), entry(2, { felt: 'right' })]), ...NEXT).steps).toBe(0);
    expect(easeFor(progress([entry(1, { felt: 'hard' }), entry(2, { felt: 'easy' })]), ...NEXT).steps).toBe(0);
    expect(easeFor(progress([entry(1, { felt: 'hard' }), entry(2)]), ...NEXT).steps).toBe(0); // done, no answer
  });

  it('does not ease after a session that felt right, easy, or got no answer', () => {
    ['right', 'easy', null].forEach((felt) => {
      expect(easeFor(progress([entry(1, { felt })]), ...NEXT).steps).toBe(0);
    });
  });

  it('only eases the session the person is up to', () => {
    const p = progress([entry(1, { felt: 'hard' })]);
    expect(easeFor(p, 2, 1).steps).toBe(1); // up next
    expect(easeFor(p, 2, 0).steps).toBe(0); // already done
    expect(easeFor(p, 2, 2).steps).toBe(0); // later in the week
    expect(easeFor(p, 1, 1).steps).toBe(0); // an earlier week
    expect(easeFor(p, 3, 1).steps).toBe(0); // a later week
  });

  it('follows the first session of a new week too', () => {
    const p = { currentWeek: 3, completedSessionIndexes: [], history: [entry(1, { felt: 'hard' })] };
    expect(easeFor(p, 3, 0).steps).toBe(1);
  });

  it('ignores sessions from before the person moved to another week', () => {
    const p = progress([entry(1, { felt: 'hard' }), entry(2, { felt: 'hard' })], { movedAt: at(3) });
    expect(easeFor(p, ...NEXT).steps).toBe(0);
    const later = progress([entry(1, { felt: 'hard' }), entry(4, { felt: 'hard' })], { movedAt: at(3) });
    expect(easeFor(later, ...NEXT).steps).toBe(1); // only the one after the move counts
  });

  it('treats a missing current week as week 1', () => {
    const p = { completedSessionIndexes: [], history: [entry(1, { felt: 'hard' })] };
    expect(easeFor(p, 1, 0).steps).toBe(1);
  });
});

describe('suggestionFor', () => {
  const opts = (n, extra = {}) => ({ now: nowAfter(n), weekCount: 9, ...extra });

  it('offers nothing with nothing to go on', () => {
    expect(suggestionFor(null, opts(1))).toBeNull();
    expect(suggestionFor('x', opts(1))).toBeNull();
    expect(suggestionFor(progress([]), opts(1))).toBeNull();
    expect(suggestionFor({ currentWeek: 4, completedSessionIndexes: [] }, opts(1))).toBeNull();
  });

  describe('after a break', () => {
    it('offers going back a week after two weeks away', () => {
      const out = suggestionFor(progress([entry(1)], { currentWeek: 4 }), { now: nowAfter(1, ADAPT.gapDays), weekCount: 9 });
      expect(out).toMatchObject({ kind: 'back', toWeek: 3 });
      expect(out.text).toMatch(/14 days/);
      expect(out.text).toMatch(/week 3/);
    });

    it('says how long it has been', () => {
      const out = suggestionFor(progress([entry(1)], { currentWeek: 4 }), { now: nowAfter(1, 30), weekCount: 9 });
      expect(out.text).toMatch(/30 days/);
    });

    it('waits until the two weeks are up', () => {
      const p = progress([entry(1)], { currentWeek: 4 });
      expect(suggestionFor(p, { now: nowAfter(1, ADAPT.gapDays - 1), weekCount: 9 })).toBeNull();
    });

    it('has nowhere to go back to from week 1', () => {
      const p = { currentWeek: 1, completedSessionIndexes: [0], history: [entry(1)] };
      expect(suggestionFor(p, { now: nowAfter(1, 40), weekCount: 9 })).toBeNull();
    });

    it('counts from the last session, not the first', () => {
      const p = progress([entry(1), entry(20)], { currentWeek: 4 });
      expect(suggestionFor(p, { now: nowAfter(20, 5), weekCount: 9 })).toBeNull();
    });

    it('counts from the last move, so going back is not offered again straight away', () => {
      const p = progress([entry(1)], { currentWeek: 3, movedAt: at(30) });
      expect(suggestionFor(p, { now: nowAfter(30, 2), weekCount: 9 })).toBeNull();
      expect(suggestionFor(p, { now: nowAfter(30, 20), weekCount: 9 })).toMatchObject({ kind: 'back', toWeek: 2 });
    });

    it('is not offered once the program is finished', () => {
      const p = progress([entry(1)], { currentWeek: 10 });
      expect(suggestionFor(p, { now: nowAfter(1, 60), weekCount: 9 })).toBeNull();
    });
  });

  describe('after hard sessions', () => {
    it('offers going back a week after two hard ones in a row', () => {
      const p = progress([entry(1, { felt: 'hard' }), entry(2, { counted: false, fraction: 0.5 })], { currentWeek: 5 });
      const out = suggestionFor(p, opts(2));
      expect(out).toMatchObject({ kind: 'back', toWeek: 4 });
      expect(out.text).toMatch(/last two sessions were hard/);
    });

    it('does not for one hard session', () => {
      expect(suggestionFor(progress([entry(1, { felt: 'hard' })], { currentWeek: 5 }), opts(1))).toBeNull();
    });

    it('does not when a good session came in between', () => {
      const p = progress([entry(1, { felt: 'hard' }), entry(2, { felt: 'hard' }), entry(3, { felt: 'right' })], { currentWeek: 5 });
      expect(suggestionFor(p, opts(3))).toBeNull();
    });

    it('has nowhere to go back to from week 1', () => {
      const p = { currentWeek: 1, completedSessionIndexes: [], history: [entry(1, { felt: 'hard' }), entry(2, { felt: 'hard' })] };
      expect(suggestionFor(p, opts(2))).toBeNull();
    });
  });

  describe('after easy sessions', () => {
    it('offers moving up a week after two easy ones in a row', () => {
      const p = progress([entry(1, { felt: 'easy' }), entry(2, { felt: 'easy' })], { currentWeek: 3 });
      const out = suggestionFor(p, opts(2));
      expect(out).toMatchObject({ kind: 'ahead', toWeek: 4 });
      expect(out.text).toMatch(/week 4/);
      expect(out.text).toMatch(/skips the rest of week 3/);
    });

    it('does not for one, or when something else came between', () => {
      expect(suggestionFor(progress([entry(1, { felt: 'easy' })], { currentWeek: 3 }), opts(1))).toBeNull();
      const mixed = progress([entry(1, { felt: 'easy' }), entry(2, { felt: 'right' }), entry(3, { felt: 'easy' })], { currentWeek: 3 });
      expect(suggestionFor(mixed, opts(3))).toBeNull();
    });

    it('does not count an easy answer on a session that was ended early', () => {
      const p = progress([entry(1, { felt: 'easy' }), entry(2, { felt: 'easy', counted: false })], { currentWeek: 3 });
      expect(suggestionFor(p, opts(2))).toBeNull();
    });

    it('does not offer a week past the end of the program', () => {
      const p = progress([entry(1, { felt: 'easy' }), entry(2, { felt: 'easy' })], { currentWeek: 9 });
      expect(suggestionFor(p, opts(2))).toBeNull();
      expect(suggestionFor(p, { now: nowAfter(2), weekCount: 12 })).toMatchObject({ kind: 'ahead', toWeek: 10 });
    });

    it('still offers it when the number of weeks is not known', () => {
      const p = progress([entry(1, { felt: 'easy' }), entry(2, { felt: 'easy' })], { currentWeek: 3 });
      expect(suggestionFor(p, { now: nowAfter(2) })).toMatchObject({ kind: 'ahead', toWeek: 4 });
      expect(suggestionFor(p, { now: nowAfter(2), weekCount: null })).toMatchObject({ kind: 'ahead' });
    });
  });

  describe('the person is in charge', () => {
    const easyTwice = () => progress([entry(1, { felt: 'easy' }), entry(2, { felt: 'easy' })], { currentWeek: 3 });

    it('keeps quiet about a suggestion that was turned down', () => {
      const first = suggestionFor(easyTwice(), opts(2));
      expect(first.key).toEqual(expect.any(String));
      expect(suggestionFor({ ...easyTwice(), dismissedSuggestion: first.key }, opts(2))).toBeNull();
    });

    it('offers again once something new has happened', () => {
      const first = suggestionFor(easyTwice(), opts(2));
      const p = progress([entry(1, { felt: 'easy' }), entry(2, { felt: 'easy' }), entry(3, { felt: 'easy' })], {
        currentWeek: 3, dismissedSuggestion: first.key,
      });
      const again = suggestionFor(p, opts(3));
      expect(again).toMatchObject({ kind: 'ahead' });
      expect(again.key).not.toBe(first.key);
    });

    it('is not held back by an old, unrelated dismissal', () => {
      expect(suggestionFor({ ...easyTwice(), dismissedSuggestion: 'something-else' }, opts(2))).toMatchObject({ kind: 'ahead' });
      expect(suggestionFor({ ...easyTwice(), dismissedSuggestion: null }, opts(2))).toMatchObject({ kind: 'ahead' });
    });

    it('stops counting sessions from before a move', () => {
      const p = { ...easyTwice(), movedAt: at(3) };
      expect(suggestionFor(p, opts(3))).toBeNull();
    });

    it('gives the same answer for the same history', () => {
      expect(suggestionFor(easyTwice(), opts(2))).toEqual(suggestionFor(easyTwice(), opts(2)));
    });
  });

  it('puts a break before the other reasons', () => {
    const p = progress([entry(1, { felt: 'easy' }), entry(2, { felt: 'easy' })], { currentWeek: 3 });
    expect(suggestionFor(p, { now: nowAfter(2, 20), weekCount: 9 })).toMatchObject({ kind: 'back', toWeek: 2 });
  });
});
