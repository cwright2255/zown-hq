// The active workout screen (app/workout/active.jsx) played through, tap by tap: a strength workout is done in rounds (set 1 of every exercise, then set 2
// of every exercise, and so on), only the set that is up is shown to log, and a set rated Easy or Hard changes the next set of that exercise. A set that ends
// (on its timer, or when it is rated) goes straight into its rest, and the rest into the next set, with the voice counting the end of each set.
// lib/workoutRounds.js and lib/setAdjust.js have their own tests for the rules; this is the screen using them.
import React from 'react';
import { StyleSheet, TextInput } from 'react-native';
import {
  act, fireEvent, render, screen, within,
} from '@testing-library/react-native';
import { Ionicons } from '@expo/vector-icons';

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
jest.mock('@/services/workoutCueService', () => ({
  loadVoiceCues: jest.fn(async () => true),
  setVoiceCues: jest.fn(async () => true),
  voiceCuesOn: jest.fn(() => true),
  cueCount: jest.fn(),
  cueSetDone: jest.fn(),
  cueSetStart: jest.fn(),
  stopCues: jest.fn(),
}));
jest.mock('@/services/progressiveOverloadService', () => ({
  ...jest.requireActual('@/services/progressiveOverloadService'),
  getNextPrescription: jest.fn(() => null),
}));

import { searchAscendExercise, extractExerciseMediaUrl, extractExerciseVideoUrl } from '@/services/exerciseDbService';
import { getNextPrescription } from '@/services/progressiveOverloadService';
import {
  loadVoiceCues, setVoiceCues, cueCount, cueSetDone, cueSetStart, stopCues,
} from '@/services/workoutCueService';
import ActiveWorkoutScreen from '../app/workout/active';
import { useWorkoutStore } from '../store/workoutStore';
import { useExpStore } from '../store/expStore';
import { useUserStore } from '../store/userStore';
import { useSettingsStore } from '../store/settingsStore';
import { useSpotifyStore } from '../store/spotifyStore';
import { useAppleMusicStore } from '../store/appleMusicStore';
import { useTrainingFeedbackStore } from '../store/trainingFeedbackStore';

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
  getNextPrescription.mockReset().mockReturnValue(null);
  [loadVoiceCues, setVoiceCues, cueCount, cueSetDone, cueSetStart, stopCues].forEach((fn) => fn.mockClear());
  loadVoiceCues.mockResolvedValue(true);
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
// The label over the video ("Rep 3 of 10", "Rest"), the seconds under it ("0:03"), and the middle button of the controls.
const label = () => {
  const el = screen.queryByTestId('pace-label');
  return el ? [].concat(el.props.children).join('') : null;
};
const clock = () => [].concat(screen.getByTestId('pace-clock').props.children).join('');
const seconds = async (n) => { await act(async () => { jest.advanceTimersByTime(n * 1000); }); };
// The middle button of the controls (what it does is its label), and the skip-ahead button, which is the only "Next exercise" while the set is not done.
const center = async () => { await act(async () => { fireEvent.press(screen.getByTestId('workout-center')); }); };
const centerLabel = () => screen.getByTestId('workout-center').props.accessibilityLabel;
const skipAhead = async () => { await act(async () => { fireEvent.press(screen.getByLabelText('Next exercise')); }); };
const centerIcon = () => within(screen.getByTestId('workout-center')).UNSAFE_getByType(Ionicons).props.name;
const barWidth = () => StyleSheet.flatten(screen.getByTestId('pace-bar').props.style).width;

// Workout Progress ("2/8"); Next Moves has a count of its own, which is where the person is.
const progress = () => [].concat(within(screen.getByTestId('progress-section')).getByText(/^\d+\/\d+$/).props.children).join('');

