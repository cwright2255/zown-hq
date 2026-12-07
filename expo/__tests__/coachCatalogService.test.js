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

import { buildCatalogFromStores, buildSnapshotFromStores, loadSnapshotSources, readPlanningContext } from '../services/coachSnapshotService';
import { useRecipeStore } from '../store/recipeStore';
import { useWorkoutStore } from '../store/workoutStore';
import { useScheduleStore } from '../store/scheduleStore';
import { useWeightLogStore } from '../store/weightLogStore';
import { useGoalsStore } from '../store/goalsStore';
import { useNutritionStore } from '../store/nutritionStore';
import { useHealthStore } from '../store/healthStore';
import { useBodyCompositionStore } from '../store/bodyCompositionStore';

const SECRET = 'PRIVATE-91c2';

// The user store finishes loading on a timer once the file is imported; let that happen before the tests run.
beforeAll(() => new Promise((resolve) => setTimeout(resolve, 20)));
beforeEach(() => {
  useRecipeStore.setState({ savedRecipes: [] });
  useWorkoutStore.setState({ completedWorkouts: [] });
  useScheduleStore.setState({ events: [] });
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
    expect(readPlanningContext()).toEqual({ completedWorkouts: workouts, calendarEvents: events });
    useScheduleStore.setState({ events: [] });
    expect(readPlanningContext().calendarEvents).toEqual([]);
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
