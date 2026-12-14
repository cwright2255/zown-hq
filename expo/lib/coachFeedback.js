// lib/coachFeedback.js
//
// How the app learns when the AI coach got something wrong, without ever keeping what was said. Three things are counted (src/services/analytics.js sends
// them): a thumb the person gives a coach answer, what becomes of a proposal (a Yes / No card), and what the app had to fix or turn down in a reply (a day
// count that did not fit a program, a block it could not read). Every one carries names only: a rating, a kind of answer, the types of action in it, a
// short code. Never the message, the person's words, or a number from their body, so nothing here can send health data or personal text to Firebase.
//
// Pure functions: no store, no screen.

const ACTION_TYPES = [
  'workout_plan', 'schedule', 'schedule_program', 'nutrition_plan', 'goal', 'calendar_change', 'swap_exercise', 'open_screen', 'log_water', 'log_weight', 'log_food',
];

/**
 * The kinds of action in a list, each once and in a fixed order, as one value for an event ("schedule,workout_plan" is "workout_plan,schedule"). What the
 * model wrote for a type that is not one the app has is counted as "other", not copied. "none" for an empty list.
 */
export function actionTypesOf(actions) {
  const found = new Set();
  (Array.isArray(actions) ? actions : []).forEach((a) => {
    if (!a || typeof a !== 'object') return;
    found.add(ACTION_TYPES.includes(a.type) ? a.type : 'other');
  });
  const ordered = [...ACTION_TYPES.filter((t) => found.has(t)), ...(found.has('other') ? ['other'] : [])];
  return ordered.length > 0 ? ordered.join(',') : 'none';
}

/**
 * What a tap on a thumb does. A second tap on the same thumb takes the rating back; a tap on the other one changes it.
 * @param {'up'|'down'|null|undefined} current  the rating now
 * @param {'up'|'down'} pressed
 * @returns {{ rating: 'up'|'down'|null, log: boolean, changed: boolean }}
 *   log      true when there is a rating to count (not when it was taken back)
 *   changed  true when it replaced the other thumb, so the reports can leave a changed mind out
 */
export function pressThumb(current, pressed) {
  if (pressed !== 'up' && pressed !== 'down') return { rating: current === 'up' || current === 'down' ? current : null, log: false, changed: false };
  if (current === pressed) return { rating: null, log: false, changed: false };
  return { rating: pressed, log: true, changed: current === 'up' || current === 'down' };
}

/**
 * The short codes for what was wrong with a coach reply, from what the app made of it. One code each, no text.
 *   block_unreadable  the reply had an action block the app could not read
 *   block_repaired    the block was missing closing brackets and the app added them (it was read; the model slipped)
 *   nothing_valid     it had a block, and nothing in it was usable
 *   items_dropped     some of what it asked for was malformed or already in the past
 *   food_conflict     a meal it proposed went against the person's allergies or food rules
 *   calendar_off      it asked for the calendar while "Let the coach add to my calendar" is off
 *   program_*         a training program it could not put on the calendar (lib/coachActions.js noteCodes)
 *   change_*          a move or delete it could not do: an id that is not on the calendar, a day a repeat is not on, a time in the past
 *   weight_*          a weight it could not log: no unit, or not a body weight
 *   swap_*            an exercise swap it could not make: no such program or day, the exercise is not on that day, the new one is not in the library or does not train
 *                     the same muscle, is already on the day, or is ruled out by an injury or by the person's own exclusions
 *   open_*            a screen it could not open: not one the app lets it open, or a program, week or day that is not there
 * @param {{ hadBlock: boolean, rawActions: object[]|null, normalized: object|null, repaired?: boolean }} o  normalized is the result of normalizeActions, repaired is from extractCoachAction
 */
export function replyProblems({ hadBlock, rawActions, normalized, repaired = false }) {
  const out = [];
  if (hadBlock && !rawActions) out.push('block_unreadable');
  if (normalized) {
    (normalized.noteCodes || []).forEach((code) => out.push(code));
    if (normalized.calendarBlocked > 0) out.push('calendar_off');
    if (Array.isArray(normalized.blocked) && normalized.blocked.length > 0) out.push('food_conflict');
    if (normalized.dropped > 0) out.push('items_dropped');
    // A screen to open is something usable too: it is shown as a button, not as a Yes / No card.
    if (rawActions && normalized.actions.length === 0 && !(normalized.opens && normalized.opens.length > 0) && out.length === 0) out.push('nothing_valid');
  }
  if (repaired && rawActions) out.push('block_repaired');
  return [...new Set(out)];
}