/** Rates the set that is up, then skips the rest that follows it, so the next set is up. */
async function rateAndGoOn(rating, values) {
  await rate(rating, values);
  await center();
}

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
      if (i < 7) await center(); // skips the rest, so the next set is up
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
    for (let i = 0; i < 7; i += 1) await rateAndGoOn('OK', { weight: 40, reps: 10 });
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

  it('keeps a set that was rated on screen, as logged, while the rest runs, then brings up the next exercise with its own empty row', async () => {
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    expect(title()).toBe('Overhead Press');
    expect(screen.getByText('Set 1: 40 lb x 10 reps')).toBeTruthy();
    expect(screen.UNSAFE_queryAllByType(TextInput)).toHaveLength(0);
    await center();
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
    expect(label()).toBe('Rep 1 of 10'); // the set was not finished by it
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
    await rateAndGoOn(rating, first);
    await rateAndGoOn('OK', { weight: 30, reps: 12 }); // the incline press
    await rateAndGoOn('OK', { weight: 20, reps: 15 }); // the lateral raise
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
    await rateAndGoOn('Hard', { weight: 50, reps: 6 }); // round 1, the press: 50 lb for only 6 of 10
    await rateAndGoOn('OK', { weight: 30, reps: 12 });
    await rateAndGoOn('OK', { weight: 20, reps: 15 });
    expect(typed().map(Number)).toEqual([45, 10]); // round 2, the press: the weight came down, the reps stayed
    await rateAndGoOn('Hard'); // 45 lb x 10, as given, and Hard again
    await rateAndGoOn('OK', { weight: 30, reps: 12 });
    await rateAndGoOn('OK', { weight: 20, reps: 15 });
    expect(screen.getByText('Round 3 of 3')).toBeTruthy();
    expect(typed().map(Number)).toEqual([45, 9]); // round 3, the press: the weight held, one rep fewer
  });

  it('lowers the reps, not the weight again, when a set after a cut is Hard even though a plate would also fit', async () => {
    await open();
    await rateAndGoOn('Hard', { weight: 100, reps: 6 }); // round 1: 6 of 10 at 100 lb: two plates off, 90 lb
    await rateAndGoOn('OK', { weight: 30, reps: 12 });
    await rateAndGoOn('OK', { weight: 20, reps: 15 });
    expect(typed().map(Number)).toEqual([90, 10]);
    // 90 lb for 9 with 1 left: a first Hard would take another plate (85 lb); after a cut it is the reps (8) that come down.
    await rateAndGoOn('Hard', { reps: 9 });
    await rateAndGoOn('OK', { weight: 30, reps: 12 });
    await rateAndGoOn('OK', { weight: 20, reps: 15 });
    expect(typed().map(Number)).toEqual([90, 8]);
  });

  it('leaves the next set where the cut put it when the set after a cut is OK', async () => {
    await open();
    await rateAndGoOn('Hard', { weight: 50, reps: 6 });
    await rateAndGoOn('OK', { weight: 30, reps: 12 });
    await rateAndGoOn('OK', { weight: 20, reps: 15 });
    await rateAndGoOn('OK'); // 45 lb x 10, as given
    await rateAndGoOn('OK', { weight: 30, reps: 12 });
    await rateAndGoOn('OK', { weight: 20, reps: 15 });
    expect(typed().map(Number)).toEqual([45, 10]);
  });

  it('logs the adjusted numbers as they are when the person does not type over them', async () => {
    await secondPressSet('Hard', { weight: 50, reps: 10 });
    await rate('OK'); // the second press set, with what it started with: 50 lb x 9
    expect(logSet).toHaveBeenLastCalledWith('Overhead Press', 50, 9, 'moderate', 'w1', undefined);
  });

  it('adjusts only the exercise that was rated: the next exercise is not given the press\'s numbers', async () => {
    await open();
    await rateAndGoOn('Hard', { weight: 50, reps: 10 });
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
    expect(progress()).toBe('0/8');
    for (let i = 0; i < 6; i += 1) await rateAndGoOn('OK', { weight: 40, reps: 10 });
    expect(progress()).toBe('6/8');
    // Round 3 is left: the press and the incline press. The lateral raise has had both its sets, the others have not.
    fireEvent.press(screen.getByLabelText('Back'));
    await settle();
    await act(async () => { fireEvent.press(screen.getByText('Save Progress')); });
    await settle();
    const [, completed, , extra] = useWorkoutStore.getState().saveWorkoutProgress.mock.calls[0];
    expect(completed).toEqual([2]);
    expect(extra).toEqual({ setsDone: { 0: 2, 1: 2, 2: 2 } });
  });

  it('counts a set that ran out its time without being rated, and a set rated before its time ran out', async () => {
    await open();
    await seconds(30);
    expect(progress()).toBe('1/8'); // the press, set 1: its timer ran out
    await center();
    await rate('OK', { weight: 30, reps: 12 }); // the incline press, set 1: rated at 0:00
    expect(progress()).toBe('2/8');
  });

  it('does not count a set that was skipped over, though the workout has gone past it', async () => {
    await open();
    await skipAhead();
    await skipAhead();
    expect(title()).toBe('Lateral Raise');
    expect(progress()).toBe('0/8');
    expect(screen.getByText('3/8')).toBeTruthy(); // Next Moves: where the person is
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
    expect(progress()).toBe('1/8'); // the set that was saved still counts as done, and the two skipped over do not
  });
});

