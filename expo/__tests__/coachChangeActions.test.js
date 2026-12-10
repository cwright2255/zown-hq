// What the coach may ask for beyond creating things (lib/coachActions.js): move or delete something on the calendar, and log water, weight and
// food. Everything the model writes is checked again here, against the person's own calendar and weight, before a Yes / No card exists.
// jest.global-setup.js pins America/New_York. "Now" is Monday 7 December 2026, 6:00 AM.
import {
  buildActionInstructions, normalizeActions, describeActions, buildQuestion, CALENDAR_OFF_NOTE, LIMITS,
} from '../lib/coachActions';
import { actionTypesOf, replyProblems } from '../lib/coachFeedback';

const NOW = new Date(2026, 11, 7, 6, 0);
const at = (day, hour = 7, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
const ev = (o) => ({
  id: 'e', title: 'Event', kind: 'workout', start: at(9), notes: '', workoutId: null, repeat: null, remindMinutes: 0,
  doneDates: [], skipDates: [], source: 'coach', inviteId: null, host: null, updatedAt: at(1), ...o,
});
const EVENTS = [
  ev({ id: 'pull', title: 'Push Pull Powerhouse: Pull, Week 1', start: at(9) }),
  ev({ id: 'dentist', title: 'Dentist', kind: 'other', start: at(10, 14, 30), source: 'user' }),
  ev({ id: 'run', title: 'Morning run', kind: 'run', start: at(7), repeat: { every: 'week', days: [1, 3], until: null } }),
  ev({ id: 'invite', title: 'Group ride', kind: 'other', start: at(12), source: 'invite', host: { uid: 'h', name: 'Sam' } }),
  ev({ id: 'ticked', title: 'Ticked off', start: at(8), doneDates: ['2026-12-08'] }),
];

const run = (actions, o = {}) => normalizeActions(actions, { now: NOW, calendarEvents: EVENTS, ...o });
const change = (c) => ({ type: 'calendar_change', changes: [c] });
const only = (result) => result.actions[0].changes;

describe('what the coach is told', () => {
  const on = buildActionInstructions(NOW, { calendar: true });
  const off = buildActionInstructions(NOW, { calendar: false });

  it('has the shape of a calendar change, and of each log, when the calendar switch is on', () => {
    expect(on).toContain('"type":"calendar_change"');
    expect(on).toContain('"type":"log_water"');
    expect(on).toContain('"type":"log_weight"');
    expect(on).toContain('"type":"log_food"');
  });

  it('tells it to use only ids from the list, and never to guess one', () => {
    expect(on).toContain('Copy ids exactly from that list and never guess one');
  });

  it('tells it to ask which unit when none was given, and to say the food numbers are estimates', () => {
    expect(on).toContain('If they gave no unit, ask which one first.');
    expect(on).toContain('say in your reply that they are estimates');
  });

  it('tells it to log only what the person did, and never food they only plan to eat', () => {
    expect(on).toContain('Log only what they tell you they did');
    expect(on).toContain('Never log food they only plan to eat.');
  });

  it('has no calendar change with the switch off, and tells it not to send one; logging is still there', () => {
    expect(off).not.toContain('"type":"calendar_change"');
    expect(off).toContain('never send a "calendar_change" action');
    expect(off).toContain('"type":"log_water"');
    expect(off).toContain('"type":"log_weight"');
    expect(off).toContain('"type":"log_food"');
  });
});

describe('moving something on the calendar', () => {
  it('moves a single event to a new day, keeping its time when none is given', () => {
    const result = run([change({ eventId: 'pull', do: 'move', date: '2026-12-10' })]);
    expect(result.actions).toHaveLength(1);
    const [c] = only(result);
    expect(c).toMatchObject({ eventId: 'pull', title: 'Push Pull Powerhouse: Pull, Week 1', kind: 'workout', op: 'move', scope: 'one', repeat: false, on: '2026-12-09' });
    expect(c.fromStart).toBe(at(9));
    expect(c.toStart).toBe(at(10));
  });

  it('keeps the day when only a time is given', () => {
    const [c] = only(run([change({ eventId: 'pull', do: 'move', time: '18:30' })]));
    expect(c.toStart).toBe(at(9, 18, 30));
  });

  it('takes a day and a time together', () => {
    const [c] = only(run([change({ eventId: 'dentist', do: 'move', date: '2026-12-14', time: '9:15' })]));
    expect(c.toStart).toBe(at(14, 9, 15));
    expect(c.fromStart).toBe(at(10, 14, 30));
  });

  it('is the event as the calendar has it, whatever the model wrote about it', () => {
    const [c] = only(run([change({ eventId: 'pull', do: 'move', date: '2026-12-10', title: 'HACKED', kind: 'run', start: 'x', op: 'delete' })]));
    expect(c.title).toBe('Push Pull Powerhouse: Pull, Week 1');
    expect(c.kind).toBe('workout');
    expect(c.op).toBe('move');
  });

  it('understands "reschedule" as a move', () => {
    expect(only(run([change({ eventId: 'pull', do: 'reschedule', date: '2026-12-10' })]))[0].op).toBe('move');
  });

  it('is the day of a repeat it is asked about, not the whole repeat', () => {
    const [c] = only(run([change({ eventId: 'run', on: '2026-12-09', do: 'move', date: '2026-12-10', time: '06:30' })]));
    expect(c).toMatchObject({ eventId: 'run', op: 'move', scope: 'one', repeat: true, on: '2026-12-09' });
    expect(c.fromStart).toBe(at(9, 7, 0));
    expect(c.toStart).toBe(at(10, 6, 30));
  });

  it('turns it down, and says why, for each way a move can be wrong', () => {
    const cases = [
      [change({ eventId: 'run', do: 'move', date: '2026-12-10' }), 'change_day_missing', /repeats, so which day of it do you mean\?/],
      [change({ eventId: 'run', on: '2026-12-08', do: 'move', date: '2026-12-10' }), 'change_day_unknown', /is not on your calendar that day/],
      [change({ eventId: 'run', on: 'tomorrow', do: 'move', date: '2026-12-10' }), 'change_day_unknown', /Which day of it/],
      [change({ eventId: 'run', all: true, do: 'move', date: '2026-12-10' }), 'change_series_move', /only move one day of it at a time/],
      [change({ eventId: 'pull', do: 'move', date: '2026-12-01' }), 'change_past', /already passed/],
      [change({ eventId: 'pull', do: 'move', date: '2026-12-09', time: '07:00' }), 'change_same', /is already then/],
      [change({ eventId: 'ticked', do: 'move', date: '2026-12-10', on: '2026-12-08' }), 'change_done', /already ticked off/],
      [change({ eventId: 'nope', do: 'move', date: '2026-12-10' }), 'change_event_unknown', /couldn't find that on your calendar/],
    ];
    cases.forEach(([raw, code, note]) => {
      const result = run([raw]);
      expect(result.actions).toEqual([]);
      expect(result.noteCodes).toEqual([code]);
      expect(result.notes[0]).toMatch(note);
      expect(result.dropped).toBe(0);
    });
  });

  it('drops (without a note) a move to a day that is not a real day, or more than a year and a bit away', () => {
    ['2026-02-31', 'next week', '12/10', 7, null].forEach((date) => {
      const result = run([change({ eventId: 'pull', do: 'move', date })]);
      if (date === null) {
        // no date at all keeps the day, so with the time left out it is the same time
        expect(result.noteCodes).toEqual(['change_same']);
        return;
      }
      expect(result.actions).toEqual([]);
      expect(result.dropped).toBe(1);
      expect(result.notes).toEqual([]);
    });
    const far = run([change({ eventId: 'pull', do: 'move', date: '2028-12-10' })]);
    expect(far.actions).toEqual([]);
    expect(far.dropped).toBe(1);
  });

  it('allows a move to a time that is up to an hour ago, as every event the coach adds does', () => {
    expect(only(run([change({ eventId: 'pull', do: 'move', date: '2026-12-07', time: '05:30' })]))).toHaveLength(1);
    expect(run([change({ eventId: 'pull', do: 'move', date: '2026-12-07', time: '04:30' })]).noteCodes).toEqual(['change_past']);
  });

  it('can move a session that was missed to a day ahead', () => {
    const missed = ev({ id: 'missed', title: 'Pull', start: at(3) });
    const [c] = only(run([change({ eventId: 'missed', do: 'move', date: '2026-12-08', time: '07:00' })], { calendarEvents: [missed] }));
    expect(c.fromStart).toBe(at(3));
    expect(c.toStart).toBe(at(8));
  });
});

describe('deleting something from the calendar', () => {
  it('deletes a single event', () => {
    const [c] = only(run([change({ eventId: 'dentist', do: 'delete' })]));
    expect(c).toMatchObject({ eventId: 'dentist', title: 'Dentist', op: 'delete', scope: 'one', repeat: false, toStart: null });
    expect(c.fromStart).toBe(at(10, 14, 30));
  });

  it('takes one day off a repeat', () => {
    const [c] = only(run([change({ eventId: 'run', on: '2026-12-09', do: 'delete' })]));
    expect(c).toMatchObject({ op: 'delete', scope: 'one', repeat: true, on: '2026-12-09' });
  });

  it('deletes all of a repeat only when it says all', () => {
    const [c] = only(run([change({ eventId: 'run', all: true, do: 'delete' })]));
    expect(c).toMatchObject({ op: 'delete', scope: 'all', repeat: true });
    expect(run([change({ eventId: 'run', do: 'delete' })]).noteCodes).toEqual(['change_day_missing']);
    // "all" on a single event changes nothing about it
    expect(only(run([change({ eventId: 'dentist', all: true, do: 'delete' })]))[0].scope).toBe('one');
  });

  it('understands "remove" and "cancel" as a delete, and nothing else as one', () => {
    expect(only(run([change({ eventId: 'dentist', do: 'remove' })]))[0].op).toBe('delete');
    expect(only(run([change({ eventId: 'dentist', do: 'cancel' })]))[0].op).toBe('delete');
    ['wipe', 'clear', '', undefined, 3].forEach((op) => {
      const result = run([change({ eventId: 'dentist', do: op })]);
      expect(result.actions).toEqual([]);
      expect(result.dropped).toBe(1);
    });
  });

  it('may delete one that is already past or ticked off', () => {
    expect(only(run([change({ eventId: 'ticked', do: 'delete' })]))).toHaveLength(1);
    expect(only(run([change({ eventId: 'old', do: 'delete' })], { calendarEvents: [ev({ id: 'old', start: at(1) })] }))).toHaveLength(1);
  });
});

describe('which events may be changed', () => {
  it('only the ones that are on the calendar: an id the model made up is turned down', () => {
    ['PULL', 'evt-1', '', null, 7, undefined].forEach((id) => {
      const result = run([change({ eventId: id, do: 'delete' })]);
      expect(result.actions).toEqual([]);
      expect(result.noteCodes).toEqual(['change_event_unknown']);
    });
  });

  it('with spaces around a real id, it is that event', () => {
    expect(only(run([change({ eventId: '  dentist ', do: 'delete' })]))[0].eventId).toBe('dentist');
  });

  it('the calendar it is given may hold things that are not events: they are not events, and nothing breaks', () => {
    const result = run([change({ eventId: 'ghost', do: 'delete' })], { calendarEvents: [null, 'x', 7, { id: 'ghost', title: 'Ghost', start: 'not a date' }] });
    expect(result.actions).toEqual([]);
    expect(result.noteCodes).toEqual(['change_event_unknown']);
  });

  it('never an event a friend invited the person to', () => {
    const result = run([change({ eventId: 'invite', do: 'delete' })]);
    expect(result.actions).toEqual([]);
    expect(result.noteCodes).toEqual(['change_event_unknown']);
  });

  it('with nothing on the calendar, nothing can be changed', () => {
    const result = run([change({ eventId: 'pull', do: 'delete' })], { calendarEvents: [] });
    expect(result.actions).toEqual([]);
    expect(result.noteCodes).toEqual(['change_event_unknown']);
  });

  it('is told once, however many of the changes it applies to', () => {
    const result = run([{ type: 'calendar_change', changes: [{ eventId: 'a', do: 'delete' }, { eventId: 'b', do: 'delete' }, { eventId: 'c', do: 'move', date: '2026-12-10' }] }]);
    expect(result.notes).toHaveLength(1);
    expect(result.noteCodes).toEqual(['change_event_unknown']);
  });
});

describe('several changes at once', () => {
  it('keeps the good ones and tells the person about the one it could not do', () => {
    const result = run([{ type: 'calendar_change', changes: [
      { eventId: 'dentist', do: 'delete' },
      { eventId: 'nope', do: 'delete' },
      { eventId: 'pull', do: 'move', date: '2026-12-10' },
    ] }]);
    expect(only(result).map((c) => c.eventId)).toEqual(['dentist', 'pull']);
    expect(result.noteCodes).toEqual(['change_event_unknown']);
  });

  it('puts the changes of several blocks into one action', () => {
    const result = run([change({ eventId: 'dentist', do: 'delete' }), change({ eventId: 'pull', do: 'move', date: '2026-12-10' })]);
    expect(result.actions).toHaveLength(1);
    expect(only(result)).toHaveLength(2);
  });

  it('does the same change to the same day only once', () => {
    const result = run([{ type: 'calendar_change', changes: [{ eventId: 'dentist', do: 'delete' }, { eventId: 'dentist', do: 'delete' }, { eventId: 'run', on: '2026-12-07', do: 'delete' }, { eventId: 'run', on: '2026-12-09', do: 'delete' }, { eventId: 'run', on: '2026-12-09', do: 'delete' }] }]);
    expect(only(result).map((c) => `${c.eventId}@${c.on}`)).toEqual(['dentist@2026-12-10', 'run@2026-12-07', 'run@2026-12-09']);
  });

  it('reads the action the model writes as "op" as well as "do"', () => {
    expect(only(run([change({ eventId: 'dentist', op: 'delete' })]))[0].op).toBe('delete');
    expect(only(run([change({ eventId: 'pull', op: 'reschedule', date: '2026-12-10' })]))[0].op).toBe('move');
  });

  it('keeps at most ten in all, however many blocks they come in, and says nothing about the ones past ten', () => {
    const events = Array.from({ length: 14 }, (_, i) => ev({ id: `x${i}`, start: at(9, 8, i) }));
    const blocks = [0, 6].map((from) => ({ type: 'calendar_change', changes: events.slice(from, from + 6).map((e) => ({ eventId: e.id, do: 'delete' })) }));
    const result = run(blocks, { calendarEvents: events });
    expect(only(result)).toHaveLength(LIMITS.changes);
    const valid = events.slice(0, 10).map((e) => ({ eventId: e.id, do: 'delete' }));
    const past = run([{ type: 'calendar_change', changes: [...valid, { eventId: 'nope', do: 'delete' }, { eventId: 'nope2', do: 'delete' }] }], { calendarEvents: events });
    expect(only(past)).toHaveLength(10);
    expect(past.noteCodes).toEqual([]);
  });

  it('keeps at most ten', () => {
    const events = Array.from({ length: 14 }, (_, i) => ev({ id: `x${i}`, start: at(9, 8, i) }));
    const changes = events.map((e) => ({ eventId: e.id, do: 'delete' }));
    const result = run([{ type: 'calendar_change', changes }], { calendarEvents: events });
    expect(only(result)).toHaveLength(LIMITS.changes);
    expect(only(result)[9].eventId).toBe('x9');
  });

  it('reads one change written without the list around it', () => {
    const result = run([{ type: 'calendar_change', eventId: 'dentist', do: 'delete' }]);
    expect(only(result)).toHaveLength(1);
  });

  it('is nothing for a block with no changes in it', () => {
    expect(run([{ type: 'calendar_change', changes: [] }]).actions).toEqual([]);
    expect(run([{ type: 'calendar_change' }]).actions).toEqual([]);
    expect(run([{ type: 'calendar_change', changes: 'delete everything' }]).actions).toEqual([]);
    expect(run([{ type: 'calendar_change', changes: [null, 7, 'x'] }]).dropped).toBe(3);
  });

  it('does not change the calendar it is given', () => {
    const before = JSON.stringify(EVENTS);
    run([change({ eventId: 'pull', do: 'move', date: '2026-12-10' }), change({ eventId: 'run', on: '2026-12-09', do: 'delete' })]);
    expect(JSON.stringify(EVENTS)).toBe(before);
  });
});

describe('with "Let the coach add to my calendar" off', () => {
  it('leaves every change off the card, and counts them so the chat can say why', () => {
    const result = run([{ type: 'calendar_change', changes: [{ eventId: 'dentist', do: 'delete' }, { eventId: 'pull', do: 'move', date: '2026-12-10' }] }], { calendar: false });
    expect(result.actions).toEqual([]);
    expect(result.calendarBlocked).toBe(2);
    expect(replyProblems({ hadBlock: true, rawActions: [{}], normalized: result })).toEqual(['calendar_off']);
  });

  it('counts a change block even when it has no list in it, so the person is told', () => {
    expect(run([{ type: 'calendar_change' }], { calendar: false }).calendarBlocked).toBe(1);
  });

  it('says it cannot add to or change the calendar', () => {
    expect(CALENDAR_OFF_NOTE).toContain('add to or change your calendar');
  });

  it('does not stop logging', () => {
    const result = run([{ type: 'log_water', glasses: 2 }], { calendar: false });
    expect(result.actions).toEqual([{ type: 'log_water', glasses: 2 }]);
    expect(result.calendarBlocked).toBe(0);
  });
});

describe('logging water', () => {
  it('adds the glasses', () => {
    expect(run([{ type: 'log_water', glasses: 3 }]).actions).toEqual([{ type: 'log_water', glasses: 3 }]);
  });

  it('rounds to whole glasses, and keeps it between one and twelve', () => {
    expect(run([{ type: 'log_water', glasses: 2.6 }]).actions[0].glasses).toBe(3);
    expect(run([{ type: 'log_water', glasses: 40 }]).actions[0].glasses).toBe(LIMITS.glasses);
    expect(run([{ type: 'log_water', glasses: '4' }]).actions[0].glasses).toBe(4);
  });

  it('is turned down for no glasses, a negative number or something that is not a number', () => {
    [0, -2, 0.4, 'a few', null, undefined, NaN].forEach((glasses) => {
      const result = run([{ type: 'log_water', glasses }]);
      expect(result.actions).toEqual([]);
      expect(result.dropped).toBe(1);
    });
  });

  it('logs once, however many times the model sent it', () => {
    const result = run([{ type: 'log_water', glasses: 2 }, { type: 'log_water', glasses: 2 }]);
    expect(result.actions).toEqual([{ type: 'log_water', glasses: 2 }]);
    expect(result.dropped).toBe(0);
  });
});

describe('logging weight', () => {
  it('converts pounds to kilograms the way the Progress tab does, to a tenth', () => {
    const [a] = run([{ type: 'log_weight', weight: 180, unit: 'lb' }]).actions;
    expect(a).toMatchObject({ type: 'log_weight', value: 180, unit: 'lb', weightKg: Math.round((180 / 2.20462) * 10) / 10 });
    expect(a.weightKg).toBe(81.6);
  });

  it('keeps kilograms as they are, to a tenth', () => {
    expect(run([{ type: 'log_weight', weight: 82.34, unit: 'kg' }]).actions[0]).toMatchObject({ value: 82.3, unit: 'kg', weightKg: 82.3 });
  });

  it('understands the unit written in the usual ways, and a number written as text', () => {
    ['lbs', 'LB', 'Pounds', ' lb '].forEach((unit) => expect(run([{ type: 'log_weight', weight: '175.5', unit }]).actions[0]).toMatchObject({ unit: 'lb', value: 175.5 }));
    ['kgs', 'Kilograms', 'KG'].forEach((unit) => expect(run([{ type: 'log_weight', weight: 80, unit }]).actions[0].unit).toBe('kg'));
  });

  it('asks which unit when there is none, and logs nothing', () => {
    ['', undefined, null, 'stone', 'st'].forEach((unit) => {
      const result = run([{ type: 'log_weight', weight: 180, unit }]);
      expect(result.actions).toEqual([]);
      expect(result.noteCodes).toEqual(['weight_unit']);
      expect(result.notes).toEqual(['Is that weight in pounds or kilograms?']);
    });
  });

  it('is turned down when it is not a body weight, and says what it heard', () => {
    [[18, 'lb'], [900, 'lb'], [20, 'kg'], [400, 'kg']].forEach(([weight, unit]) => {
      const result = run([{ type: 'log_weight', weight, unit }]);
      expect(result.actions).toEqual([]);
      expect(result.noteCodes).toEqual(['weight_implausible']);
      expect(result.notes[0]).toBe(`${weight} ${unit} doesn't look right for a body weight, so I haven't logged it. What is your weight?`);
    });
    // The edges: 30 kg to 300 kg, which is 66.1 lb to 661.4 lb.
    expect(run([{ type: 'log_weight', weight: 66, unit: 'lb' }]).noteCodes).toEqual(['weight_implausible']);
    expect(run([{ type: 'log_weight', weight: 67, unit: 'lb' }]).actions).toHaveLength(1);
    expect(run([{ type: 'log_weight', weight: 30, unit: 'kg' }]).actions).toHaveLength(1);
    expect(run([{ type: 'log_weight', weight: 300, unit: 'kg' }]).actions).toHaveLength(1);
    expect(run([{ type: 'log_weight', weight: 300.1, unit: 'kg' }]).noteCodes).toEqual(['weight_implausible']);
  });

  it('is dropped for no number, zero or a negative one', () => {
    [undefined, null, '', 0, -150, 'heavy', NaN].forEach((weight) => {
      const result = run([{ type: 'log_weight', weight, unit: 'lb' }]);
      expect(result.actions).toEqual([]);
      expect(result.dropped).toBe(1);
      expect(result.notes).toEqual([]);
    });
  });

  it('says how far it is from the last weight, from the last log or else the profile', () => {
    expect(run([{ type: 'log_weight', weight: 180, unit: 'lb' }], { lastWeightKg: 83.9 }).actions[0].changeKg).toBe(-2.3);
    expect(run([{ type: 'log_weight', weight: 180, unit: 'lb' }], { user: { weightKg: 80 } }).actions[0].changeKg).toBe(1.6);
    expect(run([{ type: 'log_weight', weight: 180, unit: 'lb' }], { lastWeightKg: 83.9, user: { weightKg: 80 } }).actions[0].changeKg).toBe(-2.3);
    expect(run([{ type: 'log_weight', weight: 180, unit: 'lb' }]).actions[0].changeKg).toBeNull();
    expect(run([{ type: 'log_weight', weight: 180, unit: 'lb' }], { lastWeightKg: 0, user: { weightKg: 'x' } }).actions[0].changeKg).toBeNull();
  });

  it('logs one weight per reply, the first', () => {
    const result = run([{ type: 'log_weight', weight: 180, unit: 'lb' }, { type: 'log_weight', weight: 150, unit: 'lb' }]);
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0].value).toBe(180);
  });
});

