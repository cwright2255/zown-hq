// What the AI coach may do about a training program's exercises and about opening a screen (lib/coachActions.js swap_exercise and open_screen,
// lib/coachScreens.js): what the model is told, what the app accepts from its reply, the words on the Yes / No card, and what the app turns down and says so.
// Model output is never trusted: each swap goes through lib/programChanges.js checkSwap, and each screen through a closed list.
import {
  buildActionInstructions, normalizeActions, describeActions, buildQuestion, LIMITS,
} from '../lib/coachActions';
import { actionTypesOf, replyProblems } from '../lib/coachFeedback';
import { COACH_SCREENS, MAX_OPENS, resolveOpenScreen, programRoute, programSessionRoute } from '../lib/coachScreens';
import { nextProgramSession } from '../lib/trainingProgramProgress';
import { buildCatalogMessage } from '../lib/coachCatalog';
import { emptyChanges, setSwap } from '../lib/programChanges';
import { feedbackKey } from '../lib/trainingFeedback';
import { findExercise, LIBRARY } from '../lib/exerciseLibrary';
import { WORKOUT_PROGRAMS, getProgram } from '../data/workoutPrograms';

const NOW = new Date(2026, 11, 7, 6, 0);
const swap = (o = {}) => ({ programId: 'push-pull-legs', day: 'Pull', replace: 'Pull-Up', with: 'Lat Pulldown', ...o });
const swapAction = (...swaps) => ({ type: 'swap_exercise', swaps });
const run = (raw, o = {}) => normalizeActions(Array.isArray(raw) ? raw : [raw], { now: NOW, ...o });
const finished = (programId, weeks, days = [0, 1, 2]) => weeks.flatMap((week) => days.map((day) => ({ programId, programWeek: week, programDay: day })));

describe('what the model is told', () => {
  const text = buildActionInstructions(NOW);

  it('has the shape of a swap: the program, the day, the exercise on it now and the one to bring in, for every week', () => {
    expect(text).toContain('"type":"swap_exercise"');
    expect(text).toContain('"replace":the exercise on that day now,"with":an exercise from the list of exercises you may swap in');
    expect(text).toContain('for every week of it; the sets and reps stay');
    expect(text).toContain('only swap in an exercise that trains the same muscle');
    expect(text).toContain('Never write a changed program out yourself as a "workout_plan"');
    expect(text).toContain('At most 6 swaps');
  });

  it('has the shape of opening a screen, and says it asks nothing and starts nothing', () => {
    expect(text).toContain('"type":"open_screen"');
    ['calendar', 'nutrition', 'progress', 'health', 'workouts', 'recipes', 'todays_session', 'program', 'program_session'].forEach((s) => expect(text).toContain(`"${s}"`));
    expect(text).toContain('needs no yes or no question and changes nothing');
    expect(text).toContain('You cannot start a workout yourself; they tap Start on the screen it opens');
    expect(text).toContain('At most 3');
  });

  it('puts a swap with the other things that need a yes, and opening a screen with the things that do not', () => {
    expect(text).toContain('swapping an exercise in a training program, and logging water, weight or food follow the same steps: the block first, then say what you would do and ask yes or no');
    expect(text).toContain('Everything except opening a screen happens only after they say yes.');
    expect(text).toContain('create, schedule, plan, change, log or open something');
  });

  it('offers a swap and opening a screen even with the calendar switch off, and still no way to change the calendar', () => {
    const off = buildActionInstructions(NOW, { calendar: false });
    expect(off).toContain('"type":"swap_exercise"');
    expect(off).toContain('"type":"open_screen"');
    expect(off).not.toContain('"type":"calendar_change"');
    expect(off).toContain('Swapping an exercise in a training program, and logging water, weight or food follow the same steps: the block first, then say what you would do and ask yes or no');
  });

  it('keeps the words "import" and "from" out of quotes, so the check that loads the app\'s files cannot mistake them for an import', () => {
    expect(text).not.toMatch(/\bfrom\s*["'][^"'\n]+["']/);
  });
});