describe('the set is paced a rep at a time, at 3 seconds a rep', () => {
  it('starts on rep 1 of the set that is up, with the 3 seconds for it', async () => {
    await open();
    expect(label()).toBe('Rep 1 of 10'); // the overhead press: 10 reps
    expect(clock()).toBe('0:03');
  });

  it('counts the seconds of the rep down, and goes on to the next rep every 3 seconds', async () => {
    await open();
    await seconds(1);
    expect([label(), clock()]).toEqual(['Rep 1 of 10', '0:02']);
    await seconds(2);
    expect([label(), clock()]).toEqual(['Rep 2 of 10', '0:03']);
    await seconds(2);
    expect([label(), clock()]).toEqual(['Rep 2 of 10', '0:01']);
    await seconds(1);
    expect([label(), clock()]).toEqual(['Rep 3 of 10', '0:03']);
  });

  it('is on the last rep at the end of the set, then says the set is done and goes into the rest', async () => {
    await open();
    await seconds(29);
    expect([label(), clock()]).toEqual(['Rep 10 of 10', '0:01']);
    await seconds(1);
    expect([label(), clock()]).toEqual(['Set done', '1:15']);
    await seconds(2);
    expect([label(), clock()]).toEqual(['Rest', '1:13']);
  });

  it('ends on "Set done" at 0:00 on the last set of the workout, which has no rest to go into', async () => {
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ ...PRESS, sets: 1 }] }] });
    await open();
    await seconds(30);
    expect([label(), clock()]).toEqual(['Set done', '0:00']);
    await seconds(20);
    expect([label(), clock()]).toEqual(['Set done', '0:00']);
    expect(centerLabel()).toBe('Finish workout');
  });

  it('takes the reps from the exercise that is up: 12 for the incline press, 15 for the lateral raise', async () => {
    await open();
    await rateAndGoOn('OK', { weight: 40, reps: 10 });
    expect(label()).toBe('Rep 1 of 12');
    await rateAndGoOn('OK', { weight: 30, reps: 12 });
    expect(label()).toBe('Rep 1 of 15');
  });

  it('paces the reps the next set is aimed at, which a Hard set lowers, not the reps first planned', async () => {
    await open();
    await rateAndGoOn('Hard', { weight: 50, reps: 10 });
    await rateAndGoOn('OK', { weight: 30, reps: 12 });
    await rateAndGoOn('OK', { weight: 20, reps: 15 });
    expect(title()).toBe('Overhead Press');
    const aimed = Number(typed()[1]);
    expect(aimed).toBeLessThan(10);
    expect(label()).toBe(`Rep 1 of ${aimed}`);
    await seconds(aimed * 3 - 1);
    expect(label()).toBe(`Rep ${aimed} of ${aimed}`);
    await seconds(1);
    expect(label()).toBe('Set done');
  });

  it('stops when the set is paused, and goes on from where it was', async () => {
    await open();
    await seconds(4);
    expect(centerLabel()).toBe('Pause timer');
    await center();
    await seconds(10);
    expect([label(), clock()]).toEqual(['Rep 2 of 10', '0:02']);
    expect(centerLabel()).toBe('Start timer');
    await center();
    await seconds(2);
    expect([label(), clock()]).toEqual(['Rep 3 of 10', '0:03']);
  });

  it('has the set\'s progress bar fill as the whole set goes by, not rep by rep', async () => {
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ ...PRESS, sets: 1 }] }] });
    await open();
    expect(barWidth()).toBe('0%');
    await seconds(15);
    expect(barWidth()).toBe('50%');
    await seconds(15);
    expect(barWidth()).toBe('100%');
  });

  it('shows the middle button as pause while the set runs, forward while it is resting, and play when stopped', async () => {
    await open();
    expect(centerIcon()).toBe('pause');
    await center();
    expect(centerIcon()).toBe('play');
    await center();
    await seconds(30);
    expect(label()).toBe('Set done');
    expect(centerIcon()).toBe('play-forward');
    await seconds(2);
    expect(label()).toBe('Rest');
    expect(centerIcon()).toBe('play-forward');
    fireEvent.press(screen.getByLabelText('Workout menu'));
    await act(async () => { fireEvent.press(screen.getByText('Pause Workout')); });
    expect(centerIcon()).toBe('play');
  });

  it('does not pace the reps of an exercise with reps but no sets: it is timed', async () => {
    const MOVE = { id: 'm1', name: 'Burpee', reps: 10, muscleGroups: ['legs'] };
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [MOVE] }] });
    await open();
    expect(label()).toBeNull();
    expect(clock()).toBe('0:45');
  });

  it('shows the time of the whole exercise, and no rep, for a timed exercise', async () => {
    const PLANK = { id: 'p1', name: 'Plank', muscleGroups: ['core'] };
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [PLANK, PRESS] }] });
    await open();
    expect(label()).toBeNull();
    expect(clock()).toBe('0:45');
    await seconds(5);
    expect(clock()).toBe('0:40');
    await skipAhead();
    expect(title()).toBe('Overhead Press');
    expect(label()).toBe('Rep 1 of 10');
  });

  it('paces the same reps the reps box starts at: the low end of a range', async () => {
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ ...PRESS, reps: '8-10' }] }] });
    await open();
    expect(inputs()[1].props.placeholder).toBe('8');
    expect(label()).toBe('Rep 1 of 8');
    await seconds(23);
    expect(label()).toBe('Rep 8 of 8');
    await seconds(1);
    expect(label()).toBe('Set done'); // 8 reps at 3 seconds: 24 seconds, not the 27 of a 9-rep average
  });

  it('moves the pace to the target the load rules give once it arrives, from where the set is', async () => {
    let arrive;
    useUserStore.setState({ user: { uid: 'u1' } });
    useWorkoutStore.setState({
      workouts: [{ ...WORKOUT, exercises: [{ ...PRESS, reps: '8-10' }] }],
      getExerciseHistory: jest.fn(() => new Promise((resolve) => { arrive = () => resolve([]); })),
    });
    getNextPrescription.mockReturnValue({ weight: 50, targetReps: 10, repRange: { min: 8, max: 10 } });
    await open();
    await seconds(4);
    expect([label(), clock()]).toEqual(['Rep 2 of 8', '0:02']);
    await act(async () => { arrive(); });
    await settle();
    expect([label(), clock()]).toEqual(['Rep 2 of 10', '0:02']); // 4 seconds in, 26 to go of the 30
    await seconds(26);
    expect(label()).toBe('Set done');
  });

  it('does not count reps for a hold, even when the load rules give the exercise a target of reps', async () => {
    useUserStore.setState({ user: { uid: 'u1' } });
    getNextPrescription.mockReturnValue({ weight: 0, targetReps: 12 });
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ id: 'h1', name: 'Plank', sets: 2, reps: '30 sec', muscleGroups: ['core'] }] }] });
    await open();
    expect(label()).toBeNull();
    expect(clock()).toBe('0:30');
  });

  it('holds a set whose reps are written as a time for that time, with no rep to count', async () => {
    const PLANK = { id: 'h1', name: 'Plank', sets: 2, reps: '30 sec', muscleGroups: ['core'] };
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [PLANK] }] });
    await open();
    expect(label()).toBeNull();
    expect(clock()).toBe('0:30');
    await seconds(10);
    expect(clock()).toBe('0:20');
    await seconds(20);
    expect([label(), clock()]).toEqual(['Set done', '0:45']); // a hold rests for the endurance time
  });
});

