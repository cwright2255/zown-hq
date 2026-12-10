// What happens when the person says yes to a swap (services/coachActionService.js), against the real program changes and the real calendar.
// Phone reminders, Firebase and the other stores the Coach writes to are stood in for. jest.global-setup.js pins America/New_York.
// "Now" is Monday 7 December 2026, 6:00 AM.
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

import { executeCoachActions } from '../services/coachActionService';
import { normalizeActions } from '../lib/coachActions';
import { emptyChanges, setSwap, swapsOf, applyChanges } from '../lib/programChanges';
import { programNotesUpdates } from '../lib/programSchedule';
import { useScheduleStore } from '../store/scheduleStore';
import { useProgramChangesStore } from '../store/programChangesStore';
import { getProgram } from '../data/workoutPrograms';

const NOW = new Date(2026, 11, 7, 6, 0);
const at = (day, hour = 7, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
const user = { uid: 'u1' };
const PROGRAM = getProgram('push-pull-legs');
const session = (id, week, dayIndex, o = {}) => ({
  id, title: `Push Pull Powerhouse: ${PROGRAM.weeks[week - 1].days[dayIndex].day}, Week ${week}`, kind: 'workout', start: at(8 + dayIndex), notes: '', workoutId: null, repeat: null,
  remindMinutes: 0, doneDates: [], skipDates: [], source: 'coach', inviteId: null, host: null, updatedAt: at(1), ...o,
});
const notesOf = (week, dayIndex, changes = emptyChanges()) => programNotesUpdates(applyChanges(PROGRAM, changes), [{ id: `prog-push-pull-legs-w${week}-d${dayIndex}`, notes: '', doneDates: [] }])[0].notes;
const CALENDAR = () => [
  session('prog-push-pull-legs-w1-d0', 1, 0, { notes: notesOf(1, 0) }),
  session('prog-push-pull-legs-w1-d1', 1, 1, { notes: notesOf(1, 1) }),
  session('prog-push-pull-legs-w2-d1', 2, 1, { notes: notesOf(2, 1) }),
  session('prog-push-pull-legs-w3-d1', 3, 1, { notes: notesOf(3, 1), doneDates: ['2026-12-20'] }),
  { ...session('dentist', 1, 0), id: 'dentist', title: 'Dentist', kind: 'other', source: 'user', notes: 'Bring forms' },
];
const events = () => useScheduleStore.getState().events;
const byId = (id) => events().find((e) => e.id === id);
const changes = () => useProgramChangesStore.getState().changes;
// What is held for a program as { dayIndex: { original: replacement } }.
const held = (programId = 'push-pull-legs') => swapsOf(changes(), programId).reduce((all, s) => ({ ...all, [s.dayIndex]: { ...all[s.dayIndex], [s.original]: s.replacement } }), {});
const swap = (o = {}) => ({ programId: 'push-pull-legs', day: 'Pull', replace: 'Pull-Up', with: 'Lat Pulldown', ...o });
const plan = (...swaps) => normalizeActions([{ type: 'swap_exercise', swaps }], { now: NOW, user, programChanges: changes() }).actions;

const realSetEventNotes = useScheduleStore.getState().setEventNotes;
let warn;
beforeAll(() => new Promise((resolve) => setTimeout(resolve, 20)));
beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.clearAllMocks();
  global.__calendarSwitch = true;
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  useScheduleStore.setState({ events: CALENDAR(), setEventNotes: realSetEventNotes });
  useProgramChangesStore.setState({ changes: emptyChanges(), updatedAt: '', syncUid: null });
});
afterEach(() => { jest.useRealTimers(); warn.mockRestore(); });

