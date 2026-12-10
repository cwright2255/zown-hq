// What happens when the person says yes to a move, a delete or a log (services/coachActionService.js), against the real calendar and food diary.
// The weight log, the water count and the phone's reminders are stood in for, because they write to Firebase and to the phone. jest.global-setup.js
// pins America/New_York. "Now" is Monday 7 December 2026, 6:00 AM.
jest.mock('../src/config/firebase', () => ({ db: {}, functions: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../services/calendarReminders', () => ({
  askForReminderPermission: jest.fn(async () => true),
  reconcileReminders: jest.fn(async () => ({ scheduled: 3, blocked: false })),
}));
jest.mock('../services/rookService', () => ({ rookService: {} }));
jest.mock('../services/appleHealthService', () => ({ appleHealthService: {} }));
jest.mock('expo-location', () => ({}), { virtual: true });
jest.mock('../store/settingsStore', () => ({ useSettingsStore: { getState: () => ({ coachCanAddToCalendar: global.__calendarSwitch }) } }));

import { askForReminderPermission, reconcileReminders } from '../services/calendarReminders';
import { executeCoachActions } from '../services/coachActionService';
import { normalizeActions } from '../lib/coachActions';
import { useScheduleStore } from '../store/scheduleStore';
import { useNutritionStore } from '../store/nutritionStore';
import { useHealthStore } from '../store/healthStore';
import { useWeightLogStore } from '../store/weightLogStore';
import { useUserStore } from '../store/userStore';

const NOW = new Date(2026, 11, 7, 6, 0);
const at = (day, hour = 7, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
const user = { uid: 'u1' };
const base = (o) => ({
  id: 'e', title: 'Event', kind: 'workout', start: at(9), notes: '', workoutId: null, repeat: null, remindMinutes: 0,
  doneDates: [], skipDates: [], source: 'coach', inviteId: null, host: null, updatedAt: at(1), ...o,
});
const CALENDAR = () => [
  base({ id: 'prog-push-pull-legs-w1-d1', title: 'Push Pull Powerhouse: Pull, Week 1', notes: 'Week 1 of 9. Deadlift 3x8-10', start: at(9) }),
  base({ id: 'dentist', title: 'Dentist', kind: 'other', start: at(10, 14, 30), source: 'user', remindMinutes: 60, notes: 'Bring forms' }),
  base({ id: 'run', title: 'Morning run', kind: 'run', start: at(7), repeat: { every: 'week', days: [1, 3], until: null }, notes: '5k easy' }),
];
const events = () => useScheduleStore.getState().events;
const byId = (id) => events().find((e) => e.id === id);
const plan = (raw, o = {}) => normalizeActions(raw, { now: NOW, user, calendarEvents: events(), ...o }).actions;
const change = (...changes) => [{ type: 'calendar_change', changes }];

const realUpdateEvent = useScheduleStore.getState().updateEvent;
let warn;
let addGlass;
let addLog;
let saveProfile;
beforeAll(() => new Promise((resolve) => setTimeout(resolve, 20)));
beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.clearAllMocks();
  global.__calendarSwitch = true;
  askForReminderPermission.mockResolvedValue(true);
  reconcileReminders.mockResolvedValue({ scheduled: 3, blocked: false });
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  useScheduleStore.setState({ events: CALENDAR(), updateEvent: realUpdateEvent });
  useNutritionStore.setState({ meals: [], recentFoods: [] });
  addGlass = jest.fn();
  addLog = jest.fn(async (uid, weightKg) => ({ id: 'w1', weightKg }));
  saveProfile = jest.fn(async () => undefined);
  useHealthStore.setState({ addGlass });
  useWeightLogStore.setState({ addLog, logs: [] });
  useUserStore.setState({ user: { uid: 'u1', weightKg: 85 }, saveProfile });
});
afterEach(() => { jest.useRealTimers(); warn.mockRestore(); });