describe('the rest after a set', () => {
  it('shows the rest over the video: a check first, then the seconds left as one big number, with the exercise that is next', async () => {
    await open();
    expect(screen.queryByTestId('rest-overlay')).toBeNull(); // a set that is running has none
    await rate('OK', { weight: 40, reps: 10 });
    expect(screen.getByTestId('rest-check')).toBeTruthy();
    expect(screen.queryByTestId('rest-seconds')).toBeNull();
    expect(screen.getByTestId('rest-next').props.children).toBe('Up next: Incline Dumbbell Press');
    await seconds(2);
    expect(screen.queryByTestId('rest-check')).toBeNull();
    const big = () => [].concat(screen.getByTestId('rest-seconds').props.children).join('');
    expect(big()).toBe('73'); // 75 seconds of rest, 2 gone
    await seconds(5);
    expect(big()).toBe('68');
    await center(); // skips the rest
    expect(screen.queryByTestId('rest-overlay')).toBeNull();
    expect(title()).toBe('Incline Dumbbell Press');
  });

  it('says the next set of the same exercise when that is what comes next, as the name alone would say nothing new', async () => {
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [PRESS] }] });
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    expect(screen.getByTestId('rest-next').props.children).toBe('Up next: Overhead Press, set 2');
  });

  it('is over the video, under its label and bar, and lets every touch through to the buttons', async () => {
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    expect(screen.getByTestId('rest-overlay').props.pointerEvents).toBe('none');
    // The label ("Rest") and the clock and bar are still there, drawn after the overlay, so over it.
    expect(label()).toBe('Set done');
    expect(screen.getByTestId('pace-bar')).toBeTruthy();
    expect(screen.getByTestId('pace-clock')).toBeTruthy();
  });

  it('begins on the set when it is rated: the set stays up, with what was logged, and says it is done before it says rest', async () => {
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    expect(title()).toBe('Overhead Press');
    expect([label(), clock()]).toEqual(['Set done', '1:15']); // 10 reps: the muscle size rest
    await seconds(2);
    expect([label(), clock()]).toEqual(['Rest', '1:13']);
  });

  it('starts when a set is rated while the workout is paused, and counts down', async () => {
    await open();
    await center(); // paused
    expect(centerLabel()).toBe('Start timer');
    await rate('OK', { weight: 40, reps: 10 });
    expect(centerLabel()).toBe('Skip rest');
    await seconds(5);
    expect(clock()).toBe('1:10');
  });

  it('is by the reps of the set that was done: 3 minutes after a heavy set of 5, 45 seconds after a light set of 15', async () => {
    await open();
    await rate('OK', { weight: 200, reps: 5 });
    expect(clock()).toBe('3:00');
    await center();
    await rate('OK', { weight: 20, reps: 15 });
    expect(clock()).toBe('0:45'); // the incline press is planned at 12 reps; the 15 logged is what the rest goes by
  });

  it('goes by the reps the set was aimed at, which a Hard set lowers, when the set runs out without being rated', async () => {
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ ...PRESS, reps: 13 }, INCLINE] }] });
    await open();
    await rate('Hard', { weight: 50, reps: 13 });
    expect(clock()).toBe('0:45'); // 13 reps: endurance
    await center();
    await rateAndGoOn('OK', { weight: 30, reps: 12 });
    const aimed = Number(typed()[1]);
    expect(aimed).toBeLessThanOrEqual(12); // the Hard set took the press down to a muscle size set
    await seconds(aimed * 3);
    expect(title()).toBe('Overhead Press');
    expect(clock()).toBe('1:15');
  });

  it('is the rest the exercise itself asks for, when it has one', async () => {
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ ...PRESS, restSeconds: 90 }, INCLINE, RAISE] }] });
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    expect(clock()).toBe('1:30');
  });

  it('goes straight on to the next set when the exercise asks for no rest', async () => {
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ ...PRESS, restSeconds: 0 }, INCLINE] }] });
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    expect(title()).toBe('Incline Dumbbell Press');
    expect(label()).toBe('Rep 1 of 12');
  });

  it('fills its bar as the rest goes by: a fifth of it after 15 of 75 seconds', async () => {
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    expect(barWidth()).toBe('0%');
    await seconds(15);
    expect(barWidth()).toBe('20%');
  });

  it('counts down, and the next set starts by itself when it is over, with a light buzz', async () => {
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    await seconds(5);
    expect([label(), clock()]).toEqual(['Rest', '1:10']);
    await seconds(69);
    expect([label(), clock()]).toEqual(['Rest', '0:01']);
    expect(cueSetStart).not.toHaveBeenCalled();
    await seconds(1);
    expect(title()).toBe('Incline Dumbbell Press');
    expect([label(), clock()]).toEqual(['Rep 1 of 12', '0:03']);
    expect(cueSetStart).toHaveBeenCalledTimes(1);
    await seconds(3);
    expect(label()).toBe('Rep 2 of 12');
  });

  it('is skipped with the middle button, which says what it does, and the next set starts at once', async () => {
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    expect(centerLabel()).toBe('Skip rest');
    await center();
    expect(title()).toBe('Incline Dumbbell Press');
    expect([label(), clock()]).toEqual(['Rep 1 of 12', '0:03']);
    expect(centerLabel()).toBe('Pause timer');
    await seconds(3);
    expect(label()).toBe('Rep 2 of 12');
  });

  it('stops when the workout is paused from the menu, and the middle button starts it again instead of skipping it', async () => {
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    fireEvent.press(screen.getByLabelText('Workout menu'));
    await act(async () => { fireEvent.press(screen.getByText('Pause Workout')); });
    await seconds(20);
    expect([label(), clock()]).toEqual(['Set done', '1:15']);
    expect(centerLabel()).toBe('Resume rest');
    expect(centerIcon()).toBe('play');
    await center();
    expect(centerLabel()).toBe('Skip rest');
    await seconds(5);
    expect(clock()).toBe('1:10');
  });

  it('begins by itself after a set that ran out its time, which is not logged, and goes on to the next set after it', async () => {
    await open();
    await seconds(30);
    expect([label(), clock()]).toEqual(['Set done', '1:15']);
    expect(logSet).not.toHaveBeenCalled();
    await seconds(75);
    expect(title()).toBe('Incline Dumbbell Press');
    expect(label()).toBe('Rep 1 of 12');
  });

  it('lets the set that ran out be rated while resting, which logs it and leaves the rest as it was', async () => {
    await open();
    await seconds(30);
    await seconds(10);
    await rate('Hard', { weight: 40, reps: 9 });
    expect(logSet).toHaveBeenCalledWith('Overhead Press', 40, 9, 'hard', 'w1', undefined);
    expect(title()).toBe('Overhead Press');
    expect(clock()).toBe('1:05'); // the 10 seconds already rested still count: the rest was not started again
    await seconds(65);
    expect(title()).toBe('Incline Dumbbell Press');
  });

  it('is not taken when a set is skipped over, or an exercise gone back to: that is not a rest', async () => {
    await open();
    await skipAhead();
    expect(title()).toBe('Incline Dumbbell Press');
    expect(label()).toBe('Rep 1 of 12');
    await act(async () => { fireEvent.press(screen.getByLabelText('Previous exercise')); });
    expect(title()).toBe('Overhead Press');
    expect(label()).toBe('Rep 1 of 10');
  });

  it('follows a timed exercise too (the exercise\'s own rest, else 45 seconds), but not the last set of the workout', async () => {
    const PLANK = { id: 'p1', name: 'Plank', muscleGroups: ['core'] };
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [PLANK, { ...PRESS, sets: 1 }] }] });
    await open();
    await seconds(45);
    expect([label(), clock()]).toEqual(['Set done', '0:45']);
    await center();
    expect(title()).toBe('Overhead Press');
    expect(label()).toBe('Rep 1 of 10');
    await rate('OK', { weight: 40, reps: 10 });
    expect([label(), clock()]).toEqual(['Set done', '0:00']);
    expect(centerLabel()).toBe('Finish workout');
  });

  it('starts again from the full time when another rest follows', async () => {
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    await seconds(10);
    await center();
    await rate('OK', { weight: 30, reps: 12 });
    expect([label(), clock()]).toEqual(['Set done', '1:15']);
  });

  describe('made shorter or longer by 10 seconds with the back and forward buttons', () => {
    const shorter = async () => { await act(async () => { fireEvent.press(screen.getByLabelText('Rest 10 seconds shorter')); }); };
    const longer = async () => { await act(async () => { fireEvent.press(screen.getByLabelText('Rest 10 seconds longer')); }); };

    it('says what the buttons do while it counts down, and the usual again after', async () => {
      await open();
      expect(screen.getByLabelText('Previous exercise')).toBeTruthy();
      await rate('OK', { weight: 40, reps: 10 });
      expect(screen.queryByLabelText('Previous exercise')).toBeNull();
      expect(screen.queryByLabelText('Next exercise')).toBeNull();
      expect(screen.getByLabelText('Rest 10 seconds shorter')).toBeTruthy();
      expect(screen.getByLabelText('Rest 10 seconds longer')).toBeTruthy();
      await center();
      expect(screen.getByLabelText('Previous exercise')).toBeTruthy();
      expect(screen.getByLabelText('Next exercise')).toBeTruthy();
    });

    it('makes the rest 10 seconds longer or shorter, on the first set too, where the back button is otherwise dimmed', async () => {
      await open();
      await rate('OK', { weight: 40, reps: 10 });
      await longer();
      expect(clock()).toBe('1:25');
      await shorter();
      await shorter();
      expect(clock()).toBe('1:05');
    });

    it('keeps the time already rested: the bar is where it was', async () => {
      await open();
      await rate('OK', { weight: 40, reps: 10 });
      await seconds(15);
      expect(barWidth()).toBe('20%');
      await longer();
      expect(clock()).toBe('1:10');
      expect(barWidth()).toBe(`${(15 / 85) * 100}%`);
    });

    it('ends the rest, and starts the next set, when it is made shorter than what is left', async () => {
      useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ ...PRESS, restSeconds: 8 }, INCLINE] }] });
      await open();
      await rate('OK', { weight: 40, reps: 10 });
      expect(clock()).toBe('0:08');
      await shorter();
      expect(title()).toBe('Incline Dumbbell Press');
      expect(label()).toBe('Rep 1 of 12');
      expect(cueSetStart).toHaveBeenCalledTimes(1);
    });

    it('is never made longer than 10 minutes', async () => {
      useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ ...PRESS, restSeconds: 595 }, INCLINE] }] });
      await open();
      await rate('OK', { weight: 40, reps: 10 });
      await longer();
      expect(clock()).toBe('10:00');
      await longer();
      expect(clock()).toBe('10:00');
    });
  });
});

