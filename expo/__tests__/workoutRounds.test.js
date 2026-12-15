import {
  buildSteps, roundCount, lastStepOfEach, finishedExercises, stepSeconds, isSetExercise, SECONDS_PER_REP, repProgress, restSecondsFor, REST_SECONDS,
} from '../lib/workoutRounds';

const lift = (name, sets = 3, reps = 10) => ({ id: name, name, sets, reps });
const WORKOUT = [lift('Overhead Press'), lift('Incline Dumbbell Press'), lift('Lateral Raise')];
const order = (steps, exercises = WORKOUT) => steps.map((s) => `${exercises[s.exerciseIndex].name} ${s.setIndex + 1}`);

describe('buildSteps: a workout in rounds', () => {
  it('does set 1 of every exercise in order, then set 2 of all of them, to the last round', () => {
    expect(order(buildSteps(WORKOUT))).toEqual([
      'Overhead Press 1', 'Incline Dumbbell Press 1', 'Lateral Raise 1',
      'Overhead Press 2', 'Incline Dumbbell Press 2', 'Lateral Raise 2',
      'Overhead Press 3', 'Incline Dumbbell Press 3', 'Lateral Raise 3',
    ]);
  });

  it('numbers the rounds from 1 and the sets from 0', () => {
    const steps = buildSteps(WORKOUT);
    expect(steps[0]).toEqual({ exerciseIndex: 0, setIndex: 0, round: 1, timed: false });
    expect(steps[4]).toEqual({ exerciseIndex: 1, setIndex: 1, round: 2, timed: false });
    expect(steps.at(-1)).toEqual({ exerciseIndex: 2, setIndex: 2, round: 3, timed: false });
  });

  it('lets an exercise with fewer sets drop out of the later rounds, keeping the order', () => {
    const mixed = [lift('A', 3), lift('B', 2), lift('C', 4)];
    expect(order(buildSteps(mixed), mixed)).toEqual(['A 1', 'B 1', 'C 1', 'A 2', 'B 2', 'C 2', 'A 3', 'C 3', 'C 4']);
  });

  it('does a timed exercise once, in the first round', () => {
    const withPlank = [lift('Squat', 2), { id: 'plank', name: 'Plank', duration: 45 }, lift('Row', 2)];
    const steps = buildSteps(withPlank);
    expect(order(steps, withPlank)).toEqual(['Squat 1', 'Plank 1', 'Row 1', 'Squat 2', 'Row 2']);
    expect(steps[1]).toMatchObject({ timed: true, round: 1 });
    expect(steps.filter((s) => s.timed)).toHaveLength(1);
  });

  it('is one round of the exercises when none has sets', () => {
    const timed = [{ name: 'A', duration: 30 }, { name: 'B', duration: 30 }];
    expect(order(buildSteps(timed), timed)).toEqual(['A 1', 'B 1']);
    expect(roundCount(timed)).toBe(1);
  });

  it('reads sets given as text, and leaves out an exercise with no usable sets', () => {
    const odd = [{ name: 'A', sets: '3', reps: '8-10' }, { name: 'B', sets: 0, reps: 10 }, { name: 'C', sets: 2 }];
    expect(isSetExercise(odd[0])).toBe(true);
    expect(isSetExercise(odd[1])).toBe(false);
    expect(isSetExercise(odd[2])).toBe(false);
    expect(order(buildSteps(odd), odd)).toEqual(['A 1', 'B 1', 'C 1', 'A 2', 'A 3']);
  });

  it('gives nothing for no exercises', () => {
    expect(buildSteps([])).toEqual([]);
    expect(buildSteps(undefined)).toEqual([]);
  });

  it('counts the rounds: the most sets any exercise has', () => {
    expect(roundCount(WORKOUT)).toBe(3);
    expect(roundCount([lift('A', 3), lift('B', 5)])).toBe(5);
    expect(roundCount([])).toBe(1);
  });

  describe('picked up again part way', () => {
    it('leaves out the exercises already finished', () => {
      expect(order(buildSteps(WORKOUT, { complete: new Set([1]) }))).toEqual([
        'Overhead Press 1', 'Lateral Raise 1', 'Overhead Press 2', 'Lateral Raise 2', 'Overhead Press 3', 'Lateral Raise 3',
      ]);
    });

    it('leaves out the sets already logged, and goes on from the next one', () => {
      const steps = buildSteps(WORKOUT, { sets: { 0: 2, 1: 1 } });
      expect(order(steps)).toEqual(['Lateral Raise 1', 'Incline Dumbbell Press 2', 'Lateral Raise 2', 'Overhead Press 3', 'Incline Dumbbell Press 3', 'Lateral Raise 3']);
    });

    it('takes the finished list as an array too', () => {
      expect(buildSteps(WORKOUT, { complete: [0, 1, 2] })).toEqual([]);
    });
  });
});

