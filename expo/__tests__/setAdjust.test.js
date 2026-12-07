import { adjustNextSet, repRangeOf } from '../lib/setAdjust';

// The target the load rules gave for Overhead Press in the app: a light day, 12-15 reps, about 3 reps left.
const press = { weight: 50, targetReps: 12, repRange: { min: 12, max: 15 }, repsLeft: 3 };
const next = (over = {}) => adjustNextSet({ target: press, done: { weight: 50, reps: 12 }, rating: 'hard', level: 'beginner', unit: 'lb', ...over });

describe('adjustNextSet: the next set after one that was rated', () => {
  it('leaves the target alone after an OK set', () => {
    expect(next({ rating: 'moderate' })).toEqual({ weight: 50, targetReps: 12, change: 'same' });
  });

  it('leaves it alone after an Easy set when the target already asks for 3 left (a beginner)', () => {
    expect(next({ rating: 'easy' })).toEqual({ weight: 50, targetReps: 12, change: 'same' });
  });

  it('after a Hard set the next one is easier: here 2 fewer reps, since 5 lb is more than the sum asks for', () => {
    expect(next()).toEqual({ weight: 50, targetReps: 10, change: 'fewer reps' });
  });

  it('after a Hard set on a heavier lift the weight comes down a plate jump', () => {
    // 100 lb for 5 with 1 left: 120 lb one-rep max; 2 left at 5 reps is 97.3 lb, a jump of 5 lb down.
    const out = adjustNextSet({ target: { weight: 100, targetReps: 5, repRange: { min: 3, max: 5 }, repsLeft: 2 }, done: { weight: 100, reps: 5 }, rating: 'hard', level: 'intermediate' });
    expect(out).toEqual({ weight: 95, targetReps: 5, change: 'lighter' });
  });

  it('after an Easy set on a heavier lift the weight goes up a plate jump', () => {
    // 100 lb for 5 with 3 left: 126.7 lb one-rep max; 1 left at 5 reps is 105.6 lb, a jump of 5 lb up.
    const out = adjustNextSet({ target: { weight: 100, targetReps: 5, repRange: { min: 3, max: 5 }, repsLeft: 1 }, done: { weight: 100, reps: 5 }, rating: 'easy', level: 'advanced' });
    expect(out).toEqual({ weight: 105, targetReps: 5, change: 'heavier' });
  });

  it('moves the weight by no more than 10%, or one jump when that is more', () => {
    // 200 lb for 5 with 3 left, asked to leave none: the sum says far more than 10%.
    const big = adjustNextSet({ target: { weight: 200, targetReps: 5, repRange: { min: 5, max: 5 }, repsLeft: 0 }, done: { weight: 200, reps: 12 }, rating: 'easy', level: 'advanced' });
    expect(big.weight).toBe(220);
    // 15 lb dumbbells: one jump is a third of the weight, so it may still move by one.
    const light = adjustNextSet({ target: { weight: 15, targetReps: 10, repRange: { min: 10, max: 10 }, repsLeft: 0 }, done: { weight: 15, reps: 25 }, rating: 'easy', level: 'advanced' });
    expect(light.weight).toBe(20);
  });

  it('keeps the weight and gives fewer reps when the set fell well short: it is the reps the sum gives, not just one fewer', () => {
    // 15 lb dumbbells, 8 reps of 12 asked, 1 left: could have done 9, so with 2 left 7 reps. The range is 12-12 here, so not under 10.
    const out = adjustNextSet({ target: { weight: 15, targetReps: 12, repRange: { min: 8, max: 12 }, repsLeft: 2 }, done: { weight: 15, reps: 8 }, rating: 'hard', level: 'intermediate' });
    expect(out).toEqual({ weight: 15, targetReps: 7, change: 'fewer reps' });
  });

  it('never asks for more reps than the top of the range, or fewer than 2 under the bottom', () => {
    const up = adjustNextSet({ target: { weight: 20, targetReps: 15, repRange: { min: 12, max: 15 }, repsLeft: 3 }, done: { weight: 20, reps: 15 }, rating: 'easy', level: 'intermediate' });
    expect(up.targetReps).toBeLessThanOrEqual(15);
    const down = adjustNextSet({ target: { weight: 20, targetReps: 12, repRange: { min: 12, max: 15 }, repsLeft: 1 }, done: { weight: 20, reps: 4 }, rating: 'hard', level: 'advanced' });
    expect(down.targetReps).toBeGreaterThanOrEqual(10);
  });

  it('works from what was lifted, not from what was asked', () => {
    // The person did 60 lb for 12 and called it OK: nothing to change from the target they were given.
    expect(next({ rating: 'moderate', done: { weight: 60, reps: 12 } }).change).toBe('same');
    // The same 60 lb for 12 called Hard: 86 lb one-rep max, 57.3 lb for 12 with 3 left, so 5 lb down from the 60 lifted (not from the 50 asked).
    expect(next({ rating: 'hard', done: { weight: 60, reps: 12 } })).toEqual({ weight: 55, targetReps: 12, change: 'lighter' });
  });

  it('counts a bodyweight set by reps alone', () => {
    const target = { targetReps: 10, repRange: { min: 8, max: 15 }, repsLeft: 2 };
    expect(adjustNextSet({ target, done: { reps: 10 }, rating: 'hard', bodyweight: true, level: 'intermediate' })).toEqual({ weight: 0, targetReps: 9, change: 'fewer reps' });
    expect(adjustNextSet({ target, done: { reps: 10 }, rating: 'easy', bodyweight: true, level: 'intermediate' })).toEqual({ weight: 0, targetReps: 11, change: 'more reps' });
    expect(adjustNextSet({ target, done: { reps: 10 }, rating: 'moderate', bodyweight: true })).toEqual({ weight: 0, targetReps: 10, change: 'same' });
  });

  it('uses the load rules\' own reps left for the level when the target has none', () => {
    const { repsLeft, ...bare } = press;
    expect(adjustNextSet({ target: bare, done: { weight: 50, reps: 12 }, rating: 'hard', level: 'beginner' })).toEqual(next());
    // An advanced lifter is asked to leave 1, so a Hard set (0-1 left) is nearly on target: no change.
    expect(adjustNextSet({ target: bare, done: { weight: 50, reps: 12 }, rating: 'hard', level: 'advanced' }).change).toBe('same');
  });

  it('counts the unit: a plate jump is 2.5 kg', () => {
    const out = adjustNextSet({ target: { weight: 100, targetReps: 5, repRange: { min: 3, max: 5 }, repsLeft: 2 }, done: { weight: 100, reps: 5 }, rating: 'hard', level: 'intermediate', unit: 'kg' });
    expect(out).toEqual({ weight: 97.5, targetReps: 5, change: 'lighter' });
  });

  it('does not ask for more reps than the range tops out at, when the sum says more than a plate does not make up', () => {
    // 50 lb for 11 with 3 or more left: 73 lb one-rep max; 2 left at 10 reps is 52.4 lb, under half a plate up from 50. The sum says 12 reps, the range stops at 10.
    const out = adjustNextSet({ target: { weight: 50, targetReps: 10, repRange: { min: 10, max: 10 } }, done: { weight: 50, reps: 11 }, rating: 'easy', level: 'intermediate' });
    expect(out).toEqual({ weight: 50, targetReps: 10, change: 'same' });
  });

  it('does not ask for fewer reps than 2 under the bottom of the range', () => {
    // 30 lb for 9 with 1 left: 40 lb one-rep max; 3 left at 10 reps is 27.9 lb, under half a plate down. The sum says 7 reps; the floor is 8 (2 under 10).
    const out = adjustNextSet({ target: { weight: 30, targetReps: 10, repRange: { min: 10, max: 10 }, repsLeft: 3 }, done: { weight: 30, reps: 9 }, rating: 'hard', unit: 'lb' });
    expect(out).toEqual({ weight: 30, targetReps: 8, change: 'fewer reps' });
  });

  it('gives null when there is nothing to adjust from', () => {
    expect(adjustNextSet()).toBeNull();
    expect(adjustNextSet({ target: null, done: { weight: 50, reps: 12 }, rating: 'hard' })).toBeNull();
    expect(adjustNextSet({ target: press, done: { weight: 50, reps: 0 }, rating: 'hard' })).toBeNull();
    expect(adjustNextSet({ target: press, done: { weight: 0, reps: 12 }, rating: 'hard' })).toBeNull();
    expect(adjustNextSet({ target: press, done: { weight: 50, reps: 12 }, rating: 'brutal' })).toBeNull();
    expect(adjustNextSet({ target: { weight: 50 }, done: { weight: 50, reps: 12 }, rating: 'hard' })).toBeNull();
  });

  it('does not change what it was given', () => {
    const target = { ...press, repRange: { ...press.repRange } };
    const before = JSON.stringify(target);
    next({ target });
    expect(JSON.stringify(target)).toBe(before);
  });
});

describe('repRangeOf', () => {
  it('reads the reps a plan gives', () => {
    expect(repRangeOf(12)).toEqual({ min: 12, max: 12 });
    expect(repRangeOf('12')).toEqual({ min: 12, max: 12 });
    expect(repRangeOf('8-10')).toEqual({ min: 8, max: 10 });
    expect(repRangeOf('10 to 8')).toEqual({ min: 8, max: 10 });
    expect(repRangeOf('AMRAP')).toBeNull();
    expect(repRangeOf(undefined)).toBeNull();
    expect(repRangeOf(0)).toBeNull();
  });
});
