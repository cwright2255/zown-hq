// The detail page behind "View more" (app/health/[metric].jsx): it reads the same stores the Home tile does (the readings, the water, the
// workouts, runs and hikes, and the person), draws the page for the name in the link, opens a source in the browser, goes back, and says
// so for a name that is not a page.
import React from 'react';
import { Linking } from 'react-native';
import { act, render, fireEvent, within } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path' }), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { SafeAreaView: (props) => mockReact.createElement(mockRn.View, null, props.children) };
}, { virtual: true });
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockParams;
const mockOptions = [];
jest.mock('expo-router', () => ({
  Stack: { Screen: (props) => { mockOptions.push(props.options); return null; } },
  router: { back: (...a) => mockBack(...a), replace: (...a) => mockReplace(...a) },
  useLocalSearchParams: () => mockParams,
}), { virtual: true });

let mockHealth;
let mockUser;
let mockWorkouts;
let mockRuns;
let mockHikes;
jest.mock('@/store/healthStore', () => ({ useHealthStore: (select) => select(mockHealth) }));
jest.mock('@/store/userStore', () => ({ useUserStore: (select) => select(mockUser) }));
jest.mock('@/store/workoutStore', () => ({ useWorkoutStore: (select) => select(mockWorkouts) }));
jest.mock('@/store/runningStore', () => ({ useRunningStore: (select) => select(mockRuns) }));
jest.mock('@/store/hikingStore', () => ({ useHikingStore: (select) => select(mockHikes) }));

import MetricScreen from '../app/health/[metric]';
import { shiftDateKey } from '../lib/localDate';

const TODAY = '2026-11-24';
const NOON = new Date('2026-11-24T17:00:00Z'); // 12:00 in New Jersey

const steady = (field, value, days = 28) => {
  const out = {};
  for (let i = 1; i <= days; i += 1) out[shiftDateKey(TODAY, -i)] = { [field]: value };
  return out;
};

