// lib/setAdjust.js
//
// The next set of an exercise, adjusted during the workout from how the set just logged felt. The load rules (lib/loadRules.js) set the
// target for the day from past sessions; this moves it between sets. The person rates a set Easy (3+ reps left), OK (1-2 left) or Hard (0-1 left),
// and the next set of that exercise is worked out the way the load rules work out a weight, from the estimated one-rep max (the Epley formula):
//
//   - What the set says about the person: they lifted `weight` for `reps` with `left` reps still in them, so they could have done
//     reps + left, and their estimated one-rep max is weight x (1 + (reps + left) / 30).
//   - What the next set should be: the weight that leaves `wanted` reps in the tank after the target reps. `wanted` is the target's own
//     reps left (3 for a beginner, 2, then 1), as the load rules gave it.
//   - OK changes nothing: 1-2 reps left is what a working set is meant to feel like, and the person may have typed over the target.
//   - Easy or Hard move the weight by whole plate jumps (5 lb, 2.5 kg) when the sum says more than half a jump, never by more than 10% of
//     the weight (or one jump, when that is more). When the sum says less than that, the weight stays and the reps move instead, to the
//     number the sum gives for that weight, never more than 2 under the bottom of the target's rep range or over the top of it.
//   - Exercises done with the body alone have no weight to move, so only the reps move, by the same sum.
//
// Pure functions: no store, no screen.
import { LOAD_RULES, levelKey } from './loadRules';

const jumpOf = (unit) => LOAD_RULES.plateJump[unit === 'kg' ? 'kg' : 'lb'];
const isPositive = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0;
const roundHalfAway = (n) => Math.sign(n) * Math.round(Math.abs(n));

/** The reps a plan gives as a range: 12 or "12" is 12-12, "8-10" is 8-10; null when it has no number. */
export function repRangeOf(reps) {
  if (typeof reps === 'number' && reps > 0) return { min: reps, max: reps };
  if (typeof reps === 'string') {
    const nums = reps.match(/\d+/g);
    if (nums && nums.length) {
      const parsed = nums.map(Number).filter((n) => n > 0);
      if (parsed.length) return { min: Math.min(...parsed), max: Math.max(...parsed) };
    }
  }
  return null;
}

/**
 * The target for the next set after one that was rated, as { weight, targetReps, change }. `change` says what moved: 'same', 'heavier',
 * 'lighter', 'more reps' or 'fewer reps'.
 *   target   what the set just done was aiming at: { weight, targetReps, repRange?, repsLeft? }. The weight is left out for bodyweight.
 *   done     what the person logged, in the same unit as the target: { weight, reps }.
 *   rating   'easy', 'moderate' or 'hard'.
 * Returns null when there is nothing to adjust from (no target, no reps, an unknown rating, or a weighted set with no weight).
 */
export function adjustNextSet({ target, done, rating, level, unit = 'lb', bodyweight = false } = {}) {
  if (!target || !isPositive(target.targetReps) || !done || !isPositive(done.reps)) return null;
  const left = LOAD_RULES.ratingRepsLeft[rating];
  if (left === undefined) return null;
  if (!bodyweight && !(isPositive(done.weight) && isPositive(target.weight))) return null;

  const reps = target.targetReps;
  const range = target.repRange && isPositive(target.repRange.min) ? target.repRange : { min: reps, max: reps };
  const floor = Math.max(1, range.min - 2);
  const top = Math.max(range.max, reps);
  const wanted = isPositive(target.repsLeft) || target.repsLeft === 0 ? target.repsLeft : LOAD_RULES.repsLeft[levelKey(level)];
  const same = { weight: bodyweight ? 0 : target.weight, targetReps: reps, change: 'same' };
  if (rating === 'moderate') return same;

  const clampReps = (n) => Math.min(top, Math.max(floor, Math.round(n)));
  const repsChange = (n) => (n > reps ? 'more reps' : n < reps ? 'fewer reps' : 'same');

  if (bodyweight) {
    // They could have done done.reps + left; leaving `wanted` in the tank, that is how many to ask for.
    const next = clampReps(done.reps + left - wanted);
    return { weight: 0, targetReps: next, change: repsChange(next) };
  }

  const oneRepMax = done.weight * (1 + (done.reps + left) / 30);
  const jump = jumpOf(unit);
  const raw = oneRepMax / (1 + (reps + wanted) / 30);
  const delta = raw - done.weight;
  const biggest = Math.max(1, Math.floor(Math.max(LOAD_RULES.maxStepShare * done.weight, jump) / jump));
  // Whole plate jumps, nearest first: half a jump or more is one, anything less is none.
  let jumps = roundHalfAway(delta / jump);
  jumps = Math.max(-biggest, Math.min(biggest, jumps));

  if (jumps !== 0) {
    const weight = Math.max(jump, done.weight + jumps * jump);
    return { weight, targetReps: reps, change: jumps > 0 ? 'heavier' : 'lighter' };
  }
  // Less than half a jump: the weight stays, and the reps are what the sum gives at the weight lifted.
  const next = clampReps((oneRepMax / done.weight - 1) * 30 - wanted);
  return { weight: done.weight, targetReps: next, change: repsChange(next) };
}
