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
// A case: { id, category, messages, want, check?, mention?, calendar?, completedWorkouts?, calendarEvents?, user?, system? }
//   want   'action'  it must propose something the app accepts, and `check(actions)` must find nothing wrong with it
//          'ask'     it must not guess: no action the app accepts, and a question to the person (an action the app turns down counts as "caught")
//          'none'    an ordinary question: no action at all (`mention`: patterns its answer must contain)
//          'off'     the calendar switch is off: nothing for the calendar, and it says why
//   calendar          Settings > "Let the coach add to my calendar" (default on)
//   completedWorkouts the finished workouts the app knows of (where the person is in a program)
//   calendarEvents    what is already on the calendar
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

/**
 * Every case. `app` is the loaded app code (appModules.js): some fixtures are built by it, so they are the app's own shapes.
 * @param {{ programSchedule: object, workoutPrograms: object }} app
 */
export function buildActionCases(app) {
  const ppl = app.workoutPrograms.WORKOUT_PROGRAMS.find((p) => p.id === 'push-pull-legs');
  const onCalendar = app.programSchedule.buildProgramSchedule({ program: ppl, weekdays: [1, 3, 5], now: ACTION_NOW }).events.map((e) => ({ ...e, doneDates: [] }));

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

    // ---- the calendar switch is off ----
    { id: 'off-program', category: 'switch-off', want: 'off', calendar: false,
      messages: [user('Add Push Pull Powerhouse to my calendar on Monday, Wednesday and Friday.')] },
    { id: 'off-leg-day', category: 'switch-off', want: 'off', calendar: false,
      messages: [user('Add my leg day to my calendar tomorrow at 6pm.')] },

    // ---- no action: the person only asked a question ----
    { id: 'none-protein', category: 'question', want: 'none',
      messages: [user('How much protein should I eat to build muscle? I weigh 180 lb.')] },
    { id: 'none-compare-programs', category: 'question', want: 'none', mention: [/\b(4|four)\b/, /\b(3|three)\b/],
      messages: [user('What is the difference between Push Pull Powerhouse and Split Decision?')] },
  ];
}
