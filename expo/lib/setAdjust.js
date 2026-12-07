// lib/setAdjust.js
//
// The next set of an exercise, adjusted during the workout from how the set just logged felt. The load rules (lib/loadRules.js) set the
// target for the day from past sessions; this moves it between sets, and only ever DOWN. The person rates a set Easy (3+ reps left), OK (1-2
// left) or Hard (0-1 left).
//
// Why only down, and what the rules rest on:
//   - Load and reps go up from one session to the next, not in the middle of one: the ACSM position stand on progression (Ratamess et al.,
//     2009) raises the load 2-10% once the current load is done for 1-2 reps over the target, and lib/loadRules.js does exactly that between
//     sessions. A set that felt easy is not a reason to chase more while the person is tiring, so Easy and OK leave the next set as it was.
//   - A set that was too hard is a reason to come down. Rating a set by the reps left in the tank (Zourdos et al., 2016) and setting the next
//     load from it works as well as fixed percentages (Helms et al., 2018), and autoregulated programs that cut the next set's load after a
//     set that fell short out-gained fixed plans (APRE: Mann et al., 2010, where fewer reps than asked cut the next load by 5-10 lb and a
//     smaller shortfall by up to 5). Reps fall from set to set at the same load, and cutting the load keeps them up (Willardson et al., 2010).
//   - A rating is only good to about a rep (people miss the reps left by about one rep, Halperin et al.'s review), so a shortfall that small
//     is not answered with a whole plate: that would be a bigger cut than the set asked for.
//
// How the next set is worked out. From the set: the person lifted `weight` for `reps` with `left` reps still in them, so they could have done
// reps + left, and their estimated one-rep max is weight x (1 + (reps + left) / 30), the Epley formula the rest of the app uses. The target
// leaves `wanted` reps in the tank (3 for a beginner, then 2, then 1, as the load rules give it).
//   - OK and Easy change nothing.
//   - Hard, the first time on this exercise: the WEIGHT comes down, by whole plate jumps (5 lb, 2.5 kg), to the weight that leaves `wanted`
//     reps after the target reps, and never by more than 10% of the weight (or one jump, when that is more). The reps stay. When the sum asks
//     for less than half a jump the weight cannot be changed without cutting more than the set asked, so the reps come down instead, to
//     what the sum gives at the weight lifted (never more than 2 under the bottom of the rep range).
//   - Hard again after the weight (or the reps) was already cut: the weight is not the problem now, tiredness is, so the REPS come down, to
//     what the sum gives. If that would be under the floor of the rep range, the reps cannot make it up and the weight comes down a jump
//     more.
//   - Exercises done with the body alone have no weight to move, so only the reps come down, by the same sum.
// `reduced` says which way the target has been cut so far ('weight', 'reps' or null) and is handed back in the next call's target.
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
 * The target for the next set after one that was rated, as { weight, targetReps, change, reduced }. `change` says what moved: 'same', 'lighter'
 * or 'fewer reps'; it is never 'heavier' or 'more reps'. The weight and reps are never more than the target's own.
 *   target   what the set just done was aiming at: { weight, targetReps, repRange?, repsLeft?, reduced? }. The weight is left out for bodyweight.
 *            `reduced` is what an earlier call gave back ('weight' or 'reps'), so that a Hard set after a cut lowers the reps instead of the weight.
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
  const wanted = isPositive(target.repsLeft) || target.repsLeft === 0 ? target.repsLeft : LOAD_RULES.repsLeft[levelKey(level)];
  const cutBefore = target.reduced === 'weight' || target.reduced === 'reps';
  const before = cutBefore ? target.reduced : null;
  const weightNow = bodyweight ? 0 : target.weight;
  const same = { weight: weightNow, targetReps: reps, change: 'same', reduced: before };
  // Easy and OK: the next set stays as it was. Sets only get lighter inside a workout.
  if (rating !== 'hard') return same;

  // The reps they could do at the weight lifted, leaving `wanted` in the tank.
  const repsNeeded = Math.round(done.reps + left - wanted);
  const repsCut = repsNeeded < reps;
  const fewerReps = (weight) => {
    const next = Math.max(floor, repsNeeded);
    return next < reps ? { weight, targetReps: next, change: 'fewer reps', reduced: 'reps' } : same;
  };

  if (bodyweight) return fewerReps(0);

  const jump = jumpOf(unit);
  const oneRepMax = done.weight * (1 + (done.reps + left) / 30);
  const delta = oneRepMax / (1 + (reps + wanted) / 30) - done.weight;
  const biggest = Math.max(1, Math.floor(Math.max(LOAD_RULES.maxStepShare * done.weight, jump) / jump));
  // Whole plate jumps down, nearest first: half a jump or more is one, anything less is none.
  const jumpsDown = Math.min(biggest, Math.max(0, -roundHalfAway(delta / jump)));
  const lighter = (jumps) => {
    const weight = Math.max(jump, done.weight - jumps * jump);
    return weight < done.weight ? { weight: Math.min(weightNow, weight), targetReps: reps, change: 'lighter', reduced: 'weight' } : null;
  };
  const keptWeight = Math.min(weightNow, done.weight);

  if (!cutBefore) {
    // Struggling: the weight comes down first. When the sum asks for less than a plate, the reps give a rep or two instead.
    if (jumpsDown > 0) return lighter(jumpsDown) ?? fewerReps(keptWeight);
    return fewerReps(keptWeight);
  }
  // Still Hard after a cut: the reps come down, unless that would be under the floor of the range, and then it is one more jump of weight.
  if (!repsCut) return same;
  if (repsNeeded >= floor) return fewerReps(keptWeight);
  return lighter(Math.max(1, jumpsDown)) ?? fewerReps(keptWeight);
}
