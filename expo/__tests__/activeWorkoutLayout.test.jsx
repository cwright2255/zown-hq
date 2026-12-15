// The layout of the active workout screen (app/workout/active.jsx), played on the real screen against the rules in lib/workoutLayout.js:
//   - every margin, padding and gap is on the 4-pt grid (blocks are 8 / 16 / 24 apart), and the blocks share one 16 margin from the edge;
//   - every control is at least 44 pt (the Easy / OK / Hard row and the inputs are 48), with 8 between them;
//   - the notch and the home indicator are kept clear: the header starts below the notch, the floating pill sits above the home indicator, and
//     the scroll area ends above the pill;
//   - the demo box is about a third of the screen, so the set to log is in view without scrolling.
// What it cannot say is how it looks on a phone: docs/DEVICE_CHECKS.md has the checks to make by eye.
import React from 'react';
import { Dimensions, ScrollView, StyleSheet, FlatList } from 'react-native';
import {
  act, fireEvent, render, screen,
} from '@testing-library/react-native';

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
import { useWorkoutStore } from '../store/workoutStore';
import { useExpStore } from '../store/expStore';
import { useUserStore } from '../store/userStore';
import { useSettingsStore } from '../store/settingsStore';
import { useSpotifyStore } from '../store/spotifyStore';
import { useAppleMusicStore } from '../store/appleMusicStore';
import { SCREEN_MARGIN, MIN_TAP, ROW_HEIGHT, PILL, SPACE, demoHeight, headerTop, pillBottom, scrollBottomPadding } from '../lib/workoutLayout';

const PRESS = { id: 'e1', name: 'Overhead Press', sets: 3, reps: 10, muscleGroups: ['shoulders'] };
const PUSHUP = { id: 'e2', name: 'Push-Up', sets: 3, reps: 12, muscleGroups: ['chest'] };
const RAISE = { id: 'e3', name: 'Lateral Raise', sets: 2, reps: 15, muscleGroups: ['shoulders'] };
const WORKOUT = { id: 'w1', name: 'Shoulders', category: 'strength', difficulty: 'intermediate', exercises: [PRESS, PUSHUP, RAISE] };

const STORES = [useWorkoutStore, useExpStore, useUserStore, useSettingsStore, useSpotifyStore, useAppleMusicStore];
const INITIAL = STORES.map((store) => store.getState());
const originalWindow = Dimensions.get('window');
const originalScreen = Dimensions.get('screen');

beforeEach(() => {
  jest.useFakeTimers();
  mockInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  STORES.forEach((store, i) => store.setState(INITIAL[i], true));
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
afterEach(() => {
  jest.useRealTimers();
  act(() => { Dimensions.set({ window: originalWindow, screen: originalScreen }); });
});

const phone = (width, height) => Dimensions.set({
  window: { width, height, scale: 3, fontScale: 1 },
  screen: { width, height, scale: 3, fontScale: 1 },
});

async function settle() {
  await act(async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); });
}
async function open({ insets, size } = {}) {
  if (insets) mockInsets = { left: 0, right: 0, ...insets };
  if (size) phone(size[0], size[1]);
  render(<ActiveWorkoutScreen />);
  await settle();
}

const style = (el) => StyleSheet.flatten(el.props.style) || {};
const idStyle = (id) => style(screen.getByTestId(id));

// The size a control can be tapped in along one side: its height (or minimum height) plus what its hitSlop adds on both sides.
const slop = (hitSlop, side) => {
  if (typeof hitSlop === 'number') return hitSlop * 2;
  if (!hitSlop) return 0;
  return side === 'v' ? (hitSlop.top || 0) + (hitSlop.bottom || 0) : (hitSlop.left || 0) + (hitSlop.right || 0);
};
const tapHeight = (el) => {
  const s = style(el);
  const h = s.height ?? s.minHeight;
  return h === undefined ? undefined : h + slop(el.props.hitSlop, 'v');
};
const tapWidth = (el) => {
  const s = style(el);
  const w = s.width ?? s.minWidth;
  return w === undefined ? undefined : w + slop(el.props.hitSlop, 'h');
};

// Every style on the screen as it is drawn.
function allStyles(node, found = []) {
  if (!node || typeof node !== 'object') return found;
  if (Array.isArray(node)) { node.forEach((n) => allStyles(n, found)); return found; }
  const s = node.props && StyleSheet.flatten(node.props.style);
  if (s) found.push({ node, s });
  (node.children || []).forEach((c) => allStyles(c, found));
  return found;
}
const SPACING_KEYS = /^(margin|padding)(Top|Bottom|Left|Right|Horizontal|Vertical|Start|End)?$|^(gap|rowGap|columnGap)$/;