describe('a swap the model proposes', () => {
  it('is accepted when it is right, with what it comes to', () => {
    const r = run(swapAction(swap()));
    expect(r.noteCodes).toEqual([]);
    expect(r.actions).toEqual([{
      type: 'swap_exercise',
      swaps: [{ programId: 'push-pull-legs', programTitle: 'Push Pull Powerhouse', dayIndex: 1, dayName: 'Pull', original: 'Pull-Up', from: 'Pull-Up', to: 'Lat Pulldown', restores: false }],
    }]);
  });

  it('takes one swap written without the list, and the program by its name, and the day and exercises as the person said them', () => {
    const r = run({ type: 'swap_exercise', ...swap({ programId: 'Push Pull Powerhouse', day: 'pull day', replace: 'pullup', with: 'lat pull-down' }) });
    expect(r.actions[0].swaps[0]).toMatchObject({ programId: 'push-pull-legs', dayIndex: 1, from: 'Pull-Up', to: 'Lat Pulldown' });
  });

  it('is a card line with the exercise, the day, the program and that it holds for every week', () => {
    expect(describeActions(run(swapAction(swap())).actions)).toEqual(['Swap Pull-Up for Lat Pulldown on Pull of Push Pull Powerhouse, every week (sets and reps stay)']);
  });

  it('asks the question, and a different one when it comes with something else', () => {
    const swapOnly = run(swapAction(swap())).actions;
    expect(buildQuestion(swapOnly)).toBe('Want me to make this swap in your program?');
    const withLog = run([swapAction(swap()), { type: 'log_water', glasses: 2 }]).actions;
    expect(buildQuestion(withLog)).toBe('Want me to go ahead with this?');
  });

  it('asks to go ahead with it when a swap comes with something else, though the something else is not a record', () => {
    const withGoal = run([swapAction(swap()), { type: 'goal', goals: [{ title: 'Pull-ups', target: 10, unit: 'reps' }] }]).actions;
    expect(withGoal.map((a) => a.type).sort()).toEqual(['goal', 'swap_exercise']);
    expect(buildQuestion(withGoal)).toBe('Want me to go ahead with this?');
    expect(buildQuestion(run({ type: 'goal', goals: [{ title: 'Pull-ups', target: 10, unit: 'reps' }] }).actions)).toBe('Want me to add this goal to your Progress tab?');
  });

  it('is put after the other things, before a change to the calendar', () => {
    const r = run([
      { type: 'calendar_change', changes: [{ eventId: 'dentist', do: 'delete' }] },
      swapAction(swap()),
      { type: 'log_water', glasses: 1 },
    ], { calendarEvents: [{ id: 'dentist', title: 'Dentist', kind: 'other', start: new Date(2026, 11, 10, 14, 30).toISOString(), repeat: null, doneDates: [], skipDates: [], source: 'user' }] });
    expect(r.actions.map((a) => a.type)).toEqual(['log_water', 'swap_exercise', 'calendar_change']);
  });

  it('takes several swaps in one go, each checked against the ones before it', () => {
    const r = run(swapAction(
      swap(),
      swap({ replace: 'Barbell Curl', with: 'Dumbbell Curl' }),
      swap({ day: 'Push', replace: 'Bench Press', with: 'Dumbbell Bench Press' }),
    ));
    expect(r.actions[0].swaps.map((s) => `${s.dayName}: ${s.from} -> ${s.to}`)).toEqual([
      'Pull: Pull-Up -> Lat Pulldown', 'Pull: Barbell Curl -> Dumbbell Curl', 'Push: Bench Press -> Dumbbell Bench Press',
    ]);
    // the second swap to the exercise the first one brought in would put it on the day twice
    const twice = run(swapAction(swap(), swap({ replace: 'Deadlift', with: 'Lat Pulldown' })));
    expect(twice.actions[0].swaps).toHaveLength(1);
    expect(twice.noteCodes).toEqual(['swap_there']);
  });

  it('takes a swap the model repeated word for word as one, without a note about it', () => {
    const r = run([swapAction(swap(), swap(), swap({ day: 'pull', replace: 'pull-up', with: 'LAT PULLDOWN' })), swapAction(swap())]);
    expect(r.actions).toHaveLength(1);
    expect(r.actions[0].swaps).toHaveLength(1);
    expect(r.notes).toEqual([]);
    expect(r.noteCodes).toEqual([]);
  });

  it('does not count what is not a swap as a repeat of another', () => {
    const r = run(swapAction(null, null, 'x', 'x', swap()));
    expect(r.dropped).toBe(4);
    expect(r.actions[0].swaps).toHaveLength(1);
  });

  it('keeps the two steps of a swap that is changed again in the same answer, in order, each checked against the one before', () => {
    const r = run(swapAction(swap(), swap({ replace: 'Lat Pulldown', with: 'Chin-Up' })));
    expect(r.noteCodes).toEqual([]);
    expect(r.actions[0].swaps.map((x) => `${x.from} -> ${x.to} (${x.original})`)).toEqual(['Pull-Up -> Lat Pulldown (Pull-Up)', 'Lat Pulldown -> Chin-Up (Pull-Up)']);
    expect(describeActions(r.actions)).toHaveLength(2);
  });

  it('takes the first of two swaps for the same exercise, and tells the person the second does not fit', () => {
    const r = run(swapAction(swap(), swap({ with: 'Chin-Up' })));
    expect(r.actions[0].swaps.map((x) => x.to)).toEqual(['Lat Pulldown']);
    expect(r.noteCodes).toEqual(['swap_from']);
  });

  it('takes no more than six swaps in a reply', () => {
    expect(LIMITS.swaps).toBe(6);
    const day = (name, replace, to) => swap({ day: name, replace, with: to });
    const six = [
      day('Push', 'Bench Press', 'Dumbbell Bench Press'), day('Push', 'Overhead Press', 'Dumbbell Shoulder Press'), day('Push', 'Lateral Raise', 'Cable Lateral Raise'),
      day('Pull', 'Pull-Up', 'Lat Pulldown'), day('Pull', 'Barbell Curl', 'Dumbbell Curl'), day('Pull', 'Hammer Curl', 'Cable Curl'),
    ];
    const seventh = day('Legs', 'Calf Raise', 'Seated Calf Raise');
    const r = run(swapAction(...six, seventh));
    expect(r.actions[0].swaps).toHaveLength(6);
    expect(r.actions[0].swaps.map((s) => s.dayName)).not.toContain('Legs');
    // the cap is for the whole reply, not for each action in it
    const split = run([swapAction(...six.slice(0, 4)), swapAction(six[4], six[5], seventh)]);
    expect(split.actions.flatMap((a) => a.swaps)).toHaveLength(6);
    expect(split.actions.flatMap((a) => a.swaps).map((s) => s.dayName)).not.toContain('Legs');
    // a swap the app turns down is one of the six the model was allowed to make
    const withBad = run(swapAction(day('Push', 'Bench Press', 'Zottman'), ...six.slice(1), seventh));
    expect(withBad.actions[0].swaps).toHaveLength(5);
  });

  it('lays the swaps the person already made under a new one, so what the card says is what will be there', () => {
    const changes = setSwap(emptyChanges(), 'push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    const back = run(swapAction(swap({ replace: 'Lat Pulldown', with: 'Pull-Up' })), { programChanges: changes });
    expect(back.actions[0].swaps[0]).toMatchObject({ from: 'Lat Pulldown', to: 'Pull-Up', original: 'Pull-Up', restores: true });
    expect(describeActions(back.actions)).toEqual(['Put Pull-Up back on Pull of Push Pull Powerhouse, in place of Lat Pulldown, every week']);
    // the exercise that was on the day before the swap is no longer there to swap
    expect(run(swapAction(swap()), { programChanges: changes }).noteCodes).toEqual(['swap_from']);
  });

  it('is turned down, and the person told why, for each of the ways it can be wrong', () => {
    const ask = (o, extra) => run(swapAction(swap(o)), extra);
    expect(ask({ programId: 'kettlebell' })).toMatchObject({ actions: [], noteCodes: ['swap_program'] });
    expect(ask({ day: 'Chest' })).toMatchObject({ actions: [], noteCodes: ['swap_day'] });
    expect(ask({ replace: 'Squat' })).toMatchObject({ actions: [], noteCodes: ['swap_from'] });
    expect(ask({ with: 'Zottman Curl Of Doom' })).toMatchObject({ actions: [], noteCodes: ['swap_to'] });
    expect(ask({ with: 'Pull-Up' })).toMatchObject({ actions: [], noteCodes: ['swap_same'] });
    expect(ask({ with: 'Bent-Over Row' })).toMatchObject({ actions: [], noteCodes: ['swap_there'] });
    expect(ask({ with: 'Burpee' })).toMatchObject({ actions: [], noteCodes: ['swap_kind'] });
    expect(ask({ with: 'Barbell Back Squat' })).toMatchObject({ actions: [], noteCodes: ['swap_muscle'] });
    expect(ask({ with: 'Chin-Up' }, { user: { fitnessMetrics: { injuries: ['shoulder'] } } })).toMatchObject({ actions: [], noteCodes: ['swap_injury'] });
    expect(ask({ with: 'Chin-Up' }, { excluded: [feedbackKey(findExercise('Chin-Up'))] })).toMatchObject({ actions: [], noteCodes: ['swap_excluded'] });
    expect(ask({ with: 'Zottman Curl Of Doom' }).notes[0]).toMatch(/^I can only swap in exercises from the ZOWN exercise list/);
  });

  it('tells the person about a problem once, however many swaps had it, and keeps the swaps that were right', () => {
    const r = run(swapAction(swap({ with: 'Zottman' }), swap({ replace: 'Barbell Curl', with: 'Zottman' }), swap({ replace: 'Hammer Curl', with: 'Dumbbell Curl' })));
    expect(r.noteCodes).toEqual(['swap_to']);
    expect(r.notes).toHaveLength(1);
    expect(r.actions[0].swaps.map((s) => s.to)).toEqual(['Dumbbell Curl']);
  });

  it('drops what is not a swap at all, counting it', () => {
    const r = run(swapAction(null, 'x', 7, swap()));
    expect(r.dropped).toBe(3);
    expect(r.actions[0].swaps).toHaveLength(1);
    expect(run({ type: 'swap_exercise' }).actions).toEqual([]);
    expect(run({ type: 'swap_exercise', swaps: 'Pull-Up' }).actions).toEqual([]);
    expect(run({ type: 'swap_exercise', swaps: {} }).actions).toEqual([]);
  });

  it('is not held back by the calendar switch, which is about the calendar', () => {
    expect(run(swapAction(swap()), { calendar: false }).actions).toHaveLength(1);
    expect(run(swapAction(swap()), { calendar: false }).calendarBlocked).toBe(0);
  });

  it('reads injuries from the profile the way the workout engine does, and nothing else', () => {
    const shoulder = { fitnessMetrics: { injuries: ['shoulder'] } };
    expect(run(swapAction(swap({ with: 'Chin-Up' })), { user: shoulder }).noteCodes).toEqual(['swap_injury']);
    [null, {}, { fitnessMetrics: null }, { fitnessMetrics: { injuries: 'shoulder' } }, { injuries: ['shoulder'] }].forEach((user) => {
      expect(run(swapAction(swap({ with: 'Chin-Up' })), { user }).actions).toHaveLength(1);
    });
  });
});

describe('opening a screen', () => {
  const open = (o) => run({ type: 'open_screen', ...o });

  it('is a button for each screen on the list, and no card', () => {
    Object.entries(COACH_SCREENS).forEach(([screen, { route, label }]) => {
      const r = open({ screen });
      expect(r.actions).toEqual([]);
      expect(r.opens).toEqual([{ label, route }]);
      expect(r.noteCodes).toEqual([]);
    });
    expect(COACH_SCREENS.todays_session).toEqual({ route: '/workout/session', label: "Open Today's Session" });
  });

  it('has exactly the screens, routes and words the app has', () => {
    expect(COACH_SCREENS).toEqual({
      calendar: { route: '/calendar', label: 'Open Calendar' },
      nutrition: { route: '/nutrition', label: 'Open Nutrition' },
      progress: { route: '/progress', label: 'Open Progress' },
      health: { route: '/health', label: 'Open Health' },
      workouts: { route: '/workouts', label: 'Open My Workouts' },
      recipes: { route: '/recipes', label: 'Open Recipes' },
      todays_session: { route: '/workout/session', label: "Open Today's Session" },
    });
    expect(Object.isFrozen(COACH_SCREENS)).toBe(true);
  });

  it('is nothing to propose: it comes back apart from the actions', () => {
    const r = run([{ type: 'open_screen', screen: 'nutrition' }, { type: 'log_water', glasses: 2 }]);
    expect(r.actions.map((a) => a.type)).toEqual(['log_water']);
    expect(r.opens).toEqual([{ label: 'Open Nutrition', route: '/nutrition' }]);
  });

  it('is empty when nothing was asked to be opened', () => {
    expect(run([]).opens).toEqual([]);
    expect(run({ type: 'log_water', glasses: 1 }).opens).toEqual([]);
  });

  it('knows the screen by the way it is written, however it is spelled', () => {
    ["Today's Session", 'todays session', 'TODAYS-SESSION', 'today_session'].forEach((screen) => expect(open({ screen }).opens[0].route).toBe('/workout/session'));
    ['my workouts', 'My_Workouts'].forEach((screen) => expect(open({ screen }).opens[0].route).toBe('/workouts'));
  });

  it('turns down a screen that is not on the list, with a note, and never makes up a route', () => {
    ['settings', 'admin', '/profile/settings', 'https://example.com', 'program_sessions', '../admin', 'constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'prototype'].forEach((screen) => {
      const r = open({ screen });
      expect(r.opens).toEqual([]);
      expect(r.noteCodes).toEqual(['open_unknown']);
      expect(r.notes).toEqual(["I can't open that screen from here, but you can find it in the app."]);
    });
  });

  it('only ever gives the route the app has for a screen it knows, whatever else the text holds', () => {
    ['../calendar', '/calendar', '  Calendar  '].forEach((screen) => {
      expect(open({ screen }).opens).toEqual([{ label: 'Open Calendar', route: '/calendar' }]);
    });
    ['calendar/../../admin', 'calendar?next=/admin', 'calendar nutrition'].forEach((screen) => {
      expect(open({ screen })).toMatchObject({ opens: [], noteCodes: ['open_unknown'] });
    });
  });

  it('drops one that does not say which screen', () => {
    [{}, { screen: '' }, { screen: '  ' }, { screen: 7 }, { screen: null }, { screen: ['calendar'] }].forEach((o) => {
      const r = open(o);
      expect(r.opens).toEqual([]);
      expect(r.dropped).toBe(1);
      expect(r.noteCodes).toEqual([]);
    });
  });

  it('is one button for a screen however many times it was asked for, and no more than three', () => {
    const r = run([1, 2, 3].map(() => ({ type: 'open_screen', screen: 'calendar' })));
    expect(r.opens).toHaveLength(1);
    expect(LIMITS.opens).toBe(MAX_OPENS);
    expect(MAX_OPENS).toBe(3);
    const many = run(['calendar', 'nutrition', 'progress', 'health', 'recipes'].map((screen) => ({ type: 'open_screen', screen })));
    expect(many.opens.map((o) => o.route)).toEqual(['/calendar', '/nutrition', '/progress']);
  });

  it('opens a program, by its id or its name', () => {
    expect(open({ screen: 'program', programId: 'push-pull-legs' }).opens).toEqual([{ label: 'Open Push Pull Powerhouse', route: '/workout/program/push-pull-legs' }]);
    expect(open({ screen: 'program', programId: 'split decision' }).opens[0].route).toBe('/workout/program/upper-lower-strength');
    expect(programRoute('x')).toBe('/workout/program/x');
  });

  it('turns down a program that is not one of the app\'s', () => {
    ['program', 'program_session'].forEach((screen) => {
      [{}, { programId: 'kettlebell' }, { programId: 7 }, { programId: '../../admin' }].forEach((o) => {
        const r = open({ screen, ...o });
        expect(r.opens).toEqual([]);
        expect(r.noteCodes).toEqual(['open_program']);
      });
    });
    expect(open({ screen: 'program' }).notes[0]).toBe("I couldn't tell which of your training programs you meant, so I haven't opened anything. Tell me which one and I'll try again.");
  });
});

