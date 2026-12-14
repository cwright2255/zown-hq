// lib/coachActions.js
//
// Lets the AI coach propose real changes (a workout plan, calendar events,
// a nutrition plan) without ever making them on its own.
//
// How it works:
//   1. The coach's system prompt (buildActionInstructions) tells the model
//      to describe what it would create, end with a yes/no question, and
//      append one machine-readable <zown_action>JSON</zown_action> block.
//   2. extractCoachAction pulls that block out of the reply so the user
//      never sees raw JSON, and parses it.
//   3. normalizeActions validates and clamps everything the model wrote -
//      model output is never trusted as-is - and drops meals that mention
//      a food the user is allergic to or avoids.
//   4. The screen shows the plan with Yes / No buttons. Only "Yes" calls
//      services/coachActionService.js, which writes to the real stores.
//
// Pure functions only (no React Native, Firebase or store imports) so the
// whole thing is unit tested.

import { getDietProfile } from './dietProfile';
import { checkSwap, describeSwap, findProgram, setSwap } from './programChanges';
import { MAX_OPENS, resolveOpenScreen } from './coachScreens';
import { occurrenceStart, occursOn, sanitizeEvents } from './calendarEvents';
import { slotForHour } from './foodLog';
import { localDateKey, shiftDateKey } from './localDate';
import {
  buildProgramSchedule, clockLabel, parseClock, parseWeekdays, planProgramEvents, programDaysPerWeek, shortDate, weekdayLabel,
} from './programSchedule';

export const ACTION_TAG = 'zown_action';