describe('lastStepOfEach and finishedExercises', () => {
  const steps = buildSteps(WORKOUT);
  it('finds the last step of each exercise', () => {
    expect(lastStepOfEach(steps)).toEqual({ 0: 6, 1: 7, 2: 8 });
  });

  it('calls an exercise finished once every one of its steps is passed', () => {
    expect(finishedExercises(steps, new Set([0, 1, 2, 3, 4, 5]))).toEqual([]);
    expect(finishedExercises(steps, new Set([0, 1, 2, 3, 4, 5, 6]))).toEqual([0]);
    expect(finishedExercises(steps, new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]))).toEqual([0, 1, 2]);
    expect(finishedExercises([], new Set())).toEqual([]);
  });
});

describe('stepSeconds: the timer for one set', () => {
  it('is the reps asked for at 3 seconds each', () => {
    expect(SECONDS_PER_REP).toBe(3);
    expect(stepSeconds(lift('A'), 12)).toBe(36);
    expect(stepSeconds(lift('A'), 8)).toBe(24);
  });

  it('is exactly the reps at 3 seconds each, however few, so each rep gets its 3 seconds', () => {
    expect(stepSeconds(lift('A'), 3)).toBe(9);
    expect(stepSeconds(lift('A'), 1)).toBe(3);
  });

  it('is the exercise\'s own time when it has one', () => {
    expect(stepSeconds({ name: 'Plank', duration: 45 }, undefined)).toBe(45);
    expect(stepSeconds({ name: 'Plank', duration: 45, sets: 3, reps: 10 }, 10)).toBe(45);
  });

  it('is 45 seconds when there is neither', () => {
    expect(stepSeconds({ name: 'Stretch' }, undefined)).toBe(45);
    expect(stepSeconds({ name: 'Stretch' }, 0)).toBe(45);
  });
});

describe('repProgress: which rep of the set it is, and the seconds left for it', () => {
  it('starts on rep 1 with the full 3 seconds', () => {
    expect(repProgress(12, 0)).toEqual({ rep: 1, secondsLeft: 3, done: false });
  });

  it('counts the seconds down within a rep, and goes on to the next rep every 3 seconds', () => {
    expect(repProgress(12, 1)).toEqual({ rep: 1, secondsLeft: 2, done: false });
    expect(repProgress(12, 2)).toEqual({ rep: 1, secondsLeft: 1, done: false });
    expect(repProgress(12, 3)).toEqual({ rep: 2, secondsLeft: 3, done: false });
    expect(repProgress(12, 5)).toEqual({ rep: 2, secondsLeft: 1, done: false });
    expect(repProgress(12, 33)).toEqual({ rep: 12, secondsLeft: 3, done: false });
    expect(repProgress(12, 35)).toEqual({ rep: 12, secondsLeft: 1, done: false });
  });

  it('is on the last rep, with no seconds left, and done at the end of the set and after it', () => {
    expect(repProgress(12, 36)).toEqual({ rep: 12, secondsLeft: 0, done: true });
    expect(repProgress(12, 90)).toEqual({ rep: 12, secondsLeft: 0, done: true });
  });

  it('agrees with how long the set takes', () => {
    const seconds = stepSeconds(lift('A'), 10);
    expect(repProgress(10, seconds - 1).done).toBe(false);
    expect(repProgress(10, seconds).done).toBe(true);
  });

  it('is null for a set with no reps to pace, and treats a negative time as the start', () => {
    for (const reps of [0, -3, null, undefined, 'x']) expect(repProgress(reps, 4)).toBeNull();
    expect(repProgress(5, -2)).toEqual({ rep: 1, secondsLeft: 3, done: false });
  });
});

describe('restSecondsFor: how long to rest after a set', () => {
  const ex = (restSeconds) => ({ name: 'A', sets: 3, reps: 10, restSeconds });

  it('is what the exercise says, from 0 (no rest) up to 10 minutes', () => {
    expect(restSecondsFor(ex(90), 10)).toBe(90);
    expect(restSecondsFor(ex(0), 10)).toBe(0);
    expect(restSecondsFor(ex(45.6), 10)).toBe(46);
    expect(restSecondsFor(ex(5000), 10)).toBe(600);
  });

  it('is by the reps of the set when the exercise says nothing: strength 3 minutes, muscle size 75 seconds, endurance 45', () => {
    expect(REST_SECONDS).toEqual({ strength: 180, size: 75, endurance: 45 });
    expect(restSecondsFor(ex(undefined), 3)).toBe(180);
    expect(restSecondsFor(ex(undefined), 5)).toBe(180);
    expect(restSecondsFor(ex(undefined), 6)).toBe(75);
    expect(restSecondsFor(ex(undefined), 12)).toBe(75);
    expect(restSecondsFor(ex(undefined), 13)).toBe(45);
    expect(restSecondsFor(ex(undefined), 20)).toBe(45);
  });

  it('does not take a missing, negative or text rest time for one', () => {
    for (const bad of [null, -10, '60', NaN, Infinity]) expect(restSecondsFor(ex(bad), 10)).toBe(75);
  });

  it('is the muscle size rest when the reps are not known', () => {
    expect(restSecondsFor(ex(undefined), 0)).toBe(75);
    expect(restSecondsFor(ex(undefined), undefined)).toBe(75);
    expect(restSecondsFor(null, 10)).toBe(75);
  });
});