describe('logging food', () => {
  const food = (o = {}) => ({ name: 'Scrambled eggs', meal: 'breakfast', calories: 220, protein: 14, carbs: 2, fat: 17, ...o });
  const log = (foods, now = NOW) => normalizeActions([{ type: 'log_food', foods }], { now });

  it('keeps the name, the meal, the day and the numbers', () => {
    const [a] = log([food()]).actions;
    expect(a).toEqual({ type: 'log_food', foods: [{ name: 'Scrambled eggs', meal: 'breakfast', date: '2026-12-07', when: 'today', calories: 220, protein: 14, carbs: 2, fat: 17 }] });
  });

  it('puts a food with no meal in the one that fits the time of day', () => {
    const at = (h) => log([food({ meal: undefined })], new Date(2026, 11, 7, h, 0)).actions[0].foods[0].meal;
    expect([at(7), at(12), at(18), at(23)]).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
    expect(log([food({ meal: 'brunch' })]).actions[0].foods[0].meal).toBe('breakfast');
  });

  it('logs a day in the last week, and says which', () => {
    const f = (date) => log([food({ date })]).actions[0]?.foods[0];
    expect(f('2026-12-06')).toMatchObject({ date: '2026-12-06', when: 'yesterday' });
    expect(f('2026-12-02')).toMatchObject({ date: '2026-12-02', when: 'Dec 2' });
    expect(f('2026-11-30')).toMatchObject({ when: 'Nov 30' });
  });

  it('is not logged for tomorrow, a day more than a week back, or a day that is not one', () => {
    ['2026-12-08', '2026-11-29', '2026-02-31', 'yesterday', '12/06'].forEach((date) => {
      const result = log([food({ date })]);
      expect(result.actions).toEqual([]);
      expect(result.dropped).toBe(1);
    });
  });

  it('drops a food with no name or with calories that make no sense, and keeps the rest', () => {
    const result = log([food(), food({ name: '' }), food({ calories: 0 }), food({ calories: -50 }), food({ calories: 'lots' }), food({ calories: 3001 }), food({ calories: null }), null, 'toast', food({ name: 'Toast', calories: 90 })]);
    expect(result.actions[0].foods.map((f) => f.name)).toEqual(['Scrambled eggs', 'Toast']);
    expect(result.dropped).toBe(8);
  });

  it('rounds the calories, and keeps the macros to a tenth between 0 and 300 g', () => {
    const [f] = log([food({ calories: 219.6, protein: 14.26, carbs: -3, fat: 'x' })]).actions[0].foods;
    expect(f).toMatchObject({ calories: 220, protein: 14.3, carbs: 0, fat: 0 });
    expect(log([food({ protein: 9000 })]).actions[0].foods[0].protein).toBe(300);
    expect(log([food({ protein: undefined, carbs: undefined, fat: undefined })]).actions[0].foods[0]).toMatchObject({ protein: 0, carbs: 0, fat: 0 });
  });

  it('keeps at most ten foods', () => {
    const result = log(Array.from({ length: 15 }, (_, i) => food({ name: `Food ${i}` })));
    expect(result.actions[0].foods).toHaveLength(LIMITS.foods);
    expect(result.actions[0].foods[9].name).toBe('Food 9');
  });

  it('is nothing for no foods', () => {
    expect(log([]).actions).toEqual([]);
    expect(normalizeActions([{ type: 'log_food' }], { now: NOW }).actions).toEqual([]);
    expect(normalizeActions([{ type: 'log_food', foods: 'eggs' }], { now: NOW }).actions).toEqual([]);
  });

  it('cleans the name, and cuts it', () => {
    const [f] = log([food({ name: '  Scrambled\n  eggs  ' + 'x'.repeat(80) })]).actions[0].foods;
    expect(f.name.startsWith('Scrambled eggs xxx')).toBe(true);
    expect(f.name).toHaveLength(60);
  });

  it('is a record of what the person ate: it is not held back by their food rules', () => {
    const user = { fitnessMetrics: { foodAllergies: ['dairy'] } };
    const result = normalizeActions([{ type: 'log_food', foods: [food({ name: 'Cheese pizza slice', calories: 285 })] }], { now: NOW, user });
    expect(result.actions[0].foods[0].name).toBe('Cheese pizza slice');
    expect(result.blocked).toEqual([]);
  });
});