describe('saying yes to a swap', () => {
  it('puts the exercise in the program for every week, and keeps the program\'s own sets and reps', async () => {
    const result = await executeCoachActions(plan(swap()), user);
    expect(result.message).toBe('Done - I swapped 1 exercise in your training program.');
    expect(result.failures).toEqual([]);
    expect(result.links).toEqual([{ label: 'Open Push Pull Powerhouse', route: '/workout/program/push-pull-legs' }]);
    expect(held()).toEqual({ 1: { 'Pull-Up': 'Lat Pulldown' } });
    const mine = applyChanges(PROGRAM, changes());
    [0, 4, 8].forEach((w) => {
      const lift = mine.weeks[w].days[1].exercises.find((e) => e.name === 'Lat Pulldown');
      const was = PROGRAM.weeks[w].days[1].exercises.find((e) => e.name === 'Pull-Up');
      expect(lift).toMatchObject({ sets: was.sets, reps: was.reps, swappedFrom: 'Pull-Up' });
    });
    expect(PROGRAM.weeks[0].days[1].exercises.some((e) => e.name === 'Lat Pulldown')).toBe(false);
  });

  it('counts each swap, and says so for more than one', async () => {
    const result = await executeCoachActions(plan(swap(), swap({ replace: 'Barbell Curl', with: 'Dumbbell Curl' }), swap({ day: 'Push', replace: 'Bench Press', with: 'Dumbbell Bench Press' })), user);
    expect(result.message).toBe('Done - I swapped 3 exercises in your training program.');
    expect(held()).toEqual({ 0: { 'Bench Press': 'Dumbbell Bench Press' }, 1: { 'Pull-Up': 'Lat Pulldown', 'Barbell Curl': 'Dumbbell Curl' } });
    expect(useProgramChangesStore.getState().updatedAt).not.toBe('');
  });

  it('puts an exercise back when the swap is undone, and the program is as it was', async () => {
    await executeCoachActions(plan(swap()), user);
    const result = await executeCoachActions(plan(swap({ replace: 'Lat Pulldown', with: 'Pull-Up' })), user);
    expect(result.message).toBe('Done - I put 1 exercise back in your training program.');
    expect(changes()).toEqual(emptyChanges());
    expect(applyChanges(PROGRAM, changes())).toBe(PROGRAM);
  });

  it('says both when one answer swaps one thing and puts another back', async () => {
    await executeCoachActions(plan(swap()), user);
    const both = plan(swap({ replace: 'Lat Pulldown', with: 'Pull-Up' }), swap({ replace: 'Barbell Curl', with: 'Dumbbell Curl' }));
    const result = await executeCoachActions(both, user);
    expect(result.message).toBe('Done - I swapped 1 exercise and put 1 exercise back in your training program.');
    expect(held()).toEqual({ 1: { 'Barbell Curl': 'Dumbbell Curl' } });
  });

  it('takes a swap from a second swap on the same day, with the original kept under its own name', async () => {
    await executeCoachActions(plan(swap()), user);
    await executeCoachActions(plan(swap({ replace: 'Lat Pulldown', with: 'Chin-Up' })), user);
    expect(held()).toEqual({ 1: { 'Pull-Up': 'Chin-Up' } });
  });

  it('does the steps of a swap that is changed again in the same answer, in order', async () => {
    const result = await executeCoachActions(plan(swap(), swap({ replace: 'Lat Pulldown', with: 'Chin-Up' })), user);
    expect(result.message).toBe('Done - I swapped 2 exercises in your training program.');
    expect(held()).toEqual({ 1: { 'Pull-Up': 'Chin-Up' } });
  });

  it('keeps a swap in more than one program apart, and links each', async () => {
    const both = normalizeActions([{ type: 'swap_exercise', swaps: [swap(), { programId: 'upper-lower-strength', day: 'Upper B', replace: 'Pull-Up', with: 'Lat Pulldown' }] }], { now: NOW, user }).actions;
    expect(both[0].swaps).toHaveLength(2);
    const result = await executeCoachActions(both, user);
    expect(result.message).toBe('Done - I swapped 2 exercises in your training programs.');
    expect(result.links.map((l) => l.route)).toEqual(['/workout/program/push-pull-legs', '/workout/program/upper-lower-strength']);
    expect(Object.keys(changes().swaps).sort()).toEqual(['push-pull-legs', 'upper-lower-strength']);
    expect(held('upper-lower-strength')).toEqual({ 2: { 'Pull-Up': 'Lat Pulldown' } });
  });
});

