import { adjustNextSet, repRangeOf } from '../lib/setAdjust';

// The target the load rules gave for Overhead Press in the app: a light day, 12-15 reps, about 3 reps left.
const press = { weight: 50, targetReps: 12, repRange: { min: 12, max: 15 }, repsLeft: 3 };
const next = (over = {}) => adjustNextSet({ target: press, done: { weight: 50, reps: 12 }, rating: 'hard', level: 'beginner', unit: 'lb', ...over });
// A heavier lift: a strength day on 100 lb, 3-5 reps, about 2 reps left.
const squat = { weight: 100, targetReps: 5, repRange: { min: 3, max: 5 }, repsLeft: 2 };

describe('adjustNextSet: sets only get lighter inside a workout', () => {
  it('leaves the target alone after an OK set', () => {
    expect(next({ rating: 'moderate' })).toEqual({ weight: 50, targetReps: 12, change: 'same', reduced: null });
  });

  it('leaves the target alone after an Easy set too: it never goes up, however easy it was', () => {
    expect(next({ rating: 'easy' })).toEqual({ weight: 50, targetReps: 12, change: 'same', reduced: null });
    // 100 lb for 12 with 3 or more left, for a target of 5: the old rule would have gone up a long way.
    expect(adjustNextSet({ target: squat, done: { weight: 100, reps: 12 }, rating: 'easy', level: 'advanced' }))
      .toEqual({ weight: 100, targetReps: 5, change: 'same', reduced: null });
    expect(adjustNextSet({ target: squat, done: { weight: 100, reps: 5 }, rating: 'easy', level: 'advanced', unit: 'kg' }).change).toBe('same');
  });

  it('leaves the next set alone after an Easy set even when the reps were few: it was not a struggle', () => {
    // Rated Easy with 3 reps of 5 (a slip of the finger, or a set stopped early): nothing is changed because of it.
    expect(adjustNextSet({ target: squat, done: { weight: 100, reps: 3 }, rating: 'easy', level: 'intermediate' }))
      .toEqual({ weight: 100, targetReps: 5, change: 'same', reduced: null });
  });

  it('never raises the weight or the reps, whatever the set, the rating, the level, the unit or the earlier cuts', () => {
    const levels = ['beginner', 'intermediate', 'advanced'];
    const ratings = ['easy', 'moderate', 'hard'];
    const earlier = [undefined, 'weight', 'reps'];
    const targets = [press, squat, { weight: 15, targetReps: 10, repRange: { min: 8, max: 12 }, repsLeft: 2 }, { weight: 225, targetReps: 3, repRange: { min: 3, max: 5 } }];
    let checked = 0;
    targets.forEach((target) => {
      [0.5, 0.8, 1, 1.2, 1.6].forEach((weightShare) => {
        [1, 3, 5, 8, 12, 20, 30].forEach((reps) => {
          levels.forEach((level) => ratings.forEach((rating) => earlier.forEach((reduced) => ['lb', 'kg'].forEach((unit) => {
            const out = adjustNextSet({ target: { ...target, reduced }, done: { weight: Math.round(target.weight * weightShare), reps }, rating, level, unit });
            expect(out.weight).toBeLessThanOrEqual(target.weight);
            expect(out.targetReps).toBeLessThanOrEqual(target.targetReps);
            expect(['same', 'lighter', 'fewer reps']).toContain(out.change);
            checked += 1;
          }))));
        });
      });
    });
    expect(checked).toBeGreaterThan(5000);
  });

  it('never raises a bodyweight set either', () => {
    const target = { targetReps: 10, repRange: { min: 8, max: 15 }, repsLeft: 2 };
    ['easy', 'moderate', 'hard'].forEach((rating) => [1, 5, 10, 25].forEach((reps) => {
      expect(adjustNextSet({ target, done: { reps }, rating, bodyweight: true }).targetReps).toBeLessThanOrEqual(10);
    }));
  });
});