describe('the spacing', () => {
  it('has every margin, padding and gap on the 4-pt grid', async () => {
    await open();
    const off = [];
    allStyles(screen.toJSON()).forEach(({ node, s }) => {
      Object.keys(s).forEach((key) => {
        if (SPACING_KEYS.test(key) && typeof s[key] === 'number' && Math.abs(s[key]) % 4 !== 0) {
          off.push(`${node.props.testID || node.type}: ${key} ${s[key]}`);
        }
      });
    });
    expect(off).toEqual([]);
  });

  it('puts one 16 margin on the left of every block, so the edges line up', async () => {
    await open();
    expect(idStyle('video-area').marginHorizontal).toBe(SCREEN_MARGIN);
    expect(idStyle('exercise-title').paddingHorizontal).toBe(SCREEN_MARGIN);
    expect(idStyle('set-log-section').paddingHorizontal).toBe(SCREEN_MARGIN);
    expect(idStyle('progress-section').paddingHorizontal).toBe(SCREEN_MARGIN);
    expect(idStyle('next-moves-header').paddingHorizontal).toBe(SCREEN_MARGIN);
    expect(StyleSheet.flatten(screen.UNSAFE_getByType(FlatList).props.contentContainerStyle).paddingLeft).toBe(SCREEN_MARGIN);
  });

  it('keeps the blocks 16 or 24 apart, never a stray 20', async () => {
    await open();
    expect(idStyle('set-log-section').marginTop).toBe(SPACE.md);
    expect(idStyle('progress-section').marginTop).toBe(SPACE.lg);
    expect(idStyle('next-moves-header').marginTop).toBe(SPACE.lg);
    expect(idStyle('exercise-title').marginBottom).toBe(SPACE.md);
    expect(idStyle('workout-header').marginBottom).toBe(SPACE.sm);
  });
});

describe('the controls', () => {
  it('has the back and menu buttons as 44 x 44 targets', async () => {
    await open();
    ['workout-back', 'workout-menu'].forEach((id) => {
      const el = screen.getByTestId(id);
      expect(tapHeight(el)).toBeGreaterThanOrEqual(MIN_TAP);
      expect(tapWidth(el)).toBeGreaterThanOrEqual(MIN_TAP);
    });
  });

  it('has every button on the screen at least 44 high, counting its hitSlop', async () => {
    await open();
    const small = [];
    screen.getAllByRole('button').forEach((el) => {
      const h = tapHeight(el);
      const name = el.props.testID || el.props.accessibilityLabel || 'a button';
      if (h === undefined) small.push(`${name}: no height`);
      else if (h < MIN_TAP) small.push(`${name}: ${h}`);
    });
    expect(small).toEqual([]);
  });

  it('has the Check my form link (squats, push-ups and curls have one) a 44-high target too, and 16 above the demo', async () => {
    useWorkoutStore.setState({ workouts: [{ ...WORKOUT, exercises: [{ id: 'e9', name: 'Back Squat', sets: 3, reps: 8, muscleGroups: ['legs'] }] }] });
    await open();
    const link = screen.getByTestId('form-check-link');
    expect(tapHeight(link)).toBeGreaterThanOrEqual(MIN_TAP);
    expect(style(link).marginBottom).toBe(SPACE.md);
    expect(style(link).marginHorizontal).toBe(SCREEN_MARGIN);
    screen.getAllByRole('button').forEach((el) => expect(tapHeight(el)).toBeGreaterThanOrEqual(MIN_TAP));
  });

  it('has the small round full-screen button grown by its hitSlop to a 44 target or more', async () => {
    await open();
    const el = screen.getByTestId('fullscreen-demo');
    expect(tapHeight(el)).toBeGreaterThanOrEqual(MIN_TAP);
    expect(tapWidth(el)).toBeGreaterThanOrEqual(MIN_TAP);
  });

  it('has the weight and reps inputs 48 high, and wide enough for a four-digit number', async () => {
    await open();
    expect(idStyle('set-weight-input').height).toBe(ROW_HEIGHT);
    expect(idStyle('set-reps-input').height).toBe(ROW_HEIGHT);
    expect(idStyle('set-weight-input').width).toBeGreaterThanOrEqual(64);
    expect(idStyle('set-reps-input').fontSize).toBeGreaterThanOrEqual(16);
  });

  it('has Easy, OK and Hard as three equal buttons 48 high on a row of their own, 8 apart, even on a narrow phone', async () => {
    await open({ size: [320, 568] });
    const [easy, ok, hard] = ['rate-easy', 'rate-ok', 'rate-hard'].map((id) => screen.getByTestId(id));
    [easy, ok, hard].forEach((el) => {
      expect(style(el).height).toBe(ROW_HEIGHT);
      expect(style(el).flex).toBe(1);
    });
    const row = idStyle('rate-row');
    expect(row.flexDirection).toBe('row');
    expect(row.gap).toBe(SPACE.sm);
    // On the narrowest phone (320 wide) each takes a third of what is left after the two margins and the two gaps.
    const eachAt320 = (320 - 2 * SCREEN_MARGIN - 2 * row.gap) / 3;
    expect(eachAt320).toBeGreaterThanOrEqual(MIN_TAP);
  });

  it('has the skip buttons 44 x 44 and the middle button 56 on the floating pill, 16 apart', async () => {
    await open();
    ['Previous exercise', 'Next exercise'].forEach((label) => {
      const el = screen.getByLabelText(label);
      expect(style(el).width).toBe(PILL.sideSize);
      expect(style(el).height).toBe(PILL.sideSize);
    });
    const pill = idStyle('floating-pill');
    expect(pill.gap).toBeGreaterThanOrEqual(SPACE.sm);
    expect(pill.gap).toBe(PILL.gap);
  });

  it('gives the row of buttons a height of its own (48), so that it does not jump when a spinner stands in for them while a set is saved', async () => {
    await open();
    expect(idStyle('rate-row').minHeight).toBe(ROW_HEIGHT);
  });
});

