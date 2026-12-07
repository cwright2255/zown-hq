// The active workout screen (app/workout/active.jsx) played through, tap by tap: a strength workout is done in rounds (set 1 of every exercise, then set 2
// of every exercise, and so on), only the set that is up is shown to log, and a set rated Easy or Hard changes the next set of that exercise.
// lib/workoutRounds.js and lib/setAdjust.js have their own tests for the rules; this is the screen using them.
import React from 'react';
import { TextInput } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('../src/config/firebase', () => ({ db: {}, functions: {}, auth: {}, storage: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('expo-location', () => ({}), { virtual: true });
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'w1' }),
}), { virtual: true });
// The notch and the home indicator: an iPhone's (47 at the top, 34 at the bottom), so the layout's use of them is played too.
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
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
import { useWorkoutStore } from '../store/workoutStore';
import { useExpStore } from '../store/expStore';
import { useUserStore } from '../store/userStore';
import { useSettingsStore } from '../store/settingsStore';
import { useSpotifyStore } from '../store/spotifyStore';
import { useAppleMusicStore } from '../store/appleMusicStore';

// Three exercises, each with its own reps (so its timer differs): the first two have 3 sets, the last only 2.
const PRESS = { id: 'e1', name: 'Overhead Press', sets: 3, reps: 10, muscleGroups: ['shoulders'] };
const INCLINE = { id: 'e2', name: 'Incline Dumbbell Press', sets: 3, reps: 12, muscleGroups: ['chest'] };
const RAISE = { id: 'e3', name: 'Lateral Raise', sets: 2, reps: 15, muscleGroups: ['shoulders'] };
const WORKOUT = { id: 'w1', name: 'Shoulders', category: 'strength', difficulty: 'intermediate', exercises: [PRESS, INCLINE, RAISE] };

const STORES = [useWorkoutStore, useExpStore, useUserStore, useSettingsStore, useSpotifyStore, useAppleMusicStore];
const INITIAL = STORES.map((store) => store.getState());
let logSet;

beforeEach(() => {
  jest.useFakeTimers();
  STORES.forEach((store, i) => store.setState(INITIAL[i], true));
  logSet = jest.fn(async () => undefined);
  searchAscendExercise.mockReset().mockResolvedValue(null);
  extractExerciseMediaUrl.mockReset().mockReturnValue(null);
  extractExerciseVideoUrl.mockReset().mockReturnValue(null);
  useUserStore.setState({ user: null });
  useSettingsStore.setState({ weightUnits: 'lb' });
  useWorkoutStore.setState({
    workouts: [WORKOUT],
    customWorkouts: [],
    completedWorkouts: [],
    inProgress: {},
    getExerciseHistory: jest.fn(async () => []),
    logSet,
    addCompletedWorkout: jest.fn(async () => undefined),
    saveWorkoutProgress: jest.fn(async () => undefined),
  });
  useSpotifyStore.setState({ isConnected: false, currentTrack: null, isPlaying: false, queue: [] });
  useAppleMusicStore.setState({ isConnected: false, currentTrack: null, isPlaying: false, queue: [] });
});
afterEach(() => { jest.useRealTimers(); });

async function settle() {
  await act(async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); });
}
async function open() {
  render(<ActiveWorkoutScreen />);
  await settle();
}

const title = () => screen.getByTestId('exercise-title').props.children;
const inputs = () => screen.UNSAFE_getAllByType(TextInput);
const typed = () => inputs().map((i) => i.props.value);
// The label of the row to log ("Set 2"). The cards of the sets still to come say "Set N" as well, so the row is found by its own id.
const setLabel = () => [].concat(screen.getByTestId('set-row-label').props.children).join('');

/** Types a weight and reps into the set that is up (when given), then rates it. */
async function rate(rating, { weight, reps } = {}) {
  if (weight !== undefined) fireEvent.changeText(inputs()[0], String(weight));
  if (reps !== undefined) fireEvent.changeText(inputs()[inputs().length - 1], String(reps));
  await act(async () => { fireEvent.press(screen.getByText(rating)); });
  await settle();
}

