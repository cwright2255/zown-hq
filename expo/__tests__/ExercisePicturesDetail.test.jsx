// app/workout/[id].jsx: each exercise of a workout has its picture (YMove's, from hooks/useExerciseThumbs.js, which jest.setup.js stands in for with "no
// pictures") in the box that was grey, and the top of the page shows the first exercise's picture that there is one for. An exercise with none keeps its grey box.
import React from 'react';
import { render } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('expo-router', () => {
  const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => mockRouter, router: mockRouter, useLocalSearchParams: () => ({ id: 'w1' }) };
}, { virtual: true });
jest.mock('@/components/PreviewMuscleHeat', () => ({ __esModule: true, default: () => null }));
jest.mock('@/store/userStore', () => ({ useUserStore: () => ({ user: { uid: 'u1' } }) }));
jest.mock('@/store/workoutStore', () => {
  const mockNone = [];
  const mockClear = () => {};
  return { useWorkoutStore: () => ({ workouts: global.__workouts, customWorkouts: mockNone, inProgress: global.__inProgress, clearWorkoutProgress: mockClear }) };
});

import { useExerciseThumbs } from '@/hooks/useExerciseThumbs';
import WorkoutPage from '../app/workout/[id]';

const WORKOUT = {
  id: 'w1',
  name: 'Shoulders',
  exercises: [
    { id: 'e1', name: 'Overhead Press', sets: 3, reps: 10, muscleGroups: ['shoulders'] },
    { id: 'e2', name: 'Lateral Raise', sets: 3, reps: 15, muscleGroups: ['shoulders'] },
    { id: 'e3', name: 'Face Pull', sets: 3, reps: 15, muscleGroups: ['shoulders'] },
  ],
};
const PICTURES = {
  'Overhead Press': { square: 'https://img.example.com/press-s.jpg', landscape: 'https://img.example.com/press-l.jpg', portrait: 'https://img.example.com/press-p.jpg' },
  'Lateral Raise': { square: 'https://img.example.com/raise-s.jpg', landscape: 'https://img.example.com/raise-l.jpg', portrait: null },
  'Face Pull': null,
};

const open = () => {
  global.__workouts = [WORKOUT];
  global.__inProgress = {};
  return render(<WorkoutPage />);
};
afterEach(() => { useExerciseThumbs.mockReturnValue({}); });
// The big barbell in the middle of the grey box at the top (the small one is in the line of stats under the name).
const bigBarbells = (allOfType) => allOfType('Ionicons').filter((i) => i.props.name === 'barbell-outline' && i.props.size === 60);

describe('the exercises on a workout\'s page', () => {
  it('asks for the pictures of the workout\'s exercises, in order', () => {
    useExerciseThumbs.mockClear();
    open();
    expect(useExerciseThumbs).toHaveBeenCalledWith(['Overhead Press', 'Lateral Raise', 'Face Pull']);
  });

  it('show their own picture, in the square cut, in the box that was grey', () => {
    useExerciseThumbs.mockReturnValue(PICTURES);
    const { getByTestId } = open();
    expect(getByTestId('exercise-photo-e1').props.source).toEqual({ uri: 'https://img.example.com/press-s.jpg' });
    expect(getByTestId('exercise-photo-e2').props.source).toEqual({ uri: 'https://img.example.com/raise-s.jpg' });
  });

  it('keep the grey box and its icon for an exercise YMove has no picture of', () => {
    useExerciseThumbs.mockReturnValue(PICTURES);
    const { queryByTestId } = open();
    expect(queryByTestId('exercise-photo-e3')).toBeNull();
  });

  it('are all grey boxes while nothing is known yet, as before', () => {
    const { queryByTestId, getByText } = open();
    ['e1', 'e2', 'e3'].forEach((id) => expect(queryByTestId(`exercise-photo-${id}`)).toBeNull());
    expect(getByText('Overhead Press')).toBeTruthy();
    expect(getByText('Face Pull')).toBeTruthy();
  });

  it('use another cut of the picture when the one asked for is missing', () => {
    useExerciseThumbs.mockReturnValue({ 'Overhead Press': { square: null, landscape: 'https://img.example.com/press-l.jpg', portrait: null } });
    const { getByTestId } = open();
    expect(getByTestId('exercise-photo-e1').props.source).toEqual({ uri: 'https://img.example.com/press-l.jpg' });
  });
});

describe('the top of a workout\'s page', () => {
  it('shows the picture of the first exercise that has one, wide', () => {
    useExerciseThumbs.mockReturnValue({
      'Overhead Press': null,
      'Lateral Raise': PICTURES['Lateral Raise'],
      'Face Pull': { square: null, landscape: 'https://img.example.com/pull-l.jpg', portrait: null },
    });
    const { getByTestId } = open();
    expect(getByTestId('workout-hero-photo').props.source).toEqual({ uri: 'https://img.example.com/raise-l.jpg' });
  });

  it('keeps the grey box and the barbell when no exercise has a picture', () => {
    useExerciseThumbs.mockReturnValue({ 'Overhead Press': null, 'Lateral Raise': null, 'Face Pull': null });
    const { queryByTestId, UNSAFE_getAllByType } = open();
    expect(queryByTestId('workout-hero-photo')).toBeNull();
    expect(bigBarbells(UNSAFE_getAllByType)).toHaveLength(1);
  });

  it('has the name, the stats and the back button over the picture, as over the grey box', () => {
    useExerciseThumbs.mockReturnValue(PICTURES);
    const { getByText, getByTestId, UNSAFE_getAllByType } = open();
    expect(getByTestId('workout-hero-photo')).toBeTruthy();
    expect(getByText('Shoulders')).toBeTruthy();
    expect(UNSAFE_getAllByType('Ionicons').map((i) => i.props.name)).toContain('chevron-back');
    expect(bigBarbells(UNSAFE_getAllByType)).toHaveLength(0);
  });
});
