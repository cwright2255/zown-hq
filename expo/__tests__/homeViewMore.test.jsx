// The Home screen's Heart, Sleep, Resting HRV and Hydration tiles each have a "View more" button that opens their detail page
// (app/health/[metric].jsx), beside the button the tile already had. Also: a Heart or Resting HRV reading from an earlier day (Apple Health
// gives its latest sample, whatever day that is) is a dash on the tile, not the number.
import React from 'react';
import { RefreshControl, StyleSheet, Text } from 'react-native';
import { act, render, fireEvent } from '@testing-library/react-native';

jest.mock('../src/config/firebase', () => ({ db: {}, functions: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../services/rookService', () => ({ rookService: {} }));
jest.mock('../services/appleHealthService', () => ({ appleHealthService: {} }));
jest.mock('expo-location', () => ({}), { virtual: true }); // the hiking store imports it; no GPS is used here
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Circle: 'Circle' }), { virtual: true });
jest.mock('react-native-chart-kit', () => ({ LineChart: 'LineChart', BarChart: 'BarChart' }), { virtual: true });
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => 'Icon' }), { virtual: true });
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: mockPush }),
  router: { push: mockPush },
}), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { SafeAreaView: (props) => mockReact.createElement(mockRn.View, null, props.children) };
}, { virtual: true });
jest.mock('@/src/components/LoadingSkeleton', () => () => null);
jest.mock('@/components/StrengthScoreWidget', () => () => null);
jest.mock('@/components/FastingWidget', () => () => null);
jest.mock('@/components/MusicWidget', () => () => null);
jest.mock('@/components/StreakWidget', () => () => null);
jest.mock('@/components/NextUpWidget', () => () => null);
jest.mock('@/components/BattlePassWidget', () => () => null);
jest.mock('@/components/TrainingLoadWidget', () => () => null);
jest.mock('@/components/MusclesWidget', () => () => null);
jest.mock('@/components/WorkoutHistoryWidget', () => () => null);
jest.mock('@/components/RunningLogWidget', () => () => null);
jest.mock('@/components/RankChallengeWidget', () => () => null);
jest.mock('@/components/MacrosWidget', () => () => null);
jest.mock('@/components/WeightWidget', () => () => null);
jest.mock('@/components/WidgetEditorModal', () => () => null);
jest.mock('@/components/TodayBriefCard', () => () => null); // the daily Today brief has its own tests (TodayBriefCard.test.jsx)

import Hq from '../app/hq';
import { useUserStore } from '../store/userStore';
import { useHealthStore } from '../store/healthStore';
import { useHikingStore } from '../store/hikingStore';

const NOON = new Date('2026-10-14T16:00:00Z');

// The user store finishes loading on a timer once it is imported; let that happen before the clock is moved.
beforeAll(() => new Promise((resolve) => setTimeout(resolve, 20)));
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); mockPush.mockClear(); });

const realLoadCompletedHikes = useHikingStore.getState().loadCompletedHikes;
const realLoadRookRecovery = useHealthStore.getState().loadRookRecovery;
afterEach(() => {
  useHikingStore.setState({ completedHikes: [], loadCompletedHikes: realLoadCompletedHikes });
  useHealthStore.setState({ rookRecovery: null, loadRookRecovery: realLoadRookRecovery });
});

