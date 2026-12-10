// The exercises the person swapped in a training program (lib/programChanges.js, store/programChangesStore.js), seen on the program's own screens:
// the day shows the exercise they chose with where it came from and a way to put the program's own back, Start Session carries on from that day,
// the week and the overview paint the muscle map from what they will do, and a program nobody changed looks as it always did.
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('../src/config/firebase', () => ({ db: {}, functions: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('expo-router', () => {
  const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => mockRouter, router: mockRouter, useLocalSearchParams: () => global.__params };
}, { virtual: true });
jest.mock('@/components/ScreenHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/PrimaryButton', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { __esModule: true, default: ({ title, onPress }) => mockReact.createElement(mockRn.Pressable, { onPress, accessibilityRole: 'button' }, mockReact.createElement(mockRn.Text, null, title)) };
});
jest.mock('@/components/MuscleHeatmapCard', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { __esModule: true, default: (props) => { global.__heat.push(props); return mockReact.createElement(mockRn.View, { testID: 'heat-card' }); } };
});
jest.mock('@/hooks/useLatestBodyScan', () => ({ useLatestBodyScan: () => ({ scan: { id: 'scan-1' }, retry: jest.fn() }) }));

import { router } from 'expo-router';
import SessionScreen from '../app/workout/program/session/[id]';
import WeekScreen from '../app/workout/program/week/[id]';
import OverviewScreen from '../app/workout/program/[id]';
import { useProgramChangesStore } from '../store/programChangesStore';
import { emptyChanges, setSwap, applyChanges } from '../lib/programChanges';
import { strengthMuscleHeat, weekExercises } from '../lib/workoutMuscleHeat';
import { getProgram } from '../data/workoutPrograms';