describe('a workout picked up again part way', () => {
  it('leaves out the sets already logged, and carries on from the right set of the right round', async () => {
    // Set 1 of the press and of the incline press were logged before.
    useWorkoutStore.setState({ inProgress: { w1: { completedIndices: [], savedAt: '2026-12-07T12:00:00Z', setsDone: { 0: 1, 1: 1 } } } });
    await open();
    expect(title()).toBe('Lateral Raise');
    expect(setLabel()).toBe('Set 1');
    await rateAndGoOn('OK', { weight: 20, reps: 15 });
    expect(title()).toBe('Overhead Press');
    expect(setLabel()).toBe('Set 2');
    await rateAndGoOn('OK', { weight: 40, reps: 10 });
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
    await rateAndGoOn('OK', { weight: 40, reps: 10 });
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
  // Every exercise has a video of its own, named for it.
  const videoPerExercise = () => {
    searchAscendExercise.mockImplementation(async (name) => ({ name }));
    extractExerciseVideoUrl.mockImplementation((record) => `https://cdn.example.com/${record.name.replace(/ /g, '-')}.mp4`);
  };
  const video = () => screen.getByTestId('exercise-demo-video');

  it('plays the movement over and over with no sound, and keeps the timer over it', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseVideoUrl.mockReturnValue(VIDEO);
    extractExerciseMediaUrl.mockReturnValue(GIF);
    await open();
    expect(video().props.source).toEqual({ uri: VIDEO });
    expect(video().props.isLooping).toBe(true);
    expect(video().props.isMuted).toBe(true);
    expect(clock()).toBe('0:03');
  });

  it('shows the GIF or picture when there is no video, still with the timer', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseMediaUrl.mockReturnValue(GIF);
    await open();
    expect(screen.queryByTestId('exercise-demo-video')).toBeNull();
    expect(screen.getByTestId('exercise-demo-image').props.source).toEqual({ uri: GIF });
    expect(clock()).toBe('0:03');
  });

  it('shows the placeholder, and the timer, when the lookup finds nothing', async () => {
    await open();
    expect(screen.queryByTestId('exercise-demo-video')).toBeNull();
    expect(screen.queryByTestId('exercise-demo-image')).toBeNull();
    expect(clock()).toBe('0:03');
  });

  it('looks the movement up by the name of the exercise that is up, then for the one after it, and so on as the workout goes', async () => {
    await open();
    expect(searchAscendExercise.mock.calls.map((c) => c[0])).toEqual(['Overhead Press', 'Incline Dumbbell Press']);
    await rateAndGoOn('OK', { weight: 40, reps: 10 });
    expect(searchAscendExercise).toHaveBeenLastCalledWith('Lateral Raise');
  });

  it('does not look the same exercise up again in the next round', async () => {
    await open();
    for (let i = 0; i < 4; i += 1) await rateAndGoOn('OK', { weight: 40, reps: 10 });
    const asked = searchAscendExercise.mock.calls.map((c) => c[0]);
    expect(asked).toEqual(['Overhead Press', 'Incline Dumbbell Press', 'Lateral Raise']);
  });

  it('has the next exercise\'s video ready when its set starts, with nothing to wait for', async () => {
    videoPerExercise();
    await open();
    expect(video().props.source).toEqual({ uri: 'https://cdn.example.com/Overhead-Press.mp4' });
    await rate('OK', { weight: 40, reps: 10 });
    await center(); // no wait for a lookup after this
    expect(title()).toBe('Incline Dumbbell Press');
    expect(video().props.source).toEqual({ uri: 'https://cdn.example.com/Incline-Dumbbell-Press.mp4' });
  });

  it('looks the next exercise up even when the person moves on before the one on screen has been found', async () => {
    let found;
    searchAscendExercise.mockImplementationOnce(() => new Promise((resolve) => { found = () => resolve({ name: 'Overhead Press' }); }));
    extractExerciseVideoUrl.mockReturnValue('https://cdn.example.com/press.mp4');
    await open();
    await skipAhead();
    expect(title()).toBe('Incline Dumbbell Press');
    await act(async () => { found(); });
    await settle();
    await act(async () => { fireEvent.press(screen.getByLabelText('Previous exercise')); });
    expect(title()).toBe('Overhead Press');
    expect(video().props.source).toEqual({ uri: 'https://cdn.example.com/press.mp4' }); // found while it was not on screen, and kept
    expect(searchAscendExercise.mock.calls.filter((c) => c[0] === 'Overhead Press')).toHaveLength(1);
  });

  it('plays while the set runs, and holds still while the workout is paused and in the rest', async () => {
    videoPerExercise();
    await open();
    expect(video().props.shouldPlay).toBe(true);
    await center(); // paused
    expect(video().props.shouldPlay).toBe(false);
    await center();
    expect(video().props.shouldPlay).toBe(true);
    await seconds(30); // the set is over: the rest
    expect(video().props.shouldPlay).toBe(false);
    await seconds(75); // the next set
    expect(title()).toBe('Incline Dumbbell Press');
    expect(video().props.shouldPlay).toBe(true);
  });

  it('plays the full screen view whatever the set is doing', async () => {
    videoPerExercise();
    await open();
    await center(); // paused
    await act(async () => { fireEvent.press(screen.getByTestId('fullscreen-demo')); });
    const [, fullScreen] = screen.getAllByTestId('exercise-demo-video');
    expect(fullScreen.props.shouldPlay).toBe(true);
  });
});

