// The "how did that session feel?" card on the finished screen (app/workout/complete.jsx): only for a run that was a session of a
// running program, so the next session can follow it (lib/runningAdapt.js).
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('../src/config/firebase', () => ({ db: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('expo-router', () => ({
  useRouter: () => global.__router,
  useLocalSearchParams: () => global.__params,
}), { virtual: true });

function mockStore(key) {
  const hook = (select) => (select ? select(global[key]) : global[key]);
  hook.getState = () => global[key];
  return hook;
}
jest.mock('@/store/workoutStore', () => ({ useWorkoutStore: mockStore('__workouts') }));
jest.mock('@/store/userStore', () => ({ useUserStore: mockStore('__userStore') }));
jest.mock('@/store/badgeStore', () => ({ useBadgeStore: mockStore('__badges') }));
jest.mock('@/store/runningStore', () => ({ useRunningStore: mockStore('__running') }));
jest.mock('@/store/hikingStore', () => ({ useHikingStore: mockStore('__hiking') }));
jest.mock('@/store/communityStore', () => ({ useCommunityStore: mockStore('__community') }));
jest.mock('@/services/runShare', () => ({ shareRunToFeed: jest.fn(), shareErrorText: jest.fn() }));
jest.mock('@/services/hikeShare', () => ({ shareHikeToFeed: jest.fn(), hikeShareErrorText: jest.fn() }));

import WorkoutCompleteScreen from '../app/workout/complete';

const entry = (extra = {}) => ({
  runId: 'run-1', week: 2, sessionIndex: 1, at: '2026-06-05T12:00:00.000Z', fraction: 1, counted: true, felt: null, ...extra,
});

const open = (params, programProgress) => {
  global.__router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  global.__params = params;
  global.__workouts = { completedWorkouts: [{ caloriesBurned: 333, xpEarned: 50, duration: 1800, exercisesCompleted: 3, totalExercises: 4 }] };
  global.__userStore = { user: { uid: 'u1', displayName: 'Cj' } };
  global.__badges = { badges: [], loadBadges: jest.fn() };
  global.__running = {
    runs: [], programProgress, loadRuns: jest.fn(async () => undefined), markRunShared: jest.fn(), rateProgramSession: jest.fn(),
  };
  global.__hiking = { completedHikes: [], markHikeShared: jest.fn() };
  global.__community = { createPost: jest.fn(async () => 'post-1') };
  return render(<WorkoutCompleteScreen />);
};

describe('the "how did that session feel?" card', () => {
  const program = { c25k: { currentWeek: 2, completedSessionIndexes: [0, 1], history: [entry()] } };

  it('asks after a run that was a session of a program', () => {
    const utils = open({ type: 'run', runId: 'run-1' }, program);
    expect(utils.getByTestId('program-feel')).toBeTruthy();
    expect(utils.getByText('How did that session feel?')).toBeTruthy();
  });

  it('keeps the answer for that program and run, as that person', () => {
    const utils = open({ type: 'run', runId: 'run-1' }, program);
    fireEvent.press(utils.getByTestId('program-feel-hard'));
    expect(global.__running.rateProgramSession).toHaveBeenCalledWith('c25k', 'run-1', 'hard', 'u1');
  });

  it('does not ask after a free run', () => {
    expect(open({ type: 'run', runId: 'run-2' }, program).queryByTestId('program-feel')).toBeNull();
  });

  it('does not ask after a session that was ended early', () => {
    const early = { c25k: { currentWeek: 2, completedSessionIndexes: [0], history: [entry({ counted: false, fraction: 0.5 })] } };
    expect(open({ type: 'run', runId: 'run-1' }, early).queryByTestId('program-feel')).toBeNull();
  });

  it('does not ask when the run was too short to be saved', () => {
    expect(open({ type: 'run', runId: 'none' }, program).queryByTestId('program-feel')).toBeNull();
    expect(open({ type: 'run' }, program).queryByTestId('program-feel')).toBeNull();
  });

  it('does not ask after a workout or a hike', () => {
    expect(open({}, program).queryByTestId('program-feel')).toBeNull();
    expect(open({ type: 'hike', hikeId: 'run-1' }, program).queryByTestId('program-feel')).toBeNull();
    expect(open({ runId: 'run-1' }, program).queryByTestId('program-feel')).toBeNull();
  });

  it('is fine with no program progress at all', () => {
    const utils = open({ type: 'run', runId: 'run-1' }, undefined);
    expect(utils.queryByTestId('program-feel')).toBeNull();
    expect(utils.getByTestId('cool-down-stretch')).toBeTruthy();
    expect(utils.getByTestId('share-to-community')).toBeTruthy();
  });

  it('does not take the place of the buttons around it', () => {
    const utils = open({ type: 'run', runId: 'run-1' }, program);
    expect(utils.getByTestId('cool-down-stretch')).toBeTruthy();
    expect(utils.getByTestId('share-to-community')).toBeTruthy();
    expect(utils.getByText('Back to Running')).toBeTruthy();
  });
});
