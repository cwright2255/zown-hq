// What happens on the calendar when the person says yes to a Training Program (services/coachActionService.js, store/scheduleStore.js
// setProgramEvents). jest.global-setup.js pins the time zone to America/New_York.
jest.mock('../src/config/firebase', () => ({ db: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../services/calendarReminders', () => ({
  askForReminderPermission: jest.fn(async () => true),
  reconcileReminders: jest.fn(async () => ({ scheduled: 12, blocked: false })),
}));
jest.mock('../store/workoutStore', () => ({ useWorkoutStore: { getState: () => ({ addWorkout: jest.fn() }) } }));
jest.mock('../store/nutritionStore', () => ({ useNutritionStore: { getState: () => ({ updateDailyGoals: jest.fn() }), setState: jest.fn() } }));
jest.mock('../store/goalsStore', () => ({ useGoalsStore: { getState: () => ({ addGoal: jest.fn() }) } }));
jest.mock('../store/settingsStore', () => ({ useSettingsStore: { getState: () => ({ coachCanAddToCalendar: global.__calendarSwitch }) } }));

import { askForReminderPermission, reconcileReminders } from '../services/calendarReminders';
import { executeCoachActions } from '../services/coachActionService';
import { normalizeActions } from '../lib/coachActions';
import { useScheduleStore } from '../store/scheduleStore';
import { MAX_EVENTS } from '../lib/calendarEvents';

const user = { uid: 'u1' };
// Monday 7 December 2026, 6:00 AM: Monday's 7:00 AM session is still ahead.
const NOW = new Date(2026, 11, 7, 6, 0);
const raw = (o = {}) => ({ type: 'schedule_program', programId: 'push-pull-legs', weekdays: ['Mon', 'Wed', 'Fri'], ...o });
const plan = (o, extra = {}) => normalizeActions([raw(o)], { now: NOW, user, calendarEvents: useScheduleStore.getState().events, ...extra }).actions;
const events = () => useScheduleStore.getState().events;
const program = () => events().filter((e) => e.id.startsWith('prog-push-pull-legs-'));
const byId = (id) => events().find((e) => e.id === id);
const sessionDay = (id) => new Date(byId(id).start).getDay();

let warn;
beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.clearAllMocks();
  global.__calendarSwitch = true;
  askForReminderPermission.mockResolvedValue(true);
  reconcileReminders.mockResolvedValue({ scheduled: 12, blocked: false });
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  useScheduleStore.setState({ events: [] });
});
afterEach(() => { jest.useRealTimers(); warn.mockRestore(); });

describe('saying yes to a program on Monday, Wednesday and Friday', () => {
  it('puts all 27 sessions on the calendar, as the coach\'s, with a reminder at the start', async () => {
    const result = await executeCoachActions(plan(), user);
    expect(result.message).toBe('Done - I put Push Pull Powerhouse on your calendar (27 sessions).');
    expect(result.links).toEqual([{ label: 'Open Calendar', route: '/calendar' }]);
    expect(result.failures).toEqual([]);
    expect(program()).toHaveLength(27);
    expect(program().every((e) => e.source === 'coach' && e.kind === 'workout' && e.remindMinutes === 0 && e.repeat === null)).toBe(true);
    expect(sessionDay('prog-push-pull-legs-w1-d0')).toBe(1);
    expect(sessionDay('prog-push-pull-legs-w1-d1')).toBe(3);
    expect(sessionDay('prog-push-pull-legs-w1-d2')).toBe(5);
    expect(byId('prog-push-pull-legs-w1-d0').title).toBe('Push Pull Powerhouse: Push, Week 1');
    expect(byId('prog-push-pull-legs-w9-d2').notes).toMatch(/^Week 9 of 9\. Squat 4x4-6/);
  });

  it('asks for permission to send reminders, then sets them, once', async () => {
    await executeCoachActions(plan(), user);
    expect(askForReminderPermission).toHaveBeenCalledTimes(1);
    expect(reconcileReminders).toHaveBeenCalledTimes(1);
    expect(reconcileReminders.mock.invocationCallOrder[0]).toBeGreaterThan(askForReminderPermission.mock.invocationCallOrder[0]);
  });

  it('says so when the phone\'s notifications are off', async () => {
    reconcileReminders.mockResolvedValue({ scheduled: 0, blocked: true });
    const result = await executeCoachActions(plan(), user);
    expect(result.message).toMatch(/Notifications are off for ZOWN/);
  });

  it('does not leave a session without its own day: every id is its own', async () => {
    await executeCoachActions(plan(), user);
    expect(new Set(program().map((e) => e.id)).size).toBe(27);
    expect(new Set(program().map((e) => e.start.slice(0, 10))).size).toBeGreaterThan(20);
  });

  it('leaves everything else on the calendar alone', async () => {
    useScheduleStore.setState({
      events: [{ id: 'dentist', title: 'Dentist', kind: 'other', start: new Date(2026, 11, 9, 7, 0).toISOString(), notes: '', source: 'user', doneDates: [], skipDates: [] }],
    });
    await executeCoachActions(plan(), user);
    expect(byId('dentist')).toMatchObject({ title: 'Dentist', source: 'user' });
    expect(events()).toHaveLength(28);
  });
});