const PROGRAM = getProgram('push-pull-legs');
const swapPull = () => setSwap(emptyChanges(), 'push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
const open = (Screen, params) => {
  global.__params = params;
  global.__heat = [];
  return render(<Screen />);
};
const figure = () => global.__heat[global.__heat.length - 1];

beforeEach(() => {
  jest.clearAllMocks();
  useProgramChangesStore.setState({ changes: emptyChanges(), updatedAt: '', syncUid: null });
});

describe('a day of a program the person swapped an exercise in', () => {
  it('shows the exercise they chose in place of the program\'s, with its sets and reps, and where it came from', () => {
    useProgramChangesStore.setState({ changes: swapPull() });
    const { getByText, queryByText, getAllByText } = open(SessionScreen, { id: 'push-pull-legs-w3-d1' });
    const was = PROGRAM.weeks[2].days[1].exercises;
    expect(getByText('Lat Pulldown')).toBeTruthy();
    expect(queryByText('Pull-Up')).toBeNull();
    expect(getByText('Swapped from Pull-Up')).toBeTruthy();
    // the swapped lift is on the day where the program's was, with the program's own sets and reps
    expect(getAllByText(/^\d+ x /).map((t) => t.props.children.join(''))).toEqual(was.map((e) => `${e.sets} x ${e.reps}`));
    expect(getByText('6 exercises')).toBeTruthy();
  });

  it('shows nothing about a swap on a day with none, and on a program nobody changed', () => {
    useProgramChangesStore.setState({ changes: swapPull() });
    const other = open(SessionScreen, { id: 'push-pull-legs-w3-d0' });
    expect(other.getByText('Bench Press')).toBeTruthy();
    expect(other.queryByText(/Swapped from/)).toBeNull();
    expect(other.queryByText('Put back')).toBeNull();
    other.unmount();
    useProgramChangesStore.setState({ changes: emptyChanges() });
    const plain = open(SessionScreen, { id: 'push-pull-legs-w3-d1' });
    expect(plain.getByText('Pull-Up')).toBeTruthy();
    expect(plain.queryByText(/Swapped from/)).toBeNull();
  });

  it('puts the program\'s own exercise back when the person taps Put back, for every week', () => {
    useProgramChangesStore.setState({ changes: swapPull() });
    const { getByLabelText, getByText, queryByText } = open(SessionScreen, { id: 'push-pull-legs-w1-d1' });
    fireEvent.press(getByLabelText('Put Pull-Up back'));
    expect(useProgramChangesStore.getState().changes).toEqual(emptyChanges());
    expect(applyChanges(PROGRAM, useProgramChangesStore.getState().changes)).toBe(PROGRAM);
    expect(getByText('Pull-Up')).toBeTruthy();
    expect(queryByText('Lat Pulldown')).toBeNull();
    expect(queryByText('Put back')).toBeNull();
  });

  it('puts back only the one exercise that was tapped', () => {
    useProgramChangesStore.setState({ changes: setSwap(swapPull(), 'push-pull-legs', 1, 'Barbell Curl', 'Dumbbell Curl') });
    const { getByLabelText, getByText } = open(SessionScreen, { id: 'push-pull-legs-w1-d1' });
    fireEvent.press(getByLabelText('Put Barbell Curl back'));
    expect(getByText('Barbell Curl')).toBeTruthy();
    expect(getByText('Lat Pulldown')).toBeTruthy();
    expect(useProgramChangesStore.getState().changes).toEqual(swapPull());
  });

  it('starts the session on the same day and week, so the active workout lays the swaps over it', () => {
    useProgramChangesStore.setState({ changes: swapPull() });
    const { getByText } = open(SessionScreen, { id: 'push-pull-legs-w2-d1' });
    fireEvent.press(getByText('Start Session'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/workout/active', params: { programId: 'push-pull-legs', week: '2', dayIndex: '1' } });
  });

  it('paints the muscle map from the exercises the person will do', () => {
    useProgramChangesStore.setState({ changes: swapPull() });
    open(SessionScreen, { id: 'push-pull-legs-w1-d1' });
    const mine = applyChanges(PROGRAM, swapPull()).weeks[0].days[1].exercises;
    expect(figure()).toMatchObject({ muscleIntensities: strengthMuscleHeat(mine).muscleIntensities });
    expect(strengthMuscleHeat(mine).muscleIntensities).not.toEqual(strengthMuscleHeat(PROGRAM.weeks[0].days[1].exercises).muscleIntensities);
  });

  it('is not found for a day or a week the program does not have', () => {
    ['push-pull-legs-w1-d9', 'push-pull-legs-w99-d0', 'nonsense', 'kettlebell-w1-d0', ''].forEach((id) => {
      const screen = open(SessionScreen, { id });
      expect(screen.getByText('Session not found.')).toBeTruthy();
      screen.unmount();
    });
  });

  it('shows a swap made while the screen is open, without leaving it', () => {
    const { getByText, queryByText } = open(SessionScreen, { id: 'push-pull-legs-w1-d1' });
    expect(getByText('Pull-Up')).toBeTruthy();
    act(() => { useProgramChangesStore.getState().swap('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown'); });
    expect(getByText('Lat Pulldown')).toBeTruthy();
    expect(queryByText('Pull-Up')).toBeNull();
  });
});

describe('the week and the overview of a program the person swapped an exercise in', () => {
  it('paint the muscle map of the week from what they will do', () => {
    useProgramChangesStore.setState({ changes: swapPull() });
    open(WeekScreen, { id: 'push-pull-legs-w1' });
    const mine = weekExercises(applyChanges(PROGRAM, swapPull()).weeks[0]);
    expect(figure()).toMatchObject({ muscleIntensities: strengthMuscleHeat(mine).muscleIntensities });
    expect(strengthMuscleHeat(mine).muscleIntensities).not.toEqual(strengthMuscleHeat(weekExercises(PROGRAM.weeks[0])).muscleIntensities);
  });

  it('do the same for the program as a whole, from its first week', () => {
    useProgramChangesStore.setState({ changes: swapPull() });
    open(OverviewScreen, { id: 'push-pull-legs' });
    const mine = weekExercises(applyChanges(PROGRAM, swapPull()).weeks[0]);
    expect(figure()).toMatchObject({ muscleIntensities: strengthMuscleHeat(mine).muscleIntensities });
    expect(strengthMuscleHeat(mine).muscleIntensities).not.toEqual(strengthMuscleHeat(weekExercises(PROGRAM.weeks[0])).muscleIntensities);
  });

  it('are as they always were when nothing was swapped', () => {
    open(WeekScreen, { id: 'push-pull-legs-w1' });
    expect(figure()).toMatchObject({ muscleIntensities: strengthMuscleHeat(weekExercises(PROGRAM.weeks[0])).muscleIntensities });
    open(OverviewScreen, { id: 'push-pull-legs' });
    expect(figure()).toMatchObject({ muscleIntensities: strengthMuscleHeat(weekExercises(PROGRAM.weeks[0])).muscleIntensities });
  });
});