describe('adjustNextSet: a Hard set, the first time: the weight comes down first', () => {
  it('takes a plate off a heavy lift when the set shows the weight was too much, and keeps the reps', () => {
    // 100 lb for 5 with 1 left: 120 lb one-rep max; 2 left at 5 reps is 97.3 lb, a jump of 5 lb down.
    const out = adjustNextSet({ target: squat, done: { weight: 100, reps: 5 }, rating: 'hard', level: 'intermediate' });
    expect(out).toEqual({ weight: 95, targetReps: 5, change: 'lighter', reduced: 'weight' });
  });

  it('takes more off when the set fell a long way short of the target, but no more than 10%', () => {
    // 200 lb asked for 10, done for 4 with 1 left: the sum says about 167 lb, a cut of 33 lb; 10% is 20 lb.
    const out = adjustNextSet({ target: { weight: 200, targetReps: 10, repRange: { min: 10, max: 10 }, repsLeft: 2 }, done: { weight: 200, reps: 4 }, rating: 'hard' });
    expect(out).toEqual({ weight: 180, targetReps: 10, change: 'lighter', reduced: 'weight' });
    // Light dumbbells: one jump is a third of the weight, and it may still come off.
    const light = adjustNextSet({ target: { weight: 15, targetReps: 10, repRange: { min: 10, max: 10 }, repsLeft: 2 }, done: { weight: 15, reps: 4 }, rating: 'hard' });
    expect(light).toEqual({ weight: 10, targetReps: 10, change: 'lighter', reduced: 'weight' });
  });

  it('counts the unit: a plate jump is 2.5 kg', () => {
    const out = adjustNextSet({ target: squat, done: { weight: 100, reps: 5 }, rating: 'hard', level: 'intermediate', unit: 'kg' });
    expect(out).toEqual({ weight: 97.5, targetReps: 5, change: 'lighter', reduced: 'weight' });
  });

  it('works from what was lifted, not from what was asked', () => {
    // 60 lb for 12 called Hard: 86 lb one-rep max, 57.3 lb for 12 with 3 left, so 5 lb down from the 60 lifted (not from the 50 asked, which it is not above).
    expect(next({ done: { weight: 60, reps: 12 } })).toEqual({ weight: 50, targetReps: 12, change: 'lighter', reduced: 'weight' });
  });

  it('gives a rep or two instead when the sum asks for less than a plate (it would cut more than the set asked)', () => {
    // 50 lb for 12 with 1 left, 3 asked to be left: the sum says 47.8 lb, 2.2 lb down, under half of 5 lb. The reps it gives at 50 lb: 10.
    expect(next()).toEqual({ weight: 50, targetReps: 10, change: 'fewer reps', reduced: 'reps' });
    // 15 lb dumbbells, 8 reps of 12 asked, 1 left: could have done 9, so with 2 left 7 reps. A 5 lb jump would be a third of the weight.
    const out = adjustNextSet({ target: { weight: 15, targetReps: 12, repRange: { min: 8, max: 12 }, repsLeft: 2 }, done: { weight: 15, reps: 8 }, rating: 'hard', level: 'intermediate' });
    expect(out).toEqual({ weight: 15, targetReps: 7, change: 'fewer reps', reduced: 'reps' });
  });

  it('does not ask for fewer reps than 2 under the bottom of the range', () => {
    // 30 lb for 9 with 1 left: 40 lb one-rep max; 3 left at 10 reps is 27.9 lb, under half a plate down. The sum says 7 reps; the floor is 8 (2 under 10).
    const out = adjustNextSet({ target: { weight: 30, targetReps: 10, repRange: { min: 10, max: 10 }, repsLeft: 3 }, done: { weight: 30, reps: 9 }, rating: 'hard', unit: 'lb' });
    expect(out).toEqual({ weight: 30, targetReps: 8, change: 'fewer reps', reduced: 'reps' });
  });

  it('changes nothing when the set was Hard but the reps asked for were reached with room to spare', () => {
    // 50 lb for 15 with 1 left, for a target of 12 with 3 left: they did more than asked.
    expect(next({ done: { weight: 50, reps: 15 } }).change).toBe('same');
  });

  it('lowers from the weight that was lifted when that was not the weight asked, and never above the target', () => {
    // 55 lb typed over a 50 lb target for 10, Hard: it is 50 lb, not 55, that the next set starts from.
    const out = adjustNextSet({ target: { weight: 50, targetReps: 10, repRange: { min: 10, max: 10 }, repsLeft: 2 }, done: { weight: 55, reps: 10 }, rating: 'hard' });
    expect(out.weight).toBeLessThanOrEqual(50);
    expect(out.change).not.toBe('same');
    // 45 lb typed under a 50 lb target, Hard: the next set follows what was lifted.
    const lighter = adjustNextSet({ target: { weight: 50, targetReps: 10, repRange: { min: 10, max: 10 }, repsLeft: 2 }, done: { weight: 45, reps: 10 }, rating: 'hard' });
    expect(lighter.weight).toBe(45);
    expect(lighter.targetReps).toBeLessThan(10);
  });

  it('uses the load rules\' own reps left for the level when the target has none', () => {
    const { repsLeft, ...bare } = press;
    expect(adjustNextSet({ target: bare, done: { weight: 50, reps: 12 }, rating: 'hard', level: 'beginner' })).toEqual(next());
    // An advanced lifter is asked to leave 1, so a Hard set (0-1 left) is nearly on target: no change.
    expect(adjustNextSet({ target: bare, done: { weight: 50, reps: 12 }, rating: 'hard', level: 'advanced' }).change).toBe('same');
  });
});