describe('a day that changed since the card was made', () => {
  it('skips a swap whose exercise is no longer there, does the others, and says how many were skipped', async () => {
    const proposed = plan(swap(), swap({ replace: 'Barbell Curl', with: 'Dumbbell Curl' }));
    // the person swapped the Pull-Up themselves while the card was on screen
    useProgramChangesStore.getState().swap('push-pull-legs', 1, 'Pull-Up', 'Chin-Up');
    const result = await executeCoachActions(proposed, user);
    expect(result.message).toBe('Done - I swapped 1 exercise in your training program (1 other swap could not be made, because that day had changed).');
    expect(held()).toEqual({ 1: { 'Pull-Up': 'Chin-Up', 'Barbell Curl': 'Dumbbell Curl' } });
    expect(result.failures).toEqual([]);
  });

  it('skips a swap whose new exercise has since come to the day by another way', async () => {
    const proposed = plan(swap());
    useProgramChangesStore.getState().swap('push-pull-legs', 1, 'Barbell Curl', 'Lat Pulldown');
    const result = await executeCoachActions(proposed, user);
    expect(result.failures).toEqual(['swap_exercise']);
    expect(held()).toEqual({ 1: { 'Barbell Curl': 'Lat Pulldown' } });
  });

  it('reports a failure, and changes nothing, when none of the swaps can be made', async () => {
    const proposed = plan(swap());
    useProgramChangesStore.getState().swap('push-pull-legs', 1, 'Pull-Up', 'Chin-Up');
    const before = changes();
    const result = await executeCoachActions(proposed, user);
    expect(result.failures).toEqual(['swap_exercise']);
    expect(result.message).toBe("Sorry, I couldn't save that. Nothing was changed - please try again.");
    expect(changes()).toBe(before);
    expect(result.links).toEqual([]);
  });

  it('skips a swap of an exercise that is there now but came from another one, though it would fit', async () => {
    useProgramChangesStore.getState().swap('push-pull-legs', 1, 'Barbell Curl', 'Cable Curl');
    const proposed = plan(swap({ replace: 'Cable Curl', with: 'Dumbbell Curl' }));
    expect(proposed[0].swaps[0]).toMatchObject({ original: 'Barbell Curl', from: 'Cable Curl', to: 'Dumbbell Curl' });
    // before they said yes: the Barbell Curl went back, and Hammer Curl was swapped for the Cable Curl
    useProgramChangesStore.getState().restore('push-pull-legs', 1, 'Barbell Curl');
    useProgramChangesStore.getState().swap('push-pull-legs', 1, 'Hammer Curl', 'Cable Curl');
    const result = await executeCoachActions(proposed, user);
    expect(result.failures).toEqual(['swap_exercise']);
    expect(held()).toEqual({ 1: { 'Hammer Curl': 'Cable Curl' } });
  });

  it('is not fooled by a swap for a program the app does not have', async () => {
    const result = await executeCoachActions([{ type: 'swap_exercise', swaps: [{ programId: 'kettlebell', programTitle: 'X', dayIndex: 0, dayName: 'A', original: 'Pull-Up', from: 'Pull-Up', to: 'Lat Pulldown', restores: false }] }], user);
    expect(result.failures).toEqual(['swap_exercise']);
    expect(changes()).toEqual(emptyChanges());
  });

  it('does not take a swap whose exercise is not on that day, however the action reads', async () => {
    const result = await executeCoachActions([{ type: 'swap_exercise', swaps: [{ programId: 'push-pull-legs', programTitle: 'P', dayIndex: 0, dayName: 'Push', original: 'Pull-Up', from: 'Pull-Up', to: 'Lat Pulldown', restores: false }] }], user);
    expect(result.failures).toEqual(['swap_exercise']);
    expect(changes()).toEqual(emptyChanges());
  });

  it('does not let a swap for the wrong day through: the day it was made for is the day it goes on', async () => {
    const [action] = plan(swap());
    const moved = { ...action, swaps: [{ ...action.swaps[0], dayIndex: 2 }] };
    const result = await executeCoachActions([moved], user);
    expect(result.failures).toEqual(['swap_exercise']);
    expect(changes()).toEqual(emptyChanges());
  });
});

