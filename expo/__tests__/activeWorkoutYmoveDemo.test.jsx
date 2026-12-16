// The demonstration on the active workout screen (app/workout/active.jsx): the video comes from YMove first, through the getYmoveExercise function, and the
// other video source (AscendAPI) is the backup when YMove has no match, no video or cannot be reached. Played on the real screen with both lookups replaced.
// What it cannot say is whether YMove's real answers are matched and played well: docs/DEVICE_CHECKS.md, "Exercise videos from YMove".
import React from 'react';
import { StyleSheet } from 'react-native';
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
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}), { virtual: true });
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: () => <Text>icon</Text> };
}, { virtual: true });
jest.mock('@/services/exerciseDbService', () => ({
  searchAscendExercise: jest.fn(async () => null),
  extractExerciseMediaUrl: jest.fn(() => null),
  extractExerciseVideoUrl: jest.fn(() => null),
  isBodyweightExercise: jest.fn(() => false),
}));
jest.mock('@/services/ymoveService', () => ({ findYmoveDemo: jest.fn(async () => null) }));
// Every video load, by its address: one when a video is put on the screen, and another each time a video on the screen is given a new address, so that a
// video loaded twice (a box that goes dark while it loads again) can be seen.
const mockVideoMounts = [];
jest.mock('expo-av', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    Video: (props) => {
      ReactLib.useEffect(() => { mockVideoMounts.push(props.source.uri); }, [props.source.uri]);
      return <View {...props} />;
    },
    ResizeMode: { CONTAIN: 'contain', COVER: 'cover' },
  };
});
jest.mock('@/services/wearableService', () => ({ getCurrentReadiness: jest.fn(async () => null) }));
jest.mock('@/src/services/analytics', () => ({ logWorkoutStarted: jest.fn(), logWorkoutCompleted: jest.fn(), logFirstWorkoutCompleted: jest.fn() }));
jest.mock('@/services/spotifyService', () => ({ spotifyService: {} }));
jest.mock('@/services/appleMusicService', () => ({ appleMusicService: {} }));

import { searchAscendExercise, extractExerciseMediaUrl, extractExerciseVideoUrl } from '@/services/exerciseDbService';
import { findYmoveDemo } from '@/services/ymoveService';
import { useExerciseThumbs } from '@/hooks/useExerciseThumbs';
import ActiveWorkoutScreen from '../app/workout/active';
import { DEMO_EDGE_BLUR } from '../lib/demoBackdrop';
import { useWorkoutStore } from '../store/workoutStore';
import { useExpStore } from '../store/expStore';
import { useUserStore } from '../store/userStore';
import { useSettingsStore } from '../store/settingsStore';
import { useSpotifyStore } from '../store/spotifyStore';
import { useAppleMusicStore } from '../store/appleMusicStore';

const PRESS = { id: 'e1', name: 'Overhead Press', sets: 3, reps: 10, muscleGroups: ['shoulders'] };
const RAISE = { id: 'e3', name: 'Lateral Raise', sets: 2, reps: 15, muscleGroups: ['shoulders'] };
const WORKOUT = { id: 'w1', name: 'Shoulders', category: 'strength', difficulty: 'intermediate', exercises: [PRESS, RAISE] };

const YMOVE = { videoUrl: 'https://cdn.example.com/ymove-press.mp4', imageUrl: 'https://img.example.com/ymove-press.jpg' };

const STORES = [useWorkoutStore, useExpStore, useUserStore, useSettingsStore, useSpotifyStore, useAppleMusicStore];
const INITIAL = STORES.map((store) => store.getState());

