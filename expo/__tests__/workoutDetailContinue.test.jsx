// app/workout/[id].jsx, the button at the foot of a workout's page: Start Workout, Continue Workout, or Workout Complete. The workout is done in
// rounds (app/workout/active.jsx), so one left part way in its first rounds has sets logged but no exercise finished: it is still one to continue.
import React from 'react';
import { render } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('expo-router', () => {
  const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => mockRouter, router: mockRouter, useLocalSearchParams: () => ({ id: 'w1' }) };
}, { virtual: true });
jest.mock('@/components/PreviewMuscleHeat', () => ({ __esModule: true, default: () => null }));
jest.mock('@/store/userStore', () => ({ useUserStore: () => ({ user: { uid: 'u1' } }) }));
// The real store hands back the same objects until something changes; the screen's effects depend on that, so these are made once.
jest.mock('@/store/workoutStore', () => {
  const mockNone = [];
  const mockClear = () => {};
  return { useWorkoutStore: () => ({ workouts: global.__workouts, customWorkouts: mockNone, inProgress: global.__inProgress, clearWorkoutProgress: mockClear }) };
});

import WorkoutPage from '../app/workout/[id]';

const WORKOUT = {
  id: 'w1',
  name: 'Shoulders',
  exercises: [
    { id: 'e1', name: 'Overhead Press', sets: 3, reps: 10, muscleGroups: ['shoulders'] },
    { id: 'e2', name: 'Lateral Raise', sets: 3, reps: 15, muscleGroups: ['shoulders'] },
  ],
};

const open = (inProgress) => {
  global.__workouts = [WORKOUT];
  global.__inProgress = inProgress;
  return render(<WorkoutPage />);
};

describe('the button on a workout\'s page', () => {
  it('says Start Workout when nothing was done', () => {
    const { getByText, queryByText } = open({});
    expect(getByText('Start Workout')).toBeTruthy();
    expect(queryByText('Continue Workout')).toBeNull();
  });

  it('says Continue Workout when a set or more was logged but no exercise has all its sets yet', () => {
    const { getByText, queryByText } = open({ w1: { completedIndices: [], setsDone: { 0: 1, 1: 1 }, savedAt: '2026-12-07T12:00:00Z' } });
    expect(getByText('Continue Workout')).toBeTruthy();
    expect(queryByText('Start Workout')).toBeNull();
  });

  it('says Continue Workout when an exercise was finished', () => {
    const { getByText } = open({ w1: { completedIndices: [0], savedAt: '2026-12-07T12:00:00Z' } });
    expect(getByText('Continue Workout')).toBeTruthy();
  });

  it('still says Start Workout for a save with no set counts and no finished exercise', () => {
    const { getByText } = open({ w1: { completedIndices: [], savedAt: '2026-12-07T12:00:00Z' } });
    expect(getByText('Start Workout')).toBeTruthy();
  });

  it('says Workout Complete when every exercise is done', () => {
    const { getByText } = open({ w1: { completedIndices: [0, 1], savedAt: '2026-12-07T12:00:00Z' } });
    expect(getByText('Workout Complete')).toBeTruthy();
  });
});
