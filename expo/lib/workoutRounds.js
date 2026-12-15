// lib/workoutRounds.js
//
// A strength workout done in rounds: set 1 of every exercise in order, then set 2 of every exercise in order, and so on to the last set.
// An exercise with fewer sets than the others drops out of the later rounds. An exercise with no sets and reps (one that is only timed) comes up once, in the
// first round. The workout screen (app/workout/active.jsx) walks these steps one at a time. Pure functions: no store, no screen.

/** How long a rep is meant to take, in seconds: the pace the timer in the video box counts down at. */
export const SECONDS_PER_REP = 3;
const TIMED_DEFAULT_SECONDS = 45;

/**
 * How long to rest after a set when the exercise does not say how long (its restSeconds), by how many reps the set has. The guides on resting between sets give
 * 3 to 5 minutes for strength (a few reps with a heavy weight), 60 to 90 seconds for muscle size and 30 to 60 seconds for muscular endurance (many light reps).
 */
export const REST_SECONDS = Object.freeze({ strength: 180, size: 75, endurance: 45 });
const MOST_REST_SECONDS = 600;

const count = (n) => {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v > 0 ? v : 0;
};

/** Whether an exercise is done in sets of weight and reps (and so logged set by set), as opposed to just timed. */
export function isSetExercise(exercise) {
  return count(exercise?.sets) > 0 && !!exercise?.reps;
}

/**
 * The steps of a workout, in the order they are done: [{ exerciseIndex, setIndex, round, timed }], the round counted from 1 and the set from 0.
 * `done` gives what is already done when the workout is picked up again part way: { complete: Set of exercise indexes finished, sets: { exerciseIndex: sets
 * already logged } }; those steps are left out.
 */
export function buildSteps(exercises, done = {}) {
  const list = Array.isArray(exercises) ? exercises : [];
  const complete = done.complete instanceof Set ? done.complete : new Set(done.complete || []);
  const logged = done.sets && typeof done.sets === 'object' ? done.sets : {};
  const rounds = Math.max(1, ...list.map((e) => (isSetExercise(e) ? count(e.sets) : 1)));
  const steps = [];
  for (let round = 1; round <= rounds; round += 1) {
    list.forEach((exercise, exerciseIndex) => {
      if (complete.has(exerciseIndex)) return;
      if (isSetExercise(exercise)) {
        if (round > count(exercise.sets) || round - 1 < count(logged[exerciseIndex])) return;
        steps.push({ exerciseIndex, setIndex: round - 1, round, timed: false });
      } else if (round === 1) {
        steps.push({ exerciseIndex, setIndex: 0, round: 1, timed: true });
      }
    });
  }
  return steps;
}

/** How many rounds the workout has: the most sets any exercise has (1 when it has none). */
export function roundCount(exercises) {
  const list = Array.isArray(exercises) ? exercises : [];
  return Math.max(1, ...list.map((e) => (isSetExercise(e) ? count(e.sets) : 1)));
}

/** The index of the last step of each exercise: { exerciseIndex: stepIndex }. */
export function lastStepOfEach(steps) {
  const last = {};
  (steps || []).forEach((s, i) => { last[s.exerciseIndex] = i; });
  return last;
}

/** The exercise indexes whose every step is in `passed` (a Set of step indexes) and that have at least one. */
export function finishedExercises(steps, passed) {
  const all = {};
  (steps || []).forEach((s, i) => {
    all[s.exerciseIndex] = (all[s.exerciseIndex] ?? true) && passed.has(i);
  });
  return Object.keys(all).filter((k) => all[k]).map(Number);
}

/** The seconds for one step: the exercise's own time when it has one, otherwise the reps asked for at SECONDS_PER_REP each. */
export function stepSeconds(exercise, targetReps) {
  if (typeof exercise?.duration === 'number' && exercise.duration > 0) return exercise.duration;
  if (typeof targetReps === 'number' && targetReps > 0) return Math.round(targetReps * SECONDS_PER_REP);
  return TIMED_DEFAULT_SECONDS;
}

/**
 * Which rep of a set of `reps` reps the person is on, and the seconds left to do it in, `elapsed` seconds into the set (each rep takes SECONDS_PER_REP):
 * { rep, secondsLeft, done }. At the end of the set it is the last rep with no seconds left, and done. null for a set with no reps to pace.
 */
export function repProgress(reps, elapsed) {
  const n = Math.floor(Number(reps));
  if (!(n > 0)) return null;
  const spent = Math.max(0, Number(elapsed) || 0);
  if (spent >= n * SECONDS_PER_REP) return { rep: n, secondsLeft: 0, done: true };
  return { rep: Math.floor(spent / SECONDS_PER_REP) + 1, secondsLeft: SECONDS_PER_REP - (spent % SECONDS_PER_REP), done: false };
}

/**
 * The seconds to rest after a set of `reps` reps of `exercise`: the exercise's own restSeconds when it has one (0 to 10 minutes; 0 is no rest), otherwise by
 * the reps (REST_SECONDS): 5 or fewer is strength work, up to 12 is muscle size, more is endurance.
 */
export function restSecondsFor(exercise, reps) {
  const own = exercise?.restSeconds;
  if (Number.isFinite(own) && own >= 0) return Math.min(Math.round(own), MOST_REST_SECONDS);
  const n = Number(reps);
  if (!(n > 0)) return REST_SECONDS.size;
  if (n <= 5) return REST_SECONDS.strength;
  return n <= 12 ? REST_SECONDS.size : REST_SECONDS.endurance;
}
