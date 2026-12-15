// lib/workoutCues.js
//
// When the workout screen (app/workout/active.jsx) speaks: the last seconds of a set are counted down out loud, 5 to 1, so the person can keep their eyes on the
// movement, and the end of a set is said. Which seconds to count is worked out here, as plain numbers; saying it (and the buzz that goes with it) is
// services/workoutCueService.js.

/** How many seconds at the end of a set are counted down out loud. */
export const COUNTDOWN_FROM = 5;

/** How long "Set done" stays over the video before the rest takes over the label, in seconds. */
export const SET_DONE_SECONDS = 2;

/**
 * The number to say with `timeLeft` seconds left of a set that is `total` seconds long, or null when there is nothing to say. A set no longer than the
 * count itself is not counted down (it would be counting from its first second).
 */
export function countdownCue(timeLeft, total) {
  if (!(total > COUNTDOWN_FROM)) return null;
  return timeLeft >= 1 && timeLeft <= COUNTDOWN_FROM ? timeLeft : null;
}