beforeEach(() => {
  mockVideoMounts.length = 0;
  jest.useFakeTimers();
  STORES.forEach((store, i) => store.setState(INITIAL[i], true));
  findYmoveDemo.mockReset().mockResolvedValue(null);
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
    logSet: jest.fn(async () => undefined),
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

describe('the demonstration of the exercise on screen', () => {
  it('is the YMove video, played over and over with the sound off, and the other source is not asked', async () => {
    findYmoveDemo.mockResolvedValue(YMOVE);
    await open();
    expect(findYmoveDemo).toHaveBeenCalledWith('Overhead Press');
    const video = screen.getByTestId('exercise-demo-video');
    expect(video.props.source).toEqual({ uri: YMOVE.videoUrl });
    expect(video.props.isLooping).toBe(true);
    expect(video.props.isMuted).toBe(true);
    expect(video.props.resizeMode).toBe('contain');
    expect(searchAscendExercise).not.toHaveBeenCalled();
  });

  it('is the other source\'s when YMove has nothing for the exercise', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseVideoUrl.mockReturnValue('https://cdn.example.com/ascend-press.mp4');
    await open();
    expect(findYmoveDemo).toHaveBeenCalledWith('Overhead Press');
    expect(searchAscendExercise).toHaveBeenCalledWith('Overhead Press');
    expect(screen.getByTestId('exercise-demo-video').props.source).toEqual({ uri: 'https://cdn.example.com/ascend-press.mp4' });
  });

  it('is the other source\'s picture when YMove has nothing and that source has no video', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseMediaUrl.mockReturnValue('https://cdn.example.com/ascend-press.gif');
    await open();
    expect(screen.getByTestId('exercise-demo-image').props.source).toEqual({ uri: 'https://cdn.example.com/ascend-press.gif' });
  });

  it('is nothing, and the workout still opens, when neither source has the exercise', async () => {
    await open();
    expect(screen.queryByTestId('exercise-demo-video')).toBeNull();
    expect(screen.queryByTestId('exercise-demo-image')).toBeNull();
    expect(screen.getByTestId('video-area')).toBeTruthy();
  });

  it('goes on to the other source when the YMove lookup throws, as it should never do', async () => {
    findYmoveDemo.mockRejectedValue(new Error('boom'));
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseVideoUrl.mockReturnValue('https://cdn.example.com/ascend-press.mp4');
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await open();
    expect(screen.queryByTestId('exercise-demo-video')).toBeNull();
    expect(console.warn).toHaveBeenCalledWith('[ActiveWorkout] exercise video lookup failed:', 'Overhead Press', 'boom');
    console.warn.mockRestore();
  });

  it('asks for the exercise on screen and the one after it, once each, not for the whole workout up front', async () => {
    useWorkoutStore.setState({
      workouts: [{ ...WORKOUT, exercises: [PRESS, RAISE, { id: 'e4', name: 'Face Pull', sets: 2, reps: 12, muscleGroups: ['shoulders'] }] }],
    });
    findYmoveDemo.mockResolvedValue(YMOVE);
    await open();
    expect(findYmoveDemo.mock.calls.map((c) => c[0])).toEqual(['Overhead Press', 'Lateral Raise']);
    expect(findYmoveDemo).not.toHaveBeenCalledWith('Face Pull');
  });

  it('asks for the one after only once the one on screen has been answered', async () => {
    let answer;
    findYmoveDemo.mockImplementationOnce(() => new Promise((resolve) => { answer = () => resolve(YMOVE); }));
    await open();
    expect(findYmoveDemo.mock.calls.map((c) => c[0])).toEqual(['Overhead Press']);
    await act(async () => { answer(); });
    await settle();
    expect(findYmoveDemo.mock.calls.map((c) => c[0])).toEqual(['Overhead Press', 'Lateral Raise']);
  });

  it('keeps nothing of what YMove sent in the person\'s workout: the video address is not in the workout store', async () => {
    findYmoveDemo.mockResolvedValue(YMOVE);
    await open();
    const stored = JSON.stringify([useWorkoutStore.getState().workouts, useWorkoutStore.getState().inProgress, useWorkoutStore.getState().completedWorkouts]);
    expect(stored).not.toContain('ymove-press');
  });
});

