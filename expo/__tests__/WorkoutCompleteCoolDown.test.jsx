// The stretch button on the finished screen (app/workout/complete.jsx): a run opens the routine for after a run, a hike the one for the
// legs, a workout the list of routines.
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

const open = (params) => {
  global.__router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  global.__params = params;
  global.__workouts = { completedWorkouts: [{ caloriesBurned: 333, xpEarned: 50, duration: 1800, exercisesCompleted: 3, totalExercises: 4 }] };
  global.__userStore = { user: { uid: 'u1', displayName: 'Cj' } };
  global.__badges = { badges: [], loadBadges: jest.fn() };
  global.__running = { runs: [], loadRuns: jest.fn(async () => undefined), markRunShared: jest.fn() };
  global.__hiking = { completedHikes: [], markHikeShared: jest.fn() };
  global.__community = { createPost: jest.fn(async () => 'post-1') };
  return render(<WorkoutCompleteScreen />);
};

describe('the stretch button', () => {
  it('opens the list of routines after a workout', () => {
    const utils = open({});
    expect(utils.getByText('Cool down with a stretch')).toBeTruthy();
    fireEvent.press(utils.getByTestId('cool-down-stretch'));
    expect(global.__router.push).toHaveBeenCalledWith('/workout/stretch');
  });

  it('opens the routine for after a run', () => {
    const utils = open({ type: 'run', runId: 'run-1' });
    expect(utils.getByText('Stretch after your run')).toBeTruthy();
    fireEvent.press(utils.getByTestId('cool-down-stretch'));
    expect(global.__router.push).toHaveBeenCalledWith('/workout/stretch/after-a-run');
  });

  it('opens the routine for the legs after a hike', () => {
    const utils = open({ type: 'hike', hikeId: 'hike-1' });
    expect(utils.getByText('Stretch your legs')).toBeTruthy();
    fireEvent.press(utils.getByTestId('cool-down-stretch'));
    expect(global.__router.push).toHaveBeenCalledWith('/workout/stretch/after-leg-day');
  });

  it('is there once, and does not take the place of Share to Community or the way back', () => {
    const utils = open({});
    expect(utils.getAllByTestId('cool-down-stretch')).toHaveLength(1);
    expect(utils.getByTestId('share-to-community')).toBeTruthy();
    expect(utils.getByText('Back to Workouts')).toBeTruthy();
  });
});