describe('the voice and the buzz', () => {
  it('counts the last 5 seconds of a set out loud, each once, and says the set is done at the end', async () => {
    await open();
    await seconds(24);
    expect(cueCount).not.toHaveBeenCalled();
    await seconds(1);
    expect(cueCount.mock.calls.map((c) => c[0])).toEqual([5]);
    await seconds(1);
    await seconds(1);
    await seconds(1);
    await seconds(1);
    expect(cueCount.mock.calls.map((c) => c[0])).toEqual([5, 4, 3, 2, 1]);
    expect(cueSetDone).not.toHaveBeenCalled();
    await seconds(1);
    expect(cueSetDone).toHaveBeenCalledTimes(1);
    expect(cueCount).toHaveBeenCalledTimes(5);
  });

  it('does not say a number again when the workout is paused and started again, and stops talking when it is paused', async () => {
    await open();
    await seconds(24);
    for (let i = 0; i < 3; i += 1) await seconds(1); // 3 seconds left
    expect(cueCount.mock.calls.map((c) => c[0])).toEqual([5, 4, 3]);
    await center();
    expect(stopCues).toHaveBeenCalled();
    await center();
    expect(cueCount).toHaveBeenCalledTimes(3);
    await seconds(1);
    expect(cueCount.mock.calls.map((c) => c[0])).toEqual([5, 4, 3, 2]);
  });

  it('says a number again when the set it was said for is come back to', async () => {
    await open();
    await seconds(25);
    expect(cueCount.mock.calls.map((c) => c[0])).toEqual([5]);
    await skipAhead();
    await act(async () => { fireEvent.press(screen.getByLabelText('Previous exercise')); });
    expect(title()).toBe('Overhead Press');
    await seconds(25);
    expect(cueCount.mock.calls.map((c) => c[0])).toEqual([5, 5]);
  });

  it('says nothing in the rest, and counts the next set down as it did the first', async () => {
    await open();
    await seconds(30);
    cueCount.mockClear();
    await seconds(75);
    expect(cueCount).not.toHaveBeenCalled();
    expect(title()).toBe('Incline Dumbbell Press');
    await seconds(31); // 36 seconds for 12 reps: 5 seconds left at 31
    expect(cueCount.mock.calls.map((c) => c[0])).toEqual([5]);
  });

  it('does not count down a set no longer than the count', async () => {
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ ...PRESS, reps: 1 }] }] });
    await open();
    await seconds(3);
    expect(cueCount).not.toHaveBeenCalled();
  });

  it('says the set is done only when its timer ran out, not when it was rated before that', async () => {
    await open();
    await rate('OK', { weight: 40, reps: 10 });
    expect(cueSetDone).not.toHaveBeenCalled();
  });

  it('buzzes when the next set starts, whether the rest ran out or was skipped', async () => {
    await open();
    await rateAndGoOn('OK', { weight: 40, reps: 10 });
    expect(cueSetStart).toHaveBeenCalledTimes(1);
    await seconds(36);
    await seconds(75);
    expect(cueSetStart).toHaveBeenCalledTimes(2);
  });

  it('is turned off and on from the menu, which says which it is, and the choice is kept', async () => {
    await open();
    fireEvent.press(screen.getByLabelText('Workout menu'));
    expect(screen.getByText('Voice Cues: On')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByText('Voice Cues: On')); });
    expect(setVoiceCues).toHaveBeenLastCalledWith(false);
    fireEvent.press(screen.getByLabelText('Workout menu'));
    expect(screen.getByText('Voice Cues: Off')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByText('Voice Cues: Off')); });
    expect(setVoiceCues).toHaveBeenLastCalledWith(true);
  });

  it('shows the choice that was kept from the last time', async () => {
    loadVoiceCues.mockResolvedValue(false);
    await open();
    fireEvent.press(screen.getByLabelText('Workout menu'));
    expect(screen.getByText('Voice Cues: Off')).toBeTruthy();
  });

  it('stops talking when the screen is left', async () => {
    const view = render(<ActiveWorkoutScreen />);
    await settle();
    stopCues.mockClear();
    view.unmount();
    expect(stopCues).toHaveBeenCalled();
  });
});