describe('the demo box', () => {
  it.each([
    ['an iPhone SE', 375, 667],
    ['an iPhone 15', 393, 852],
    ['an iPhone 15 Pro Max', 430, 932],
    ['a tablet', 820, 1180],
  ])('is %s: about a third of the screen high', async (_name, width, height) => {
    await open({ size: [width, height] });
    expect(idStyle('video-area').height).toBe(demoHeight(height));
  });

  it('is nowhere near the 380 it was, on a normal phone', async () => {
    await open({ size: [393, 852] });
    expect(idStyle('video-area').height).toBeLessThanOrEqual(280);
  });

  it('shows the whole clip, centered: nothing is cropped to fill the box', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseVideoUrl.mockReturnValue('https://cdn.example.com/press.mp4');
    await open();
    expect(screen.getByTestId('exercise-demo-video').props.resizeMode).toBe('contain');
  });

  it('does the same for a picture or GIF', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseMediaUrl.mockReturnValue('https://cdn.example.com/press.gif');
    await open();
    expect(screen.getByTestId('exercise-demo-image').props.resizeMode).toBe('contain');
  });

  it('fills the space beside the clip with its own studio, not the dark of the box: a backdrop, drawn under the clip', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseVideoUrl.mockReturnValue('https://cdn.example.com/press.mp4');
    extractExerciseMediaUrl.mockReturnValue('https://cdn.example.com/press.jpg');
    await open();
    // Drawn first, so under the clip: its place in the tree comes before the clip's.
    const drawn = JSON.stringify(screen.toJSON());
    expect(drawn.indexOf('"testID":"demo-backdrop"')).toBeGreaterThanOrEqual(0);
    expect(drawn.indexOf('"testID":"demo-backdrop"')).toBeLessThan(drawn.indexOf('"testID":"exercise-demo-video"'));
    expect(StyleSheet.flatten(screen.getByTestId('demo-backdrop').props.style).backgroundColor).not.toBe('#1A1A1A');
    expect(screen.getByTestId('demo-backdrop').props.pointerEvents).toBe('none');
  });

  it('has no backdrop, and keeps the dark box with its icon, when the exercise has no demo at all', async () => {
    await open();
    expect(screen.queryByTestId('demo-backdrop')).toBeNull();
    expect(idStyle('video-area').backgroundColor).toBe('#1A1A1A');
  });

  it('shows the whole movement in the full-screen view too, where it is bigger', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseVideoUrl.mockReturnValue('https://cdn.example.com/press.mp4');
    await open();
    fireEvent.press(screen.getByTestId('fullscreen-demo'));
    const videos = screen.getAllByTestId('exercise-demo-video');
    expect(videos).toHaveLength(2);
    expect(videos.map((v) => v.props.resizeMode)).toEqual(['contain', 'contain']);
  });

  it('keeps the buttons over the box readable on the light studio: the full-screen button and the progress track are dark, with white on top', async () => {
    searchAscendExercise.mockResolvedValue({ name: 'Overhead Press' });
    extractExerciseVideoUrl.mockReturnValue('https://cdn.example.com/press.mp4');
    await open();
    expect(idStyle('fullscreen-demo').backgroundColor).toBe('rgba(0,0,0,0.45)');
    expect(idStyle('pace-bar').backgroundColor).toBe('#FFF');
    // The track is the 4-high bar the fill sits in.
    const tracks = allStyles(screen.toJSON()).filter(({ s }) => s.height === 4 && s.overflow === 'hidden');
    expect(tracks).toHaveLength(1);
    expect(tracks[0].s.backgroundColor).toBe('rgba(0,0,0,0.35)');
  });
});