const loggedNames = () => logSet.mock.calls.map((c) => c[0]);

describe('a workout is done in rounds', () => {
  it('starts on the first exercise, in round 1 of as many rounds as the most sets', async () => {
    await open();
    expect(title()).toBe('Overhead Press');
    expect(screen.getByText('Round 1 of 3')).toBeTruthy();
  });

  it('goes set 1 of every exercise in order, then set 2 of every exercise, then set 3 of the ones that have it', async () => {
    await open();
    const seen = [];
    for (let i = 0; i < 8; i += 1) {
      seen.push(`${screen.getByText(/^Round \d of \d$/).props.children} ${title()}`);
      await rate('OK', { weight: 40, reps: 10 });
    }
    expect(seen).toEqual([
      'Round 1 of 3 Overhead Press',
      'Round 1 of 3 Incline Dumbbell Press',
      'Round 1 of 3 Lateral Raise',
      'Round 2 of 3 Overhead Press',
      'Round 2 of 3 Incline Dumbbell Press',
      'Round 2 of 3 Lateral Raise',
      'Round 3 of 3 Overhead Press',
      'Round 3 of 3 Incline Dumbbell Press', // the lateral raise has only 2 sets: round 3 has no third one
    ]);
    expect(loggedNames()).toEqual([
      'Overhead Press', 'Incline Dumbbell Press', 'Lateral Raise',
      'Overhead Press', 'Incline Dumbbell Press', 'Lateral Raise',
      'Overhead Press', 'Incline Dumbbell Press',
    ]);
  });

  it('shows the last step as the last set, and has nothing more to come after it', async () => {
    await open();
    for (let i = 0; i < 7; i += 1) await rate('OK', { weight: 40, reps: 10 });
    expect(title()).toBe('Incline Dumbbell Press');
    expect(screen.getByText('Last set!')).toBeTruthy();
    expect(screen.getByText('Round 3 of 3')).toBeTruthy();
  });
});

describe('only the set that is up is shown to log', () => {
  it('shows one row (a weight and the reps), not a row for each set of the exercise', async () => {
    await open();
    expect(setLabel()).toBe('Set 1');
    expect(screen.getAllByTestId('set-row-label')).toHaveLength(1);
    expect(inputs()).toHaveLength(2);
  });

  it('moves on to the next exercise, with its own empty row, once a set is rated; the set just logged is not left on screen', async () => {
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    expect(title()).toBe('Incline Dumbbell Press');
    expect(setLabel()).toBe('Set 1');
    expect(screen.queryByText(/Set 1: /)).toBeNull();
    expect(inputs()).toHaveLength(2);
  });

  it('logs what was typed, in pounds, for the set that was up', async () => {
    await open();
    await rate('Hard', { weight: 45, reps: 9 });
    expect(logSet).toHaveBeenCalledWith('Overhead Press', 45, 9, 'hard', 'w1', undefined);
  });

  it('logs nothing for a set with no weight or no reps', async () => {
    await open();
    await rate('OK', { reps: 10 });
    expect(logSet).not.toHaveBeenCalled();
    expect(title()).toBe('Overhead Press');
  });

  it('shows a bodyweight exercise with the reps only', async () => {
    useWorkoutStore.setState({
      workouts: [{ ...WORKOUT, exercises: [{ id: 'p1', name: 'Push-ups', sets: 2, reps: 12, muscleGroups: ['chest'] }] }],
    });
    await open();
    expect(inputs()).toHaveLength(1);
    await rate('OK', { reps: 12 });
    expect(logSet).toHaveBeenCalledWith('Push-ups', 0, 12, 'moderate', 'w1', undefined);
  });
});