describe('a set that ran out its time but was not rated', () => {
  const DEADLIFT = { id: 'd1', name: 'Deadlift', sets: 1, reps: 5, muscleGroups: ['back'] };
  const ROW = { id: 'r1', name: 'Barbell Row', sets: 1, reps: 8, muscleGroups: ['back'] };
  const engineWorkout = { ...WORKOUT, source: 'engine_session', exercises: [DEADLIFT, ROW] };
  let recordEnd;

  beforeEach(() => {
    recordEnd = jest.fn();
    useTrainingFeedbackStore.setState({ recordEnd });
    useWorkoutStore.setState({ workouts: [engineWorkout] });
  });

  it('is not told to the training engine as skipped, but an exercise passed over with no set done is', async () => {
    await open();
    await seconds(15); // the deadlift: 5 reps at 3 seconds, run out
    await center(); // skips the rest
    expect(title()).toBe('Barbell Row');
    await skipAhead(); // the row is passed over
    expect(centerLabel()).toBe('Finish workout');
    await center();
    await settle();
    expect(recordEnd).toHaveBeenCalledWith({ cutShort: false, skipped: ['barbell-row'] });
  });

  it('is saved as done in the history, and is not a skip when every set of the workout ran out its time', async () => {
    const { addCompletedWorkout } = useWorkoutStore.getState();
    await open();
    await seconds(15);
    await center();
    await seconds(24);
    expect(centerLabel()).toBe('Finish workout');
    await center();
    await settle();
    const saved = addCompletedWorkout.mock.calls[0][0];
    expect(saved.exercises.map((x) => [x.name, x.done])).toEqual([['Deadlift', true], ['Barbell Row', true]]);
    expect(recordEnd).toHaveBeenCalledWith({ cutShort: false, skipped: [] });
  });
});