describe('the space beside the clip', () => {
  const BOX = { width: 358, height: 280 };
  const SQUARE = { width: 720, height: 720, orientation: 'portrait' };
  const piece = (side) => screen.queryByTestId(`demo-backdrop-${side}`);
  const picture = (side = 'left') => screen.getByTestId(`demo-backdrop-picture-${side}`);
  // The box is laid out (the backdrop of the exercise on screen), and the video says how big it is.
  const laidOut = () => act(() => { fireEvent(screen.getByTestId('demo-backdrop'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, ...BOX } } }); });
  const ready = (testID, naturalSize) => act(() => { screen.getByTestId(testID).props.onReadyForDisplay({ naturalSize, status: {} }); });
  const VIDEO_AND_PICTURE_OF = async (name) => ({
    videoUrl: `https://cdn.example.com/${name.replace(/ /g, '-')}.mp4`,
    imageUrl: `https://img.example.com/${name.replace(/ /g, '-')}.jpg`,
  });

  it('is the exercise\'s own picture, stretched out from the clip\'s edge, and the clip itself is not zoomed or cropped', async () => {
    findYmoveDemo.mockResolvedValue(YMOVE);
    await open();
    laidOut();
    ready('exercise-demo-video', SQUARE);
    expect(picture().props.source).toEqual({ uri: YMOVE.imageUrl });
    expect(picture('right').props.source).toEqual({ uri: YMOVE.imageUrl });
    expect(picture().props.blurRadius).toBe(DEMO_EDGE_BLUR);
    expect(picture().props.resizeMode).toBe('stretch');
    expect(StyleSheet.flatten(piece('left').props.style).width).toBeCloseTo((BOX.width - BOX.height) / 2, 6);
    expect(screen.getByTestId('exercise-demo-video').props.resizeMode).toBe('contain');
  });

  it('is plain studio grey until the clip has said how big it is', async () => {
    findYmoveDemo.mockResolvedValue(YMOVE);
    await open();
    laidOut();
    expect(screen.getByTestId('demo-backdrop')).toBeTruthy();
    expect(piece('left')).toBeNull();
    expect(piece('right')).toBeNull();
  });

  it('stays plain grey when the clip gives no real size', async () => {
    findYmoveDemo.mockResolvedValue(YMOVE);
    await open();
    laidOut();
    ready('exercise-demo-video', { width: 0, height: 0 });
    ready('exercise-demo-video', undefined);
    expect(piece('left')).toBeNull();
  });

  it('is plain studio grey when the exercise has a clip and no picture', async () => {
    findYmoveDemo.mockResolvedValue({ videoUrl: YMOVE.videoUrl, imageUrl: null });
    await open();
    laidOut();
    ready('exercise-demo-video', SQUARE);
    expect(screen.getByTestId('demo-backdrop')).toBeTruthy();
    expect(piece('left')).toBeNull();
  });

  it('has the space above and below, not at the sides, for a clip wider than the box', async () => {
    findYmoveDemo.mockResolvedValue(YMOVE);
    await open();
    laidOut();
    ready('exercise-demo-video', { width: 1920, height: 1080, orientation: 'landscape' });
    expect(piece('top')).toBeTruthy();
    expect(piece('bottom')).toBeTruthy();
    expect(piece('left')).toBeNull();
  });

  it('is made from a picture or GIF\'s own size when the demonstration is not a video', async () => {
    findYmoveDemo.mockResolvedValue({ videoUrl: null, imageUrl: 'https://img.example.com/press.gif' });
    await open();
    laidOut();
    act(() => { screen.getByTestId('exercise-demo-image').props.onLoad({ nativeEvent: { source: { width: 600, height: 600, uri: 'https://img.example.com/press.gif' } } }); });
    expect(picture().props.source).toEqual({ uri: 'https://img.example.com/press.gif' });
  });

  it('changes with the exercise: the next exercise\'s picture and size, not the last one\'s', async () => {
    findYmoveDemo.mockImplementation(VIDEO_AND_PICTURE_OF);
    await open();
    laidOut();
    ready('exercise-demo-video', SQUARE);
    expect(picture().props.source).toEqual({ uri: 'https://img.example.com/Overhead-Press.jpg' });
    await act(async () => { fireEvent.press(screen.getByLabelText('Next exercise')); });
    await settle();
    expect(screen.getByTestId('exercise-title').props.children).toBe('Lateral Raise');
    laidOut();
    ready('exercise-demo-video', { width: 540, height: 720, orientation: 'portrait' });
    expect(picture().props.source).toEqual({ uri: 'https://img.example.com/Lateral-Raise.jpg' });
    expect(StyleSheet.flatten(piece('left').props.style).width).toBeCloseTo((BOX.width - 210) / 2, 6);
  });

  it('is there at once for the next exercise when its clip, held ready behind, had said how big it is before its turn', async () => {
    findYmoveDemo.mockImplementation(VIDEO_AND_PICTURE_OF);
    await open();
    ready('exercise-demo-preload', { width: 540, height: 720, orientation: 'portrait' });
    await act(async () => { fireEvent.press(screen.getByLabelText('Next exercise')); });
    await settle();
    laidOut();
    expect(picture().props.source).toEqual({ uri: 'https://img.example.com/Lateral-Raise.jpg' });
    expect(StyleSheet.flatten(piece('left').props.style).width).toBeCloseTo((BOX.width - 210) / 2, 6);
  });

  it('gives the next exercise its own go at its picture when the last one\'s could not be loaded', async () => {
    findYmoveDemo.mockImplementation(VIDEO_AND_PICTURE_OF);
    await open();
    laidOut();
    ready('exercise-demo-video', SQUARE);
    act(() => { picture().props.onError({ nativeEvent: { error: 'no' } }); });
    expect(piece('left')).toBeNull();
    ready('exercise-demo-preload', SQUARE);
    await act(async () => { fireEvent.press(screen.getByLabelText('Next exercise')); });
    await settle();
    laidOut();
    expect(picture().props.source).toEqual({ uri: 'https://img.example.com/Lateral-Raise.jpg' });
  });

  it('does not stop the next clip being held ready behind it, which is fitted the same way (no jump when it comes on)', async () => {
    findYmoveDemo.mockImplementation(async (name) => ({ videoUrl: `https://cdn.example.com/${name.replace(/ /g, '-')}.mp4`, imageUrl: null }));
    await open();
    expect(screen.getByTestId('exercise-demo-preload').props.resizeMode).toBe('contain');
    expect(screen.getAllByTestId('demo-backdrop')).toHaveLength(1);
  });
});

