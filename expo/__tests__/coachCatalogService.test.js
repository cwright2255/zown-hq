// What the coach's programs and recipes message (services/coachSnapshotService.js buildCatalogFromStores) is read from, and what the calendar
// planning reads (readPlanningContext): the saved recipes and the finished workouts, and nothing else the app keeps about the person.
jest.mock('../src/config/firebase', () => ({ db: {}, functions: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../services/rookService', () => ({ rookService: {} }));
jest.mock('../services/appleHealthService', () => ({ appleHealthService: {} }));
jest.mock('expo-location', () => ({}), { virtual: true });
jest.mock('../services/fastingService', () => ({ getActiveFast: jest.fn(), getFastHistory: jest.fn() }));

import {
  buildCatalogFromStores, buildCalendarChangeFromStores, buildSnapshotFromStores, loadSnapshotSources, readPlanningContext,
} from '../services/coachSnapshotService';
import { useRecipeStore } from '../store/recipeStore';
import { useWorkoutStore } from '../store/workoutStore';
import { useScheduleStore } from '../store/scheduleStore';
import { useWeightLogStore } from '../store/weightLogStore';
import { useGoalsStore } from '../store/goalsStore';
import { useNutritionStore } from '../store/nutritionStore';
import { useHealthStore } from '../store/healthStore';
import { useBodyCompositionStore } from '../store/bodyCompositionStore';
import { useRunningStore } from '../store/runningStore';
import { useHikingStore } from '../store/hikingStore';
import { useProgramChangesStore } from '../store/programChangesStore';
import { useTrainingFeedbackStore } from '../store/trainingFeedbackStore';
import { emptyChanges, setSwap } from '../lib/programChanges';
import { emptyFeedback, excludeExercise } from '../lib/trainingFeedback';

const SECRET = 'PRIVATE-91c2';

// The user store finishes loading on a timer once the file is imported; let that happen before the tests run.
beforeAll(() => new Promise((resolve) => setTimeout(resolve, 20)));
beforeEach(() => {
  useRecipeStore.setState({ savedRecipes: [] });
  useWorkoutStore.setState({ completedWorkouts: [] });
  useScheduleStore.setState({ events: [] });
  useProgramChangesStore.setState({ changes: emptyChanges(), updatedAt: '', syncUid: null });
  useTrainingFeedbackStore.setState({ feedback: emptyFeedback() });
});

describe('what it is read from', () => {
  it('is the saved recipes and the finished workouts, fresh each time', () => {
    useRecipeStore.setState({ savedRecipes: [{ id: 'r1', name: 'Turkey Chili', category: 'dinner', servings: 6, calories: 410 }] });
    useWorkoutStore.setState({ completedWorkouts: [{ programId: 'push-pull-legs', programWeek: 1, programDay: 0 }] });
    const first = buildCatalogFromStores({ calendar: true }).content;
    expect(first).toContain('Turkey Chili (dinner, 6 servings, per serving 410 kcal)');
    expect(first).toContain('Now in week 1 of 9, 1 of 27 sessions finished.');
    useRecipeStore.setState({ savedRecipes: [] });
    expect(buildCatalogFromStores({ calendar: true }).content).not.toContain('Turkey Chili');
  });

  it('has the programs even before any recipe or workout is loaded', () => {
    const m = buildCatalogFromStores();
    expect(m.role).toBe('system');
    expect(m.content).toContain('Push Pull Powerhouse (id push-pull-legs)');
  });

  it('is left out, not thrown, when a store cannot be read', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const read = jest.spyOn(useRecipeStore, 'getState').mockImplementation(() => { throw new Error('broken'); });
    expect(buildCatalogFromStores()).toBeNull();
    expect(warn).toHaveBeenCalled();
    read.mockRestore();
    warn.mockRestore();
    expect(buildCatalogFromStores()).not.toBeNull();
  });

  it('gives the planning context what it can when a store cannot be read', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const read = jest.spyOn(useScheduleStore, 'getState').mockImplementation(() => { throw new Error('broken'); });
    expect(readPlanningContext().calendarEvents).toEqual([]);
    read.mockRestore();
    warn.mockRestore();
  });

  it('tells the coach the exercises the person swapped, so it talks about the program they have', () => {
    useProgramChangesStore.setState({ changes: setSwap(emptyChanges(), 'push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown') });
    const text = buildCatalogFromStores().content;
    expect(text).toContain('Pull (Deadlift, Lat Pulldown (swapped from Pull-Up), Bent-Over Row');
    useProgramChangesStore.setState({ changes: emptyChanges() });
    expect(buildCatalogFromStores().content).toContain('Pull (Deadlift, Pull-Up, Bent-Over Row');
  });

  it('follows the calendar switch it is given', () => {
    expect(buildCatalogFromStores({ calendar: false }).content).not.toContain('schedule_program');
    expect(buildCatalogFromStores({ calendar: true }).content).toContain('schedule_program');
  });
});

describe('what the person keeps about themselves does not go into it', () => {
  it('has none of the weight, goals, meals, health readings or body scans, or the sensitive part of the profile', () => {
    useWeightLogStore.setState({ logs: [{ id: 'w1', weight: 187.25, date: '2026-12-01', note: SECRET }] });
    useGoalsStore.setState({ goals: [{ id: 'g1', title: `${SECRET} goal`, target: 180, unit: 'lb', current: 187 }] });
    useNutritionStore.setState({ meals: [{ id: 'm1', date: '2026-12-07', name: SECRET, foods: [{ name: SECRET, calories: 1234 }] }] });
    useHealthStore.setState({ rookRecovery: { restingHeartRate: 53, hrv: 77, sleepHours: 6.5, source: SECRET } });
    useBodyCompositionStore.setState({ scans: [{ id: 's1', bodyFat: 17.7, date: '2026-12-01', note: SECRET }] });
    useRecipeStore.setState({ savedRecipes: [{ id: 'r1', name: 'Plain Rice', notes: SECRET, ingredients: [SECRET] }] });
    useWorkoutStore.setState({ completedWorkouts: [{ programId: 'push-pull-legs', programWeek: 1, programDay: 0, weightKg: 83.1, notes: SECRET, avgHeartRate: 161 }] });
    const catalog = buildCatalogFromStores({ calendar: true }).content;
    [SECRET, '187', '1234', '77', '17.7', '83.1', '161'].forEach((v) => expect(catalog).not.toContain(v));
    // ... while the snapshot, which is meant to have them, does: so the check above is looking at the right things
    const user = { uid: 'u1', name: 'Cj', weightKg: 85, injuries: [SECRET] };
    expect(buildSnapshotFromStores(user, new Date(2026, 11, 7, 12, 0)).content).toMatch(/187/);
  });
});

describe('the planning context', () => {
  it('is the finished workouts and the events on the calendar, as they are now', () => {
    const workouts = [{ programId: 'push-pull-legs', programWeek: 2, programDay: 1 }];
    const events = [{ id: 'e1', title: 'Dentist', start: new Date(2026, 11, 9, 9, 0).toISOString() }];
    useWorkoutStore.setState({ completedWorkouts: workouts });
    useScheduleStore.setState({ events });
    expect(readPlanningContext()).toEqual({
      completedWorkouts: workouts, calendarEvents: events, lastWeightKg: null, programChanges: emptyChanges(), excluded: [],
    });
    useScheduleStore.setState({ events: [] });
    expect(readPlanningContext().calendarEvents).toEqual([]);
  });

  it('has the exercises already swapped in the programs and the exercises ruled out, so a new swap is checked against them', () => {
    const changes = setSwap(emptyChanges(), 'push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    useProgramChangesStore.setState({ changes });
    useTrainingFeedbackStore.setState({ feedback: excludeExercise(emptyFeedback(), 'barbell-bench-press', { name: 'Barbell Bench Press' }, new Date(2026, 11, 7)) });
    const context = readPlanningContext();
    expect(context.programChanges).toEqual(changes);
    expect(context.excluded).toEqual(['barbell-bench-press']);
  });

  it('has none of them when those stores cannot be read', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const a = jest.spyOn(useProgramChangesStore, 'getState').mockImplementation(() => { throw new Error('broken'); });
    const b = jest.spyOn(useTrainingFeedbackStore, 'getState').mockImplementation(() => { throw new Error('broken'); });
    const context = readPlanningContext();
    expect(context.programChanges).toBeNull();
    expect(context.excluded).toEqual([]);
    a.mockRestore();
    b.mockRestore();
    warn.mockRestore();
  });

  it('has the last weight that was logged, so a new one can be compared with it', () => {
    useWeightLogStore.setState({ logs: [{ id: 'w1', weightKg: 85.2 }, { id: 'w2', weightKg: 83.9 }] });
    expect(readPlanningContext().lastWeightKg).toBe(83.9);
    useWeightLogStore.setState({ logs: [] });
    expect(readPlanningContext().lastWeightKg).toBeNull();
    useWeightLogStore.setState({ logs: [{ id: 'w3' }] });
    expect(readPlanningContext().lastWeightKg).toBeNull();
  });

  it('gives the last weight as nothing when the weight log cannot be read', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const read = jest.spyOn(useWeightLogStore, 'getState').mockImplementation(() => { throw new Error('broken'); });
    expect(readPlanningContext().lastWeightKg).toBeNull();
    read.mockRestore();
    warn.mockRestore();
  });
});