describe('adjustNextSet: a Hard set that comes after a cut: the reps come down', () => {
  it('lowers the reps and holds the weight when the weight has already been taken down', () => {
    // 95 lb for 5 with 1 left, 2 asked: 5 + 1 - 2 = 4 reps.
    const out = adjustNextSet({ target: { ...squat, weight: 95, reduced: 'weight' }, done: { weight: 95, reps: 5 }, rating: 'hard', level: 'intermediate' });
    expect(out).toEqual({ weight: 95, targetReps: 4, change: 'fewer reps', reduced: 'reps' });
  });

  it('keeps lowering the reps, a set at a time, while it stays Hard', () => {
    const second = adjustNextSet({ target: { ...squat, targetReps: 4, weight: 95, reduced: 'reps' }, done: { weight: 95, reps: 4 }, rating: 'hard', level: 'intermediate' });
    expect(second).toEqual({ weight: 95, targetReps: 3, change: 'fewer reps', reduced: 'reps' });
  });

  it('takes the weight down again when the reps cannot make it up: they would be under the floor of the range', () => {
    // 100 lb asked for 10 (10-10, floor 8), done for 3 with 1 left: 3 + 1 - 2 = 2 reps, far under 8. The weight again, by the sum, at most 10%.
    const out = adjustNextSet({ target: { weight: 100, targetReps: 10, repRange: { min: 10, max: 10 }, repsLeft: 2, reduced: 'weight' }, done: { weight: 100, reps: 3 }, rating: 'hard' });
    expect(out).toEqual({ weight: 90, targetReps: 10, change: 'lighter', reduced: 'weight' });
  });

  it('takes at least one jump of weight when the reps cannot make it up, even if the sum alone says less than half a jump', () => {
    // 30 lb for 9 with 1 left, 3 asked to be left, after a cut: 9 + 1 - 3 = 7 reps, under the floor of 8, and the sum says 2.1 lb down (under half of 5 lb).
    const out = adjustNextSet({ target: { weight: 30, targetReps: 10, repRange: { min: 10, max: 10 }, repsLeft: 3, reduced: 'weight' }, done: { weight: 30, reps: 9 }, rating: 'hard' });
    expect(out).toEqual({ weight: 25, targetReps: 10, change: 'lighter', reduced: 'weight' });
  });

  it('changes nothing when it was Hard but the reps asked for were reached with room to spare', () => {
    const out = adjustNextSet({ target: { ...squat, weight: 95, reduced: 'weight' }, done: { weight: 95, reps: 8 }, rating: 'hard', level: 'intermediate' });
    expect(out).toEqual({ weight: 95, targetReps: 5, change: 'same', reduced: 'weight' });
  });

  it('remembers the cut through an Easy or OK set in between, so the next Hard one lowers the reps', () => {
    const afterOk = adjustNextSet({ target: { ...squat, weight: 95, reduced: 'weight' }, done: { weight: 95, reps: 5 }, rating: 'moderate' });
    expect(afterOk).toEqual({ weight: 95, targetReps: 5, change: 'same', reduced: 'weight' });
    const afterEasy = adjustNextSet({ target: { ...squat, weight: 95, reduced: 'reps' }, done: { weight: 95, reps: 5 }, rating: 'easy' });
    expect(afterEasy.reduced).toBe('reps');
  });

  it('lowers the reps after a Hard set that was itself a rep cut, not the weight', () => {
    // 50 lb for 12 with 1 left, 3 asked to be left: 12 + 1 - 3 = 10 reps, which is the floor of 12-15 (2 under 12).
    const out = adjustNextSet({ target: { ...press, reduced: 'reps' }, done: { weight: 50, reps: 12 }, rating: 'hard', level: 'beginner' });
    expect(out).toEqual({ weight: 50, targetReps: 10, change: 'fewer reps', reduced: 'reps' });
  });

  it('does not take the weight below one jump: at 5 lb the reps come down instead', () => {
    const out = adjustNextSet({ target: { weight: 5, targetReps: 12, repRange: { min: 12, max: 12 }, repsLeft: 2, reduced: 'weight' }, done: { weight: 5, reps: 3 }, rating: 'hard' });
    expect(out).toEqual({ weight: 5, targetReps: 10, change: 'fewer reps', reduced: 'reps' });
  });

  it('does not cut a thing when the reps asked for were reached, even for a target already under the floor of its range', () => {
    // A target of 4 reps in an 10-12 range (floor 8), done for 6 with 1 left: 5 reps were needed, and 6 were done.
    const out = adjustNextSet({ target: { weight: 50, targetReps: 4, repRange: { min: 10, max: 12 }, repsLeft: 2, reduced: 'reps' }, done: { weight: 50, reps: 6 }, rating: 'hard' });
    expect(out).toEqual({ weight: 50, targetReps: 4, change: 'same', reduced: 'reps' });
  });
});