describe('moving an event', () => {
  it('puts it on the new day and time, and keeps everything else about it', async () => {
    const result = await executeCoachActions(plan(change({ eventId: 'dentist', do: 'move', date: '2026-12-14', time: '09:15' })), user);
    expect(result.message).toBe('Done - I moved 1 event on your calendar.');
    expect(result.links).toEqual([{ label: 'Open Calendar', route: '/calendar' }]);
    expect(result.failures).toEqual([]);
    expect(byId('dentist')).toMatchObject({ title: 'Dentist', kind: 'other', start: at(14, 9, 15), notes: 'Bring forms', remindMinutes: 60, source: 'user' });
    expect(events()).toHaveLength(3);
  });

  it('keeps a training session\'s own id, so asking for the program again can find it', async () => {
    await executeCoachActions(plan(change({ eventId: 'prog-push-pull-legs-w1-d1', do: 'move', date: '2026-12-10' })), user);
    expect(byId('prog-push-pull-legs-w1-d1').start).toBe(at(10));
    expect(byId('prog-push-pull-legs-w1-d1').source).toBe('coach');
    expect(byId('prog-push-pull-legs-w1-d1').title).toBe('Push Pull Powerhouse: Pull, Week 1');
  });

  it('moves one day of a repeat: that day comes off the repeat and one event is added on the new day', async () => {
    await executeCoachActions(plan(change({ eventId: 'run', on: '2026-12-09', do: 'move', date: '2026-12-10', time: '06:30' })), user);
    expect(byId('run').skipDates).toEqual(['2026-12-09']);
    expect(byId('run').repeat).toEqual({ every: 'week', days: [1, 3], until: null });
    const added = events().filter((e) => e.id !== 'run' && e.title === 'Morning run');
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ kind: 'run', start: at(10, 6, 30), notes: '5k easy', remindMinutes: 0, source: 'coach', repeat: null });
    expect(events()).toHaveLength(4);
  });

  it('keeps the workout a session is linked to when one day of it is moved', async () => {
    useScheduleStore.setState({ events: CALENDAR().map((e) => (e.id === 'run' ? { ...e, workoutId: 'saved-run' } : e)) });
    await executeCoachActions(plan(change({ eventId: 'run', on: '2026-12-09', do: 'move', date: '2026-12-10' })), user);
    expect(events().find((e) => e.id !== 'run' && e.title === 'Morning run').workoutId).toBe('saved-run');
  });

  it('counts a move the calendar would not save as one that could not be made, and does the rest', async () => {
    useScheduleStore.setState({ updateEvent: jest.fn(() => ({ ok: false })) });
    const result = await executeCoachActions(plan([{ type: 'calendar_change', changes: [{ eventId: 'dentist', do: 'move', date: '2026-12-14' }, { eventId: 'prog-push-pull-legs-w1-d1', do: 'delete' }] }]), user);
    expect(result.message).toBe('Done - I removed 1 event on your calendar (1 other change could not be made, because the event was no longer there or could not be saved).');
    expect(byId('dentist').start).toBe(at(10, 14, 30));
    expect(byId('prog-push-pull-legs-w1-d1')).toBeUndefined();
  });

  it('is a failure when the only move could not be saved', async () => {
    useScheduleStore.setState({ updateEvent: jest.fn(() => ({ ok: false })) });
    const result = await executeCoachActions(plan(change({ eventId: 'dentist', do: 'move', date: '2026-12-14' })), user);
    expect(result.failures).toEqual(['calendar_change']);
    expect(askForReminderPermission).not.toHaveBeenCalled();
  });

  it('does not ask for permission when the reminder of the new time has already gone by, but still updates the reminders', async () => {
    // 6:30 AM today with a reminder an hour before: that was 5:30, and it is 6:00 now.
    await executeCoachActions(plan(change({ eventId: 'dentist', do: 'move', date: '2026-12-07', time: '06:30' })), user);
    expect(askForReminderPermission).not.toHaveBeenCalled();
    expect(reconcileReminders).toHaveBeenCalledTimes(1);
  });

  it('asks the phone for permission to remind, then brings the reminders up to date, when the new time has one ahead', async () => {
    await executeCoachActions(plan(change({ eventId: 'dentist', do: 'move', date: '2026-12-14' })), user);
    expect(askForReminderPermission).toHaveBeenCalledTimes(1);
    expect(reconcileReminders).toHaveBeenCalledTimes(1);
    expect(reconcileReminders.mock.invocationCallOrder[0]).toBeGreaterThan(askForReminderPermission.mock.invocationCallOrder[0]);
  });

  it('does not ask for permission for an event with no reminder, but still updates the reminders', async () => {
    useScheduleStore.setState({ events: CALENDAR().map((e) => (e.id === 'dentist' ? { ...e, remindMinutes: null } : e)) });
    await executeCoachActions(plan(change({ eventId: 'dentist', do: 'move', date: '2026-12-14' })), user);
    expect(askForReminderPermission).not.toHaveBeenCalled();
    expect(reconcileReminders).toHaveBeenCalledTimes(1);
  });

  it('says when the phone\'s notifications are off', async () => {
    reconcileReminders.mockResolvedValue({ scheduled: 0, blocked: true });
    const result = await executeCoachActions(plan(change({ eventId: 'dentist', do: 'move', date: '2026-12-14' })), user);
    expect(result.message).toMatch(/Notifications are off for ZOWN/);
  });

  it('does not mention notifications being off when the event has no reminder anyway', async () => {
    reconcileReminders.mockResolvedValue({ scheduled: 0, blocked: true });
    useScheduleStore.setState({ events: CALENDAR().map((e) => (e.id === 'dentist' ? { ...e, remindMinutes: null } : e)) });
    const result = await executeCoachActions(plan(change({ eventId: 'dentist', do: 'move', date: '2026-12-14' })), user);
    expect(result.message).toBe('Done - I moved 1 event on your calendar.');
  });

  it('is still done when only the reminders could not be brought up to date', async () => {
    reconcileReminders.mockRejectedValue(new Error('no notifications'));
    const result = await executeCoachActions(plan(change({ eventId: 'dentist', do: 'move', date: '2026-12-14' })), user);
    expect(result.message).toBe('Done - I moved 1 event on your calendar.');
    expect(result.failures).toEqual([]);
    expect(byId('dentist').start).toBe(at(14, 14, 30));
  });
});