const open = async (label, { recovery = null } = {}) => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  useUserStore.setState({ user: { uid: 'u1', name: 'Cj' } });
  // The screen asks the watch for today's reading when it opens; here the reading is the one given, whatever the (mocked) services say.
  useHealthStore.setState({ hydration: { glasses: 3, target: 8, date: '2026-10-14' }, rookRecovery: recovery, loadRookRecovery: jest.fn(async () => recovery) });
  jest.useFakeTimers({ now: NOON, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  const utils = render(<Hq />);
  await act(async () => {});
  fireEvent.press(utils.getByText(label));
  await act(async () => {});
  return utils;
};

const RECOVERY = { source: 'WHOOP', restingHeartRate: 58, hrv: 61, sleepHours: 7.4 };

describe('home screen: View more', () => {
  it.each([
    ['Heart', 'heart'],
    ['Sleep', 'sleep'],
    ['Resting HRV', 'hrv'],
    ['Hydration', 'hydration'],
  ])('opens the %s detail page from the tile', async (label, key) => {
    const utils = await open(label, { recovery: RECOVERY });
    fireEvent.press(utils.getByTestId(`view-more-${key}`));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/health/[metric]', params: { metric: key } });
  });

  it('opens the page from a tile with no wearable data yet, too', async () => {
    const utils = await open('Heart');
    expect(utils.getByText('No wearable data yet')).toBeTruthy();
    fireEvent.press(utils.getByTestId('view-more-heart'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/health/[metric]', params: { metric: 'heart' } });
  });

  it('is labeled "View more" and says what it is about for screen readers', async () => {
    const utils = await open('Sleep', { recovery: RECOVERY });
    const button = utils.getByTestId('view-more-sleep');
    expect(button.props.accessibilityRole).toBe('button');
    expect(utils.getByLabelText('View more about your sleep')).toBeTruthy();
    expect(utils.getByText('View more')).toBeTruthy();
  });

  it('keeps the button each tile already had, and it still goes where it went', async () => {
    const heart = await open('Heart', { recovery: RECOVERY });
    fireEvent.press(heart.getByText('Manage Devices'));
    expect(mockPush).toHaveBeenLastCalledWith('/rook-connect');
    heart.unmount();

    const noData = await open('Heart');
    fireEvent.press(noData.getByText('Connect Device'));
    expect(mockPush).toHaveBeenLastCalledWith('/rook-connect');
    noData.unmount();

    const sleep = await open('Sleep', { recovery: RECOVERY });
    fireEvent.press(sleep.getByText('View Health'));
    expect(mockPush).toHaveBeenLastCalledWith('/health');
    sleep.unmount();

    const hrv = await open('Resting HRV', { recovery: RECOVERY });
    fireEvent.press(hrv.getByText('View Health'));
    expect(mockPush).toHaveBeenLastCalledWith('/health');
    hrv.unmount();

    const water = await open('Hydration');
    fireEvent.press(water.getByText('View Nutrition'));
    expect(mockPush).toHaveBeenLastCalledWith('/nutrition');
  });

  it('puts the two buttons side by side, each half the row', async () => {
    const utils = await open('Hydration');
    const view = StyleSheet.flatten(utils.getByTestId('view-more-hydration').props.style);
    const nutrition = StyleSheet.flatten(utils.getByText('View Nutrition').parent.parent.props.style);
    expect(view).toMatchObject({ flex: 1, marginTop: 0 });
    expect(nutrition).toMatchObject({ flex: 1, marginTop: 0 });
  });
});

// Apple Health's latest samples, as appleHealthService.getTodayRecovery gives them. 17:00Z on the 14th is noon in New Jersey.
const appleReading = (at) => ({ source: 'Apple Health', restingHeartRate: 58, hrv: 61, restingHeartRateAt: at, hrvAt: at, sleepHours: null });
const TODAYS = '2026-10-14T13:00:00Z';
const LAST_WEEK = '2026-10-07T13:00:00Z';
const YESTERDAY = '2026-10-13T13:00:00Z';

// The words on a tile (its label, the big number or dash, and the unit), found from its label.
const heroOf = (utils, label) => {
  let node = utils.getByText(label);
  while (node && typeof node.props.onPress !== 'function') node = node.parent;
  return node.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));
};

describe('home screen: a reading from an earlier day', () => {
  it('shows the number on the Heart and Resting HRV tiles when it is from today', async () => {
    const heart = await open('Heart', { recovery: appleReading(TODAYS) });
    expect(heroOf(heart, 'Heart')).toContain('58');
    expect(heart.getByText(/Resting Heart Rate: 58 bpm/)).toBeTruthy();
    expect(heart.getByText(/HRV: 61 ms/)).toBeTruthy();
    expect(heart.queryByText('No reading from today yet.')).toBeNull();
    heart.unmount();
    const hrv = await open('Resting HRV', { recovery: appleReading(TODAYS) });
    expect(heroOf(hrv, 'Resting HRV')).toContain('61');
    expect(hrv.queryByText('No HRV reading from today yet.')).toBeNull();
  });

  it('shows a dash on the Heart tile, and no heart or HRV line in its panel, when the reading is from an earlier day', async () => {
    const utils = await open('Heart', { recovery: appleReading(LAST_WEEK) });
    expect(heroOf(utils, 'Heart')).toContain('\u2014');
    expect(heroOf(utils, 'Heart')).not.toContain('58');
    expect(utils.queryByText(/Resting Heart Rate:/)).toBeNull();
    expect(utils.queryByText(/HRV: \d+ ms/)).toBeNull();
    expect(utils.getByText('No reading from today yet.')).toBeTruthy();
    expect(utils.getByText(/Source:/)).toBeTruthy();
    // The two buttons are still there.
    fireEvent.press(utils.getByTestId('view-more-heart'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/health/[metric]', params: { metric: 'heart' } });
  });

  it('shows a dash on the Resting HRV tile, and says there is none from today, when the reading is from an earlier day', async () => {
    const utils = await open('Resting HRV', { recovery: appleReading(YESTERDAY) });
    expect(heroOf(utils, 'Resting HRV')).toContain('\u2014');
    expect(heroOf(utils, 'Resting HRV')).not.toContain('61');
    expect(utils.queryByText(/HRV: \d+ ms/)).toBeNull();
    expect(utils.getByText('No HRV reading from today yet.')).toBeTruthy();
  });

  it('judges the two readings on their own: today\'s heart rate is shown while an older HRV is a dash', async () => {
    const recovery = { ...appleReading(TODAYS), hrvAt: LAST_WEEK };
    const heart = await open('Heart', { recovery });
    expect(heroOf(heart, 'Heart')).toContain('58');
    expect(heart.queryByText(/HRV: \d+ ms/)).toBeNull();
    heart.unmount();
    const hrv = await open('Resting HRV', { recovery });
    expect(heroOf(hrv, 'Resting HRV')).toContain('\u2014');
  });

  it('shows a wearable\'s reading, which is today\'s, and a reading whose day is not known', async () => {
    const wearable = await open('Heart', { recovery: RECOVERY });
    expect(heroOf(wearable, 'Heart')).toContain('58');
    wearable.unmount();
    const untimed = await open('Resting HRV', { recovery: { source: 'Apple Health', hrv: 61 } });
    expect(heroOf(untimed, 'Resting HRV')).toContain('61');
  });

  it('says there is no wearable data yet, as before, when there is no reading at all', async () => {
    const utils = await open('Resting HRV');
    expect(heroOf(utils, 'Resting HRV')).toContain('\u2014');
    expect(utils.getByText('No wearable data yet')).toBeTruthy();
    expect(utils.queryByText('No HRV reading from today yet.')).toBeNull();
  });
});