describe('opening one day of a program', () => {
  const open = (o, context = {}) => run({ type: 'open_screen', screen: 'program_session', programId: 'push-pull-legs', ...o }, context);
  const route = (week, day) => `/workout/program/session/push-pull-legs-w${week}-d${day}`;

  it('is the next day not done, when week and day are left out, and week 1 day 1 before anything is done', () => {
    expect(open({}).opens).toEqual([{ label: 'Open Push Pull Powerhouse: Push, Week 1', route: route(1, 0) }]);
    expect(open({}, { completedWorkouts: finished('push-pull-legs', [1]) }).opens).toEqual([{ label: 'Open Push Pull Powerhouse: Push, Week 2', route: route(2, 0) }]);
    expect(open({}, { completedWorkouts: finished('push-pull-legs', [1, 2], [0]) }).opens[0].route).toBe(route(2, 1));
    expect(programSessionRoute('p', 3, 1)).toBe('/workout/program/session/p-w3-d1');
  });

  it('is the program itself when every day is done', () => {
    const all = finished('push-pull-legs', Array.from({ length: 9 }, (_, i) => i + 1));
    expect(open({}, { completedWorkouts: all }).opens).toEqual([{ label: 'Open Push Pull Powerhouse', route: '/workout/program/push-pull-legs' }]);
  });

  it('is the day and week asked for', () => {
    expect(open({ week: 3, day: 'Pull' }).opens).toEqual([{ label: 'Open Push Pull Powerhouse: Pull, Week 3', route: route(3, 1) }]);
    expect(open({ week: '9', day: 'legs day' }).opens[0].route).toBe(route(9, 2));
    expect(open({ week: 2, day: 1 }).opens[0].route).toBe(route(2, 0));
  });

  it('is the day asked for in the week the person is in, when only the day is said', () => {
    expect(open({ day: 'Pull' }).opens[0].route).toBe(route(1, 1));
    expect(open({ day: 'Pull' }, { completedWorkouts: finished('push-pull-legs', [1, 2]) }).opens[0].route).toBe(route(3, 1));
    expect(open({ day: 'Pull' }, { completedWorkouts: finished('push-pull-legs', [1, 2], [0]) }).opens[0].route).toBe(route(2, 1));
  });

  it('takes an empty week or day as not said', () => {
    expect(open({ week: '', day: 'Pull' }).opens[0].route).toBe(route(1, 1));
    expect(open({ week: null, day: 'Pull' }).opens[0].route).toBe(route(1, 1));
    expect(open({ week: '', day: '' }).opens[0].route).toBe(route(1, 0));
    expect(open({ week: '', day: '' }, { completedWorkouts: finished('push-pull-legs', [1]) }).opens[0].route).toBe(route(2, 0));
    expect(open({ week: 3, day: '' }).noteCodes).toEqual(['open_day']);
  });

  it('asks which day when only the week is said, and turns down a day or a week the program does not have', () => {
    const noDay = open({ week: 3 });
    expect(noDay.opens).toEqual([]);
    expect(noDay.noteCodes).toEqual(['open_day']);
    expect(noDay.notes[0]).toBe("I couldn't tell which day of Push Pull Powerhouse you meant. Its days are Push, Pull and Legs. Which one do you want to open?");
    expect(open({ week: 3, day: 'Chest' }).noteCodes).toEqual(['open_day']);
    expect(open({ week: 3, day: 4 }).noteCodes).toEqual(['open_day']);
    [0, 10, -1, 2.5, 'later', {}].forEach((week) => {
      const r = open({ week, day: 'Pull' });
      expect(r.opens).toEqual([]);
      expect(r.noteCodes).toEqual(['open_week']);
    });
    expect(open({ week: 12, day: 'Pull' }).notes[0]).toBe('Push Pull Powerhouse runs 9 weeks, so there is no week 12 to open. Which week do you want?');
    expect(open({ week: 'x'.repeat(40), day: 'Pull' }).notes[0]).toContain(`no week ${'x'.repeat(12)} to`);
  });

  it('never builds a route from what the model wrote', () => {
    ['../../x', 'Pull/../../x', 'Pull?x=1'].forEach((day) => expect(open({ week: 1, day }).opens).toEqual([]));
    WORKOUT_PROGRAMS.forEach((p) => {
      const r = resolveOpenScreen({ screen: 'program_session', programId: p.id, week: 1, day: 1 });
      expect(r.link.route).toMatch(/^\/workout\/program\/session\/[a-z-]+-w\d+-d\d+$/);
    });
  });

  it('works when called without anything to read', () => {
    expect(resolveOpenScreen(null)).toEqual({ dropped: 1 });
    expect(resolveOpenScreen({ screen: 'program_session', programId: 'push-pull-legs' }).link.route).toBe(route(1, 0));
  });
});