describe('the video of the exercise that comes next', () => {
  const VIDEO_OF = (name) => ({ videoUrl: `https://cdn.example.com/${name.replace(/ /g, '-')}.mp4`, imageUrl: null });

  it('is loaded behind the one on screen, hidden and held, so that it is there when its set starts', async () => {
    findYmoveDemo.mockImplementation(async (name) => VIDEO_OF(name));
    await open();
    const shown = screen.getByTestId('exercise-demo-video');
    const ready = screen.getByTestId('exercise-demo-preload');
    expect(shown.props.source).toEqual({ uri: 'https://cdn.example.com/Overhead-Press.mp4' });
    expect(shown.props.shouldPlay).toBe(true);
    expect(ready.props.source).toEqual({ uri: 'https://cdn.example.com/Lateral-Raise.mp4' });
    expect(ready.props.shouldPlay).toBe(false);
    expect(ready.props.isMuted).toBe(true);
    expect(StyleSheet.flatten(ready.props.style).opacity).toBe(0);
  });

  it('becomes the one on screen when its set starts, without being loaded again (the box does not open on black)', async () => {
    findYmoveDemo.mockImplementation(async (name) => VIDEO_OF(name));
    await open();
    expect(mockVideoMounts).toEqual([
      'https://cdn.example.com/Overhead-Press.mp4',
      'https://cdn.example.com/Lateral-Raise.mp4',
    ]);
    await act(async () => { fireEvent.press(screen.getByLabelText('Next exercise')); });
    await settle();
    expect(screen.getByTestId('exercise-title').props.children).toBe('Lateral Raise');
    const shown = screen.getByTestId('exercise-demo-video');
    expect(shown.props.source).toEqual({ uri: 'https://cdn.example.com/Lateral-Raise.mp4' });
    expect(shown.props.shouldPlay).toBe(true);
    expect(StyleSheet.flatten(shown.props.style).opacity).toBeUndefined();
    // The raise was loaded once, as the video held ready, and not again when it became the one shown (the press after it is now the one held ready).
    expect(mockVideoMounts.filter((u) => u.includes('Lateral-Raise'))).toHaveLength(1);
    expect(screen.getByTestId('exercise-demo-preload').props.source).toEqual({ uri: 'https://cdn.example.com/Overhead-Press.mp4' });
  });

  it('is not held ready when the next set is another set of the exercise on screen (its video is the one shown)', async () => {
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [PRESS] }] });
    findYmoveDemo.mockImplementation(async (name) => VIDEO_OF(name));
    await open();
    expect(screen.queryByTestId('exercise-demo-preload')).toBeNull();
    expect(mockVideoMounts).toEqual(['https://cdn.example.com/Overhead-Press.mp4']);
  });

  it('is not held ready when it has no video (a picture only, or nothing)', async () => {
    findYmoveDemo.mockImplementation(async (name) => (name === 'Overhead Press' ? VIDEO_OF(name) : { videoUrl: null, imageUrl: 'https://cdn.example.com/raise.gif' }));
    await open();
    expect(screen.queryByTestId('exercise-demo-preload')).toBeNull();
  });
});

