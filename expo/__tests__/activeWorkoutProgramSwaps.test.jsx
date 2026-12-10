// The exercises the person swapped in a training program, on the active workout screen (app/workout/active.jsx): a session started from a program day
// is the day as the person has it, with their swaps and the program's own sets and reps, and a session of a program nobody changed is as it was.
import React from 'react';
import { act, render } from '@testing-library/react-native';

jest.mock('../src/config/firebase', () => ({ db: {}, functions: {}, auth: {}, storage: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('expo-location', () => ({}), { virtual: true });
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => global.__params,
}), { virtual: true });
let mockInsets = { top: 0, bottom: 0, left: 0, right: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockInsets,
}), { virtual: true });
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: () => <Text>icon</Text> };
}, { virtual: true });
jest.mock('@/services/exerciseDbService', () => ({
  searchAscendExercise: jest.fn(async () => null),
  extractExerciseMediaUrl: jest.fn(() => null),
  extractExerciseVideoUrl: jest.fn(() => null),
  isBodyweightExercise: jest.fn((name) => /push-up/i.test(name)),
}));
jest.mock('expo-av', () => {
  const { View } = require('react-native');
  return { Video: (props) => <View {...props} />, ResizeMode: { CONTAIN: 'contain', COVER: 'cover' } };
});
jest.mock('@/services/wearableService', () => ({ getCurrentReadiness: jest.fn(async () => null) }));
jest.mock('@/src/services/analytics', () => ({ logWorkoutStarted: jest.fn(), logWorkoutCompleted: jest.fn(), logFirstWorkoutCompleted: jest.fn() }));
jest.mock('@/services/spotifyService', () => ({ spotifyService: {} }));
jest.mock('@/services/appleMusicService', () => ({ appleMusicService: {} }));

import { searchAscendExercise, extractExerciseMediaUrl, extractExerciseVideoUrl } from '@/services/exerciseDbService';
import ActiveWorkoutScreen from '../app/workout/active';
import { useProgramChangesStore } from '../store/programChangesStore';
import { emptyChanges, setSwap } from '../lib/programChanges';
import { useWorkoutStore } from '../store/workoutStore';
import { useExpStore } from '../store/expStore';
import { useUserStore } from '../store/userStore';
import { useSettingsStore } from '../store/settingsStore';
import { useSpotifyStore } from '../store/spotifyStore';
import { useAppleMusicStore } from '../store/appleMusicStore';


const swapPull = () => setSwap(emptyChanges(), 'push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
const STORES = [useWorkoutStore, useExpStore, useUserStore, useSettingsStore, useSpotifyStore, useAppleMusicStore];
const INITIAL = STORES.map((store) => store.getState());

beforeEach(() => {
  jest.useFakeTimers();
  STORES.forEach((store, i) => store.setState(INITIAL[i], true));
  searchAscendExercise.mockReset().mockResolvedValue(null);
  extractExerciseMediaUrl.mockReset().mockReturnValue(null);
  extractExerciseVideoUrl.mockReset().mockReturnValue(null);
  useUserStore.setState({ user: null });
  useSettingsStore.setState({ weightUnits: 'lb' });
  useWorkoutStore.setState({
    workouts: [], customWorkouts: [], completedWorkouts: [], inProgress: {},
    getExerciseHistory: jest.fn(async () => []),
    logSet: jest.fn(async () => undefined),
    addCompletedWorkout: jest.fn(async () => undefined),
    saveWorkoutProgress: jest.fn(async () => undefined),
  });
  useSpotifyStore.setState({ isConnected: false, currentTrack: null, isPlaying: false, queue: [] });
  useAppleMusicStore.setState({ isConnected: false, currentTrack: null, isPlaying: false, queue: [] });
  useProgramChangesStore.setState({ changes: emptyChanges(), updatedAt: '', syncUid: null });
});
afterEach(() => { jest.useRealTimers(); });

async function settle() {
  await act(async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); });
}
async function start(params) {
  global.__params = params;
  const utils = render(<ActiveWorkoutScreen />);
  await settle();
  return utils;
}
const PULL_DAY = { programId: 'push-pull-legs', week: '2', dayIndex: '1' };

describe('a program day started from the program screen', () => {
  it('is the day as the program has it when nothing was swapped', async () => {
    const { queryAllByText } = await start(PULL_DAY);
    expect(queryAllByText(/Pull-Up/).length).toBeGreaterThan(0);
    expect(queryAllByText(/Lat Pulldown/)).toHaveLength(0);
  });

  it('is the day with the exercise the person swapped in, in the place of the program\'s', async () => {
    useProgramChangesStore.setState({ changes: swapPull() });
    const { queryAllByText } = await start(PULL_DAY);
    expect(queryAllByText(/Lat Pulldown/).length).toBeGreaterThan(0);
    expect(queryAllByText(/Pull-Up/)).toHaveLength(0);
  });

  it('is only the days of the program that were swapped: another day is as it was', async () => {
    useProgramChangesStore.setState({ changes: swapPull() });
    const { queryAllByText } = await start({ programId: 'push-pull-legs', week: '2', dayIndex: '0' });
    expect(queryAllByText(/Bench Press/).length).toBeGreaterThan(0);
    expect(queryAllByText(/Lat Pulldown/)).toHaveLength(0);
  });
});