describe('the card', () => {
  const lines = (actions, o = {}) => describeActions(run(actions, o).actions);

  it('says exactly what a move does, with both times', () => {
    expect(lines([change({ eventId: 'pull', do: 'move', date: '2026-12-10' })])).toEqual([
      'Move "Push Pull Powerhouse: Pull, Week 1" from Wed Dec 9, 7:00 AM to Thu Dec 10, 7:00 AM',
    ]);
  });

  it('says a move of a repeat is that day only', () => {
    expect(lines([change({ eventId: 'run', on: '2026-12-09', do: 'move', date: '2026-12-10' })])).toEqual([
      'Move "Morning run" from Wed Dec 9, 7:00 AM to Thu Dec 10, 7:00 AM (this day only; the rest of the repeat stays)',
    ]);
  });

  it('says "Delete" for a delete, and what goes with it', () => {
    expect(lines([change({ eventId: 'dentist', do: 'delete' })])).toEqual(['Delete "Dentist" (Thu Dec 10, 2:30 PM) from your calendar']);
    expect(lines([change({ eventId: 'run', on: '2026-12-09', do: 'delete' })])).toEqual(['Take "Morning run" off your calendar for Wed Dec 9, 7:00 AM (the rest of the repeat stays)']);
    expect(lines([change({ eventId: 'run', all: true, do: 'delete' })])).toEqual(['Delete "Morning run" and every repeat of it from your calendar']);
  });

  it('has a line for each change', () => {
    expect(lines([{ type: 'calendar_change', changes: [{ eventId: 'dentist', do: 'delete' }, { eventId: 'pull', do: 'move', date: '2026-12-10' }] }])).toHaveLength(2);
  });

  it('says how much water, in the right grammar', () => {
    expect(lines([{ type: 'log_water', glasses: 1 }])).toEqual(['Add 1 glass of water to today']);
    expect(lines([{ type: 'log_water', glasses: 3 }])).toEqual(['Add 3 glasses of water to today']);
  });

  it('says the weight, and how far it is from the last one in the unit the person gave', () => {
    expect(lines([{ type: 'log_weight', weight: 180, unit: 'lb' }], { lastWeightKg: 83.9 })).toEqual(['Log your weight: 180 lb (5.1 lb less than your last entry)']);
    expect(lines([{ type: 'log_weight', weight: 85, unit: 'kg' }], { lastWeightKg: 83.9 })).toEqual(['Log your weight: 85 kg (1.1 kg more than your last entry)']);
    expect(lines([{ type: 'log_weight', weight: 83.9, unit: 'kg' }], { lastWeightKg: 83.9 })).toEqual(['Log your weight: 83.9 kg']);
    expect(lines([{ type: 'log_weight', weight: 180, unit: 'lb' }])).toEqual(['Log your weight: 180 lb']);
  });

  it('says a different meal on the same day on a line of its own', () => {
    expect(lines([{ type: 'log_food', foods: [{ name: 'Oatmeal', meal: 'breakfast', calories: 300 }, { name: 'Salad', meal: 'lunch', calories: 400 }] }])).toEqual([
      'Log in your food diary, Breakfast today: Oatmeal (about 300 kcal, an estimate)',
      'Log in your food diary, Lunch today: Salad (about 400 kcal, an estimate)',
    ]);
  });

  it('says what goes in the food diary, by meal and day, as an estimate', () => {
    const foods = [
      { name: 'Scrambled eggs', meal: 'breakfast', calories: 220 },
      { name: 'Toast', meal: 'breakfast', calories: 90 },
      { name: 'Chicken salad', meal: 'lunch', calories: 450, date: '2026-12-06' },
    ];
    expect(lines([{ type: 'log_food', foods }])).toEqual([
      'Log in your food diary, Breakfast today: Scrambled eggs, Toast (about 310 kcal, an estimate)',
      'Log in your food diary, Lunch yesterday: Chicken salad (about 450 kcal, an estimate)',
    ]);
  });
});

