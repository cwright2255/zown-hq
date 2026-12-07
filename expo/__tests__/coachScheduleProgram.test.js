// The coach putting a Training Program on the calendar: what it is told, how its schedule_program action is checked, and what the
// Yes / No card says (lib/coachActions.js). jest.global-setup.js pins the time zone to America/New_York.
import {
  buildActionInstructions, buildQuestion, describeActions, extractCoachAction, normalizeActions, CALENDAR_OFF_NOTE,
} from '../lib/coachActions';

// Monday 7 December 2026, 12:39 pm.
const NOW = new Date(2026, 11, 7, 12, 39);
const user = { uid: 'u1', name: 'Cj' };
const program = (o = {}) => ({ type: 'schedule_program', programId: 'push-pull-legs', weekdays: ['Mon', 'Wed', 'Fri'], ...o });
const run = (raw, o = {}) => normalizeActions(Array.isArray(raw) ? raw : [raw], { now: NOW, user, ...o });
const only = (result) => result.actions[0];

describe('what the coach is told', () => {
  it('has the schedule_program shape, and to ask which days when it does not know', () => {
    const text = buildActionInstructions(NOW);
    expect(text).toContain('"type":"schedule_program"');
    expect(text).toContain('"programId"');
    expect(text).toContain('"weekdays":["Mon","Wed","Fri"]');
    expect(text).toMatch(/exactly as many days as the program trains in a week/);
    expect(text).toMatch(/ask first/);
    expect(text).toMatch(/Never write a program's sessions out yourself/);
  });

  it('does not have it when the calendar switch is off', () => {
    const text = buildActionInstructions(NOW, { calendar: false });
    expect(text).not.toContain('schedule_program');
    expect(text).not.toContain('"type":"schedule"');
  });
});

describe('a program on Monday, Wednesday and Friday', () => {
  const result = run(program());
  const a = only(result);

  it('becomes one action with every session of the program', () => {
    expect(result.actions).toHaveLength(1);
    expect(result.notes).toEqual([]);
    expect(result.dropped).toBe(0);
    expect(a).toMatchObject({
      type: 'schedule_program', programId: 'push-pull-legs', programTitle: 'Push Pull Powerhouse', weekdays: [1, 3, 5], time: '07:00',
      fromWeek: 1, sessions: 27, replaces: 0,
    });
    expect(a.events).toHaveLength(27);
  });

  it('starts on Wednesday, because 7:00 AM on Monday has gone by', () => {
    expect(new Date(a.firstStart).getDate()).toBe(9);
    expect(a.events[0].title).toBe('Push Pull Powerhouse: Push, Week 1');
  });

  it('is not held to the 30 events a plain schedule is', () => {
    expect(a.events.length).toBeLessThanOrEqual(36);
    expect(a.events.length).toBeGreaterThan(0);
  });

  it('says what it will do on the card', () => {
    expect(describeActions(result.actions)).toEqual(['Put Push Pull Powerhouse on your calendar: 27 sessions, Mon/Wed/Fri at 7:00 AM, Dec 9 to Feb 8']);
  });

  it('asks to put the program on the calendar', () => {
    expect(buildQuestion(result.actions)).toBe('Want me to put this program on your calendar?');
  });
});

describe('what the person can choose', () => {
  it('takes the day names however they are written', () => {
    expect(only(run(program({ weekdays: ['monday', 'WEDNESDAY', 'fri'] }))).weekdays).toEqual([1, 3, 5]);
    expect(only(run(program({ weekdays: 'Tue, Thu and Sat' }))).weekdays).toEqual([2, 4, 6]);
  });

  it('takes a time and a start date', () => {
    const a = only(run(program({ time: '6:30 pm', startDate: '2026-12-14' })));
    expect(a.time).toBe('18:30');
    expect(new Date(a.firstStart).getDate()).toBe(14);
    expect(describeActions([a])[0]).toBe('Put Push Pull Powerhouse on your calendar: 27 sessions, Mon/Wed/Fri at 6:30 PM, Dec 14 to Feb 12');
  });

  it('starts it over from week 1 when asked, and from a later week when asked', () => {
    const done = [{ programId: 'push-pull-legs', programWeek: 1, programDay: 0 }, { programId: 'push-pull-legs', programWeek: 1, programDay: 1 }];
    expect(only(run(program(), { completedWorkouts: done })).sessions).toBe(25);
    expect(only(run(program({ startWeek: 1 }), { completedWorkouts: done })).sessions).toBe(27);
    const later = only(run(program({ startWeek: '4' })));
    expect(later.fromWeek).toBe(4);
    expect(later.sessions).toBe(18);
    expect(describeActions([later])[0]).toMatch(/from week 4$/);
  });

  it('carries on from where the person is, and says which week on the card', () => {
    const done = ['0', '1', '2'].map((d) => ({ programId: 'push-pull-legs', programWeek: 1, programDay: Number(d) }));
    const a = only(run(program(), { completedWorkouts: done }));
    expect(a.fromWeek).toBe(2);
    expect(a.sessions).toBe(24);
    expect(describeActions([a])[0]).toMatch(/24 sessions.*from week 2$/);
  });

  it('finds the program by its name, in any case, when that is what the coach wrote for the id', () => {
    ['Push Pull Powerhouse', 'PUSH-PULL-LEGS', ' push pull powerhouse '].forEach((programId) => {
      expect(only(run(program({ programId }))).programId).toBe('push-pull-legs');
    });
  });

  it('works for the other programs too', () => {
    const four = only(run({ type: 'schedule_program', programId: 'upper-lower-strength', weekdays: ['Mon', 'Tue', 'Thu', 'Fri'] }));
    expect(four.sessions).toBe(36);
    expect(four.programTitle).toBe('Split Decision');
    const three = only(run({ type: 'schedule_program', programId: 'full-body-foundations', weekdays: ['Tue', 'Thu', 'Sat'] }));
    expect(three.sessions).toBe(27);
  });
});

describe('a program that cannot be put on the calendar', () => {
  it('needs exactly as many days as it trains, and says how many', () => {
    const tooFew = run(program({ weekdays: ['Mon', 'Fri'] }));
    expect(tooFew.actions).toEqual([]);
    expect(tooFew.notes).toEqual(['Push Pull Powerhouse trains 3 days a week, so I need exactly 3 days to put it on your calendar (you picked 2). Which 3 days do you want?']);
    const tooMany = run(program({ weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] }));
    expect(tooMany.actions).toEqual([]);
    expect(tooMany.notes[0]).toMatch(/exactly 3 days.*you picked 5/);
  });

  it('counts a day named twice once', () => {
    expect(run(program({ weekdays: ['Mon', 'monday', 'Wed', 'Fri'] })).actions).toHaveLength(1);
    expect(run(program({ weekdays: ['Mon', 'monday', 'Wed'] })).notes[0]).toMatch(/you picked 2/);
  });

  it('asks which days when there are none, or one is not a day', () => {
    [undefined, [], 'whenever', ['Mon', 'Wed', 'Someday'], [1, 3, 5]].forEach((weekdays) => {
      const r = run(program({ weekdays }));
      expect(r.actions).toEqual([]);
      expect(r.notes).toEqual(['Which days of the week do you want Push Pull Powerhouse on? It trains 3 days a week.']);
    });
  });

  it('does not guess a program', () => {
    ['', undefined, 'bench-bro', 42, 'constructor', 'push pull'].forEach((programId) => {
      const r = run(program({ programId }));
      expect(r.actions).toEqual([]);
      expect(r.notes).toHaveLength(1);
      expect(r.notes[0]).toMatch(/couldn't tell which of your training programs/);
    });
  });

  it('does not use a start date that is not a date', () => {
    const r = run(program({ startDate: 'next Monday' }));
    expect(r.actions).toEqual([]);
    expect(r.notes).toEqual(["I couldn't use that start date, so I haven't added Push Pull Powerhouse to your calendar. Tell me the day you want it to start."]);
    expect(run(program({ startDate: '2028-01-03' })).actions).toEqual([]);
  });

  it('has nothing to add once the program is finished, and says how to start it over', () => {
    const all = [];
    for (let w = 1; w <= 9; w += 1) for (let d = 0; d < 3; d += 1) all.push({ programId: 'push-pull-legs', programWeek: w, programDay: d });
    const r = run(program(), { completedWorkouts: all });
    expect(r.actions).toEqual([]);
    expect(r.notes[0]).toMatch(/finished every session of Push Pull Powerhouse.*start it over/);
  });

  it('is put on the calendar once, however many times it is asked for, and each is checked on its own', () => {
    const r = run([program(), program({ time: '18:00' }), program({ weekdays: ['Mon'] })]);
    expect(r.actions).toHaveLength(1);
    expect(r.actions[0].time).toBe('07:00');
    expect(r.notes).toHaveLength(1);
  });
});

describe('with the calendar switch off', () => {
  it('leaves a program off the card, and counts it so the chat can say why', () => {
    const r = run([program(), { type: 'goal', goals: [{ title: 'Bench 225', target: 225, unit: 'lb' }] }], { calendar: false });
    expect(r.actions.map((a) => a.type)).toEqual(['goal']);
    expect(r.calendarBlocked).toBe(1);
    expect(r.notes).toEqual([]);
    expect(CALENDAR_OFF_NOTE).toMatch(/Let the coach add to my calendar/);
  });
});

describe('a program already on the calendar', () => {
  const on = (a, o = {}) => a.events.map((e) => ({ ...e, doneDates: [], ...o }));

  it('says how many of its sessions this replaces', () => {
    const before = only(run(program({ startDate: '2026-12-15' })));
    const again = run(program({ weekdays: ['Tue', 'Thu', 'Sat'], startDate: '2026-12-15' }), { calendarEvents: on(before) });
    expect(only(again).replaces).toBe(27);
    expect(describeActions(again.actions)).toEqual([
      'Put Push Pull Powerhouse on your calendar: 27 sessions, Tue/Thu/Sat at 7:00 AM, Dec 15 to Feb 13',
      'Replaces the 27 sessions of it already on your calendar',
    ]);
  });

  it('does not say it replaces what is already just as it should be, or what is ticked off', () => {
    const before = only(run(program()));
    expect(only(run(program(), { calendarEvents: on(before) })).replaces).toBe(0);
    const moved = run(program({ weekdays: ['Tue', 'Thu', 'Sat'] }), { calendarEvents: on(before, { doneDates: ['2026-12-09'] }) });
    expect(only(moved).replaces).toBe(0);
  });

  it('counts the later sessions it takes off when it starts further into the program, as well as the ones it moves', () => {
    const before = only(run(program()));
    const later = run(program({ startWeek: 5 }), { calendarEvents: on(before) });
    expect(only(later).sessions).toBe(15);
    expect(only(later).replaces).toBe(15 + 12); // the 15 that are moved, and the 12 of weeks 1-4 that are taken off
    expect(describeActions(later.actions)[1]).toBe('Replaces the 27 sessions of it already on your calendar');
  });

  it('says it for one session', () => {
    const a = only(run(program()));
    const one = [{ ...a.events[0], start: new Date(2026, 11, 20, 7, 0).toISOString(), doneDates: [] }];
    expect(describeActions(run(program(), { calendarEvents: one }).actions)[1]).toBe('Replaces the 1 session of it already on your calendar');
  });
});

describe('along with the other things the coach does', () => {
  it('goes with a workout plan and the rest in one card', () => {
    const workout = { type: 'workout_plan', workouts: [{ name: 'Arms', exercises: [{ name: 'Curl', sets: 3, reps: 10 }] }] };
    const r = run([workout, program()]);
    expect(r.actions.map((a) => a.type)).toEqual(['workout_plan', 'schedule_program']);
    expect(buildQuestion(r.actions)).toBe('Want me to go ahead and create this?');
    expect(describeActions(r.actions)).toHaveLength(2);
  });

  it('is read from the coach\'s reply like any other action, and the block is hidden', () => {
    const reply = `Here is Push Pull Powerhouse on Monday, Wednesday and Friday. Want me to add it?\n<zown_action>${JSON.stringify([program()])}</zown_action>`;
    const { text, actions } = extractCoachAction(reply);
    expect(text).toBe('Here is Push Pull Powerhouse on Monday, Wednesday and Friday. Want me to add it?');
    expect(run(actions).actions).toHaveLength(1);
  });

  it('cannot carry an id of its own: a plain schedule event never has one', () => {
    const r = run({ type: 'schedule', events: [{ title: 'Run', kind: 'run', date: '2026-12-10', time: '07:00', id: 'prog-push-pull-legs-w1-d0' }] });
    expect(r.actions[0].events[0].id).toBeUndefined();
  });
});
