// The Recommended Workouts row on the Home screen. It used to be four invented workouts (HIIT Blast, Morning Yoga, Strength Core, Cardio Mix),
// and then sessions worked out by the Today's Session engine. Now every card is a workout from the Community Workouts library, the same ones as
// on the Workouts tab, chosen for the level and the reported injuries on the profile. Tapping one saves it to My Workouts and opens it, as the
// Workouts tab does. The stores and the library are the real ones.
// jest.global-setup.js pins the zone to America/New_York; 9:30 PM on Wed 14 Oct there is 01:30Z on the 15th.
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('../src/config/firebase', () => ({ db: {}, functions: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  collection: jest.fn((db, ...path) => ({ path: path.join('/') })),
  doc: jest.fn((db, ...path) => ({ path: path.join('/') })),
  query: jest.fn((...parts) => ({ query: parts })),
  orderBy: jest.fn((field, dir) => ({ orderBy: field, dir })),
  limit: jest.fn((n) => ({ limit: n })),
  where: jest.fn((field, op, value) => ({ where: field, op, value })),
  documentId: jest.fn(() => '__name__'),
  getDocs: jest.fn(async () => ({ docs: [] })),
  getDoc: jest.fn(async () => ({ exists: () => false })),
  setDoc: jest.fn(async () => undefined),
}));
// No wearable is connected: Home asks both for today's recovery and gets nothing.
jest.mock('../services/rookService', () => ({ rookService: { getTodayRecovery: jest.fn(async () => null) } }));
jest.mock('../services/appleHealthService', () => ({ appleHealthService: { getTodayRecovery: jest.fn(async () => null), isAvailable: jest.fn(async () => false) } }));
jest.mock('expo-location', () => ({}), { virtual: true });
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Circle: 'Circle' }), { virtual: true });
jest.mock('react-native-chart-kit', () => ({ LineChart: 'LineChart', BarChart: 'BarChart' }), { virtual: true });
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => 'Icon' }), { virtual: true });
jest.mock('expo-router', () => {
  const push = jest.fn();
  const router = { push };
  return { Stack: { Screen: () => null }, useRouter: () => router, router };
}, { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { SafeAreaView: (props) => mockReact.createElement(mockRn.View, null, props.children) };
}, { virtual: true });
jest.mock('@/src/components/LoadingSkeleton', () => () => null);
jest.mock('@/components/StrengthScoreWidget', () => () => null);
jest.mock('@/components/FastingWidget', () => () => null);
jest.mock('@/components/MusicWidget', () => () => null);
jest.mock('@/components/WidgetEditorModal', () => () => null);
jest.mock('@/components/TodayBriefCard', () => () => null);

import { router } from 'expo-router';
import { setDoc } from 'firebase/firestore';
import Hq from '../app/hq';
import * as sessionService from '../services/sessionService';
import { useUserStore } from '../store/userStore';
import { useWorkoutStore } from '../store/workoutStore';
import { useRunningStore } from '../store/runningStore';
import { useHikingStore } from '../store/hikingStore';
import { useHomeWidgetsStore } from '../store/homeWidgetsStore';
import { getDefaultWidgetLayout } from '../lib/homeWidgets';
import { buildHomeCards } from '../lib/homeRecommendations';
import { communityWorkoutId, workoutFromCommunity } from '../lib/communityWorkouts';
import { COMMUNITY_WORKOUTS } from '../data/communityWorkouts';
import { INJURY_IDS } from '../lib/injuryRules';

const NOW = new Date('2026-10-15T01:30:00Z');
const user = (over = {}) => ({ uid: 'u1', name: 'Cj', fitnessLevel: 'intermediate', preferences: { preferredDuration: '30min' }, ...over });
const bySlug = (slug) => COMMUNITY_WORKOUTS.find((w) => w.slug === slug);