describe('the next set adjusts to how the last one felt', () => {
  // An intermediate lifter (leaves 2 reps in the tank). With no earlier session to set a target from, the first press set is typed in.
  beforeEach(() => useUserStore.setState({ user: { fitnessLevel: 'intermediate' } }));

  // Does the first press set, the other two exercises of the round, and gives what the second press set starts with: [weight, reps].
  const secondPressSet = async (rating, first) => {
    await open();
    await rate(rating, first);
    await rate('OK', { weight: 30, reps: 12 }); // the incline press
    await rate('OK', { weight: 20, reps: 15 }); // the lateral raise
    expect(title()).toBe('Overhead Press');
    expect(screen.getByText('Round 2 of 3')).toBeTruthy();
    expect(setLabel()).toBe('Set 2');
    return typed().map(Number);
  };

  it('leaves the next set as it was when the set was OK', async () => {
    expect(await secondPressSet('OK', { weight: 50, reps: 10 })).toEqual([50, 10]);
  });

  it('makes the next set shorter after a Hard one (0-1 reps left: the weight is a little too much)', async () => {
    expect(await secondPressSet('Hard', { weight: 50, reps: 10 })).toEqual([50, 9]);
  });

  it('makes the next set lighter, with the same reps, after a Hard one that says the weight is well too much', async () => {
    // 6 reps to the limit at 50 lb is a one-rep max of about 62 lb: for 10 reps with 2 in the tank that is 45 lb, one plate jump down.
    expect(await secondPressSet('Hard', { weight: 50, reps: 6 })).toEqual([45, 10]);
  });

  it('never makes the next set heavier or longer: an Easy one leaves it as it was', async () => {
    // 12 reps with 3 or more to spare, for a target of 10: the next press set is still 50 lb x 10.
    expect(await secondPressSet('Easy', { weight: 50, reps: 12 })).toEqual([50, 10]);
  });

  it('takes the weight down first, then the reps if it is still Hard: 50 lb Hard goes to 45 lb, and Hard again at 45 lb goes to fewer reps', async () => {
    await open();
    await rate('Hard', { weight: 50, reps: 6 }); // round 1, the press: 50 lb for only 6 of 10
    await rate('OK', { weight: 30, reps: 12 });
    await rate('OK', { weight: 20, reps: 15 });
    expect(typed().map(Number)).toEqual([45, 10]); // round 2, the press: the weight came down, the reps stayed
    await rate('Hard'); // 45 lb x 10, as given, and Hard again
    await rate('OK', { weight: 30, reps: 12 });
    await rate('OK', { weight: 20, reps: 15 });
    expect(screen.getByText('Round 3 of 3')).toBeTruthy();
    expect(typed().map(Number)).toEqual([45, 9]); // round 3, the press: the weight held, one rep fewer
  });

  it('lowers the reps, not the weight again, when a set after a cut is Hard even though a plate would also fit', async () => {
    await open();
    await rate('Hard', { weight: 100, reps: 6 }); // round 1: 6 of 10 at 100 lb: two plates off, 90 lb
    await rate('OK', { weight: 30, reps: 12 });
    await rate('OK', { weight: 20, reps: 15 });
    expect(typed().map(Number)).toEqual([90, 10]);
    // 90 lb for 9 with 1 left: a first Hard would take another plate (85 lb); after a cut it is the reps (8) that come down.
    await rate('Hard', { reps: 9 });
    await rate('OK', { weight: 30, reps: 12 });
    await rate('OK', { weight: 20, reps: 15 });
    expect(typed().map(Number)).toEqual([90, 8]);
  });

  it('leaves the next set where the cut put it when the set after a cut is OK', async () => {
    await open();
    await rate('Hard', { weight: 50, reps: 6 });
    await rate('OK', { weight: 30, reps: 12 });
    await rate('OK', { weight: 20, reps: 15 });
    await rate('OK'); // 45 lb x 10, as given
    await rate('OK', { weight: 30, reps: 12 });
    await rate('OK', { weight: 20, reps: 15 });
    expect(typed().map(Number)).toEqual([45, 10]);
  });

  it('logs the adjusted numbers as they are when the person does not type over them', async () => {
    await secondPressSet('Hard', { weight: 50, reps: 10 });
    await rate('OK'); // the second press set, with what it started with: 50 lb x 9
    expect(logSet).toHaveBeenLastCalledWith('Overhead Press', 50, 9, 'moderate', 'w1', undefined);
  });

  it('adjusts only the exercise that was rated: the next exercise is not given the press\'s numbers', async () => {
    await open();
    await rate('Hard', { weight: 50, reps: 10 });
    expect(title()).toBe('Incline Dumbbell Press');
    expect(typed()).toEqual(['', '']);
  });

  it('adjusts from what the person typed for the set, not only from what was planned', async () => {
    const [weight, reps] = await secondPressSet('Hard', { weight: 45, reps: 8 });
    expect(weight).toBeLessThanOrEqual(45);
    expect(weight < 45 || reps < 10).toBe(true);
  });
});