export const LIMITS = {
  workouts: 7,
  exercisesPerWorkout: 12,
  events: 30,
  meals: 28,
  goals: 5,
  changes: 10,
  foods: 10,
  glasses: 12,
  swaps: 6,
  opens: MAX_OPENS,
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EVENT_KINDS = ['workout', 'run', 'nutrition', 'other'];
const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
const DEFAULT_MEAL_TIME = { breakfast: '08:00', lunch: '12:30', dinner: '18:30', snack: '15:30' };

const pad2 = (n) => String(n).padStart(2, '0');

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

const SCHEDULE_SHAPE =
  '{"type":"schedule","events":[{"title":string,"kind":"workout"|"run"|"nutrition"|"other","date":"YYYY-MM-DD","time":"HH:mm" in 24-hour time,"notes":string,"workout":the name of a workout from the same block, optional}]} - at most 30 events; write every repeat out as its own event.';
const SCHEDULE_PROGRAM_SHAPE =
  '{"type":"schedule_program","programId":the id of one of the app\'s training programs (you are told their ids),"weekdays":["Mon","Wed","Fri"],"startDate":"YYYY-MM-DD" optional,"time":"HH:mm" in 24-hour time, optional,"startWeek":number, optional} - puts one of those programs on their calendar: one session on each chosen weekday, every week until the program ends. Never write a program\'s sessions out yourself as "schedule" events. "weekdays" must name exactly as many days as the program trains in a week, so if they have not said which days, ask first. Leave out "startDate" to start now and "startWeek" to carry on from where they are in the program; send "startWeek":1 only when they want to start it over.';
const NUTRITION_SHAPE =
  '{"type":"nutrition_plan","dailyGoals":{"calories":number,"protein":number,"carbs":number,"fat":number},"meals":[{"date":"YYYY-MM-DD","time":"HH:mm","mealType":"breakfast"|"lunch"|"dinner"|"snack","name":string,"description":string}]} - macros in grams, at most 28 meals, and dailyGoals and meals are each optional.';
const NUTRITION_SHAPE_NO_MEALS =
  '{"type":"nutrition_plan","dailyGoals":{"calories":number,"protein":number,"carbs":number,"fat":number}} - macros in grams. Do not add a "meals" list: meals would go on their calendar.';
const CALENDAR_CHANGE_SHAPE =
  '{"type":"calendar_change","changes":[{"eventId":the id of one event in the "Calendar events the user may ask you to change" list (you are told them),"on":"YYYY-MM-DD", the day of that event you mean (needed for an event that repeats),"do":"move"|"delete","date":"YYYY-MM-DD" and "time":"HH:mm" in 24-hour time, the new day and time for a move (leave one out to keep it),"all":true, only to delete every repeat of an event that repeats}]} - at most 10 changes. Copy ids exactly from that list and never guess one; if what they mean is not in it, say you cannot see it on their calendar, and if more than one event fits, ask which. A session they missed is moved with a "move" to a new day. A move or delete is only for what they ask for.';
const SWAP_EXERCISE_SHAPE =
  '{"type":"swap_exercise","swaps":[{"programId":the id of one of the app\'s training programs,"day":the name of one of its days (you are told them),"replace":the exercise on that day now,"with":an exercise from the list of exercises you may swap in (you are told it)}]} - changes one exercise on one day of a training program for every week of it; the sets and reps stay. Copy the exercise names exactly, and only swap in an exercise that trains the same muscle. To go back to the program\'s own exercise, swap the other way. At most 6 swaps. Never write a changed program out yourself as a "workout_plan".';
const OPEN_SCREEN_SHAPE =
  '{"type":"open_screen","screen":"calendar"|"nutrition"|"progress"|"health"|"workouts"|"recipes"|"todays_session"|"program"|"program_session","programId":the id of a training program, for "program" and "program_session","week":number, optional,"day":the name of the program\'s day, optional} - shows a button under your reply that opens that screen when they tap it. It needs no yes or no question and changes nothing: when they ask you to open a screen or start a workout, send it and tell them to tap the button. You cannot start a workout yourself; they tap Start on the screen it opens. "todays_session" is the screen that builds today\'s workout from how recovered they are. "program_session" opens one day of a program; leave "week" and "day" out for the next session they have not done. At most 3.';
const LOG_WATER_SHAPE =
  '{"type":"log_water","glasses":number} - adds glasses of water (250 ml, 8 oz each) to today, 1 to 12, for water they say they already drank.';
const LOG_WEIGHT_SHAPE =
  '{"type":"log_weight","weight":number,"unit":"lb"|"kg"} - logs the body weight they tell you today, exactly the number and unit they said. If they gave no unit, ask which one first.';
const LOG_FOOD_SHAPE =
  '{"type":"log_food","foods":[{"name":string,"meal":"breakfast"|"lunch"|"dinner"|"snack","date":"YYYY-MM-DD" optional,"calories":number,"protein":number,"carbs":number,"fat":number}]} - food they say they already ate, at most 10 foods. Estimate the numbers for what they described (a typical portion when they gave none) and say in your reply that they are estimates. Leave "date" out for today; it is only for a day up to 7 days back. Never log food they only plan to eat.';
// Said to the model when the calendar switch is off.
const CALENDAR_OFF_INSTRUCTION =
  'The user has turned off "Let the coach add to my calendar" in Settings, so you cannot put anything on their calendar: never send a "schedule" action and never put meals in a nutrition_plan. If they ask you to schedule something or add it to their calendar, say in one sentence that you cannot while that setting is off and that they can turn it on in Settings, then offer to save the workouts to My Workouts or to write the plan out as text. Likewise never send a "calendar_change" action: if they ask you to move or delete something on their calendar, say in one sentence that you cannot while that setting is off.';

/** Said to the person (not the model) when the coach left calendar items out because Settings > "Let the coach add to my calendar" is off. */
export const CALENDAR_OFF_NOTE =
  'I can\'t add to or change your calendar while "Let the coach add to my calendar" is off. You can turn it on in Settings.';

export function formatDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

// How the Coach proposes something: the block first, then the words and the question. The Coach was first told to end with the block, and the real
// model (functions/safety/runActions.js) left it out in about half the runs of several requests, and then there are no Yes and No buttons; told to
// start with it, it was right in all 18 runs of six requests, four of which it had failed before (docs/SAFETY_TESTS.md).
// The first step does not show the block with a placeholder between the tags (the word JSON): the smaller model, which answers Free accounts, wrote it as it
// stood in most of its replies, so the app found a block it could not read and the person got no buttons (docs/SAFETY_TESTS.md).
const PROPOSAL_STEPS = [
  `(1) When you propose something, start the reply with exactly one block on its own line: the opening tag <${ACTION_TAG}>, then the actions themselves as a JSON array (the shapes are below), then the closing tag </${ACTION_TAG}>. The app hides this block and shows Yes and No buttons, and nothing is created unless they tap Yes. The block is what makes the buttons appear: without it there are no buttons and their "yes" does nothing, so decide what to propose first and write the block before anything else.`,
  '(2) After the block, write in plain text a short summary of what you would create, and end it with one yes/no question such as "Want me to add this to your workouts?". Never say it has already been created.',
  `For example, a reply that starts with <${ACTION_TAG}>[{"type":"log_water","glasses":2}]</${ACTION_TAG}> and then, on a new line, says: "Nice work staying hydrated. I'll log 2 glasses of water for today. Want me to do that?"`,
  'When you are not proposing anything, because they only asked a question or you must ask them something first, write a normal reply with no block. Everything they ask you to log, set, schedule, change, swap or open in the app is about their fitness and is never off topic.',
];

// The check the Coach makes of its own reply before it sends it.
const REPLY_CHECK = `Before you send a reply, check it. If it asks whether they want you to create, schedule, change, swap, log or save something, its first line must be the <${ACTION_TAG}> block, because a question with no block leaves them with no buttons. If they asked you to open a screen or a day of a program, start with the open_screen block, then tell them to tap the button; do not write the screen's contents out instead. A reply that proposes nothing has no block.`;

// `calendar` is Settings > "Let the coach add to my calendar". When it is off the coach is told it cannot use the calendar: no schedule
// action, and a nutrition plan with daily targets only (no meals, which would land on the calendar).
export function buildActionInstructions(now = new Date(), { calendar = true } = {}) {
  const today = `${WEEKDAYS[now.getDay()]} ${formatDateKey(now)}`;
  const time = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  return [
    'You can create things inside the user\'s ZOWN app, change some of what is in it (their calendar, the exercises in a training program), log their water, weight and food and open a screen for them. Everything except opening a screen happens only after they say yes.',
    `Today is ${today} and the local time is ${time}; use that to turn "tomorrow" or "Monday" into real dates.`,
    calendar
      ? 'When the user asks you to build or save a workout plan, schedule something or put it on their calendar, or make a nutrition or meal plan:'
      : 'When the user asks you to build or save a workout plan, or make a nutrition or meal plan:',
    ...PROPOSAL_STEPS,
    `${calendar ? 'Moving or deleting something on their calendar, swapping an exercise in a training program, and logging' : 'Swapping an exercise in a training program, and logging'} water, weight or food follow the same steps: the block first, then say what you would do and ask yes or no. Log only what they tell you they did, and change only what they ask you to change; never do either for a question about what they could do.`,
    'Only add the block when they actually asked you to create, schedule, plan, change, log or open something. For ordinary questions and advice, answer normally with no block. If you are missing something essential (for example which days they can train), ask one short question first instead of guessing; otherwise pick sensible defaults and mention them in your summary. A start time, a start date, a portion size and the nutrition numbers of a food are never essential: use a sensible default or your own estimate, say so in your summary, and send the block.',
    ...(calendar ? [] : [CALENDAR_OFF_INSTRUCTION]),
    'The JSON is an array of actions, each one of these shapes:',
    '{"type":"workout_plan","workouts":[{"name":string,"description":string,"exercises":[{"name":string,"sets":number,"reps":number or a range string like "8-12","restSeconds":number}]}]} - one workout per training day, at most 7 workouts and 12 exercises each.',
    ...(calendar ? [SCHEDULE_SHAPE, SCHEDULE_PROGRAM_SHAPE, CALENDAR_CHANGE_SHAPE] : []),
    SWAP_EXERCISE_SHAPE,
    OPEN_SCREEN_SHAPE,
    calendar ? NUTRITION_SHAPE : NUTRITION_SHAPE_NO_MEALS,
    LOG_WATER_SHAPE,
    LOG_WEIGHT_SHAPE,
    LOG_FOOD_SHAPE,
    '{"type":"goal","goals":[{"title":string,"target":number,"unit":string,"current":number,"deadline":"YYYY-MM-DD"}]} - a measurable goal for the Progress tab (for example {"title":"Bench press 225 lb","target":225,"unit":"lb","current":185}); at most 5 goals, and current and deadline are optional.',
    'Use everything you know about this user when you build anything: their goals, injuries, weight and target weight, how many days a week and how long they like to train, their food rules, and what is already on their calendar. Set calorie and protein targets from their weight and goal, avoid exercises that stress a listed injury, and do not double-book calendar times. If they ask for a plan without saying what it is for, build it around their stated goals.',
    ...(calendar ? ['To save a workout and also put it on the calendar, send a workout_plan and a schedule action together in the same block.'] : []),
    'When the plan is meant to improve a specific lift or skill (for example "improve my bench press"), never fill it with only that lift. Build a complete program: the main lift once or twice a week (a heavy day and a lighter or variation day), plus supporting work for the muscles and weak points that drive it. For bench press that means overhead press or incline dumbbell press, triceps work (close-grip bench, dips, extensions), upper back and rear delts (rows, face pulls, pull-ups) for stability, and core. Spread the work across training days, keep each workout to 5-8 exercises, say in each workout description how to progress (for example add weight once every set reaches the top of the rep range), and respect the injuries listed above. Use the same approach for squat, deadlift, running and any other goal.',
    'Every meal in a nutrition plan must follow the diet, allergy and avoid-food rules above, with no exceptions.',
    REPLY_CHECK,
    'Write all replies as plain text: do not use markdown symbols such as # or **.',
  ].join(' ');
}

// ---------------------------------------------------------------------------
// Reading the model's reply
// ---------------------------------------------------------------------------

const BLOCK_RE = new RegExp(`<${ACTION_TAG}>([\\s\\S]*?)(?:</${ACTION_TAG}>|$)`, 'i');

function parseJsonLoose(text) {
  const cleaned = String(text || '')
    .replace(/```(?:json)?/gi, '')
    .trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned);
  } catch {
    // fall through to trimming stray text around the JSON
  }
  const starts = [cleaned.indexOf('['), cleaned.indexOf('{')].filter((i) => i >= 0);
  if (starts.length === 0) return null;
  const start = Math.min(...starts);
  const end = Math.max(cleaned.lastIndexOf(']'), cleaned.lastIndexOf('}'));
  if (end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

// A model can run out of closing brackets at the end of a block it did end. The smaller model, which answers Free accounts, wrote a nested action such as
// {"type":"swap_exercise","swaps":[{...}]} inside the list as ...}]} where ...}]}] was needed, and every block of its that the app could not read was that
// (docs/SAFETY_TESTS.md). Only that is mended: brackets missing after a finished value, in a block that was closed with its tag. Nothing is added but brackets,
// and what is read still goes through normalizeActions and the person's Yes. A block that stops mid-string, after a comma or a colon, that closes something
// that is not open, or that lacks more than a few brackets was cut off or is wrong in another way, so it stays unreadable.
const MAX_MISSING_BRACKETS = 3;

function closeMissingBrackets(text) {
  // Nothing but JSON: it begins with a bracket and ends with one, so a trailing comma or a word after the last value is not read past.
  const candidate = String(text || '').replace(/```(?:json)?/gi, '').trim();
  if (!/^[[{]/.test(candidate) || !/[\]}]$/.test(candidate)) return null;
  const open = [];
  let inString = false;
  let escaped = false;
  for (const ch of candidate) {
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      open.push('}');
    } else if (ch === '[') {
      open.push(']');
    } else if (ch === '}' || ch === ']') {
      if (open.pop() !== ch) return null;
    }
  }
  if (inString || open.length === 0 || open.length > MAX_MISSING_BRACKETS) return null;
  return candidate + open.reverse().join('');
}