beforeAll(() => new Promise((resolve) => setTimeout(resolve, 20)));
beforeEach(() => {
  useWorkoutStore.setState({ completedWorkouts: [], workouts: [] });
  useRunningStore.setState({ runs: [] });
  useHikingStore.setState({ completedHikes: [] });
  useHomeWidgetsStore.setState({ layout: getDefaultWidgetLayout() });
  router.push.mockClear();
  setDoc.mockClear();
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

const openHome = async (person = user()) => {
  useUserStore.setState({ user: person });
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  const utils = render(<Hq />);
  await act(async () => {});
  return utils;
};

// The label a card is pressed by, and the cards the row should hold for a level and injuries.
const labelOf = (c) => `${c.title}, ${c.focus}, ${c.detail}, ${c.equipmentLabel}`;
const cardsFor = (level, injuries) => buildHomeCards({ level, injuries });
const cardFor = (level, slug) => cardsFor(level).find((c) => c.key === slug);
// The library's workouts the row is showing, in the order the library is written.
const showing = (utils) => COMMUNITY_WORKOUTS.filter((w) => utils.queryAllByLabelText(new RegExp(`^${w.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, `)).length > 0);

describe('Recommended Workouts on Home', () => {
  it('shows Community Workouts, each with its length and level, exercise count, equipment and first two exercises', async () => {
    const utils = await openHome();
    const cards = cardsFor('intermediate');
    expect(cards).toHaveLength(4);
    expect(utils.getByText('Recommended Workouts')).toBeTruthy();
    cards.forEach((c) => {
      expect(COMMUNITY_WORKOUTS.map((w) => w.name)).toContain(c.title);
      expect(utils.getAllByText(c.title).length).toBeGreaterThan(0);
      expect(utils.getAllByText(c.focus).length).toBeGreaterThan(0);
      expect(utils.getAllByText(c.detail).length).toBeGreaterThan(0);
      expect(utils.getAllByText(c.equipmentLabel).length).toBeGreaterThan(0);
      expect(utils.getAllByText(c.preview).length).toBeGreaterThan(0);
      expect(utils.getByLabelText(labelOf(c))).toBeTruthy();
    });
    expect(showing(utils).map((w) => w.slug)).toEqual(cards.map((c) => c.key));
  });

  it('says the same about a workout as the Workouts tab does', async () => {
    const utils = await openHome(user({ fitnessLevel: 'beginner' }));
    expect(utils.getByLabelText('Goblet Gang, 25 min · Beginner, 6 exercises, Dumbbells and a bench')).toBeTruthy();
    expect(utils.getByLabelText('Living Room Reset, 17 min · Beginner, 5 exercises, No equipment')).toBeTruthy();
  });

  it('no longer shows the four invented workouts, or a session worked out for today', async () => {
    const utils = await openHome();
    ['HIIT Blast', 'Morning Yoga', 'Strength Core', 'Cardio Mix'].forEach((name) => expect(utils.queryByText(name)).toBeNull());
    expect(utils.queryByText('TODAY')).toBeNull();
  });

  it('does not ask the Today\'s Session engine for anything', async () => {
    const spy = jest.spyOn(sessionService, 'readSessionInputs');
    await openHome();
    expect(spy).not.toHaveBeenCalled();
  });

  it('follows the level on the profile', async () => {
    for (const level of ['beginner', 'intermediate', 'advanced']) {
      const utils = await openHome(user({ fitnessLevel: level }));
      expect(showing(utils).map((w) => w.slug)).toEqual(cardsFor(level).map((c) => c.key));
      showing(utils).forEach((w) => expect(w.difficulty).toBe(level));
      utils.unmount();
    }
  });

  it('treats a profile with no level as a beginner', async () => {
    const utils = await openHome(user({ fitnessLevel: undefined }));
    expect(showing(utils).map((w) => w.slug)).toEqual(cardsFor('beginner').map((c) => c.key));
  });

  it('leaves out a workout with an exercise that a reported injury rules out', async () => {
    const utils = await openHome(user({ fitnessLevel: 'beginner', fitnessMetrics: { injuries: ['knee'] } }));
    expect(utils.queryByText('Goblet Gang')).toBeNull();
    expect(utils.queryByText('Living Room Reset')).toBeNull();
    expect(showing(utils).map((w) => w.slug)).toEqual(cardsFor('beginner', ['knee']).map((c) => c.key));
    expect(showing(utils)).toHaveLength(4);
  });

  it('changes while the screen is open when the level on the profile changes', async () => {
    const utils = await openHome(user({ fitnessLevel: 'beginner' }));
    expect(utils.getAllByText('Living Room Reset').length).toBeGreaterThan(0);
    await act(async () => { useUserStore.setState({ user: user({ fitnessLevel: 'advanced' }) }); });
    expect(utils.queryByText('Living Room Reset')).toBeNull();
    expect(utils.getAllByText('Redline').length).toBeGreaterThan(0);
  });

  it('changes while the screen is open when an injury is reported', async () => {
    const utils = await openHome(user({ fitnessLevel: 'beginner' }));
    expect(utils.getAllByText('Goblet Gang').length).toBeGreaterThan(0);
    await act(async () => { useUserStore.setState({ user: user({ fitnessLevel: 'beginner', fitnessMetrics: { injuries: ['knee'] } }) }); });
    expect(utils.queryByText('Goblet Gang')).toBeNull();
  });

  it('says so, and points to the Workouts tab, when none of them suit', async () => {
    const utils = await openHome(user({ fitnessMetrics: { injuries: INJURY_IDS } }));
    expect(showing(utils)).toHaveLength(0);
    expect(utils.getByText('None of the Community Workouts suit your level and injuries right now. Tap to see them all on the Workouts tab.')).toBeTruthy();
    fireEvent.press(utils.getByLabelText('Open Community Workouts'));
    expect(router.push).toHaveBeenLastCalledWith('/workouts');
  });
});

describe('Pressing a Recommended Workouts card', () => {
  const press = async (utils, slug) => {
    await act(async () => { fireEvent.press(utils.getByLabelText(labelOf(cardFor('intermediate', slug)))); });
  };

  it('saves the workout to My Workouts under its one fixed id, as the Workouts tab does, and opens it', async () => {
    const utils = await openHome();
    await press(utils, 'bar-crawl');
    const id = communityWorkoutId('bar-crawl');
    expect(id).toBe('community-bar-crawl');
    expect(useWorkoutStore.getState().workouts).toEqual([workoutFromCommunity(bySlug('bar-crawl'))]);
    expect(useWorkoutStore.getState().workouts[0]).toMatchObject({ id, name: 'Bar Crawl', source: 'community', difficulty: 'intermediate' });
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(setDoc.mock.calls[0][0]).toEqual({ path: `users/u1/workoutTemplates/${id}` });
    expect(setDoc.mock.calls[0][1]).toMatchObject({ id, name: 'Bar Crawl', source: 'community' });
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenLastCalledWith(`/workout/${id}`);
  });

  it('opens one that is already in My Workouts as it is, and does not save it again', async () => {
    const utils = await openHome();
    await press(utils, 'bar-crawl');
    setDoc.mockClear();
    router.push.mockClear();
    await press(utils, 'bar-crawl');
    expect(useWorkoutStore.getState().workouts).toHaveLength(1);
    expect(setDoc).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenLastCalledWith('/workout/community-bar-crawl');
  });

  it('saves each workout under its own id', async () => {
    const utils = await openHome();
    await press(utils, 'bar-crawl');
    await press(utils, 'sweat-equity');
    expect(useWorkoutStore.getState().workouts.map((w) => w.id)).toEqual(['community-bar-crawl', 'community-sweat-equity']);
    expect(router.push).toHaveBeenLastCalledWith('/workout/community-sweat-equity');
  });

  it('never opens Today\'s Session', async () => {
    const utils = await openHome();
    await press(utils, 'sweat-equity');
    expect(router.push).toHaveBeenCalled();
    router.push.mock.calls.forEach(([target]) => {
      expect(typeof target).toBe('string');
      expect(target).not.toMatch(/session/);
    });
  });

  it('saves it once when pressed twice before the save is done, and works again afterwards', async () => {
    const utils = await openHome();
    let finish;
    const addWorkout = jest.fn((workout) => new Promise((resolve) => { finish = () => resolve(workout); }));
    useWorkoutStore.setState({ addWorkout });
    const button = utils.getByLabelText(labelOf(cardFor('intermediate', 'bar-crawl')));
    const other = utils.getByLabelText(labelOf(cardFor('intermediate', 'sweat-equity')));
    await act(async () => { fireEvent.press(button); });
    await act(async () => { fireEvent.press(button); });
    await act(async () => { fireEvent.press(other); });
    expect(addWorkout).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
    await act(async () => { finish(); });
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenLastCalledWith('/workout/community-bar-crawl');
    await act(async () => { fireEvent.press(other); });
    expect(addWorkout).toHaveBeenCalledTimes(2);
    await act(async () => { finish(); });
    expect(router.push).toHaveBeenLastCalledWith('/workout/community-sweat-equity');
  });
});

describe('Invite your friends on Home', () => {
  it('opens the invite screen, where the person has a code to share', async () => {
    const utils = await openHome();
    fireEvent.press(utils.getByLabelText('Invite your friends'));
    expect(router.push).toHaveBeenLastCalledWith('/invite');
  });

  it('promises what the app really gives (Pro days), not the free exercise nothing ever delivered', async () => {
    const utils = await openHome();
    expect(utils.getByText('Share your code. When a friend joins, you both get free Pro days.')).toBeTruthy();
    expect(utils.queryByText(/free exercise/i)).toBeNull();
  });

  it('no longer sends the person to Community', async () => {
    const utils = await openHome();
    fireEvent.press(utils.getByLabelText('Invite your friends'));
    expect(router.push).not.toHaveBeenCalledWith('/community');
  });
});