describe('the question under the card', () => {
  const q = (actions, o = {}) => buildQuestion(run(actions, o).actions);

  it('asks about what it will do', () => {
    expect(q([change({ eventId: 'dentist', do: 'delete' })])).toBe('Want me to make this change to your calendar?');
    expect(q([{ type: 'log_water', glasses: 2 }])).toBe('Want me to log this water?');
    expect(q([{ type: 'log_weight', weight: 180, unit: 'lb' }])).toBe('Want me to log this weight?');
    expect(q([{ type: 'log_food', foods: [{ name: 'Toast', calories: 90 }] }])).toBe('Want me to log this in your food diary?');
  });

  it('does not say "create" when more than one thing is a change or a log', () => {
    expect(q([change({ eventId: 'dentist', do: 'delete' }), { type: 'log_water', glasses: 2 }])).toBe('Want me to go ahead with this?');
    expect(q([{ type: 'goal', goals: [{ title: 'Bench 225', target: 225 }] }, { type: 'log_water', glasses: 2 }])).toBe('Want me to go ahead with this?');
  });

  it('keeps the old words for what is only created', () => {
    expect(buildQuestion([{ type: 'workout_plan' }, { type: 'goal' }])).toBe('Want me to go ahead and create this?');
  });
});

describe('the counts for the analytics', () => {
  it('names each new kind, in a fixed order after the old ones', () => {
    expect(actionTypesOf([{ type: 'log_food' }, { type: 'log_weight' }, { type: 'log_water' }, { type: 'calendar_change' }, { type: 'goal' }])).toBe(
      'goal,calendar_change,log_water,log_weight,log_food'
    );
  });

  it('counts the problems a move or a weight had, by code', () => {
    const result = run([change({ eventId: 'nope', do: 'delete' }), { type: 'log_weight', weight: 180 }]);
    expect(replyProblems({ hadBlock: true, rawActions: [{}], normalized: result })).toEqual(['change_event_unknown', 'weight_unit']);
  });
});