describe('adjustNextSet: a bodyweight set', () => {
  const target = { targetReps: 10, repRange: { min: 8, max: 15 }, repsLeft: 2 };
  it('lowers the reps after a Hard set, by the sum, and leaves it alone after an Easy or OK one', () => {
    expect(adjustNextSet({ target, done: { reps: 10 }, rating: 'hard', bodyweight: true, level: 'intermediate' })).toEqual({ weight: 0, targetReps: 9, change: 'fewer reps', reduced: 'reps' });
    expect(adjustNextSet({ target, done: { reps: 10 }, rating: 'easy', bodyweight: true, level: 'intermediate' })).toEqual({ weight: 0, targetReps: 10, change: 'same', reduced: null });
    expect(adjustNextSet({ target, done: { reps: 10 }, rating: 'moderate', bodyweight: true })).toEqual({ weight: 0, targetReps: 10, change: 'same', reduced: null });
  });

  it('does not go under 2 below the bottom of the range', () => {
    expect(adjustNextSet({ target, done: { reps: 2 }, rating: 'hard', bodyweight: true, level: 'intermediate' }).targetReps).toBe(6);
  });
});

describe('adjustNextSet: what it will not work from', () => {
  it('gives null when there is nothing to adjust from', () => {
    expect(adjustNextSet()).toBeNull();
    expect(adjustNextSet({ target: null, done: { weight: 50, reps: 12 }, rating: 'hard' })).toBeNull();
    expect(adjustNextSet({ target: press, done: { weight: 50, reps: 0 }, rating: 'hard' })).toBeNull();
    expect(adjustNextSet({ target: press, done: { weight: 0, reps: 12 }, rating: 'hard' })).toBeNull();
    expect(adjustNextSet({ target: press, done: { weight: 50, reps: 12 }, rating: 'brutal' })).toBeNull();
    expect(adjustNextSet({ target: { weight: 50 }, done: { weight: 50, reps: 12 }, rating: 'hard' })).toBeNull();
  });

  it('does not change what it was given', () => {
    const target = { ...press, repRange: { ...press.repRange }, reduced: 'weight' };
    const before = JSON.stringify(target);
    next({ target });
    expect(JSON.stringify(target)).toBe(before);
  });

  it('takes a reduced it does not know for none', () => {
    expect(next({ target: { ...press, reduced: 'sideways' } })).toEqual(next());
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