describe('the progress of the workout counts sets', () => {
  it('counts each set logged, and an exercise is done once its last set is', async () => {
    await open();
    expect(screen.getByText('0/8')).toBeTruthy();
    for (let i = 0; i < 6; i += 1) await rate('OK', { weight: 40, reps: 10 });
    expect(screen.getByText('6/8')).toBeTruthy();
    // Round 3 is left: the press and the incline press. The lateral raise has had both its sets, the others have not.
    fireEvent.press(screen.getByLabelText('Back'));
    await settle();
    await act(async () => { fireEvent.press(screen.getByText('Save Progress')); });
    await settle();
    const [, completed, , extra] = useWorkoutStore.getState().saveWorkoutProgress.mock.calls[0];
    expect(completed).toEqual([2]);
    expect(extra).toEqual({ setsDone: { 0: 2, 1: 2, 2: 2 } });
  });
});

describe('moving on while a set is being saved', () => {
  it('does not pull the person back to the next set of the one they rated when they have already skipped ahead', async () => {
    let finish;
    logSet.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    await open();
    fireEvent.changeText(inputs()[0], '40');
    fireEvent.changeText(inputs()[1], '10');
    await act(async () => { fireEvent.press(screen.getByText('OK')); });
    // The first set is still being saved; the person skips ahead twice, to the lateral raise.
    await act(async () => { fireEvent.press(screen.getByLabelText('Next exercise')); });
    await act(async () => { fireEvent.press(screen.getByLabelText('Next exercise')); });
    expect(title()).toBe('Lateral Raise');
    await act(async () => { finish(); });
    await settle();
    expect(title()).toBe('Lateral Raise');
  });
});

describe('the timer in the video box counts down the set', () => {
  it('shows how long the reps should take, at 3 seconds a rep, for the set that is up', async () => {
    await open();
    expect(screen.getByText('0:30')).toBeTruthy(); // 10 reps
    await rate('OK', { weight: 40, reps: 10 });
    expect(screen.getByText('0:36')).toBeTruthy(); // the incline press: 12 reps
    await rate('OK', { weight: 30, reps: 12 });
    expect(screen.getByText('0:45')).toBeTruthy(); // the lateral raise: 15 reps
  });

  it('counts down as the seconds pass', async () => {
    await open();
    await act(async () => { jest.advanceTimersByTime(5000); });
    expect(screen.getByText('0:25')).toBeTruthy();
  });
});

describe('a workout picked up again part way', () => {
  it('leaves out the sets already logged, and carries on from the right set of the right round', async () => {
    // Set 1 of the press and of the incline press were logged before.
    useWorkoutStore.setState({ inProgress: { w1: { completedIndices: [], savedAt: '2026-12-07T12:00:00Z', setsDone: { 0: 1, 1: 1 } } } });
    await open();
    expect(title()).toBe('Lateral Raise');
    expect(setLabel()).toBe('Set 1');
    await rate('OK', { weight: 20, reps: 15 });
    expect(title()).toBe('Overhead Press');
    expect(setLabel()).toBe('Set 2');
    await rate('OK', { weight: 40, reps: 10 });
    expect(title()).toBe('Incline Dumbbell Press');
    expect(setLabel()).toBe('Set 2');
  });

  it('shows the whole workout again when everything in it was already done', async () => {
    useWorkoutStore.setState({ inProgress: { w1: { completedIndices: [0, 1, 2], savedAt: '2026-12-07T12:00:00Z' } } });
    await open();
    expect(title()).toBe('Overhead Press');
    expect(screen.getByText('Round 1 of 3')).toBeTruthy();
  });
});