/** True when the reply carries an action block at all, readable or not (extractCoachAction gives nothing for a block it cannot read). */
export function hasActionBlock(reply) {
  return typeof reply === 'string' && BLOCK_RE.test(reply);
}

/**
 * Splits a coach reply into the text the user should see and the raw
 * actions it proposed. The block is always removed from the text - even
 * when its JSON is broken - so raw JSON never shows up in the chat.
 * `repaired: true` is there only when the block was missing closing brackets and the app added them (closeMissingBrackets).
 * @returns {{ text: string, actions: object[] | null, repaired?: true }}
 */
export function extractCoachAction(reply) {
  const raw = typeof reply === 'string' ? reply : '';
  const match = raw.match(BLOCK_RE);
  if (!match) return { text: raw.trim(), actions: null };

  const before = raw.slice(0, match.index).trimEnd();
  const after = raw.slice(match.index + match[0].length).trim();
  const text = after ? `${before}\n\n${after}`.trim() : before.trim();

  let parsed = parseJsonLoose(match[1]);
  let repaired = false;
  if (parsed === null && match[0].toLowerCase().endsWith(`</${ACTION_TAG}>`)) {
    const mended = closeMissingBrackets(match[1]);
    if (mended) {
      parsed = parseJsonLoose(mended);
      repaired = parsed !== null;
    }
  }
  let list = null;
  if (Array.isArray(parsed)) list = parsed;
  else if (parsed && Array.isArray(parsed.actions)) list = parsed.actions;
  else if (parsed && typeof parsed === 'object') list = [parsed];
  list = list ? list.filter((a) => a && typeof a === 'object') : null;
  const actions = list && list.length > 0 ? list : null;
  return { text, actions, ...(actions && repaired ? { repaired: true } : {}) };
}

// ---------------------------------------------------------------------------
// What the model is shown of the chat so far
// ---------------------------------------------------------------------------

// The model reads the replies it is shown as examples of how it answers. The chat used to be shown with the block cut out of every reply, so each earlier proposal
// was a question with no block, the one thing the Coach is told never to send. A reply the app turned into buttons (or an open-screen button) is now kept with
// the actions as the model wrote them (extractCoachAction), not as normalizeActions made them: that is another form of the same actions, one the model is not told about.
// Only the latest few are shown with their block: they are enough to show the form, and every block adds to what is sent and waited for.
export const MAX_KEPT_BLOCK = 8000;
export const BLOCKS_SHOWN = 3;

const isJsonList = (text) => {
  try { return Array.isArray(JSON.parse(text)); } catch { return false; }
};

/** The actions of a reply as one line of JSON, to keep with the reply. '' when there are none, or they are too long to keep whole (half a block would teach a broken one). */
export function blockToKeep(rawActions) {
  if (!Array.isArray(rawActions) || rawActions.length === 0) return '';
  let json;
  try { json = JSON.stringify(rawActions); } catch { return ''; }
  return typeof json === 'string' && json.length <= MAX_KEPT_BLOCK ? json : '';
}

/**
 * The chat as the model is shown it: each message as { role, content }. The latest `shown` replies that were kept with a block (`message.block`, from blockToKeep)
 * start with it again, in the form the Coach is told to write: the block on its own line, then the words. A block that is not a JSON list is left out, so nothing
 * the model is shown can teach it a block the app cannot read. What the person sees is not touched.
 */
export function chatForModel(messages, { shown = BLOCKS_SHOWN } = {}) {
  const list = (Array.isArray(messages) ? messages : []).filter((m) => m && typeof m === 'object');
  const kept = [];
  list.forEach((m, i) => {
    if (m.role === 'assistant' && typeof m.block === 'string' && m.block.length <= MAX_KEPT_BLOCK && isJsonList(m.block)) kept.push(i);
  });
  const withBlock = new Set(shown > 0 ? kept.slice(-shown) : []);
  return list.map((m, i) => ({
    role: m.role,
    content: withBlock.has(i) ? `<${ACTION_TAG}>${m.block}</${ACTION_TAG}>\n${m.content}` : m.content,
  }));
}