describe('deleting an event', () => {
  it('takes it off the calendar and leaves the rest', async () => {
    const result = await executeCoachActions(plan(change({ eventId: 'dentist', do: 'delete' })), user);
    expect(result.message).toBe('Done - I removed 1 event on your calendar.');
    expect(byId('dentist')).toBeUndefined();
    expect(events().map((e) => e.id).sort()).toEqual(['prog-push-pull-legs-w1-d1', 'run']);
  });

  it('takes one day off a repeat, and the repeat stays', async () => {
    await executeCoachActions(plan(change({ eventId: 'run', on: '2026-12-09', do: 'delete' })), user);
    expect(byId('run')).toBeDefined();
    expect(byId('run').skipDates).toEqual(['2026-12-09']);
  });

  it('takes all of a repeat only when that is what was asked', async () => {
    await executeCoachActions(plan(change({ eventId: 'run', all: true, do: 'delete' })), user);
    expect(byId('run')).toBeUndefined();
    expect(events()).toHaveLength(2);
  });

  it('does not touch the reminders\' permission', async () => {
    await executeCoachActions(plan(change({ eventId: 'dentist', do: 'delete' })), user);
    expect(askForReminderPermission).not.toHaveBeenCalled();
    expect(reconcileReminders).toHaveBeenCalledTimes(1);
  });
});

describe('an event that changed after the card was shown', () => {
  it('is left alone and counted, and the rest is done', async () => {
    const actions = plan(change({ eventId: 'dentist', do: 'delete' }, { eventId: 'prog-push-pull-legs-w1-d1', do: 'move', date: '2026-12-10' }));
    useScheduleStore.getState().removeEvent('dentist');
    const result = await executeCoachActions(actions, user);
    expect(result.message).toBe('Done - I moved 1 event on your calendar (1 other change could not be made, because the event was no longer there or could not be saved).');
    expect(byId('prog-push-pull-legs-w1-d1').start).toBe(at(10));
    expect(result.failures).toEqual([]);
  });

  it('is a failure, with nothing changed, when none of them is there any more', async () => {
    const actions = plan(change({ eventId: 'dentist', do: 'delete' }));
    useScheduleStore.setState({ events: [] });
    const result = await executeCoachActions(actions, user);
    expect(result.failures).toEqual(['calendar_change']);
    expect(result.message).toBe("Sorry, I couldn't save that. Nothing was changed - please try again.");
  });

  it('does not take a day off a repeat that it is no longer on', async () => {
    const actions = plan(change({ eventId: 'run', on: '2026-12-09', do: 'delete' }));
    useScheduleStore.setState({ events: CALENDAR().map((e) => (e.id === 'run' ? { ...e, repeat: { every: 'week', days: [1], until: null } } : e)) });
    const result = await executeCoachActions(actions, user);
    expect(result.failures).toEqual(['calendar_change']);
    expect(byId('run').skipDates).toEqual([]);
  });
});