describe('the sessions of that program already on the calendar', () => {
  it('have their notes brought in step, for every week that is there', async () => {
    const result = await executeCoachActions(plan(swap()), user);
    expect(result.failures).toEqual([]);
    ['prog-push-pull-legs-w1-d1', 'prog-push-pull-legs-w2-d1'].forEach((id) => {
      expect(byId(id).notes).toContain('Lat Pulldown');
      expect(byId(id).notes).not.toContain('Pull-Up');
      expect(byId(id).updatedAt).not.toBe(at(1));
    });
    expect(byId('prog-push-pull-legs-w1-d1').notes).toBe(notesOf(1, 1, changes()));
  });

  it('leave a session already done as it was, as a record of what was done', async () => {
    const before = byId('prog-push-pull-legs-w3-d1');
    await executeCoachActions(plan(swap()), user);
    expect(byId('prog-push-pull-legs-w3-d1')).toBe(before);
    expect(byId('prog-push-pull-legs-w3-d1').notes).toContain('Pull-Up');
  });

  it('leave other days, other events and everything but the notes alone', async () => {
    const dayOne = byId('prog-push-pull-legs-w1-d0');
    const dentist = byId('dentist');
    await executeCoachActions(plan(swap()), user);
    expect(byId('prog-push-pull-legs-w1-d0')).toBe(dayOne);
    expect(byId('dentist')).toBe(dentist);
    const pull = byId('prog-push-pull-legs-w1-d1');
    expect(pull).toMatchObject({ title: 'Push Pull Powerhouse: Pull, Week 1', start: at(9), source: 'coach', kind: 'workout', doneDates: [], skipDates: [] });
  });

  it('go back to the program\'s own list when the exercise is put back', async () => {
    const before = byId('prog-push-pull-legs-w1-d1').notes;
    await executeCoachActions(plan(swap()), user);
    expect(byId('prog-push-pull-legs-w1-d1').notes).not.toBe(before);
    await executeCoachActions(plan(swap({ replace: 'Lat Pulldown', with: 'Pull-Up' })), user);
    expect(byId('prog-push-pull-legs-w1-d1').notes).toBe(before);
  });

  it('are not touched by a swap in another program', async () => {
    const before = events();
    const other = normalizeActions([{ type: 'swap_exercise', swaps: [{ programId: 'upper-lower-strength', day: 'Upper B', replace: 'Pull-Up', with: 'Lat Pulldown' }] }], { now: NOW, user }).actions;
    expect(other).toHaveLength(1);
    expect((await executeCoachActions(other, user)).failures).toEqual([]);
    expect(held('upper-lower-strength')).toEqual({ 2: { 'Pull-Up': 'Lat Pulldown' } });
    expect(events()).toBe(before);
  });

  it('do not hold the swap back when there are none on the calendar, or the calendar switch is off', async () => {
    useScheduleStore.setState({ events: [] });
    expect((await executeCoachActions(plan(swap()), user)).message).toBe('Done - I swapped 1 exercise in your training program.');
    useProgramChangesStore.setState({ changes: emptyChanges() });
    global.__calendarSwitch = false;
    useScheduleStore.setState({ events: CALENDAR() });
    const result = await executeCoachActions(plan(swap()), user);
    expect(result.message).toBe('Done - I swapped 1 exercise in your training program.');
    expect(held()).toEqual({ 1: { 'Pull-Up': 'Lat Pulldown' } });
  });

  it('do not turn a swap that was made into one reported as lost, when their notes cannot be refreshed', async () => {
    useScheduleStore.setState({ setEventNotes: () => { throw new Error('store broke'); } });
    const result = await executeCoachActions(plan(swap()), user);
    expect(held()).toEqual({ 1: { 'Pull-Up': 'Lat Pulldown' } });
    expect(result.failures).toEqual([]);
    expect(result.message).toBe('Done - I swapped 1 exercise in your training program.');
    expect(warn).toHaveBeenCalledWith('[coachActions] calendar notes not refreshed:', 'store broke');
  });
});

describe('a swap set beside the other things the Coach does', () => {
  it('is one of the things said, in the order they were made', async () => {
    const actions = normalizeActions([
      { type: 'swap_exercise', swaps: [swap()] },
      { type: 'log_water', glasses: 1 },
    ], { now: NOW, user }).actions;
    expect(actions.map((a) => a.type)).toEqual(['log_water', 'swap_exercise']);
    useScheduleStore.setState({ events: CALENDAR() });
    const result = await executeCoachActions(actions, user);
    expect(result.message).toMatch(/^Done - I added 1 glass of water to today and swapped 1 exercise in your training program\.$/);
  });
});

describe('the sets of swaps of one program', () => {
  it('are made from the swaps the model proposed, never from the rest of what the model wrote', async () => {
    const [action] = plan(swap());
    const result = await executeCoachActions([{ ...action, extra: 'ignore', swaps: [{ ...action.swaps[0], sets: 99, evil: true }] }], user);
    expect(result.failures).toEqual([]);
    expect(JSON.stringify(changes())).not.toContain('99');
    expect(JSON.stringify(changes())).not.toContain('evil');
    expect(setSwap(emptyChanges(), 'push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown')).toEqual(changes());
  });
});