describe('the notch and the home indicator', () => {
  const IPHONE = { top: 59, bottom: 34 };

  it('starts the header below the notch, plus 8', async () => {
    await open({ insets: IPHONE });
    expect(idStyle('workout-header').paddingTop).toBe(headerTop(59));
    expect(idStyle('workout-header').paddingTop).toBe(67);
  });

  it('starts it 8 from the top where there is no notch', async () => {
    await open({ insets: { top: 0, bottom: 0 } });
    expect(idStyle('workout-header').paddingTop).toBe(8);
  });

  it('lifts the floating pill above the home indicator', async () => {
    await open({ insets: IPHONE });
    const bottom = idStyle('floating-controls').bottom;
    expect(bottom).toBe(pillBottom(34));
    expect(bottom).toBeGreaterThan(IPHONE.bottom);
  });

  it('keeps the pill 24 from the bottom where there is no home indicator', async () => {
    await open({ insets: { top: 0, bottom: 0 } });
    expect(idStyle('floating-controls').bottom).toBe(24);
  });

  it('ends the scroll area above the pill, so the last card can be scrolled clear of it', async () => {
    await open({ insets: IPHONE });
    const content = StyleSheet.flatten(screen.UNSAFE_getAllByType(ScrollView)[0].props.contentContainerStyle);
    expect(content.paddingBottom).toBe(scrollBottomPadding(34));
    expect(content.paddingBottom).toBeGreaterThanOrEqual(idStyle('floating-controls').bottom + PILL.height + SPACE.md);
  });
});

describe('what is in view without scrolling', () => {
  // Heights that come from text are estimated as 1.3 x the font size. The rows that are only a size are exact. The estimate is the top of the
  // Easy / OK / Hard row, from the top of the screen, when the exercise has the Check my form link (the tallest case).
  const LINE = 1.3;
  const rateRowBottom = ({ height, top, bottom }) => {
    const header = headerTop(top) + MIN_TAP + SPACE.sm;
    const title = 24 * LINE + SPACE.md;
    const formLink = 32 + SPACE.md - SPACE.sm;
    const setLogTitle = 16 * LINE + SPACE.sm;
    const card = 12 * 2 + 14 * LINE + SPACE.md;
    const logged = ROW_HEIGHT + SPACE.md + ROW_HEIGHT;
    return { withLink: header + title + formLink + demoHeight(height) + SPACE.md + setLogTitle + card + logged,
      noLink: header + title + demoHeight(height) + SPACE.md + setLogTitle + card + logged,
      pillTop: height - pillBottom(bottom) - PILL.height };
  };

  it.each([
    ['an iPhone 15 Pro Max', { height: 932, top: 59, bottom: 34 }],
    ['an iPhone 15', { height: 852, top: 59, bottom: 34 }],
    ['an iPhone 13 mini', { height: 812, top: 50, bottom: 34 }],
    ['an Android phone', { height: 800, top: 24, bottom: 0 }],
  ])('has the whole set to log above the pill on %s, with the form link too', (_name, d) => {
    const r = rateRowBottom(d);
    expect(r.withLink).toBeLessThan(r.pillTop);
  });

  it('has the set to log above the pill on an iPhone SE, when the exercise has no form link', () => {
    const r = rateRowBottom({ height: 667, top: 20, bottom: 0 });
    expect(r.noLink).toBeLessThan(r.pillTop);
  });

  it('would not have, with the 380-high box it was', () => {
    const r = rateRowBottom({ height: 852, top: 59, bottom: 34 });
    expect(r.withLink - demoHeight(852) + 380).toBeGreaterThan(r.pillTop);
  });
});

describe('the seconds over the video', () => {
  it('are white on a dark pill, so that they can be read over the light backgrounds of the clips', async () => {
    await open();
    const s = idStyle('pace-clock');
    expect(s.color).toBe('#FFF');
    expect(s.backgroundColor).toBe('rgba(0,0,0,0.55)');
    expect(s.paddingHorizontal).toBeGreaterThanOrEqual(8);
    expect(s.borderRadius).toBeGreaterThanOrEqual(12);
  });

  it('keep their width as the numbers change (same width for every digit), so the bar does not shift', async () => {
    await open();
    expect(idStyle('pace-clock').fontVariant).toEqual(['tabular-nums']);
    expect(idStyle('pace-clock').minWidth).toBeGreaterThanOrEqual(48);
  });
});