// The Next Moves cards were grey boxes with a play button: the picture of the exercise (YMove's, from hooks/useExerciseThumbs.js, which jest.setup.js stands in
// for with "no pictures") goes in the box, and the play button stays on top of it.
describe('the Next Moves cards', () => {
  const PICTURES = {
    'Overhead Press': { square: 'https://img.example.com/press-s.jpg', landscape: 'https://img.example.com/press-l.jpg', portrait: 'https://img.example.com/press-p.jpg' },
    'Lateral Raise': { square: null, landscape: 'https://img.example.com/raise-l.jpg', portrait: null },
  };
  afterEach(() => { useExerciseThumbs.mockReturnValue({}); });

  it('asks for the pictures of the exercises of the workout', async () => {
    useExerciseThumbs.mockClear();
    await open();
    expect(useExerciseThumbs).toHaveBeenCalledWith(['Overhead Press', 'Lateral Raise']);
  });

  it('shows the exercise\'s picture, in the landscape cut, in the box of each card', async () => {
    useExerciseThumbs.mockReturnValue(PICTURES);
    await open();
    const raise = screen.getAllByTestId('next-card-photo-e3');
    expect(raise.length).toBeGreaterThan(0);
    raise.forEach((photo) => expect(photo.props.source).toEqual({ uri: 'https://img.example.com/raise-l.jpg' }));
    const press = screen.getAllByTestId('next-card-photo-e1');
    press.forEach((photo) => expect(photo.props.source).toEqual({ uri: 'https://img.example.com/press-l.jpg' }));
  });

  it('keeps the play button on the picture, and the name and the set under it', async () => {
    useExerciseThumbs.mockReturnValue(PICTURES);
    await open();
    expect(screen.getAllByText('Lateral Raise').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Set 1').length).toBeGreaterThan(0);
    // the card's box holds the picture first and the play button after it, so the button is drawn over it
    const photo = screen.getAllByTestId('next-card-photo-e3-box')[0];
    let box = photo.parent;
    while (box && !(box.children.length > 1)) box = box.parent;
    const order = box.children.map((c) => (typeof c === 'string' ? 'text' : (c.props?.testID || 'other')));
    expect(order).toEqual(['next-card-photo-e3', 'other']);
  });

  it('keeps the grey box and its icon for an exercise that has no picture', async () => {
    useExerciseThumbs.mockReturnValue({ 'Lateral Raise': PICTURES['Lateral Raise'] });
    await open();
    expect(screen.queryAllByTestId('next-card-photo-e1')).toHaveLength(0);
    expect(screen.getAllByTestId('next-card-photo-e3').length).toBeGreaterThan(0);
  });

  it('is the grey boxes as before when no picture is known at all', async () => {
    await open();
    expect(screen.queryAllByTestId('next-card-photo-e1')).toHaveLength(0);
    expect(screen.queryAllByTestId('next-card-photo-e3')).toHaveLength(0);
    expect(screen.getAllByText('Lateral Raise').length).toBeGreaterThan(0);
  });
});