describe('with "Let the coach add to my calendar" off', () => {
  it('changes nothing on the calendar, even for a card that was already on screen, and says so', async () => {
    const actions = plan(change({ eventId: 'dentist', do: 'delete' }, { eventId: 'run', all: true, do: 'delete' }));
    global.__calendarSwitch = false;
    const result = await executeCoachActions(actions, user);
    expect(events()).toHaveLength(3);
    expect(result.message).toMatch(/I left your calendar alone because "Let the coach add to my calendar" is off in Settings\./);
    expect(reconcileReminders).not.toHaveBeenCalled();
  });

  it('still logs what is not the calendar, and says what it left alone', async () => {
    const actions = plan([...change({ eventId: 'dentist', do: 'delete' }), { type: 'log_water', glasses: 2 }]);
    global.__calendarSwitch = false;
    const result = await executeCoachActions(actions, user);
    expect(events()).toHaveLength(3);
    expect(addGlass).toHaveBeenCalledTimes(2);
    expect(result.message).toMatch(/^Done - I added 2 glasses of water to today\. I left your calendar alone/);
  });
});

describe('logging water', () => {
  it('adds each glass to today, for this person', async () => {
    const result = await executeCoachActions(plan([{ type: 'log_water', glasses: 3 }]), user);
    expect(addGlass).toHaveBeenCalledTimes(3);
    expect(addGlass).toHaveBeenCalledWith('u1');
    expect(result.message).toBe('Done - I added 3 glasses of water to today.');
    expect(result.links).toEqual([{ label: 'Open Nutrition', route: '/nutrition' }]);
  });

  it('says "glass" for one', async () => {
    const result = await executeCoachActions(plan([{ type: 'log_water', glasses: 1 }]), user);
    expect(result.message).toBe('Done - I added 1 glass of water to today.');
  });
});

describe('logging weight', () => {
  it('goes in the weight log in kilograms, on the profile, and is saved to the cloud, as on the Progress tab', async () => {
    const result = await executeCoachActions(plan([{ type: 'log_weight', weight: 180, unit: 'lb' }]), user);
    expect(addLog).toHaveBeenCalledWith('u1', 81.6);
    expect(useUserStore.getState().user.weightKg).toBe(81.6);
    await Promise.resolve();
    await Promise.resolve();
    expect(saveProfile).toHaveBeenCalledWith('u1');
    expect(result.message).toBe('Done - I logged your weight as 180 lb.');
    expect(result.links).toEqual([{ label: 'Open Progress', route: '/progress' }]);
  });

  it('is not saved to the cloud profile when nobody is signed in', async () => {
    const result = await executeCoachActions(plan([{ type: 'log_weight', weight: 82, unit: 'kg' }]), {});
    await Promise.resolve();
    await Promise.resolve();
    expect(result.failures).toEqual([]);
    expect(addLog).toHaveBeenCalledWith(undefined, 82);
    expect(saveProfile).not.toHaveBeenCalled();
  });

  it('is done even when the profile could not be saved to the cloud', async () => {
    saveProfile.mockRejectedValue(new Error('offline'));
    const result = await executeCoachActions(plan([{ type: 'log_weight', weight: 82, unit: 'kg' }]), user);
    await Promise.resolve();
    await Promise.resolve();
    expect(result.failures).toEqual([]);
    expect(addLog).toHaveBeenCalledWith('u1', 82);
  });

  it('is not recorded on the profile when the log could not be saved', async () => {
    addLog.mockRejectedValue(new Error('Not authenticated'));
    const result = await executeCoachActions(plan([{ type: 'log_weight', weight: 180, unit: 'lb' }]), user);
    expect(result.failures).toEqual(['log_weight']);
    expect(result.message).toBe("Sorry, I couldn't save that. Nothing was changed - please try again.");
    expect(useUserStore.getState().user.weightKg).toBe(85);
    expect(saveProfile).not.toHaveBeenCalled();
  });
});

