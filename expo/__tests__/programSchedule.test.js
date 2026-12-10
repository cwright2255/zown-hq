// Putting a Training Program on the calendar on the days the person chose (lib/programSchedule.js).
// jest.global-setup.js pins the time zone to America/New_York.
import { WORKOUT_PROGRAMS, getProgram } from '../data/workoutPrograms';
import {
  MAX_START_AHEAD_DAYS, buildProgramSchedule, clockKey, clockLabel, isProgramSessionId, parseClock, parseWeekdays, planProgramEvents,
  programDaysPerWeek, programNotesUpdates, programSessionId, shortDate, weekdayLabel,
} from '../lib/programSchedule';
import { applyChanges, emptyChanges, setSwap } from '../lib/programChanges';

const MON = 1;
const WED = 3;
const FRI = 5;
const program = getProgram('push-pull-legs');
// Sunday 6 Dec 2026 at 8 pm: the next Monday is the 7th.
const SUNDAY = new Date(2026, 11, 6, 20, 0);
const local = (iso) => new Date(iso);
const dayKey = (iso) => {
  const d = local(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const build = (o = {}) => buildProgramSchedule({ program, weekdays: [MON, WED, FRI], now: SUNDAY, ...o });

describe('parseWeekdays', () => {
  it('reads names in any case, short or long, Monday first and each once', () => {
    expect(parseWeekdays(['Friday', 'mon', 'WED', 'wed'])).toEqual({ days: [1, 3, 5], invalid: 0 });
    expect(parseWeekdays(['Sun', 'Sat', 'Tues', 'Thurs'])).toEqual({ days: [2, 4, 6, 0], invalid: 0 });
  });

  it('reads a string such as "Mon, Wed and Fri"', () => {
    expect(parseWeekdays('Mon, Wed and Fri')).toEqual({ days: [1, 3, 5], invalid: 0 });
    expect(parseWeekdays('mon/wed/fri')).toEqual({ days: [1, 3, 5], invalid: 0 });
  });

  it('counts what is not a weekday, and does not take a property name for one', () => {
    expect(parseWeekdays(['Mon', 'Funday', 5, 'constructor'])).toEqual({ days: [1], invalid: 3 });
    expect(parseWeekdays(undefined)).toEqual({ days: [], invalid: 0 });
    expect(parseWeekdays(['', '  '])).toEqual({ days: [], invalid: 0 });
  });

  it('labels the days', () => {
    expect(weekdayLabel([1, 3, 5])).toBe('Mon/Wed/Fri');
    expect(weekdayLabel(undefined)).toBe('');
  });
});

describe('parseClock', () => {
  it('reads 24-hour and 12-hour times', () => {
    expect(parseClock('07:00')).toEqual({ hour: 7, minute: 0 });
    expect(parseClock('18:30')).toEqual({ hour: 18, minute: 30 });
    expect(parseClock('6:30 pm')).toEqual({ hour: 18, minute: 30 });
    expect(parseClock('6pm')).toEqual({ hour: 18, minute: 0 });
    expect(parseClock('12am')).toEqual({ hour: 0, minute: 0 });
    expect(parseClock('12:15 PM')).toEqual({ hour: 12, minute: 15 });
  });

  it('gives null for anything else', () => {
    ['', undefined, null, 'noon', '24:00', '25:00', '7:60', '13pm', '0am', '7'].forEach((t) => expect(parseClock(t)).toBeNull());
  });

  it('writes a time both ways', () => {
    expect(clockKey({ hour: 7, minute: 5 })).toBe('07:05');
    expect(clockLabel({ hour: 7, minute: 0 })).toBe('7:00 AM');
    expect(clockLabel({ hour: 0, minute: 30 })).toBe('12:30 AM');
    expect(clockLabel({ hour: 12, minute: 0 })).toBe('12:00 PM');
    expect(clockLabel({ hour: 18, minute: 45 })).toBe('6:45 PM');
  });

  it('says a date short', () => {
    expect(shortDate(new Date(2026, 11, 7, 7, 0).toISOString())).toBe('Dec 7');
    expect(shortDate('nonsense')).toBe('');
  });
});

describe('the programs', () => {
  it('train as many days a week as they have days', () => {
    expect(WORKOUT_PROGRAMS.map((p) => [p.id, programDaysPerWeek(p)])).toEqual([
      ['full-body-foundations', 3], ['upper-lower-strength', 4], ['push-pull-legs', 3],
    ]);
    expect(programDaysPerWeek(null)).toBe(0);
  });
});

describe('Push Pull Powerhouse on Monday, Wednesday and Friday', () => {
  const r = build();

  it('is every session of the 9 weeks, 27 in all', () => {
    expect(r.ok).toBe(true);
    expect(r.sessions).toBe(27);
    expect(r.events).toHaveLength(27);
    expect(r.fromWeek).toBe(1);
  });

  it('puts Push on Monday, Pull on Wednesday and Legs on Friday, every week, in order', () => {
    const names = r.events.map((e) => local(e.start).getDay());
    expect(names).toEqual(Array.from({ length: 9 }, () => [1, 3, 5]).flat());
    expect(r.events.slice(0, 6).map((e) => e.title)).toEqual([
      'Push Pull Powerhouse: Push, Week 1',
      'Push Pull Powerhouse: Pull, Week 1',
      'Push Pull Powerhouse: Legs, Week 1',
      'Push Pull Powerhouse: Push, Week 2',
      'Push Pull Powerhouse: Pull, Week 2',
      'Push Pull Powerhouse: Legs, Week 2',
    ]);
    expect(r.events[26].title).toBe('Push Pull Powerhouse: Legs, Week 9');
  });

  it('starts on the Monday after, at 7:00 AM, and ends on the Friday of the ninth week', () => {
    expect(dayKey(r.firstStart)).toBe('2026-12-07');
    expect(dayKey(r.lastStart)).toBe('2027-02-05');
    expect(r.time).toBe('07:00');
    expect(r.events.every((e) => local(e.start).getHours() === 7 && local(e.start).getMinutes() === 0)).toBe(true);
  });

  it('is one event each, as a workout, with its own fixed id and the exercises in the notes', () => {
    expect(new Set(r.events.map((e) => e.id)).size).toBe(27);
    expect(r.events[0].id).toBe('prog-push-pull-legs-w1-d0');
    expect(r.events[26].id).toBe('prog-push-pull-legs-w9-d2');
    expect(r.events.every((e) => e.kind === 'workout' && e.workoutName === '' && isProgramSessionId('push-pull-legs', e.id))).toBe(true);
    expect(r.events[0].notes).toBe('Week 1 of 9. Bench Press 3x8-10, Overhead Press 3x8-10, Incline Dumbbell Press 3x8-10, Lateral Raise 3x8-10, Tricep Pushdown 3x8-10, Tricep Dip 3x8-10');
    expect(r.events[13].notes).toMatch(/^Week 5 of 9\. Deadlift 4x6-8/);
    expect(r.events[26].notes).toMatch(/^Week 9 of 9\. Squat 4x4-6/);
  });

  it('never has two sessions on one day', () => {
    expect(new Set(r.events.map((e) => dayKey(e.start))).size).toBe(27);
  });
});

describe('the other days and times', () => {
  it('lays three other days out the same way (Tuesday, Thursday, Saturday)', () => {
    const r = build({ weekdays: [2, 4, 6] });
    expect(r.events.slice(0, 3).map((e) => [local(e.start).getDay(), e.title.split(': ')[1]])).toEqual([
      [2, 'Push, Week 1'], [4, 'Pull, Week 1'], [6, 'Legs, Week 1'],
    ]);
    expect(dayKey(r.firstStart)).toBe('2026-12-08');
  });

  it('puts Sunday last in the week, not first', () => {
    const r = build({ weekdays: [0, 1, 3], now: new Date(2026, 11, 5, 9, 0) }); // Saturday
    // Sunday is the first of the three on the calendar, so it is the first session
    expect(r.events.slice(0, 3).map((e) => local(e.start).getDay())).toEqual([0, 1, 3]);
  });

  it('runs on the time asked for', () => {
    expect(build({ time: '6pm' }).events.every((e) => local(e.start).getHours() === 18)).toBe(true);
    expect(build({ time: '18:30' }).time).toBe('18:30');
  });

  it('uses 7:00 AM when the time is missing or not a time', () => {
    ['', undefined, 'evening', '99:99'].forEach((time) => expect(build({ time }).time).toBe('07:00'));
  });

  it('keeps the same time of day across the clocks changing (March 2027)', () => {
    const r = build({ startDate: '2027-03-01', now: new Date(2027, 1, 20, 9, 0), time: '06:30' });
    expect(r.events.every((e) => local(e.start).getHours() === 6 && local(e.start).getMinutes() === 30)).toBe(true);
    expect(r.events.map((e) => dayKey(e.start)).includes('2027-03-15')).toBe(true);
  });
});

describe('where it starts', () => {
  it('starts on the date asked for, and the first chosen weekday on or after it', () => {
    const r = build({ startDate: '2026-12-16' }); // a Wednesday
    expect(dayKey(r.firstStart)).toBe('2026-12-16');
    expect(r.events.slice(0, 3).map((e) => [dayKey(e.start), e.title.split(': ')[1]])).toEqual([
      ['2026-12-16', 'Push, Week 1'], ['2026-12-18', 'Pull, Week 1'], ['2026-12-21', 'Legs, Week 1'],
    ]);
    expect(r.sessions).toBe(27);
  });

  it('starts on the next chosen weekday when the start date is a day that is not one', () => {
    expect(dayKey(build({ startDate: '2026-12-08' }).firstStart)).toBe('2026-12-09'); // Tuesday -> Wednesday
  });

  it('does not start in the past: an earlier date, or a time that has gone by, starts at the next one', () => {
    expect(dayKey(build({ startDate: '2025-01-06' }).firstStart)).toBe('2026-12-07');
    // Monday 7 Dec at 12:39 pm: 7:00 AM went by more than an hour ago, so the first is Wednesday
    const midday = buildProgramSchedule({ program, weekdays: [MON, WED, FRI], now: new Date(2026, 11, 7, 12, 39) });
    expect(dayKey(midday.firstStart)).toBe('2026-12-09');
    expect(midday.sessions).toBe(27);
    expect(midday.events[0].title).toBe('Push Pull Powerhouse: Push, Week 1');
  });

  it('keeps a session that is less than an hour past', () => {
    const r = buildProgramSchedule({ program, weekdays: [MON], now: new Date(2026, 11, 7, 7, 59), startDate: '2026-12-07' });
    expect(dayKey(r.firstStart)).toBe('2026-12-07');
  });

  it('says so when the start date is not a date, or too far ahead', () => {
    ['next Monday', '2026-02-30', '12/07/2026', 'x'].forEach((startDate) => expect(build({ startDate })).toEqual({ ok: false, reason: 'bad-start' }));
    expect(build({ startDate: '2027-01-01' }).ok).toBe(true);
    const far = new Date(SUNDAY.getFullYear(), SUNDAY.getMonth(), SUNDAY.getDate() + MAX_START_AHEAD_DAYS + 1);
    const key = `${far.getFullYear()}-${String(far.getMonth() + 1).padStart(2, '0')}-${String(far.getDate()).padStart(2, '0')}`;
    expect(build({ startDate: key })).toEqual({ ok: false, reason: 'bad-start' });
  });

  it('counts an empty start date as no start date', () => {
    expect(dayKey(build({ startDate: '' }).firstStart)).toBe('2026-12-07');
    expect(dayKey(build({ startDate: null }).firstStart)).toBe('2026-12-07');
  });

  it('needs a program and days', () => {
    expect(build({ weekdays: [] })).toEqual({ ok: false, reason: 'no-days' });
    expect(build({ weekdays: [9, -1, 1.5] })).toEqual({ ok: false, reason: 'no-days' });
    expect(build({ program: null })).toEqual({ ok: false, reason: 'no-days' });
  });
});

describe('carrying on from where the person is', () => {
  const finished = (week, day, extra = {}) => ({ programId: 'push-pull-legs', programWeek: week, programDay: day, ...extra });

  it('leaves out the days already finished and starts in the week the person is in', () => {
    // Week 1 all done, and Push of week 2: they are in week 2, with Pull and Legs left
    const completedWorkouts = [finished(1, 0), finished(1, 1), finished(1, 2), finished(2, 0)];
    const r = build({ completedWorkouts });
    expect(r.fromWeek).toBe(2);
    expect(r.sessions).toBe(27 - 4);
    expect(r.events[0].title).toBe('Push Pull Powerhouse: Pull, Week 2');
    expect(r.events[1].title).toBe('Push Pull Powerhouse: Legs, Week 2');
    expect(r.events[2].title).toBe('Push Pull Powerhouse: Push, Week 3');
    expect(r.events.map((e) => e.id)).not.toContain('prog-push-pull-legs-w1-d0');
  });

  it('starts the next week when the week the person was in is done', () => {
    const r = build({ completedWorkouts: [finished(3, 0), finished(3, 1), finished(3, 2)] });
    expect(r.fromWeek).toBe(4);
    expect(r.events[0].title).toBe('Push Pull Powerhouse: Push, Week 4');
  });

  it('does not count a workout saved part-way, or one from another program', () => {
    const r = build({ completedWorkouts: [finished(1, 0, { partial: true }), finished(1, 1, { completed: false }), { ...finished(1, 2), programId: 'upper-lower-strength' }] });
    expect(r.fromWeek).toBe(1);
    expect(r.sessions).toBe(27);
  });

  it('starts from the week asked for, with every day of it, finished or not', () => {
    const r = build({ startWeek: 1, completedWorkouts: [finished(1, 0), finished(1, 1), finished(2, 0)] });
    expect(r.fromWeek).toBe(1);
    expect(r.sessions).toBe(27);
    const w5 = build({ startWeek: 5 });
    expect(w5.fromWeek).toBe(5);
    expect(w5.sessions).toBe(15);
    expect(w5.events[0].title).toBe('Push Pull Powerhouse: Push, Week 5');
  });

  it('carries on when the week asked for is not a week of the program', () => {
    [0, 10, 2.5, -1, NaN, '3'].forEach((startWeek) => expect(build({ startWeek }).fromWeek).toBe(1));
  });

  it('has nothing to schedule once every session is finished, unless it is started over', () => {
    const all = program.weeks.flatMap((w) => w.days.map((_, d) => finished(w.week, d)));
    expect(build({ completedWorkouts: all })).toEqual({ ok: false, reason: 'finished' });
    expect(build({ completedWorkouts: all, startWeek: 1 }).sessions).toBe(27);
  });
});

describe('every program', () => {
  it('goes on the calendar on as many days as it trains', () => {
    const sessions = Object.fromEntries(WORKOUT_PROGRAMS.map((p) => {
      const days = [1, 2, 4, 5].slice(0, programDaysPerWeek(p));
      const r = buildProgramSchedule({ program: p, weekdays: days, now: SUNDAY });
      return [p.id, [r.sessions, new Set(r.events.map((e) => e.id)).size]];
    }));
    expect(sessions).toEqual({ 'full-body-foundations': [27, 27], 'upper-lower-strength': [36, 36], 'push-pull-legs': [27, 27] });
  });

  it('has an id for each session that is not another program\'s', () => {
    expect(programSessionId('push-pull-legs', 2, 1)).toBe('prog-push-pull-legs-w2-d1');
    expect(isProgramSessionId('push-pull-legs', 'prog-push-pull-legs-w2-d1')).toBe(true);
    expect(isProgramSessionId('push-pull-legs', 'prog-upper-lower-strength-w2-d1')).toBe(false);
    expect(isProgramSessionId('push-pull-legs', 'prog-push-pull-legs-extra-w2-d1')).toBe(false);
    expect(isProgramSessionId('push-pull-legs', 'evt-1')).toBe(false);
    expect(isProgramSessionId('push-pull-legs', undefined)).toBe(false);
  });
});

describe('planProgramEvents: what happens to the sessions already on the calendar', () => {
  const now = SUNDAY.getTime();
  const incoming = build().events;
  const onCalendar = (e, o = {}) => ({ ...e, doneDates: [], ...o });

  it('adds every session when none is there', () => {
    const plan = planProgramEvents([], 'push-pull-legs', incoming, now);
    expect(plan.add).toHaveLength(27);
    expect([plan.move, plan.same, plan.skippedDone, plan.removeIds].map((l) => l.length)).toEqual([0, 0, 0, 0]);
  });

  it('leaves alone a session that is already just as wanted', () => {
    const plan = planProgramEvents(incoming.map((e) => onCalendar(e)), 'push-pull-legs', incoming, now);
    expect(plan.same).toHaveLength(27);
    expect(plan.add).toHaveLength(0);
    expect(plan.move).toHaveLength(0);
  });

  it('moves a session that is on another day', () => {
    const tuesdays = build({ weekdays: [2, 4, 6] }).events;
    const plan = planProgramEvents(tuesdays.map((e) => onCalendar(e)), 'push-pull-legs', incoming, now);
    expect(plan.move).toHaveLength(27);
    expect(plan.add).toHaveLength(0);
    expect(plan.removeIds).toHaveLength(0);
  });

  it('moves a session whose notes are out of date (the program\'s exercises changed), even on the same day', () => {
    const plan = planProgramEvents(incoming.map((e) => onCalendar(e, { notes: 'old exercises' })), 'push-pull-legs', incoming, now);
    expect(plan.move).toHaveLength(27);
    expect(plan.same).toHaveLength(0);
  });

  it('leaves alone a session that is ticked off, however it is now wanted', () => {
    const tuesdays = build({ weekdays: [2, 4, 6] }).events;
    const have = tuesdays.map((e, i) => onCalendar(e, i === 0 ? { doneDates: ['2026-12-08'] } : {}));
    const plan = planProgramEvents(have, 'push-pull-legs', incoming, now);
    expect(plan.skippedDone.map((e) => e.id)).toEqual(['prog-push-pull-legs-w1-d0']);
    expect(plan.move).toHaveLength(26);
  });

  it('takes off a later session the new schedule no longer has, but not one that is past or ticked off', () => {
    const later = build({ startWeek: 5 }).events; // weeks 5-9 only
    const have = incoming.map((e) => onCalendar(e));
    const plan = planProgramEvents(have, 'push-pull-legs', later, now);
    expect(plan.removeIds).toHaveLength(12);
    const afterTheFact = planProgramEvents(have, 'push-pull-legs', later, new Date(2026, 11, 25).getTime());
    expect(afterTheFact.removeIds.length).toBeLessThan(12); // the early weeks are past by then, so they stay as a record
    const doneOnes = have.map((e, i) => (i < 12 ? { ...e, doneDates: ['x'] } : e));
    expect(planProgramEvents(doneOnes, 'push-pull-legs', later, now).removeIds).toHaveLength(0);
  });

  it('never touches an event that is not one of this program\'s sessions', () => {
    const other = [
      { id: 'evt-1', title: 'Dentist', start: incoming[0].start, notes: '', doneDates: [] },
      { id: 'prog-upper-lower-strength-w1-d0', title: 'Other program', start: incoming[1].start, notes: '', doneDates: [] },
    ];
    const plan = planProgramEvents(other, 'push-pull-legs', incoming.slice(0, 2), now);
    expect(plan.add).toHaveLength(2);
    expect(plan.removeIds).toEqual([]);
  });
});

describe('programNotesUpdates: the notes a program\'s sessions already on the calendar should have', () => {
  const planned = build().events;
  const onCalendar = (e, o = {}) => ({ ...e, doneDates: [], ...o });
  const have = () => planned.map((e) => onCalendar(e));
  const swapped = applyChanges(program, setSwap(emptyChanges(), 'push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown'));
  const pullIds = planned.filter((e) => /-d1$/.test(e.id)).map((e) => e.id);

  it('is nothing for a program with nothing swapped: the notes it was scheduled with are the notes it has', () => {
    expect(programNotesUpdates(program, have())).toEqual([]);
  });

  it('is every session of the swapped day, in every week, with the exercise swapped in the list', () => {
    const updates = programNotesUpdates(swapped, have());
    expect(updates.map((u) => u.id)).toEqual(pullIds);
    expect(pullIds).toHaveLength(9);
    updates.forEach((u) => {
      expect(u.notes).toContain('Lat Pulldown');
      expect(u.notes).not.toContain('Pull-Up');
      expect(u.notes).toMatch(/^Week \d of 9\. /);
    });
    // the same words the session was scheduled with, apart from the swapped lift
    const week1 = planned.find((e) => e.id === 'prog-push-pull-legs-w1-d1');
    expect(updates[0].notes).toBe(week1.notes.replace('Pull-Up', 'Lat Pulldown'));
  });

  it('is nothing again once the notes are in step, and the original words again when the swap is gone', () => {
    const updated = have().map((e) => {
      const u = programNotesUpdates(swapped, have()).find((x) => x.id === e.id);
      return u ? { ...e, notes: u.notes } : e;
    });
    expect(programNotesUpdates(swapped, updated)).toEqual([]);
    const back = programNotesUpdates(program, updated);
    expect(back.map((u) => u.id)).toEqual(pullIds);
    expect(back[0].notes).toBe(planned.find((e) => e.id === back[0].id).notes);
  });

  it('leaves a session that is ticked off with the notes it had', () => {
    const mixed = have().map((e) => (e.id === 'prog-push-pull-legs-w2-d1' ? { ...e, doneDates: ['2026-12-14'] } : e));
    const ids = programNotesUpdates(swapped, mixed).map((u) => u.id);
    expect(ids).not.toContain('prog-push-pull-legs-w2-d1');
    expect(ids).toHaveLength(8);
  });

  it('never touches an event that is not one of this program\'s sessions', () => {
    const other = [
      { id: 'dentist', title: 'Dentist', notes: 'x', doneDates: [] },
      { id: 'prog-upper-lower-strength-w1-d1', title: 'Other', notes: 'x', doneDates: [] },
      { id: 'prog-push-pull-legs-w1-d1-extra', title: 'Not a session', notes: 'x', doneDates: [] },
      { id: 'prog-push-pull-legs-wx-d1', title: 'Not a session', notes: 'x', doneDates: [] },
    ];
    expect(programNotesUpdates(swapped, other)).toEqual([]);
  });

  it('leaves out a session of a week or a day the program does not have', () => {
    const odd = [
      { id: 'prog-push-pull-legs-w10-d1', notes: 'x', doneDates: [] },
      { id: 'prog-push-pull-legs-w1-d7', notes: 'x', doneDates: [] },
    ];
    expect(programNotesUpdates(swapped, odd)).toEqual([]);
  });

  it('does not stop for a calendar or a program that is not there', () => {
    [null, undefined, [], [null], ['x'], [{}]].forEach((events) => expect(programNotesUpdates(swapped, events)).toEqual([]));
    expect(programNotesUpdates(null, have())).toEqual([]);
    expect(programNotesUpdates({}, have())).toEqual([]);
  });

  it('is cut to the length a note may be, like the notes the session was scheduled with', () => {
    const long = { ...swapped, weeks: swapped.weeks.map((w) => ({ ...w, days: w.days.map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ ...e, name: `${e.name} ${'x'.repeat(200)}` })) })) })) };
    const updates = programNotesUpdates(long, have());
    expect(updates.length).toBeGreaterThan(0);
    updates.forEach((u) => expect(u.notes).toHaveLength(480));
  });
});
