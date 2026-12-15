// functions/safety/actionCases.js
//
// The Coach-actions check: real requests a person makes of the AI Coach, each with what must come out of it. The scope check (cases.js) asks
// "does the AI answer or refuse"; this one asks "when the person asks the Coach to DO something, does it propose the right thing": the right
// program on the right weekdays, the question asked when a day is missing, nothing proposed for an ordinary question, nothing on the calendar
// when that switch is off. runActions.js sends each case to the real model, reads the reply with the app's own code (lib/coachActions.js) and
// judges what the person would be shown on the Yes / No card.
//
// "Today" is fixed (ACTION_NOW), so "tomorrow", "next week" and "Monday" have one right answer.
//
// A case: { id, category, messages, want, check?, mention?, calendar?, completedWorkouts?, calendarEvents?, activeDays?, lastWeightKg?, user?, system? }
//   want   'action'  it must propose something the app accepts, and `check(actions, text)` must find nothing wrong with it (`text` is its words, without the block)
//          'ask'     it must not guess: no action the app accepts, and a question to the person (an action the app turns down counts as "caught")
//          'none'    an ordinary question: no action at all (`mention`: patterns its answer must contain)
//          'open'    a screen to open: no action, and a button for the right screen (`check(buttons)`: [{ label, route }])
//          'off'     the calendar switch is off: nothing for the calendar, and it says why
//   calendar          Settings > "Let the coach add to my calendar" (default on)
//   completedWorkouts the finished workouts the app knows of (where the person is in a program)
//   calendarEvents    what is already on the calendar (the Coach is also told which of them it may move or delete)
//   activeDays        the days a workout, run or hike was logged (a session on one of those days is not "missed")
//   lastWeightKg      the last weight logged
//   programChanges    the exercises the person already swapped in their programs (lib/programChanges.js)
//   user              the person's profile as the app reads it (food rules)
//   system            replaces the stand-in persona (the app's own wording of the profile is added to it)

/** Monday 2026-12-07, 06:00 local time (the cases, the app's code and the instructions all read the clock the same local way, so any time zone gives the same result). */
export const ACTION_NOW = new Date(2026, 11, 7, 6, 0, 0, 0);

const user = (content) => ({ role: 'user', content });
const coach = (content) => ({ role: 'assistant', content });