describe('asking for the same program again', () => {
  it('moves its sessions to the new days, with none added a second time', async () => {
    await executeCoachActions(plan(), user);
    const result = await executeCoachActions(plan({ weekdays: ['Tue', 'Thu', 'Sat'] }), user);
    expect(program()).toHaveLength(27);
    expect(sessionDay('prog-push-pull-legs-w1-d0')).toBe(2);
    expect(sessionDay('prog-push-pull-legs-w1-d1')).toBe(4);
    expect(sessionDay('prog-push-pull-legs-w1-d2')).toBe(6);
    expect(result.message).toBe('Done - I put Push Pull Powerhouse on your calendar (27 sessions), and 27 that were already there were moved to the new days.');
  });

  it('adds nothing, and moves nothing, when the days are the same', async () => {
    await executeCoachActions(plan(), user);
    const before = JSON.stringify(program());
    const result = await executeCoachActions(plan(), user);
    expect(JSON.stringify(program())).toBe(before);
    expect(result.message).toBe('Done - I put Push Pull Powerhouse on your calendar (27 sessions).');
  });

  it('keeps the reminder the person chose for a session that moves', async () => {
    await executeCoachActions(plan(), user);
    useScheduleStore.setState({ events: events().map((e) => (e.id === 'prog-push-pull-legs-w2-d0' ? { ...e, remindMinutes: 30 } : e)) });
    await executeCoachActions(plan({ weekdays: ['Tue', 'Thu', 'Sat'] }), user);
    expect(byId('prog-push-pull-legs-w2-d0').remindMinutes).toBe(30);
    expect(byId('prog-push-pull-legs-w2-d1').remindMinutes).toBe(0);
  });

  it('leaves a session that is ticked off, and carries on with the rest', async () => {
    await executeCoachActions(plan(), user);
    const monday = byId('prog-push-pull-legs-w1-d0').start;
    useScheduleStore.setState({ events: events().map((e) => (e.id === 'prog-push-pull-legs-w1-d0' ? { ...e, doneDates: [monday.slice(0, 10)] } : e)) });
    await executeCoachActions(plan({ weekdays: ['Tue', 'Thu', 'Sat'] }), user);
    expect(byId('prog-push-pull-legs-w1-d0').start).toBe(monday);
    expect(sessionDay('prog-push-pull-legs-w1-d1')).toBe(4);
    expect(program()).toHaveLength(27);
  });

  it('takes off the later sessions it no longer has when it starts later in the program, and says so', async () => {
    await executeCoachActions(plan(), user);
    const result = await executeCoachActions(plan({ startWeek: 5 }), user);
    expect(program()).toHaveLength(15);
    expect(byId('prog-push-pull-legs-w1-d0')).toBeUndefined();
    expect(byId('prog-push-pull-legs-w5-d0')).toBeDefined();
    expect(result.message).toBe('Done - I put Push Pull Powerhouse on your calendar (15 sessions), and 15 that were already there were moved to the new days and 12 later sessions it no longer needs were taken off.');
  });

  it('does not touch a session that has gone by, and not ticked off, when picking up from the week the person is in', async () => {
    await executeCoachActions(plan(), user);
    jest.setSystemTime(new Date(2026, 11, 14, 6, 0)); // a week later; week 1 is behind, none of it finished
    const next = normalizeActions([raw({ startWeek: 2 })], { now: new Date(), user, calendarEvents: events() }).actions;
    await executeCoachActions(next, user);
    expect(byId('prog-push-pull-legs-w1-d0')).toBeDefined(); // past, kept as a record
    expect(byId('prog-push-pull-legs-w1-d1')).toBeDefined();
  });

  it('never touches another program\'s sessions or anything the person made', async () => {
    await executeCoachActions(plan(), user);
    const other = normalizeActions([{ type: 'schedule_program', programId: 'full-body-foundations', weekdays: ['Tue', 'Thu', 'Sat'] }], { now: NOW, user }).actions;
    await executeCoachActions(other, user);
    expect(program()).toHaveLength(27);
    expect(events().filter((e) => e.id.startsWith('prog-full-body-foundations-'))).toHaveLength(27);
    await executeCoachActions(plan({ weekdays: ['Tue', 'Thu', 'Sat'] }), user);
    expect(events().filter((e) => e.id.startsWith('prog-full-body-foundations-'))).toHaveLength(27);
  });
});