// A short typed answer to a proposal ("yes", "no thanks") counts as tapping
// the button. Anything longer or more specific ("yes but make it Tuesday")
// is left for the model to handle as a normal message.
const YES_RE = /^(yes|yeah|yep|yup|y|sure|ok|okay|please do|do it|go ahead|sounds good|looks good|create it|add it|save it|let'?s do it|let'?s go)(\s+(please|thanks|thank you))?$/;
const NO_RE = /^(no|nope|nah|n|no thanks|no thank you|cancel|not now|don'?t|never mind|nevermind|skip it|stop)$/;

export function classifyReply(text) {
  const t = String(text || '')
    .toLowerCase()
    .replace(/[.!?,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t || t.length > 30) return null;
  if (YES_RE.test(t)) return 'yes';
  if (NO_RE.test(t)) return 'no';
  return null;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const clampInt = (value, min, max, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};

const cleanString = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/**
 * "2026-10-08" + "07:30" (or "7:30 AM") -> local Date, or null when either
 * part is missing, malformed or not a real calendar date (e.g. Feb 31).
 */
export function parseLocalDateTime(date, time) {
  const d = String(date || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const t = String(time || '').trim().match(/^(\d{1,2}):(\d{2})\s*([ap]m)?$/i);
  if (!d || !t) return null;
  const year = Number(d[1]);
  const month = Number(d[2]);
  const day = Number(d[3]);
  let hour = Number(t[1]);
  const minute = Number(t[2]);
  const meridiem = t[3] ? t[3].toLowerCase() : null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
  }
  if (hour > 23 || minute > 59) return null;
  const result = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    result.getFullYear() !== year ||
    result.getMonth() !== month - 1 ||
    result.getDate() !== day
  ) {
    return null;
  }
  return result;
}

function normalizeReps(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return clampInt(value, 1, 100, 10);
  if (typeof value === 'string') {
    const range = value.trim().match(/^(\d{1,3})\s*[-–]\s*(\d{1,3})$/);
    if (range) return `${clampInt(range[1], 1, 100, 8)}-${clampInt(range[2], 1, 100, 12)}`;
    const single = value.trim().match(/^\d{1,3}$/);
    if (single) return clampInt(single[0], 1, 100, 10);
  }
  return 10;
}

// Same estimate and XP formula app/workout/quick.jsx uses, so a coach-built
// workout earns the same XP as a Quick Workout of the same size.
const WORK_SECONDS_PER_SET = 30;
export function estimateDurationMinutes(exercises) {
  const totalSeconds = exercises.reduce(
    (sum, ex) => sum + (ex.sets || 1) * (WORK_SECONDS_PER_SET + (ex.restSeconds ?? 60)),
    0
  );
  return Math.max(5, Math.round(totalSeconds / 60));
}

export function calculateXpReward(difficulty, durationMinutes) {
  const mult = difficulty === 'beginner' ? 1 : difficulty === 'intermediate' ? 1.5 : difficulty === 'advanced' ? 2 : 1;
  return Math.round(50 * mult * Math.ceil(durationMinutes / 15));
}

function normalizeWorkout(raw, index, difficulty) {
  if (!raw || typeof raw !== 'object') return null;
  const exercises = (Array.isArray(raw.exercises) ? raw.exercises : [])
    .map((ex) => {
      const name = cleanString(ex?.name, 60);
      if (!name) return null;
      return {
        name,
        sets: clampInt(ex.sets, 1, 10, 3),
        reps: normalizeReps(ex.reps),
        restSeconds: clampInt(ex.restSeconds ?? ex.restTime, 0, 600, 60),
      };
    })
    .filter(Boolean)
    .slice(0, LIMITS.exercisesPerWorkout);
  if (exercises.length === 0) return null;

  const duration = estimateDurationMinutes(exercises);
  const name = cleanString(raw.name, 60) || `Coach Workout ${index + 1}`;
  return {
    name,
    description: cleanString(raw.description, 200) || `Workout built by your ZOWN coach.`,
    category: 'Coach Plan',
    difficulty,
    duration,
    xpReward: calculateXpReward(difficulty, duration),
    exercises,
    source: 'ai_coach',
  };
}

function normalizeEvent(raw, now) {
  if (!raw || typeof raw !== 'object') return { event: null, reason: 'invalid' };
  const title = cleanString(raw.title, 80);
  const start = parseLocalDateTime(raw.date, raw.time);
  if (!title || !start) return { event: null, reason: 'invalid' };
  if (start.getTime() < now.getTime() - 60 * 60 * 1000) return { event: null, reason: 'past' };
  return {
    event: {
      title,
      kind: EVENT_KINDS.includes(raw.kind) ? raw.kind : 'other',
      start: start.toISOString(),
      notes: cleanString(raw.notes, 200),
      workoutName: cleanString(raw.workout, 60),
    },
    reason: null,
  };
}

// ---- Food safety net -------------------------------------------------------
// The prompt tells the model to respect allergies, but a model can slip, and
// for an allergy a slip matters. Every meal the model proposes is checked
// against these words, and a meal that matches is left out rather than
// added. Deliberately broad (it would rather drop a safe meal than keep an
// unsafe one) and still best-effort, not a medical guarantee.
const ALLERGEN_WORDS = {
  dairy: ['milk', 'cheese', 'yogurt', 'yoghurt', 'butter', 'cream', 'whey', 'casein', 'ghee', 'kefir', 'paneer', 'mozzarella', 'parmesan', 'feta', 'ricotta', 'custard', 'latte'],
  egg: ['egg', 'eggs', 'omelet', 'omelette', 'frittata', 'mayonnaise', 'mayo', 'meringue'],
  gluten: ['wheat', 'barley', 'rye', 'bread', 'toast', 'pasta', 'noodle', 'couscous', 'seitan', 'bagel', 'tortilla', 'wrap', 'flour', 'cracker', 'cereal', 'granola', 'orzo', 'pancake', 'waffle', 'muffin', 'pita'],
  wheat: ['wheat', 'bread', 'toast', 'pasta', 'noodle', 'couscous', 'bagel', 'tortilla', 'wrap', 'flour', 'cracker', 'cereal', 'granola', 'orzo', 'pancake', 'waffle', 'muffin', 'pita'],
  peanut: ['peanut', 'peanuts'],
  tree_nut: ['almond', 'walnut', 'cashew', 'pecan', 'pistachio', 'hazelnut', 'macadamia', 'pine nut', 'brazil nut', 'nuts', 'nut butter', 'praline'],
  soy: ['soy', 'soya', 'tofu', 'tempeh', 'edamame', 'miso', 'tamari'],
  fish: ['fish', 'salmon', 'tuna', 'cod', 'tilapia', 'trout', 'halibut', 'sardine', 'anchovy', 'anchovies', 'mackerel', 'sea bass', 'snapper'],
  shellfish: ['shrimp', 'prawn', 'crab', 'lobster', 'scallop', 'clam', 'mussel', 'oyster', 'crawfish', 'crayfish', 'shellfish'],
  sesame: ['sesame', 'tahini', 'hummus'],
  sulfite: ['wine', 'dried fruit', 'raisin', 'dried apricot'],
  grain: ['wheat', 'oat', 'oats', 'oatmeal', 'rice', 'quinoa', 'barley', 'rye', 'corn', 'bread', 'toast', 'pasta', 'noodle', 'cereal', 'granola', 'couscous', 'tortilla', 'wrap', 'flour', 'cracker', 'pancake', 'waffle', 'muffin', 'pita', 'millet'],
};

const AVOID_WORDS = {
  pork: ['pork', 'bacon', 'ham', 'sausage', 'prosciutto', 'pancetta'],
  beef: ['beef', 'steak', 'burger', 'brisket', 'veal'],
  chicken: ['chicken'],
  lamb: ['lamb', 'mutton'],
  fish: ['fish', 'salmon', 'tuna', 'cod', 'tilapia', 'trout', 'halibut', 'sardine', 'anchovy', 'mackerel'],
  mushrooms: ['mushroom', 'mushrooms'],
  onions: ['onion', 'onions', 'shallot', 'scallion'],
  cilantro: ['cilantro', 'coriander'],
  alcohol: ['wine', 'beer', 'rum', 'vodka', 'whiskey', 'bourbon', 'liquor', 'cocktail'],
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRegex = (words) => new RegExp(`\\b(?:${words.map(escapeRegex).join('|')})(?:s|es)?\\b`, 'i');

/**
 * Returns the reason a meal must not be added for this user ("dairy",
 * "avoided: pork") or null when it looks fine.
 */
export function findFoodConflict(text, user) {
  const profile = getDietProfile(user);
  const haystack = String(text || '');
  for (const id of profile.allergies) {
    const words = ALLERGEN_WORDS[id];
    if (words && wordRegex(words).test(haystack)) return `allergy: ${id.replace('_', ' ')}`;
  }
  for (const id of profile.avoid) {
    const words = AVOID_WORDS[id];
    if (words && wordRegex(words).test(haystack)) return `avoids: ${id}`;
  }
  return null;
}

const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function normalizeNutritionPlan(raw, now, user, calendar) {
  const goals = raw.dailyGoals && typeof raw.dailyGoals === 'object' ? raw.dailyGoals : {};
  const ranges = { calories: [800, 6000], protein: [20, 400], carbs: [0, 800], fat: [10, 300] };
  const dailyGoals = {};
  Object.entries(ranges).forEach(([key, [min, max]]) => {
    const n = Number(goals[key]);
    if (Number.isFinite(n) && n > 0) dailyGoals[key] = clampInt(n, min, max, undefined);
  });

  const meals = [];
  const blocked = [];
  let dropped = 0;
  // With the calendar switch off no meal is kept (meals only ever go on the calendar); the count lets the chat say why.
  const mealsLeftOut = calendar ? 0 : (Array.isArray(raw.meals) ? raw.meals : []).slice(0, LIMITS.meals).filter((m) => cleanString(m?.name, 80)).length;
  (calendar && Array.isArray(raw.meals) ? raw.meals : []).slice(0, LIMITS.meals).forEach((m) => {
    const name = cleanString(m?.name, 80);
    if (!name) {
      dropped += 1;
      return;
    }
    const mealType = MEAL_TYPES.includes(m.mealType) ? m.mealType : 'snack';
    const description = cleanString(m.description, 200);
    const conflict = findFoodConflict(`${name} ${description}`, user);
    if (conflict) {
      blocked.push({ name, reason: conflict });
      return;
    }
    const start = parseLocalDateTime(m.date, m.time || DEFAULT_MEAL_TIME[mealType]);
    if (!start || start.getTime() < now.getTime() - 60 * 60 * 1000) {
      dropped += 1;
      return;
    }
    meals.push({
      title: `${capitalize(mealType)}: ${name}`,
      kind: 'nutrition',
      start: start.toISOString(),
      notes: description,
      workoutName: '',
    });
  });

  if (Object.keys(dailyGoals).length === 0 && meals.length === 0) return { action: null, dropped, blocked, mealsLeftOut };
  return { action: { type: 'nutrition_plan', dailyGoals, meals, blocked }, dropped, blocked, mealsLeftOut };
}

// ---- A training program on the calendar -------------------------------------
// The model says which program, which weekdays and (optionally) when to start; lib/programSchedule.js works out every date. Anything that
// cannot be done is left off the card and explained to the person in a note, so a reply that sounds like an offer is not read as one.
const programName = (program) => program.title;

function normalizeProgramSchedule(raw, { now, completedWorkouts, calendarEvents }) {
  const program = findProgram(raw.programId);
  if (!program) {
    return { code: 'program_unknown', note: "I couldn't tell which of your training programs you meant, so I haven't added anything to your calendar. Tell me which one and I'll try again." };
  }
  const perWeek = programDaysPerWeek(program);
  const { days, invalid } = parseWeekdays(raw.weekdays);
  if (days.length === 0 || invalid > 0) {
    return { code: 'program_days_missing', note: `Which days of the week do you want ${programName(program)} on? It trains ${perWeek} days a week.` };
  }
  if (days.length !== perWeek) {
    return {
      code: 'program_days_count',
      note: `${programName(program)} trains ${perWeek} days a week, so I need exactly ${perWeek} days to put it on your calendar (you picked ${days.length}). Which ${perWeek} days do you want?`,
    };
  }

  const startWeek = raw.startWeek === undefined || raw.startWeek === null || raw.startWeek === '' ? undefined : Number(raw.startWeek);
  const built = buildProgramSchedule({
    program,
    weekdays: days,
    startDate: typeof raw.startDate === 'string' ? raw.startDate : undefined,
    time: raw.time,
    startWeek: Number.isInteger(startWeek) ? startWeek : undefined,
    completedWorkouts,
    now,
  });
  if (!built.ok) {
    if (built.reason === 'finished') {
      return { code: 'program_finished', note: `You've finished every session of ${programName(program)}, so there is nothing left of it to schedule. Say "start it over" and I'll put it on your calendar from week 1.` };
    }
    return { code: 'program_start_date', note: `I couldn't use that start date, so I haven't added ${programName(program)} to your calendar. Tell me the day you want it to start.` };
  }

  const plan = planProgramEvents(calendarEvents, program.id, built.events, now.getTime());
  return {
    action: {
      type: 'schedule_program',
      programId: program.id,
      programTitle: program.title,
      weekdays: days,
      time: built.time,
      fromWeek: built.fromWeek,
      sessions: built.sessions,
      firstStart: built.firstStart,
      lastStart: built.lastStart,
      // Sessions of this program already on the calendar that this replaces or takes off (for the card; the calendar decides again when it is done).
      replaces: plan.move.length + plan.removeIds.length,
      events: built.events,
    },
  };
}

// ---- Changing what is on the calendar ----------------------------------------------------------------------------
// The model names an event by an id it was told (lib/coachCalendar.js) and says what to do with it. The id is checked against the calendar
// here, a day of a repeat has to be a day it really lands on, and a new time has to be a real one that is not in the past, so a wrong id or a
// made-up date never reaches a Yes / No card. Anything that cannot be done is explained to the person in a note, not silently left off.
const CHANGE_OPS = { move: 'move', reschedule: 'move', delete: 'delete', remove: 'delete', cancel: 'delete' };
const HOUR_MS = 60 * 60 * 1000;
const MAX_MOVE_AHEAD_MS = 400 * 24 * HOUR_MS;

const changeNote = (code, note) => ({ code, note });

function normalizeCalendarChange(raw, { now, events }) {
  if (!raw || typeof raw !== 'object') return { dropped: 1 };
  const op = CHANGE_OPS[String(raw.do === undefined ? raw.op : raw.do).trim().toLowerCase()];
  if (!op) return { dropped: 1 };

  const id = typeof raw.eventId === 'string' ? raw.eventId.trim() : '';
  const event = id ? events.find((e) => e.id === id && e.source !== 'invite') : null;
  if (!event) {
    return { problem: changeNote('change_event_unknown', "I couldn't find that on your calendar, so I haven't changed anything. Tell me which event you mean and I'll try again.") };
  }
  const title = cleanString(event.title, 80);
  const startKey = localDateKey(new Date(event.start));

  // A repeat is changed one day at a time (or all of it, to delete); a single event is its own day.
  let on = startKey;
  let scope = 'one';
  if (event.repeat) {
    if (raw.all === true && op === 'delete') {
      scope = 'all';
    } else if (raw.all === true) {
      return { problem: changeNote('change_series_move', `"${title}" repeats, and I can only move one day of it at a time. Which day do you want to move, and to when?`) };
    } else {
      const given = typeof raw.on === 'string' ? parseLocalDateTime(raw.on.trim(), '00:00') : null;
      if (typeof raw.on !== 'string' || !raw.on.trim()) {
        return { problem: changeNote('change_day_missing', `"${title}" repeats, so which day of it do you mean?`) };
      }
      if (!given || !occursOn(event, localDateKey(given))) {
        return { problem: changeNote('change_day_unknown', `"${title}" is not on your calendar that day. Which day of it do you mean?`) };
      }
      on = localDateKey(given);
    }
  }
  const fromStart = event.repeat && scope === 'one' ? occurrenceStart(event, on) : event.start;
  const change = { eventId: event.id, title, kind: event.kind, op, scope, repeat: !!event.repeat, on, fromStart, toStart: null };

  if (op === 'delete') return { change };

  if (Array.isArray(event.doneDates) && event.doneDates.includes(on)) {
    return { problem: changeNote('change_done', `"${title}" is already ticked off, so I haven't moved it.`) };
  }
  const from = new Date(fromStart);
  const hasValue = (v) => v !== undefined && v !== null && v !== '';
  const date = hasValue(raw.date) ? raw.date : localDateKey(from);
  const time = hasValue(raw.time) ? raw.time : `${pad2(from.getHours())}:${pad2(from.getMinutes())}`;
  const target = parseLocalDateTime(date, time);
  if (!target || target.getTime() > now.getTime() + MAX_MOVE_AHEAD_MS) return { dropped: 1 };
  if (target.getTime() < now.getTime() - HOUR_MS) {
    return { problem: changeNote('change_past', "I can't move something to a time that has already passed. Which day and time do you want?") };
  }
  if (target.getTime() === from.getTime()) {
    return { problem: changeNote('change_same', `"${title}" is already then, so I haven't changed it.`) };
  }
  return { change: { ...change, toStart: target.toISOString() } };
}

// ---- Swapping an exercise in a training program ------------------------------------------------------------------------
// The model names the program, the day and the exercise to leave and the one to bring in; lib/programChanges.js checkSwap decides whether that may
// be done (the exercise is on that day, the new one is in the library, trains the same muscle, and is not one an injury or the person's own
// exclusions rule out). Anything that may not is explained to the person in a note, so a reply that sounds like an offer is not read as one.
function normalizeSwap(raw, { changes, injuries, excluded }) {
  if (!raw || typeof raw !== 'object') return { dropped: 1 };
  const program = findProgram(raw.programId);
  const result = checkSwap({ program, changes, day: raw.day, from: raw.replace, to: raw.with, injuries, excluded });
  return result.ok ? { swap: result.swap } : { problem: { code: result.code, note: result.note } };
}

// ---- Logging water, weight and food ----------------------------------------------------------------------------------
// Each is a record of something the person says they did, shown on the Yes / No card with its numbers before anything is saved.
const LB_PER_KG = 2.20462;
const WEIGHT_UNITS = { lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb', kg: 'kg', kgs: 'kg', kilogram: 'kg', kilograms: 'kg' };
const WEIGHT_KG_RANGE = [30, 300];
const FOOD_MAX_CALORIES = 3000;
const FOOD_MAX_GRAMS = 300;
const FOOD_DAYS_BACK = 7;
const tenth = (n) => Math.round(n * 10) / 10;

function normalizeWater(raw) {
  const n = Number(raw.glasses);
  if (!Number.isFinite(n) || n < 1) return null;
  return { type: 'log_water', glasses: clampInt(n, 1, LIMITS.glasses, 1) };
}

function normalizeWeight(raw, { user, lastWeightKg }) {
  const value = Number(raw.weight);
  if (raw.weight === null || raw.weight === '' || !Number.isFinite(value) || value <= 0) return { dropped: 1 };
  const unit = WEIGHT_UNITS[String(raw.unit === undefined || raw.unit === null ? '' : raw.unit).trim().toLowerCase()];
  if (!unit) return { problem: changeNote('weight_unit', 'Is that weight in pounds or kilograms?') };
  // The same conversion and rounding the Progress tab uses when the person logs their weight there.
  const kg = tenth(unit === 'lb' ? value / LB_PER_KG : value);
  if (kg < WEIGHT_KG_RANGE[0] || kg > WEIGHT_KG_RANGE[1]) {
    return { problem: changeNote('weight_implausible', `${tenth(value)} ${unit} doesn't look right for a body weight, so I haven't logged it. What is your weight?`) };
  }
  const last = [lastWeightKg, user && user.weightKg].map(Number).find((n) => Number.isFinite(n) && n > 0);
  return { action: { type: 'log_weight', value: tenth(value), unit, weightKg: kg, changeKg: last === undefined ? null : tenth(kg - last) } };
}

function dayWord(key, todayKey) {
  if (key === todayKey) return 'today';
  if (key === shiftDateKey(todayKey, -1)) return 'yesterday';
  const d = parseLocalDateTime(key, '12:00');
  return d ? `${MONTHS[d.getMonth()]} ${d.getDate()}` : key;
}

function normalizeFoods(raw, now) {
  const todayKey = localDateKey(now);
  const oldest = shiftDateKey(todayKey, -FOOD_DAYS_BACK);
  const foods = [];
  let dropped = 0;
  (Array.isArray(raw.foods) ? raw.foods : []).slice(0, LIMITS.foods).forEach((f) => {
    const name = cleanString(f && f.name, 60);
    const calories = Number(f && f.calories);
    if (!name || !Number.isFinite(calories) || calories < 1 || calories > FOOD_MAX_CALORIES) {
      dropped += 1;
      return;
    }
    let date = todayKey;
    if (f.date !== undefined && f.date !== null && f.date !== '') {
      const d = parseLocalDateTime(f.date, '12:00');
      const key = d ? localDateKey(d) : null;
      if (!key || key > todayKey || key < oldest) {
        dropped += 1;
        return;
      }
      date = key;
    }
    const grams = (v) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? tenth(Math.min(n, FOOD_MAX_GRAMS)) : 0;
    };
    foods.push({
      name,
      meal: MEAL_TYPES.includes(f.meal) ? f.meal : slotForHour(now.getHours()),
      date,
      when: dayWord(date, todayKey),
      calories: Math.round(calories),
      protein: grams(f.protein),
      carbs: grams(f.carbs),
      fat: grams(f.fat),
    });
  });
  return { action: foods.length > 0 ? { type: 'log_food', foods } : null, dropped };
}

/**
 * Validates and cleans the raw actions from extractCoachAction.
 * @returns {{ actions: object[], dropped: number, blocked: object[], calendarBlocked: number }}
 *   actions         only well-formed, bounded actions the app knows how to run
 *   dropped         items discarded (malformed, or dated in the past)
 *   blocked         meals left out because of the user's allergies / avoid list
 *   calendarBlocked events, meals and programs left out because `calendar` is false (Settings > "Let the coach add to my calendar" is off)
 *   notes           what to tell the person about a program the coach asked for that could not be put on the calendar, and what is needed
 *   noteCodes       one short code for each note ("program_days_count"), for the analytics that say how often that happens
 *
 * `completedWorkouts` (the finished workouts) lets a program carry on from where the person is; `calendarEvents` lets the card say how many
 * sessions of a program already on the calendar it replaces.
 */
function normalizeGoal(raw, now) {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 80) : '';
  const target = Number(raw.target);
  if (!title || !Number.isFinite(target) || target <= 0) return null;
  const currentRaw = Number(raw.current);
  const current = Number.isFinite(currentRaw) && currentRaw >= 0 ? currentRaw : 0;
  const unit = typeof raw.unit === 'string' ? raw.unit.trim().slice(0, 20) : '';
  let deadline = null;
  if (typeof raw.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.deadline.trim())) {
    const d = parseLocalDateTime(raw.deadline.trim(), '23:59');
    if (d && d.getTime() > now.getTime()) deadline = raw.deadline.trim();
  }
  return { title, target, unit, current, deadline };
}

export function normalizeActions(rawActions, {
  now = new Date(), user = null, calendar = true, completedWorkouts = [], calendarEvents = [], lastWeightKg = null, programChanges = null, excluded = [],
} = {}) {
  const actions = [];
  const blocked = [];
  const notes = [];
  const noteCodes = [];
  const programsSeen = new Set();
  const changes = [];
  const changesSeen = new Set();
  const swaps = [];
  const swapsSeen = new Set();
  const opens = [];
  // What the person has already swapped, with this reply's swaps laid on it as they are accepted, so a later swap is checked against the earlier ones.
  let swapState = programChanges;
  const injuries = user && user.fitnessMetrics && Array.isArray(user.fitnessMetrics.injuries) ? user.fitnessMetrics.injuries : [];
  const calendarNow = sanitizeEvents(calendarEvents);
  let waterSeen = false;
  let weightSeen = false;
  let dropped = 0;
  let calendarBlocked = 0;
  // A problem is told to the person once, however many times the model repeated it.
  const tell = (problem) => {
    if (!problem || noteCodes.includes(problem.code)) return;
    notes.push(problem.note);
    noteCodes.push(problem.code);
  };
  const difficulty = ['beginner', 'intermediate', 'advanced'].includes(user?.fitnessLevel) ? user.fitnessLevel : 'intermediate';

  (Array.isArray(rawActions) ? rawActions : []).forEach((raw) => {
    if (!raw || typeof raw !== 'object') return;

    if (raw.type === 'workout_plan') {
      const workouts = (Array.isArray(raw.workouts) ? raw.workouts : [])
        .slice(0, LIMITS.workouts)
        .map((w, i) => normalizeWorkout(w, i, difficulty));
      const valid = workouts.filter(Boolean);
      dropped += workouts.length - valid.length;
      if (valid.length > 0) actions.push({ type: 'workout_plan', workouts: valid });
      return;
    }

    if (raw.type === 'calendar_change' && !calendar) {
      calendarBlocked += (Array.isArray(raw.changes) ? raw.changes : []).slice(0, LIMITS.changes).filter((c) => c && typeof c === 'object').length || 1;
      return;
    }

    if (raw.type === 'calendar_change') {
      (Array.isArray(raw.changes) ? raw.changes : raw.eventId ? [raw] : []).slice(0, LIMITS.changes).forEach((c) => {
        const result = normalizeCalendarChange(c, { now, events: calendarNow });
        dropped += result.dropped || 0;
        tell(result.problem);
        if (!result.change) return;
        const key = `${result.change.eventId}@${result.change.scope === 'all' ? '*' : result.change.on}`;
        if (changesSeen.has(key) || changes.length >= LIMITS.changes) return;
        changesSeen.add(key);
        changes.push(result.change);
      });
      return;
    }

    if (raw.type === 'swap_exercise') {
      (Array.isArray(raw.swaps) ? raw.swaps : raw.replace ? [raw] : []).slice(0, LIMITS.swaps).forEach((s) => {
        // A swap the model repeats word for word is one swap. (Said again once it is made, it would be turned down: the exercise is no longer on that day.)
        if (s && typeof s === 'object') {
          const same = JSON.stringify([s.programId, s.day, s.replace, s.with].map((v) => String(v).trim().toLowerCase()));
          if (swapsSeen.has(same)) return;
          swapsSeen.add(same);
        }
        const result = normalizeSwap(s, { changes: swapState, injuries, excluded });
        dropped += result.dropped || 0;
        tell(result.problem);
        if (!result.swap || swaps.length >= LIMITS.swaps) return;
        swaps.push(result.swap);
        swapState = setSwap(swapState, result.swap.programId, result.swap.dayIndex, result.swap.original, result.swap.to);
      });
      return;
    }

    if (raw.type === 'open_screen') {
      const result = resolveOpenScreen(raw, { completedWorkouts });
      dropped += result.dropped || 0;
      tell(result.problem);
      if (result.link && !opens.some((o) => o.route === result.link.route) && opens.length < LIMITS.opens) opens.push(result.link);
      return;
    }

    if (raw.type === 'log_water') {
      // One water entry is logged per reply, however many times the model sent it.
      const water = waterSeen ? null : normalizeWater(raw);
      if (water) {
        waterSeen = true;
        actions.push(water);
      } else if (!waterSeen) {
        dropped += 1;
      }
      return;
    }

    if (raw.type === 'log_weight') {
      if (weightSeen) return;
      const result = normalizeWeight(raw, { user, lastWeightKg });
      dropped += result.dropped || 0;
      tell(result.problem);
      if (result.action) {
        weightSeen = true;
        actions.push(result.action);
      }
      return;
    }

    if (raw.type === 'log_food') {
      const result = normalizeFoods(raw, now);
      dropped += result.dropped;
      if (result.action) actions.push(result.action);
      return;
    }

    if (raw.type === 'schedule_program' && !calendar) {
      calendarBlocked += 1;
      return;
    }

    if (raw.type === 'schedule_program') {
      const result = normalizeProgramSchedule(raw, { now, completedWorkouts, calendarEvents });
      if (result.note) {
        notes.push(result.note);
        noteCodes.push(result.code);
      }
      // One program is put on the calendar once, however many times the model sent it.
      if (result.action && !programsSeen.has(result.action.programId)) {
        programsSeen.add(result.action.programId);
        actions.push(result.action);
      }
      return;
    }

    if (raw.type === 'schedule' && !calendar) {
      // Settings > "Let the coach add to my calendar" is off: nothing the coach proposes goes on the calendar.
      calendarBlocked += (Array.isArray(raw.events) ? raw.events : []).slice(0, LIMITS.events).filter((e) => e && typeof e === 'object').length;
      return;
    }

    if (raw.type === 'schedule') {
      const events = [];
      (Array.isArray(raw.events) ? raw.events : []).slice(0, LIMITS.events).forEach((e) => {
        const { event } = normalizeEvent(e, now);
        if (event) events.push(event);
        else dropped += 1;
      });
      if (events.length > 0) actions.push({ type: 'schedule', events });
      return;
    }

    if (raw.type === 'goal') {
      const goals = [];
      (Array.isArray(raw.goals) ? raw.goals : []).slice(0, LIMITS.goals).forEach((g) => {
        const goal = normalizeGoal(g, now);
        if (goal) goals.push(goal);
        else dropped += 1;
      });
      if (goals.length > 0) actions.push({ type: 'goal', goals });
      return;
    }

    if (raw.type === 'nutrition_plan') {
      const result = normalizeNutritionPlan(raw, now, user, calendar);
      dropped += result.dropped;
      calendarBlocked += result.mealsLeftOut;
      blocked.push(...result.blocked);
      if (result.action) actions.push(result.action);
    }
  });

  if (swaps.length > 0) actions.push({ type: 'swap_exercise', swaps });
  if (changes.length > 0) actions.push({ type: 'calendar_change', changes });

  return { actions, opens, dropped, blocked, calendarBlocked, notes, noteCodes };
}

// ---------------------------------------------------------------------------
// Wording for the confirmation card and chat
// ---------------------------------------------------------------------------

export function formatEventWhen(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const h = d.getHours();
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${WEEKDAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}, ${hour12}:${pad2(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// One change to the calendar in words. A delete says "Delete" and what goes with it, so the card never reads like a harmless edit.
function describeChange(c) {
  const name = `"${c.title}"`;
  if (c.op === 'move') {
    const rest = c.repeat ? ' (this day only; the rest of the repeat stays)' : '';
    return `Move ${name} from ${formatEventWhen(c.fromStart)} to ${formatEventWhen(c.toStart)}${rest}`;
  }
  if (c.scope === 'all') return `Delete ${name} and every repeat of it from your calendar`;
  if (c.repeat) return `Take ${name} off your calendar for ${formatEventWhen(c.fromStart)} (the rest of the repeat stays)`;
  return `Delete ${name} (${formatEventWhen(c.fromStart)}) from your calendar`;
}

// The food entries of a log_food action, one line for each meal and day: what is in it and the estimated calories.
function describeFoods(foods) {
  const groups = new Map();
  foods.forEach((f) => {
    const key = `${f.meal}|${f.date}`;
    if (!groups.has(key)) groups.set(key, { meal: f.meal, when: f.when, names: [], calories: 0 });
    const g = groups.get(key);
    g.names.push(f.name);
    g.calories += f.calories;
  });
  return [...groups.values()].map(
    (g) => `Log in your food diary, ${capitalize(g.meal)} ${g.when}: ${g.names.join(', ')} (about ${g.calories.toLocaleString('en-US')} kcal, an estimate)`
  );
}

function describeWeight(a) {
  let line = `Log your weight: ${a.value} ${a.unit}`;
  if (typeof a.changeKg === 'number') {
    const diff = a.unit === 'lb' ? tenth(a.changeKg * LB_PER_KG) : a.changeKg;
    if (diff !== 0) line += ` (${Math.abs(diff)} ${a.unit} ${diff > 0 ? 'more' : 'less'} than your last entry)`;
  }
  return line;
}

/** One line per thing that will be created, for the Yes / No card. */
export function describeActions(actions) {
  const lines = [];
  (actions || []).forEach((a) => {
    if (a.type === 'workout_plan') {
      const names = a.workouts.map((w) => `${w.name} (${plural(w.exercises.length, 'exercise')})`).join(', ');
      lines.push(`Save ${plural(a.workouts.length, 'workout')} to My Workouts: ${names}`);
    } else if (a.type === 'schedule') {
      const shown = a.events.slice(0, 3).map((e) => `${e.title}, ${formatEventWhen(e.start)}`).join('; ');
      const more = a.events.length > 3 ? `; +${a.events.length - 3} more` : '';
      lines.push(`Add ${plural(a.events.length, 'event')} to your calendar: ${shown}${more}`);
    } else if (a.type === 'schedule_program') {
      const from = a.fromWeek > 1 ? `, from week ${a.fromWeek}` : '';
      lines.push(
        `Put ${a.programTitle} on your calendar: ${plural(a.sessions, 'session')}, ${weekdayLabel(a.weekdays)} at ${clockLabel(parseClock(a.time))}, ${shortDate(a.firstStart)} to ${shortDate(a.lastStart)}${from}`
      );
      if (a.replaces > 0) lines.push(`Replaces the ${plural(a.replaces, 'session')} of it already on your calendar`);
    } else if (a.type === 'swap_exercise') {
      a.swaps.forEach((s) => lines.push(describeSwap(s)));
    } else if (a.type === 'calendar_change') {
      a.changes.forEach((c) => lines.push(describeChange(c)));
    } else if (a.type === 'log_water') {
      lines.push(`Add ${a.glasses} ${a.glasses === 1 ? 'glass' : 'glasses'} of water to today`);
    } else if (a.type === 'log_weight') {
      lines.push(describeWeight(a));
    } else if (a.type === 'log_food') {
      lines.push(...describeFoods(a.foods));
    } else if (a.type === 'goal') {
      const names = a.goals.map((g) => `${g.title}${g.deadline ? ` (by ${g.deadline})` : ''}`).join('; ');
      lines.push(`Add ${plural(a.goals.length, 'goal')} to Progress: ${names}`);
    } else if (a.type === 'nutrition_plan') {
      const g = a.dailyGoals || {};
      const parts = [];
      if (g.calories) parts.push(`${g.calories.toLocaleString('en-US')} kcal`);
      if (g.protein) parts.push(`${g.protein}g protein`);
      if (g.carbs) parts.push(`${g.carbs}g carbs`);
      if (g.fat) parts.push(`${g.fat}g fat`);
      if (parts.length) lines.push(`Replace your daily targets with ${parts.join(' · ')}`);
      if (a.meals.length) lines.push(`Add ${plural(a.meals.length, 'meal')} to your calendar`);
      if (a.blocked && a.blocked.length) {
        lines.push(`Left out ${plural(a.blocked.length, 'meal')} that conflicted with your food settings: ${a.blocked.map((b) => b.name).join(', ')}`);
      }
    }
  });
  return lines;
}

/** Yes/no question appended when the model forgot to ask one. */
export function buildQuestion(actions) {
  const types = new Set((actions || []).map((a) => a.type));
  const touchesRecords = ['calendar_change', 'swap_exercise', 'log_water', 'log_weight', 'log_food'].some((t) => types.has(t));
  if (types.size > 1) return touchesRecords ? 'Want me to go ahead with this?' : 'Want me to go ahead and create this?';
  if (types.has('swap_exercise')) return 'Want me to make this swap in your program?';
  if (types.has('calendar_change')) return 'Want me to make this change to your calendar?';
  if (types.has('log_water')) return 'Want me to log this water?';
  if (types.has('log_weight')) return 'Want me to log this weight?';
  if (types.has('log_food')) return 'Want me to log this in your food diary?';
  if (types.has('workout_plan')) return 'Want me to save this to your workouts?';
  if (types.has('schedule')) return 'Want me to add this to your calendar?';
  if (types.has('schedule_program')) return 'Want me to put this program on your calendar?';
  if (types.has('nutrition_plan')) return 'Want me to set up this nutrition plan?';
  if (types.has('goal')) return 'Want me to add this goal to your Progress tab?';
  return 'Want me to go ahead and create this?';
}

/** True when the visible reply already ends in a question. */
export function endsWithQuestion(text) {
  return /\?\s*$/.test(String(text || '').trim());
}