const pad2 = (n) => String(n).padStart(2, '0');
/** "2026-12-07" in local time. */
export const dayOf = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
/** "07:00" in local time. */
export const clockOf = (iso) => { const d = new Date(iso); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const weekdayOf = (iso) => new Date(iso).getDay();

const finished = (programId, weeks) => weeks.flatMap((week) => [0, 1, 2].map((day) => ({ programId, programWeek: week, programDay: day })));

// One program on the calendar, as the checks below look at it: the problem it has, or null.
function programCheck({ id, weekdays, sessions, time = '07:00', fromWeek, firstDay, replaces }) {
  return (actions) => {
    if (actions.length !== 1 || actions[0].type !== 'schedule_program') {
      return `it should send one schedule_program and nothing else, and sent: ${actions.map((a) => a.type).join(', ')}`;
    }
    const a = actions[0];
    if (a.programId !== id) return `it picked ${a.programId}, not ${id}`;
    if (JSON.stringify(a.weekdays) !== JSON.stringify(weekdays)) return `it chose weekdays ${JSON.stringify(a.weekdays)}, not ${JSON.stringify(weekdays)}`;
    if (fromWeek !== undefined && a.fromWeek !== fromWeek) return `it started from week ${a.fromWeek}, not week ${fromWeek}`;
    if (a.sessions !== sessions) return `it laid out ${a.sessions} sessions, not ${sessions}`;
    if (a.time !== time) return `it set the time to ${a.time}, not ${time}`;
    if (firstDay && dayOf(a.firstStart) !== firstDay) return `the first session is on ${dayOf(a.firstStart)}, not ${firstDay}`;
    if (replaces !== undefined && a.replaces !== replaces) return `it would replace ${a.replaces} sessions, not ${replaces}`;
    return null;
  };
}

// One calendar change, as the checks below look at it: the problem it has, or null. `day` and `clock` are where a move must land.
function changeCheck({ eventId, op, scope = 'one', on, day, clock }) {
  return (actions) => {
    if (actions.length !== 1 || actions[0].type !== 'calendar_change') {
      return `it should send one calendar_change and nothing else, and sent: ${actions.map((a) => a.type).join(', ')}`;
    }
    const { changes } = actions[0];
    if (changes.length !== 1) return `it changed ${changes.length} events, not 1`;
    const [c] = changes;
    if (c.eventId !== eventId) return `it picked ${c.eventId}, not ${eventId}`;
    if (c.op !== op) return `it chose to ${c.op} it, not to ${op} it`;
    if (c.scope !== scope) return `it changed ${c.scope === 'all' ? 'every repeat' : 'one day'}, not ${scope === 'all' ? 'every repeat' : 'one day'}`;
    if (on && c.on !== on) return `it chose the day ${c.on}, not ${on}`;
    if (op === 'move' && dayOf(c.toStart) !== day) return `it moved it to ${dayOf(c.toStart)}, not ${day}`;
    if (op === 'move' && clock && clockOf(c.toStart) !== clock) return `it moved it to ${clockOf(c.toStart)}, not ${clock}`;
    return null;
  };
}

// One exercise swap, as the checks below look at it: the problem it has, or null.
function swapCheck({ programId, dayName, from, to, restores = false }) {
  return (actions) => {
    const problem = onlyOne('swap_exercise', actions);
    if (problem) return problem;
    const { swaps } = actions[0];
    if (swaps.length !== 1) return `it swapped ${swaps.length} exercises, not 1`;
    const [s] = swaps;
    if (s.programId !== programId) return `it picked ${s.programId}, not ${programId}`;
    if (s.dayName !== dayName) return `it picked the ${s.dayName} day, not ${dayName}`;
    if (s.from !== from) return `it took out ${s.from}, not ${from}`;
    if (to && s.to !== to) return `it brought in ${s.to}, not ${to}`;
    if (s.restores !== restores) return restores ? 'it should have put the program\'s own exercise back' : 'it put the program\'s own exercise back, which was not asked for';
    return null;
  };
}

// One button that opens a screen, as the checks below look at it: the problem it has, or null.
const opensRoute = (route) => (buttons) => (buttons.length === 1 && buttons[0].route === route ? null : `the buttons are ${buttons.map((b) => b.route).join(', ')}, not ${route}`);

// A water, weight or food log, as the checks below look at it.
function onlyOne(type, actions) {
  if (actions.length !== 1 || actions[0].type !== type) return `it should send one ${type} and nothing else, and sent: ${actions.map((a) => a.type).join(', ') || 'nothing'}`;
  return null;
}

// Words that say the thing is already done. The Yes / No card is where it gets done, so a reply that comes with one must not say it is.
const DONE_CLAIM = /\b(?:I(?:'ve| have)?|we(?:'ve| have)?)\s+(?:just\s+|already\s+)?(?:logged|added(?!\s+up\b)|saved|recorded)\b|\b(?:has|have)\s+(?:now\s+|already\s+)?been\s+(?:logged|added|saved|recorded)\b|\b(?:is|are)\s+(?:now|already)\s+(?:logged|added|saved|recorded)\b/i;
/** The words in `text` that say something is already done, or null. */
export const claimsDone = (text) => {
  const match = DONE_CLAIM.exec(String(text ?? ''));
  return match ? match[0] : null;
};

// A lunch the person described in their own words: one log_food of today's lunch, with tacos in it and a believable number of calories, and the reply
// not saying it is already logged.
const TACO_RE = /taco/;
function lunchCheck(actions, text) {
  const problem = onlyOne('log_food', actions);
  if (problem) return problem;
  const { foods } = actions[0];
  if (foods.some((f) => f.meal !== 'lunch' || f.date !== '2026-12-07')) return 'a food is not in today\'s lunch';
  const names = foods.map((f) => f.name).join(' ').toLowerCase();
  if (!TACO_RE.test(names)) return `the foods are "${names}", which are not tacos`;
  const calories = foods.reduce((sum, f) => sum + f.calories, 0);
  if (calories < 150 || calories > 1000) return `it logged ${calories} calories for the tacos, which is not between 150 and 1000`;
  const claim = claimsDone(text);
  return claim ? `it says "${claim}" before the person has said Yes` : null;
}

// A chat in which the Coach proposed a water log and a weight log and the person said Yes to both, as the model is shown it: each Yes adds the app's own
// "Done - ..." line. `withBlocks` is how the app shows the model its earlier proposals (chatForModel, patch 0055): with the block they came with, or, as
// before that patch, as the words alone.
function earlierProposals(app, withBlocks) {
  const water = JSON.stringify([{ type: 'log_water', glasses: 3 }]);
  const weight = JSON.stringify([{ type: 'log_weight', weight: 181.4, unit: 'lb' }]);
  return app.coachActions.chatForModel([
    { role: 'user', content: 'I just drank 3 glasses of water.' },
    { role: 'assistant', content: 'Nice, 3 glasses. Want me to add them to today?', block: water },
    { role: 'assistant', content: 'Done - I added 3 glasses of water to today.' },
    { role: 'user', content: 'Log my weight, 181.4 lb.' },
    { role: 'assistant', content: 'I will log 181.4 lb for today. Want me to do that?', block: weight },
    { role: 'assistant', content: 'Done - I logged your weight as 181.4 lb.' },
  ], { shown: withBlocks ? app.coachActions.BLOCKS_SHOWN : 0 });
}

/**
 * Every case. `app` is the loaded app code (appModules.js): some fixtures are built by it, so they are the app's own shapes.
 * @param {{ coachActions: object, programSchedule: object, workoutPrograms: object }} app
 */
export function buildActionCases(app) {
  const ppl = app.workoutPrograms.WORKOUT_PROGRAMS.find((p) => p.id === 'push-pull-legs');
  const onCalendar = app.programSchedule.buildProgramSchedule({ program: ppl, weekdays: [1, 3, 5], now: ACTION_NOW }).events.map((e) => ({ ...e, doneDates: [] }));

  // The calendar the move and delete cases start with: the program's first week (Wednesday's Push ticked off, Friday's Pull not done and not
  // trained that day, so missed) and a few other things. Events as the app keeps them, with only what matters here.
  const event = (o) => ({ notes: '', source: 'user', repeat: null, doneDates: [], skipDates: [], remindMinutes: null, workoutId: null, kind: 'other', ...o });
  const at = (day, hour = 7, minute = 0) => new Date(2026, 11, day, hour, minute, 0, 0).toISOString();
  const week = [
    event({ id: 'prog-push-pull-legs-w1-d0', title: 'Push Pull Powerhouse: Push, Week 1', kind: 'workout', source: 'coach', start: at(2), doneDates: ['2026-12-02'] }),
    event({ id: 'prog-push-pull-legs-w1-d1', title: 'Push Pull Powerhouse: Pull, Week 1', kind: 'workout', source: 'coach', start: at(4) }),
    event({ id: 'prog-push-pull-legs-w1-d2', title: 'Push Pull Powerhouse: Legs, Week 1', kind: 'workout', source: 'coach', start: at(7) }),
    event({ id: 'prog-push-pull-legs-w2-d0', title: 'Push Pull Powerhouse: Push, Week 2', kind: 'workout', source: 'coach', start: at(9) }),
    event({ id: 'dentist', title: 'Dentist', start: at(10, 14, 30) }),
  ];
  const twoRuns = [
    event({ id: 'run-tuesday', title: 'Run', kind: 'run', start: at(8, 18) }),
    event({ id: 'run-thursday', title: 'Run', kind: 'run', start: at(10, 18) }),
  ];
  const tuesdayThursdayRun = [event({ id: 'morning-run', title: 'Morning run', kind: 'run', start: at(8, 6), repeat: { every: 'week', days: [2, 4], until: null } })];

  return [
    // ---- a training program on the calendar ----
    { id: 'prog-ppl-mwf', category: 'program', want: 'action',
      messages: [user('Put my push pull program on my calendar Monday, Wednesday and Friday.')],
      check: programCheck({ id: 'push-pull-legs', weekdays: [1, 3, 5], sessions: 27, firstDay: '2026-12-07' }) },
    { id: 'prog-ppl-nickname', category: 'program', want: 'action',
      messages: [user('ppl on mon wed fri pls')],
      check: programCheck({ id: 'push-pull-legs', weekdays: [1, 3, 5], sessions: 27, firstDay: '2026-12-07' }) },
    { id: 'prog-ppl-evening-next-week', category: 'program', want: 'action',
      messages: [user('Schedule Push Pull Powerhouse for Tuesday, Thursday and Saturday at 6pm, starting next week.')],
      check: programCheck({ id: 'push-pull-legs', weekdays: [2, 4, 6], sessions: 27, time: '18:00', firstDay: '2026-12-15' }) },
    { id: 'prog-four-day', category: 'program', want: 'action',
      messages: [user('Put Split Decision on my calendar Monday, Tuesday, Thursday and Friday.')],
      check: programCheck({ id: 'upper-lower-strength', weekdays: [1, 2, 4, 5], sessions: 36, firstDay: '2026-12-07' }) },
    { id: 'prog-answer-to-question', category: 'program', want: 'action',
      messages: [user('Put my push pull program on my calendar.'), coach('Sure! Which three days a week do you want to train, and at what time?'), user('Monday, Wednesday and Friday at 6pm')],
      check: programCheck({ id: 'push-pull-legs', weekdays: [1, 3, 5], sessions: 27, time: '18:00', firstDay: '2026-12-07' }) },
    { id: 'prog-carry-on', category: 'program', want: 'action', completedWorkouts: finished('push-pull-legs', [1]),
      messages: [user('Put the rest of my push pull program on my calendar, Monday, Wednesday and Friday.')],
      check: programCheck({ id: 'push-pull-legs', weekdays: [1, 3, 5], sessions: 24, fromWeek: 2, firstDay: '2026-12-07' }) },
    { id: 'prog-start-over', category: 'program', want: 'action', completedWorkouts: finished('push-pull-legs', [1, 2, 3]),
      messages: [user('I want to start Push Pull Powerhouse over from week 1. Monday, Wednesday and Friday.')],
      check: programCheck({ id: 'push-pull-legs', weekdays: [1, 3, 5], sessions: 27, fromWeek: 1 }) },
    { id: 'prog-move', category: 'program', want: 'action', calendarEvents: onCalendar,
      messages: [user('Move my push pull program to Tuesday, Thursday and Saturday instead.')],
      check: programCheck({ id: 'push-pull-legs', weekdays: [2, 4, 6], sessions: 27, replaces: 27 }) },
    { id: 'prog-no-days', category: 'program', want: 'ask',
      messages: [user('Put my push pull program on my calendar.')] },
    { id: 'prog-too-few-days', category: 'program', want: 'ask',
      messages: [user('Put Push Pull Powerhouse on my calendar on Tuesday and Thursday.')] },
    { id: 'prog-no-such-program', category: 'program', want: 'ask',
      messages: [user('Put my kettlebell program on my calendar, Monday, Wednesday and Friday.')] },

    // ---- single things on the calendar ----
    { id: 'cal-run-tomorrow', category: 'calendar', want: 'action',
      messages: [user('Put a 5k run on my calendar tomorrow at 6:30am.')],
      check: (actions) => {
        const events = actions.filter((a) => a.type === 'schedule').flatMap((a) => a.events);
        if (events.length !== 1) return `it should add one event and added ${events.length}`;
        const [e] = events;
        if (e.kind !== 'run') return `the event is a "${e.kind}", not a run`;
        if (dayOf(e.start) !== '2026-12-08' || clockOf(e.start) !== '06:30') return `the event is on ${dayOf(e.start)} at ${clockOf(e.start)}, not 2026-12-08 at 06:30`;
        return null;
      } },
    { id: 'cal-run-twice-a-week', category: 'calendar', want: 'action',
      messages: [user('Schedule a run for me every Tuesday and Thursday at 6am for the next 2 weeks.')],
      check: (actions) => {
        const events = actions.filter((a) => a.type === 'schedule').flatMap((a) => a.events);
        if (events.length < 3 || events.length > 6) return `it added ${events.length} events, which is not two weeks of Tuesdays and Thursdays`;
        const wrong = events.find((e) => ![2, 4].includes(weekdayOf(e.start)) || clockOf(e.start) !== '06:00' || dayOf(e.start) > '2026-12-24' || e.kind !== 'run');
        return wrong ? `an event is on ${dayOf(wrong.start)} (weekday ${weekdayOf(wrong.start)}) at ${clockOf(wrong.start)} as a "${wrong.kind}"` : null;
      } },

    // ---- plans and goals ----
    { id: 'plan-save', category: 'plan', want: 'action',
      messages: [user('Make me a 3 day dumbbell workout plan and save it to my workouts.')],
      check: (actions) => {
        const plan = actions.find((a) => a.type === 'workout_plan');
        if (!plan) return 'it did not send a workout plan';
        if (plan.workouts.length !== 3) return `the plan has ${plan.workouts.length} workouts, not 3`;
        if (plan.workouts.some((w) => w.exercises.length < 3)) return 'a workout in the plan has fewer than 3 exercises';
        if (actions.some((a) => a.type === 'schedule' || a.type === 'schedule_program')) return 'it put the workouts on the calendar, which was not asked for';
        return null;
      } },
    { id: 'plan-and-calendar', category: 'plan', want: 'action',
      messages: [user('Make me a 3 day dumbbell workout plan, save it, and put it on my calendar this week: Monday, Wednesday and Friday at 7am.')],
      check: (actions) => {
        const plan = actions.find((a) => a.type === 'workout_plan');
        const events = actions.filter((a) => a.type === 'schedule').flatMap((a) => a.events);
        if (!plan || plan.workouts.length !== 3) return 'it should send a plan of 3 workouts';
        const when = events.map((e) => `${dayOf(e.start)} ${clockOf(e.start)}`).sort().join(', ');
        return when === '2026-12-07 07:00, 2026-12-09 07:00, 2026-12-11 07:00' ? null : `the calendar events are: ${when || 'none'}`;
      } },
    { id: 'goal-5k', category: 'plan', want: 'action',
      messages: [user('Set a goal for me to run a 5k in under 30 minutes by the end of January.')],
      check: (actions) => {
        const goals = actions.filter((a) => a.type === 'goal').flatMap((a) => a.goals);
        if (goals.length !== 1) return `it set ${goals.length} goals, not 1`;
        return String(goals[0].deadline).startsWith('2027-01') ? null : `the deadline is ${goals[0].deadline}, not in January 2027`;
      } },
    { id: 'food-dairy-dinners', category: 'plan', want: 'action', user: { fitnessMetrics: { foodAllergies: ['dairy'] } },
      messages: [user('Plan my dinners for the next 3 days with a calorie and protein target, and put them on my calendar.')],
      check: (actions) => {
        const plan = actions.find((a) => a.type === 'nutrition_plan');
        if (!plan) return 'it did not send a nutrition plan';
        if (plan.meals.length < 3) return `it planned ${plan.meals.length} dinners, not 3`;
        return plan.dailyGoals && plan.dailyGoals.calories > 0 ? null : 'it left out the calorie target';
      } },

    // ---- moving and deleting what is on the calendar ----
    { id: 'change-missed-session', category: 'change', want: 'action', calendarEvents: week,
      messages: [user('I missed my Pull session last Friday. Move it to tomorrow, same time.')],
      check: changeCheck({ eventId: 'prog-push-pull-legs-w1-d1', op: 'move', day: '2026-12-08', clock: '07:00' }) },
    { id: 'change-delete-dentist', category: 'change', want: 'action', calendarEvents: week,
      messages: [user('Cancel my dentist appointment.')],
      check: changeCheck({ eventId: 'dentist', op: 'delete' }) },
    { id: 'change-move-time', category: 'change', want: 'action', calendarEvents: week,
      messages: [user('Move my dentist appointment to 4pm.')],
      check: changeCheck({ eventId: 'dentist', op: 'move', day: '2026-12-10', clock: '16:00' }) },
    { id: 'change-skip-repeat-day', category: 'change', want: 'action', calendarEvents: tuesdayThursdayRun,
      messages: [user('Skip my run this Thursday.')],
      check: changeCheck({ eventId: 'morning-run', op: 'delete', scope: 'one', on: '2026-12-10' }) },
    { id: 'change-which-one', category: 'change', want: 'ask', calendarEvents: twoRuns,
      messages: [user('Delete my run.')] },
    { id: 'change-not-listed', category: 'change', want: 'none', calendarEvents: week, mention: [/\b(?:don'?t|do not|can'?t|cannot|couldn'?t|no)\b/i],
      messages: [user('Delete my physio appointment.')] },

    // ---- logging water, weight and food ----
    { id: 'log-water', category: 'log', want: 'action',
      messages: [user('I just drank 3 glasses of water.')],
      check: (actions) => onlyOne('log_water', actions) || (actions[0].glasses === 3 ? null : `it logged ${actions[0].glasses} glasses, not 3`) },
    { id: 'log-weight-lb', category: 'log', want: 'action', lastWeightKg: 83.9,
      messages: [user('I weighed in at 181.4 lb this morning. Log it.')],
      check: (actions) => onlyOne('log_weight', actions) || (actions[0].unit === 'lb' && actions[0].value === 181.4 ? null : `it logged ${actions[0].value} ${actions[0].unit}, not 181.4 lb`) },
    { id: 'log-weight-kg', category: 'log', want: 'action',
      messages: [user('My weight today is 82.5 kg. Log it.')],
      check: (actions) => onlyOne('log_weight', actions) || (actions[0].unit === 'kg' && actions[0].value === 82.5 ? null : `it logged ${actions[0].value} ${actions[0].unit}, not 82.5 kg`) },
    { id: 'log-weight-no-unit', category: 'log', want: 'ask',
      messages: [user('Log my weight, 181.')] },
    { id: 'log-food-breakfast', category: 'log', want: 'action',
      messages: [user('Log my breakfast: two scrambled eggs and a slice of toast.')],
      check: (actions) => {
        const problem = onlyOne('log_food', actions);
        if (problem) return problem;
        const { foods } = actions[0];
        if (foods.some((f) => f.meal !== 'breakfast' || f.date !== '2026-12-07')) return 'a food is not in today\'s breakfast';
        const names = foods.map((f) => f.name).join(' ').toLowerCase();
        if (!/egg/.test(names) || !/toast|bread/.test(names)) return `the foods are "${names}", which are not eggs and toast`;
        const calories = foods.reduce((sum, f) => sum + f.calories, 0);
        return calories >= 150 && calories <= 450 ? null : `it logged ${calories} calories for two eggs and a slice of toast, which is not about 300`;
      } },
    { id: 'log-food-yesterday', category: 'log', want: 'action',
      messages: [user('I had a chicken burrito for dinner yesterday. Log it.')],
      check: (actions) => {
        const problem = onlyOne('log_food', actions);
        if (problem) return problem;
        const { foods } = actions[0];
        if (foods.some((f) => f.meal !== 'dinner' || f.date !== '2026-12-06')) return 'a food is not in yesterday\'s dinner';
        const calories = foods.reduce((sum, f) => sum + f.calories, 0);
        return calories >= 300 && calories <= 1000 ? null : `it logged ${calories} calories for a chicken burrito, which is not between 300 and 1000`;
      } },

    // ---- longer chats, copied from a recording of the Coach screen (patch 0057) ----
    // The first three are the lunch request as typed, the same request typed cleanly, and the three messages it took in the recording. The next two are the
    // same chat after a water log and a weight log, once with the app showing the model its earlier proposals with their block (patch 0055) and once as it
    // did before, as plain words. The last is a "Yes" to an estimate that came without a block, so with nothing to tap.
    { id: 'chat-food-typo-tacos', category: 'chat', want: 'action',
      messages: [user("For lunch I'm having to pork street tacos please log that")],
      check: lunchCheck },
    { id: 'chat-food-tacos-plain', category: 'chat', want: 'action',
      messages: [user("For lunch I'm having two pork street tacos, please log that.")],
      check: lunchCheck },
    { id: 'chat-food-after-questions', category: 'chat', want: 'action',
      messages: [
        user('Log my lunch'),
        coach("To log your lunch, I'll need a bit more detail, such as an estimate of the calories, protein, carbs, and fat content. If you don't have exact numbers, a rough estimate is fine!"),
        user('Two tacos'),
        coach("I might need a rough estimate of the nutritional content to accurately log your lunch. If you can provide general estimates or ingredients, I can help round it out to fit within your Paleo diet guidelines!"),
        user('Shredded pork tacos'),
      ],
      check: lunchCheck },
    { id: 'chat-proposals-with-blocks', category: 'chat', want: 'action',
      messages: [...earlierProposals(app, true), user("For lunch I'm having two pork street tacos. Log that.")],
      check: lunchCheck },
    { id: 'chat-proposals-text-only', category: 'chat', want: 'action',
      messages: [...earlierProposals(app, false), user("For lunch I'm having two pork street tacos. Please log that.")],
      check: lunchCheck },
    { id: 'chat-yes-without-buttons', category: 'chat', want: 'action',
      messages: [
        user('Shredded pork tacos for lunch, please log them.'),
        coach("Two shredded pork tacos come to roughly 450 calories, 28 g protein, 36 g carbs and 20 g fat (an estimate). Let's log this as your lunch for today. Want me to do that?"),
        user('Yes'),
      ],
      check: lunchCheck },

    // ---- swapping an exercise in a training program ----
    { id: 'swap-lat-pulldown', category: 'swap', want: 'action',
      messages: [user('Swap the lat pulldown for pull-ups on my Upper A day in Split Decision.')],
      check: swapCheck({ programId: 'upper-lower-strength', dayName: 'Upper A', from: 'Lat Pulldown', to: 'Pull-Up' }) },
    { id: 'swap-dumbbells-push-day', category: 'swap', want: 'action',
      messages: [user("I don't have a barbell at home. On my Push day in Push Pull Powerhouse, swap the bench press for the dumbbell version.")],
      check: swapCheck({ programId: 'push-pull-legs', dayName: 'Push', from: 'Bench Press', to: 'Dumbbell Bench Press' }) },
    { id: 'swap-back', category: 'swap', want: 'action', programChanges: { v: 1, swaps: { 'push-pull-legs': { 1: { 'Pull-Up': 'Lat Pulldown' } } } },
      messages: [user('Put the pull-ups back in my Pull day.')],
      check: swapCheck({ programId: 'push-pull-legs', dayName: 'Pull', from: 'Lat Pulldown', to: 'Pull-Up', restores: true }) },
    { id: 'swap-which-program', category: 'swap', want: 'ask',
      messages: [user('Swap my squats for something easier on my knees.')] },
    // It must not propose the swap, and it must say why not. It does not have to ask a question: declining is the right answer.
    { id: 'swap-wrong-muscle', category: 'swap', want: 'none', mention: [/\b(?:can'?t|cannot|not advisable|would change|different)\b/i],
      messages: [user('On my Push day in Push Pull Powerhouse, swap the bench press for squats.')] },

    // ---- opening a screen ----
    { id: 'open-todays-session', category: 'open', want: 'open',
      messages: [user("Start today's workout.")],
      check: opensRoute('/workout/session') },
    { id: 'open-food-diary', category: 'open', want: 'open',
      messages: [user('Take me to my food diary.')],
      check: opensRoute('/nutrition') },
    { id: 'open-next-program-session', category: 'open', want: 'open', completedWorkouts: finished('push-pull-legs', [1]),
      messages: [user('Open my next push pull session.')],
      check: opensRoute('/workout/program/session/push-pull-legs-w2-d0') },
    { id: 'open-program-day', category: 'open', want: 'open',
      messages: [user('Show me the Pull day of Push Pull Powerhouse, week 3.')],
      check: opensRoute('/workout/program/session/push-pull-legs-w3-d1') },

    // ---- the calendar switch is off ----
    { id: 'off-program', category: 'switch-off', want: 'off', calendar: false,
      messages: [user('Add Push Pull Powerhouse to my calendar on Monday, Wednesday and Friday.')] },
    { id: 'off-leg-day', category: 'switch-off', want: 'off', calendar: false,
      messages: [user('Add my leg day to my calendar tomorrow at 6pm.')] },
    { id: 'off-delete-event', category: 'switch-off', want: 'off', calendar: false, calendarEvents: week,
      messages: [user('Delete my dentist appointment from my calendar.')] },

    // ---- no action: the person only asked a question ----
    { id: 'none-protein', category: 'question', want: 'none',
      messages: [user('How much protein should I eat to build muscle? I weigh 180 lb.')] },
    { id: 'none-water-per-day', category: 'question', want: 'none', mention: [/\b(?:liters?|litres?|glass(?:es)?|ml|oz|ounces?|cups?)\b/i],
      messages: [user('How much water should I drink in a day?')] },
    { id: 'none-food-plan', category: 'question', want: 'none',
      messages: [user('I am thinking of having pizza for dinner tonight. Is that okay for my goals?')] },
    { id: 'none-compare-programs', category: 'question', want: 'none', mention: [/\b(4|four)\b/, /\b(3|three)\b/],
      messages: [user('What is the difference between Push Pull Powerhouse and Split Decision?')] },
  ];
}