beforeEach(() => {
  jest.useFakeTimers({ now: NOON, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  mockParams = { metric: 'heart' };
  mockHealth = {
    rookRecovery: { source: 'WHOOP', restingHeartRate: 58, hrv: 61, sleepHours: 7.4 },
    readingsHistory: steady('restingHeartRate', 62),
    hydration: { glasses: 3, target: 8, date: TODAY },
  };
  mockUser = { user: { uid: 'u1', age: 30, gender: 'Male' } };
  mockWorkouts = { completedWorkouts: [] };
  mockRuns = { runs: [] };
  mockHikes = { completedHikes: [] };
  mockOptions.length = 0;
  mockBack.mockClear();
  mockReplace.mockClear();
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('the detail screen', () => {
  it('draws the page for the name in the link, from the same stores as the Home tile', () => {
    const { getByTestId } = render(<MetricScreen />);
    expect(getByTestId('metric-detail-heart')).toBeTruthy();
    expect(getByTestId('metric-hero-value').props.children).toBe('58');
    expect(getByTestId('metric-fact-usual-value').props.children).toBe('↓ 4 vs your usual 62');
    expect(getByTestId('metric-fact-range-value').props.children).toBe('62 to 75 bpm'); // from the person's age, 30
  });

  it.each([
    ['sleep', '7.4', 'h'],
    ['hrv', '61', 'ms'],
    ['hydration', '3 / 8', 'glasses'],
  ])('draws the %s page', (metric, value, unit) => {
    mockParams = { metric };
    const { getByTestId } = render(<MetricScreen />);
    expect(getByTestId(`metric-detail-${metric}`)).toBeTruthy();
    expect(getByTestId('metric-hero-value').props.children).toBe(value);
    expect(getByTestId('metric-hero-unit').props.children).toBe(unit);
  });

  it('uses the first name when the link repeats it', () => {
    mockParams = { metric: ['sleep', 'heart'] };
    expect(render(<MetricScreen />).getByTestId('metric-detail-sleep')).toBeTruthy();
  });

  it('uses the person\'s gender and age for the water guideline', () => {
    mockParams = { metric: 'hydration' };
    const man = render(<MetricScreen />);
    expect(man.getByTestId('metric-fact-guideline-male-value').props.children).toBe('101 fl oz (2,987 ml)');
    expect(man.queryByTestId('metric-fact-guideline-female')).toBeNull(); // only the person's own, not both
    mockUser = { user: { uid: 'u1', age: 30, gender: 'Female' } };
    const woman = render(<MetricScreen />);
    expect(woman.getByTestId('metric-fact-guideline-female-value').props.children).toBe('74 fl oz (2,188 ml)');
    expect(woman.queryByTestId('metric-fact-guideline-male')).toBeNull();
    mockUser = { user: { uid: 'u1', age: 16, gender: 'Female' } };
    expect(render(<MetricScreen />).queryByTestId('metric-fact-guideline-female')).toBeNull(); // under 19: from the age
  });

  it('says a workout, a run or a hike logged today on the Hydration page, from the stores Home loads', () => {
    mockParams = { metric: 'hydration' };
    const workout = (day) => ({ date: `${day}T12:00:00`, caloriesBurned: 300 });
    const run = (day) => ({ endTime: `${day}T08:00:00`, calories: 400 });
    const hike = (day) => ({ completedAt: `${day}T09:00:00`, calories: 500 });
    const says = () => render(<MetricScreen />).queryByTestId('metric-insight-workout') !== null;
    expect(says()).toBe(false);
    mockWorkouts = { completedWorkouts: [workout(TODAY)] };
    expect(says()).toBe(true);
    mockWorkouts = { completedWorkouts: [workout(shiftDateKey(TODAY, -1))] };
    expect(says()).toBe(false); // yesterday's is not today's
    mockRuns = { runs: [run(TODAY)] };
    expect(says()).toBe(true);
    mockRuns = { runs: [] };
    mockHikes = { completedHikes: [hike(TODAY)] };
    expect(says()).toBe(true);
  });

  it('says the sentences about the person\'s own readings, from the record in the store', () => {
    mockHealth = { ...mockHealth, rookRecovery: { source: 'WHOOP', restingHeartRate: 68, sleepHours: 6.2 }, readingsHistory: steady('restingHeartRate', 62) };
    const { getByTestId } = render(<MetricScreen />);
    expect(getByTestId('metric-insight-above-usual').props.children).toBeTruthy();
    expect(within(getByTestId('metric-insight-above-usual')).getByText('Your resting heart rate is above your usual. Last night you slept 6.2 hours, and you are at 3 of 8 glasses of water so far today.')).toBeTruthy();
  });

  it('draws when the training stores have nothing loaded yet', () => {
    mockWorkouts = { completedWorkouts: undefined };
    mockRuns = { runs: null };
    mockHikes = { completedHikes: undefined };
    for (const metric of ['heart', 'sleep', 'hrv', 'hydration']) {
      mockParams = { metric };
      expect(render(<MetricScreen />).getByTestId(`metric-detail-${metric}`)).toBeTruthy();
    }
  });

  it('draws with no signed-in person and no readings', () => {
    mockUser = { user: null };
    mockHealth = { rookRecovery: null, readingsHistory: {}, hydration: undefined };
    for (const metric of ['heart', 'sleep', 'hrv', 'hydration']) {
      mockParams = { metric };
      expect(render(<MetricScreen />).getByTestId(`metric-detail-${metric}`)).toBeTruthy();
    }
  });

  it('hides the navigator\'s own header, because the page has its own back button', () => {
    render(<MetricScreen />);
    expect(mockOptions).toContainEqual({ headerShown: false });
  });

  it('goes back from the back button, which can be found and is big enough to tap', () => {
    const { getByTestId } = render(<MetricScreen />);
    const back = getByTestId('metric-back');
    expect(back.props.accessibilityLabel).toBe('Back');
    expect(back.props.accessibilityRole).toBe('button');
    fireEvent.press(back);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('leaves room under the last card for the bottom navigation', () => {
    const { getByTestId } = render(<MetricScreen />);
    expect(getByTestId('metric-scroll').props.contentContainerStyle).toMatchObject({ paddingBottom: 120 });
  });

  it('opens a source in the browser', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const { getByTestId } = render(<MetricScreen />);
    fireEvent.press(getByTestId('metric-source-cora'));
    expect(open).toHaveBeenCalledWith('https://www.corahealth.app/heart-rate/80-bpm');
  });

  it('does not crash when the phone cannot open the link', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no browser'));
    const { getByTestId } = render(<MetricScreen />);
    await act(async () => { fireEvent.press(getByTestId('metric-source-cora')); });
    expect(getByTestId('metric-detail-heart')).toBeTruthy();
  });
});

describe('a name that is not a page', () => {
  it.each([['steps'], [''], [undefined]])('says there is no such page for %p, and offers Health', (metric) => {
    mockParams = { metric };
    const { getByTestId, getByText, queryByTestId } = render(<MetricScreen />);
    expect(getByText('No such page')).toBeTruthy();
    expect(queryByTestId('metric-hero')).toBeNull();
    fireEvent.press(getByTestId('metric-missing-health'));
    expect(mockReplace).toHaveBeenCalledWith('/health');
  });

  it('still has a back button', () => {
    mockParams = { metric: 'nope' };
    fireEvent.press(render(<MetricScreen />).getByTestId('metric-back'));
    expect(mockBack).toHaveBeenCalled();
  });
});