describe('the next session to do in a program', () => {
  const program = getProgram('push-pull-legs');

  it('is the first day of the first week before anything is finished', () => {
    expect(nextProgramSession(program, [])).toEqual({ week: 1, dayIndex: 0 });
    expect(nextProgramSession(program, undefined)).toEqual({ week: 1, dayIndex: 0 });
  });

  it('is the next day not done in the week the person is in', () => {
    expect(nextProgramSession(program, finished('push-pull-legs', [1], [0]))).toEqual({ week: 1, dayIndex: 1 });
    expect(nextProgramSession(program, finished('push-pull-legs', [1]))).toEqual({ week: 2, dayIndex: 0 });
    // Pull skipped in week 1, then week 2 begun: week 2 is where they are
    expect(nextProgramSession(program, [...finished('push-pull-legs', [1], [0, 2]), ...finished('push-pull-legs', [2], [0])])).toEqual({ week: 2, dayIndex: 1 });
  });

  it('goes back to a day skipped earlier only when everything from here on is done', () => {
    const skippedFirstPull = [...finished('push-pull-legs', [1], [0, 2]), ...finished('push-pull-legs', [2, 3, 4, 5, 6, 7, 8, 9])];
    expect(nextProgramSession(program, skippedFirstPull)).toEqual({ week: 1, dayIndex: 1 });
  });

  it('is nothing when every day is finished, or when there is no program', () => {
    expect(nextProgramSession(program, finished('push-pull-legs', Array.from({ length: 9 }, (_, i) => i + 1)))).toBeNull();
    expect(nextProgramSession(null, [])).toBeNull();
    expect(nextProgramSession({ weeks: [] }, [])).toBeNull();
  });

  it('does not count another program\'s days, or a day finished only in part', () => {
    expect(nextProgramSession(program, finished('upper-lower-strength', [1]))).toEqual({ week: 1, dayIndex: 0 });
    expect(nextProgramSession(program, [{ programId: 'push-pull-legs', programWeek: 1, programDay: 0, partial: true }])).toEqual({ week: 1, dayIndex: 0 });
  });
});