describe('the calendar events the coach may change', () => {
  // Monday 7 December 2026, 6:00 AM.
  const NOW = new Date(2026, 11, 7, 6, 0);
  const at = (day, hour = 7) => new Date(2026, 11, day, hour, 0).toISOString();
  const event = (o) => ({
    id: 'e', title: 'Event', kind: 'workout', start: at(9), notes: '', workoutId: null, repeat: null, remindMinutes: 0,
    doneDates: [], skipDates: [], source: 'coach', inviteId: null, host: null, updatedAt: at(1), ...o,
  });
  beforeEach(() => {
    useRunningStore.setState({ runs: [] });
    useHikingStore.setState({ completedHikes: [] });
  });

  it('is the events on the calendar now, with the sessions that were missed', () => {
    useScheduleStore.setState({ events: [event({ id: 'later', title: 'Pull', start: at(9) }), event({ id: 'missed', title: 'Push', start: at(3) })] });
    const m = buildCalendarChangeFromStores({ now: NOW });
    expect(m.role).toBe('system');
    expect(m.content).toContain('Missed in the last 14 days');
    expect(m.content).toContain('id "missed" | "Push"');
    expect(m.content).toContain('id "later" | "Pull"');
    useScheduleStore.setState({ events: [] });
    expect(buildCalendarChangeFromStores({ now: NOW })).toBeNull();
  });

  it('counts a workout, run or hike logged that day as the session done, not missed', () => {
    useScheduleStore.setState({ events: [event({ id: 'a', start: at(3) }), event({ id: 'b', kind: 'run', start: at(4) }), event({ id: 'c', start: at(5) })] });
    useWorkoutStore.setState({ completedWorkouts: [{ completedAt: at(3, 18) }] });
    useRunningStore.setState({ runs: [{ startTime: at(4, 8) }] });
    const content = buildCalendarChangeFromStores({ now: NOW }).content;
    expect(content).not.toContain('id "a"');
    expect(content).not.toContain('id "b"');
    expect(content).toContain('id "c"');
  });

  it('follows the calendar switch it is given', () => {
    useScheduleStore.setState({ events: [event({ id: 'later' })] });
    expect(buildCalendarChangeFromStores({ calendar: false, now: NOW })).toBeNull();
    expect(buildCalendarChangeFromStores({ calendar: true, now: NOW })).not.toBeNull();
  });

  it('is left out, not thrown, when the calendar cannot be read', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const read = jest.spyOn(useScheduleStore, 'getState').mockImplementation(() => { throw new Error('broken'); });
    expect(buildCalendarChangeFromStores({ now: NOW })).toBeNull();
    expect(warn).toHaveBeenCalled();
    read.mockRestore();
    warn.mockRestore();
  });

  it('has none of what the person wrote in an event, a workout or a run, apart from the title', () => {
    useScheduleStore.setState({ events: [event({ id: 'a', title: 'Leg day', notes: SECRET, workoutId: SECRET, inviteId: SECRET })] });
    useWorkoutStore.setState({ completedWorkouts: [{ completedAt: at(2), notes: SECRET, avgHeartRate: 161 }] });
    const content = buildCalendarChangeFromStores({ now: NOW }).content;
    expect(content).toContain('Leg day');
    [SECRET, '161'].forEach((v) => expect(content).not.toContain(v));
  });
});

describe('loading what the coach reads', () => {
  it('loads the saved recipes along with the rest, so they are there to be told', async () => {
    const calls = [];
    const loader = (name) => jest.fn(async () => { calls.push(name); });
    useWeightLogStore.setState({ loadLogs: loader('weight') });
    useBodyCompositionStore.setState({ loadScans: loader('scans') });
    useGoalsStore.setState({ loadGoals: loader('goals') });
    useRecipeStore.setState({ loadRecipes: loader('recipes') });
    await loadSnapshotSources('u1');
    expect(calls.sort()).toEqual(['goals', 'recipes', 'scans', 'weight']);
  });
});