describe('logging food', () => {
  const eggs = [
    { name: 'Scrambled eggs', meal: 'breakfast', calories: 220, protein: 14, carbs: 2, fat: 17 },
    { name: 'Toast', meal: 'breakfast', calories: 90, protein: 3, carbs: 15, fat: 1 },
    { name: 'Chicken salad', meal: 'lunch', date: '2026-12-06', calories: 450, protein: 40, carbs: 10, fat: 25 },
  ];

  it('goes in the food diary of that meal and day, as quick adds with the numbers that were on the card', async () => {
    const result = await executeCoachActions(plan([{ type: 'log_food', foods: eggs }]), user);
    expect(result.message).toBe('Done - I logged 3 foods in your food diary as an estimate.');
    expect(result.links).toEqual([{ label: 'Open Nutrition', route: '/nutrition' }]);
    const meals = useNutritionStore.getState().meals;
    const breakfast = meals.find((m) => m.id === 'breakfast' && m.date === '2026-12-07');
    expect(breakfast.foods.map((f) => f.name)).toEqual(['Scrambled eggs', 'Toast']);
    expect(breakfast.foods[0]).toMatchObject({ calories: 220, protein: 14, carbs: 2, fat: 17, quickAdd: true, source: 'ai_coach', quantity: 1 });
    expect(meals.find((m) => m.id === 'lunch' && m.date === '2026-12-06').foods[0].name).toBe('Chicken salad');
  });

  it('is not kept in the recent foods, and the day\'s total is what was on the card', async () => {
    await executeCoachActions(plan([{ type: 'log_food', foods: eggs }]), user);
    expect(useNutritionStore.getState().recentFoods).toEqual([]);
    expect(useNutritionStore.getState().getDailyNutrition('2026-12-07')).toMatchObject({ calories: 310, protein: 17, carbs: 17, fat: 18 });
  });

  it('adds to what is already in that meal', async () => {
    await executeCoachActions(plan([{ type: 'log_food', foods: [eggs[0]] }]), user);
    await executeCoachActions(plan([{ type: 'log_food', foods: [eggs[1]] }]), user);
    expect(useNutritionStore.getState().meals.filter((m) => m.id === 'breakfast')).toHaveLength(1);
    expect(useNutritionStore.getState().meals.find((m) => m.id === 'breakfast').foods).toHaveLength(2);
  });

  it('says "food" for one', async () => {
    const result = await executeCoachActions(plan([{ type: 'log_food', foods: [eggs[0]] }]), user);
    expect(result.message).toBe('Done - I logged 1 food in your food diary as an estimate.');
  });
});

describe('several things at once', () => {
  it('one that fails does not stop or undo the others, and the message says so', async () => {
    addLog.mockRejectedValue(new Error('offline'));
    const actions = plan([{ type: 'log_water', glasses: 2 }, { type: 'log_weight', weight: 180, unit: 'lb' }, ...change({ eventId: 'dentist', do: 'delete' })]);
    const result = await executeCoachActions(actions, user);
    expect(result.failures).toEqual(['log_weight']);
    expect(addGlass).toHaveBeenCalledTimes(2);
    expect(byId('dentist')).toBeUndefined();
    expect(result.message).toBe('Done - I added 2 glasses of water to today and removed 1 event on your calendar. Something went wrong with one part, so that part was not saved.');
  });

  it('has one link to each place', async () => {
    const actions = plan([{ type: 'log_water', glasses: 2 }, { type: 'log_food', foods: [{ name: 'Toast', meal: 'breakfast', calories: 90 }] }, ...change({ eventId: 'dentist', do: 'delete' })]);
    const result = await executeCoachActions(actions, user);
    expect(result.links).toEqual([{ label: 'Open Nutrition', route: '/nutrition' }, { label: 'Open Calendar', route: '/calendar' }]);
  });
});