describe('what the coach is told about the programs', () => {
  const text = (o) => buildCatalogMessage(o).content;

  it('lists the exercises a swap can bring in, by muscle, and how to ask for one', () => {
    const t = text({});
    expect(t).toContain('To change an exercise on a day of a program use a swap_exercise action.');
    expect(t).toContain('chest: ');
    expect(t).toMatch(/lats: [^;]*Pull-Up[^;]*Lat Pulldown/);
    expect(t).not.toContain('Burpee');
    expect(t).not.toContain('Farmer');
  });

  it('names each muscle in words, not as the app keeps it', () => {
    const t = text({});
    expect(t).toMatch(/upper back: [A-Z]/);
    expect(t).not.toMatch(/upper_back: /);
    expect(t).not.toMatch(/lower_back: /);
  });

  it('is told the program as the person has it, and what each swapped exercise was', () => {
    const t = text({ changes: setSwap(setSwap(emptyChanges(), 'push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown'), 'upper-lower-strength', 0, 'Lat Pulldown', 'Pull-Up') });
    expect(t).toContain('Pull (Deadlift, Lat Pulldown (swapped from Pull-Up), Bent-Over Row');
    expect(t).toContain('Upper A (Bench Press, Bent-Over Row, Overhead Press, Pull-Up (swapped from Lat Pulldown), Bicep Curl');
    expect(text({}).split('swapped from').length).toBe(1);
  });

  it('does not offer a swap when there are no programs, and takes the exercises from the library it is given', () => {
    expect(buildCatalogMessage({ programs: [] })).toBeNull();
    const one = [{ name: 'Only Lift', pattern: 'isolation', primary: ['chest'] }, { name: 'A Carry', pattern: 'carry', primary: ['chest'] }, { name: 'Wrong', primary: 'chest' }];
    const t = text({ library: one });
    expect(t).toContain('chest: Only Lift.');
  });

  it('has no swap sentence when the library has nothing to offer', () => {
    expect(text({ library: [] })).not.toContain('swap_exercise');
  });

  it('is every library lift once under each of its muscles, in the order of the library', () => {
    const t = text({});
    const chest = LIBRARY.filter((e) => e.primary.includes('chest') && !['conditioning', 'carry'].includes(e.pattern)).map((e) => e.name);
    expect(t).toContain(`chest: ${chest.join(', ')}`);
  });
});

