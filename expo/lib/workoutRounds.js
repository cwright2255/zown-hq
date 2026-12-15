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
export const MOST_REST_SECONDS = 600;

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

/** The exercise indexes that have at least one step in `done` (a Set of step indexes). */
export function exercisesWithStepIn(steps, done) {
  const found = new Set();
  (steps || []).forEach((s, i) => { if (done.has(i)) found.add(s.exerciseIndex); });
  return found;
}

/** The exercise indexes whose every step is in `passed` (a Set of step indexes) and that have at least one. */
export function finishedExercises(steps, passed) {
  const all = {};
  (steps || []).forEach((s, i) => {
    all[s.exerciseIndex] = (all[s.exerciseIndex] ?? true) && passed.has(i);
  });
  return Object.keys(all).filter((k) => all[k]).map(Number);
}

/**
 * The seconds a hold is asked for when the reps of an exercise are written as a time ("30 sec", "45 seconds", "1 min", "1:30"; a range such as "30-45 sec"
 * is its low end), or null when they are reps. A plank written "3 x 30 sec" is held for 30 seconds, not done for 30 reps.
 */
export function holdSecondsOf(reps) {
  if (typeof reps !== 'string') return null;
  const text = reps.trim().toLowerCase();
  const clock = text.match(/^(\d{1,2}):(\d{2})$/);
  if (clock) {
    const total = Number(clock[1]) * 60 + Number(clock[2]);
    return total > 0 ? total : null;
  }
  const timed = text.match(/^(\d+(?:\.\d+)?)\s*(?:-|to|\u2013)?\s*(?:\d+(?:\.\d+)?)?\s*(seconds?|secs?|s|minutes?|mins?)\b/);
  if (!timed) return null;
  const total = Math.round(Number(timed[1]) * (timed[2].startsWith('m') ? 60 : 1));
  return total > 0 ? total : null;
}

/** Whether a step is a hold: a timed exercise, or a set whose reps are written as a time. A hold has no reps to count. */
export function isHold(exercise, step) {
  return !!step?.timed || (isSetExercise(exercise) && holdSecondsOf(exercise.reps) !== null);
}

/**
 * The reps a set is paced at when the load rules have given none: the low end of the range the exercise asks for ("8-10" is 8, the number the reps box
 * starts at), and 0 when it asks for none or asks for a hold.
 */
export function plannedReps(exercise) {
  const reps = exercise?.reps;
  if (holdSecondsOf(reps) !== null) return 0;
  if (typeof reps === 'number') return reps > 0 ? Math.round(reps) : 0;
  const first = typeof reps === 'string' ? reps.match(/\d+/) : null;
  return first ? Number(first[0]) : 0;
}

/** The seconds for one step: the exercise's own time when it has one, the time of a hold, otherwise the reps asked for at SECONDS_PER_REP each. */
export function stepSeconds(exercise, targetReps) {
  if (typeof exercise?.duration === 'number' && exercise.duration > 0) return exercise.duration;
  const hold = isSetExercise(exercise) ? holdSecondsOf(exercise.reps) : null;
  if (hold) return hold;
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

/**
 * The seconds to rest after the step `step` of `exercise`: after a set of reps, by the reps (restSecondsFor). After a hold (a timed exercise, or a set held for
 * a time) there are no reps to go by, so it is the exercise's own restSeconds, otherwise the endurance rest the guides give.
 */
export function restAfterStep(exercise, step, reps) {
  if (!exercise) return 0;
  if (!isHold(exercise, step)) return restSecondsFor(exercise, reps);
  const own = exercise.restSeconds;
  if (Number.isFinite(own) && own >= 0) return Math.min(Math.round(own), MOST_REST_SECONDS);
  return REST_SECONDS.endurance;
}

/** How many seconds the rest is made shorter or longer by one press of the back or forward button while it counts down. */
export const REST_NUDGE_SECONDS = 10;

/**
 * The seconds of rest left after it is made `delta` seconds shorter (negative) or longer, from `left` seconds: never more than the longest rest. A result of
 * 0 or less means the rest is over.
 */
export function nudgedRest(left, delta) {
  return Math.min(MOST_REST_SECONDS, Math.round(Number(left) + Number(delta)));
}

/**
 * What the rest says comes next: the name of the exercise of `next` (a step), and for another set of the exercise on screen ("Bodyweight Squat, set 2") the set
 * too, since the name alone would say nothing new. null when there is no step or no name to say.
 */
export function upNextLabel(next, nextExercise, current) {
  const name = typeof nextExercise?.name === 'string' ? nextExercise.name.trim() : '';
  if (!next || !name) return null;
  const sameExercise = !!current && next.exerciseIndex === current.exerciseIndex;
  return sameExercise && !next.timed ? `${name}, set ${next.setIndex + 1}` : name;
}