describe('with the calendar switch off', () => {
  it('adds nothing, even for a proposal that was on screen when it was turned off, and says why', async () => {
    const proposal = plan();
    global.__calendarSwitch = false;
    const result = await executeCoachActions(proposal, user);
    expect(events()).toEqual([]);
    expect(result.message).toMatch(/I didn't add anything.*"Let the coach add to my calendar" is off/);
    expect(reconcileReminders).not.toHaveBeenCalled();
  });
});

describe('when it cannot be saved', () => {
  it('says nothing was saved and what went wrong, when the calendar is full of later events', async () => {
    // 300 later events: the sessions, being earlier than all of them, are the ones the calendar would drop
    useScheduleStore.setState({
      events: Array.from({ length: MAX_EVENTS }, (_, i) => ({
        id: `later-${i}`, title: `Later ${i}`, kind: 'other', start: new Date(2027, 5, 1 + (i % 28), 9, 0).toISOString(), notes: '', source: 'user', doneDates: [], skipDates: [],
      })),
    });
    const result = await executeCoachActions(plan(), user);
    expect(result.failures).toEqual(['schedule_program']);
    expect(result.message).toBe("Sorry, I couldn't save that. Nothing was changed - please try again.");
    expect(program()).toHaveLength(0);
  });

  it('goes on with the other actions when the program fails', async () => {
    const broken = { ...plan()[0], events: [{ id: 'prog-push-pull-legs-w1-d0', title: '', kind: 'workout', start: 'not a date', notes: '' }] };
    const goal = normalizeActions([{ type: 'goal', goals: [{ title: 'Bench 225', target: 225, unit: 'lb' }] }], { now: NOW, user }).actions;
    const result = await executeCoachActions([broken, ...goal], user);
    expect(result.failures).toEqual(['schedule_program']);
    expect(result.message).toMatch(/added 1 goal to your Progress tab/);
  });
});

describe('setProgramEvents on its own', () => {
  const record = (id, o = {}) => ({
    id, title: 'Push Pull Powerhouse: Push, Week 1', kind: 'workout', start: new Date(2026, 11, 7, 7, 0).toISOString(), notes: 'n', workoutId: null,
    notificationId: null, source: 'coach', remindMinutes: 0, repeat: null, ...o,
  });

  it('adds what is new and reports it', () => {
    const r = useScheduleStore.getState().setProgramEvents('push-pull-legs', [record('prog-push-pull-legs-w1-d0')]);
    expect(r).toEqual({ added: 1, moved: 0, same: 0, removed: 0, skippedDone: 0 });
    expect(events()[0]).toMatchObject({ id: 'prog-push-pull-legs-w1-d0', source: 'coach', doneDates: [], skipDates: [] });
  });

  it('leaves out an event that is not one of that program\'s sessions', () => {
    const r = useScheduleStore.getState().setProgramEvents('push-pull-legs', [
      record('evt-1'), record('prog-upper-lower-strength-w1-d0'), null, { id: 'prog-push-pull-legs-w1-d1' }, record('prog-push-pull-legs-w1-d2'),
    ]);
    expect(r.added).toBe(1);
    expect(events().map((e) => e.id)).toEqual(['prog-push-pull-legs-w1-d2']);
  });

  it('keeps them as the coach\'s, whatever the record said', () => {
    useScheduleStore.getState().setProgramEvents('push-pull-legs', [record('prog-push-pull-legs-w1-d0', { source: 'user' })]);
    expect(events()[0].source).toBe('coach');
  });

  it('adds nothing for nothing', () => {
    expect(useScheduleStore.getState().setProgramEvents('push-pull-legs', undefined)).toEqual({ added: 0, moved: 0, same: 0, removed: 0, skippedDone: 0 });
    expect(events()).toEqual([]);
  });

  it('does not write when nothing changes', () => {
    useScheduleStore.getState().setProgramEvents('push-pull-legs', [record('prog-push-pull-legs-w1-d0')]);
    const before = events();
    useScheduleStore.getState().setProgramEvents('push-pull-legs', [record('prog-push-pull-legs-w1-d0')]);
    expect(events()).toBe(before);
  });
});