describe('what is counted about it, without any of what was said', () => {
  it('names the two new kinds of action, in the order the others are in', () => {
    expect(actionTypesOf([{ type: 'open_screen' }, { type: 'swap_exercise' }, { type: 'log_water' }, { type: 'goal' }])).toBe('goal,swap_exercise,open_screen,log_water');
  });

  it('counts the codes of what had to be turned down, and a screen to open as something usable', () => {
    const bad = run(swapAction(swap({ with: 'Zottman' })));
    expect(replyProblems({ hadBlock: true, rawActions: [swapAction(swap({ with: 'Zottman' }))], normalized: bad })).toEqual(['swap_to']);
    const good = run({ type: 'open_screen', screen: 'calendar' });
    expect(replyProblems({ hadBlock: true, rawActions: [{ type: 'open_screen', screen: 'calendar' }], normalized: good })).toEqual([]);
    const none = run({ type: 'open_screen', screen: '' });
    expect(replyProblems({ hadBlock: true, rawActions: [{ type: 'open_screen', screen: '' }], normalized: none })).toEqual(['items_dropped']);
    const empty = run({ type: 'something_else' });
    expect(replyProblems({ hadBlock: true, rawActions: [{ type: 'something_else' }], normalized: empty })).toEqual(['nothing_valid']);
  });

  it('has nothing in a code that came from what the person or the model wrote', () => {
    const r = run(swapAction(swap({ with: 'PRIVATE-91c2' })));
    r.noteCodes.forEach((code) => expect(code).toMatch(/^swap_[a-z]+$/));
    const o = run({ type: 'open_screen', screen: 'PRIVATE-91c2' });
    expect(o.noteCodes).toEqual(['open_unknown']);
  });
});