describe('leaving the workout part way, a second time', () => {
  it('keeps the sets of the first save, and adds the ones logged since', async () => {
    useWorkoutStore.setState({ inProgress: { w1: { completedIndices: [], savedAt: '2026-12-07T12:00:00Z', setsDone: { 0: 1, 1: 1 } } } });
    const { saveWorkoutProgress } = useWorkoutStore.getState();
    await open();
    await rate('OK', { weight: 20, reps: 15 }); // the lateral raise, set 1
    fireEvent.press(screen.getByLabelText('Back'));
    await settle();
    await act(async () => { fireEvent.press(screen.getByText('Save Progress')); });
    await settle();
    expect(saveWorkoutProgress.mock.calls[0][3]).toEqual({ setsDone: { 0: 1, 1: 1, 2: 1 } });
  });
});

describe('leaving the workout part way', () => {
  it('saves the sets logged so far, and how many of each exercise, so the workout can be continued', async () => {
    const { saveWorkoutProgress, addCompletedWorkout } = useWorkoutStore.getState();
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    await rate('OK', { weight: 30, reps: 12 });
    fireEvent.press(screen.getByLabelText('Back'));
    await settle();
    await act(async () => { fireEvent.press(screen.getByText('Save Progress')); });
    await settle();
    expect(addCompletedWorkout).toHaveBeenCalledTimes(1);
    expect(saveWorkoutProgress).toHaveBeenCalledTimes(1);
    const [id, completed, , extra] = saveWorkoutProgress.mock.calls[0];
    expect(id).toBe('w1');
    expect(completed).toEqual([]); // no exercise has all its sets yet
    expect(extra).toEqual({ setsDone: { 0: 1, 1: 1 } });
  });
});

describe('the video box', () => {
  const VIDEO = 'https://cdn.example.com/press.mp4';
  const GIF = 'https://cdn.example.com/press.gif';

  it('plays the movement over and over with no sound, and keeps the timer over it', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseVideoUrl.mockReturnValue(VIDEO);
    extractExerciseMediaUrl.mockReturnValue(GIF);
    await open();
    const video = screen.getByTestId('exercise-demo-video');
    expect(video.props.source).toEqual({ uri: VIDEO });
    expect(video.props.isLooping).toBe(true);
    expect(video.props.isMuted).toBe(true);
    expect(screen.getByText('0:30')).toBeTruthy();
  });

  it('shows the GIF or picture when there is no video, still with the timer', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseMediaUrl.mockReturnValue(GIF);
    await open();
    expect(screen.queryByTestId('exercise-demo-video')).toBeNull();
    expect(screen.getByTestId('exercise-demo-image').props.source).toEqual({ uri: GIF });
    expect(screen.getByText('0:30')).toBeTruthy();
  });

  it('shows the placeholder, and the timer, when the lookup finds nothing', async () => {
    await open();
    expect(screen.queryByTestId('exercise-demo-video')).toBeNull();
    expect(screen.queryByTestId('exercise-demo-image')).toBeNull();
    expect(screen.getByText('0:30')).toBeTruthy();
  });

  it('looks the movement up by the name of the exercise that is up, and again when the next exercise comes', async () => {
    await open();
    expect(searchAscendExercise).toHaveBeenLastCalledWith('Overhead Press');
    await rate('OK', { weight: 40, reps: 10 });
    expect(searchAscendExercise).toHaveBeenLastCalledWith('Incline Dumbbell Press');
  });

  it('does not look the same exercise up again in the next round', async () => {
    await open();
    for (let i = 0; i < 4; i += 1) await rate('OK', { weight: 40, reps: 10 });
    const asked = searchAscendExercise.mock.calls.map((c) => c[0]);
    expect(asked).toEqual(['Overhead Press', 'Incline Dumbbell Press', 'Lateral Raise']);
  });
});
