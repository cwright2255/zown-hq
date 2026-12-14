// The Strava activities screen (app/strava-activities.jsx) and the way to it from Connect Health Data (app/rook-connect.jsx).
// The service that asks the cloud function is replaced, so nothing leaves the test. Tests run in New York time.
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('expo-router', () => ({ useRouter: () => global.__router }), { virtual: true });
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('@/components/ScreenHeader', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { __esModule: true, default: ({ title }) => mockReact.createElement(mockRn.Text, { testID: 'header' }, title) };
});
jest.mock('@/store/settingsStore', () => ({ useSettingsStore: (select) => select({ units: global.__units }) }));
jest.mock('@/services/stravaActivityService', () => ({ fetchStravaActivities: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));

import StravaActivitiesScreen from '../app/strava-activities';
import { fetchStravaActivities } from '@/services/stravaActivityService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { pageDays, PRIVATE_NOTE, POWERED_BY, MOST_PAGES } from '../lib/stravaActivities';

const NOW = new Date('2026-12-13T15:00:00-05:00'); // Sun 13 Dec, 3 PM in New Jersey

const act1 = (extra) => ({
  id: '2026-12-13T12:00:00.000Z', type: 'Running', start: '2026-12-13T12:00:00.000Z', durationSeconds: 1800, distanceMeters: 5000,
  calories: 310, avgHeartRate: 152, maxHeartRate: 176, ...extra,
});
const yesterday = act1({ id: '2026-12-12T22:00:00.000Z', type: 'Ride', start: '2026-12-12T22:00:00.000Z', durationSeconds: 3600, distanceMeters: 20000, calories: 600, avgHeartRate: null });

const flush = () => act(async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); });
const open = async () => {
  const utils = render(<StravaActivitiesScreen />);
  await flush();
  return utils;
};
const planError = () => Object.assign(new Error('x'), {
  code: 'functions/permission-denied',
  details: { reason: 'plan_required', feature: 'wearableSync', needs: 'pro', tier: 'free' },
});

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  global.__router = { push: jest.fn(), back: jest.fn() };
  global.__units = 'metric';
  fetchStravaActivities.mockReset();
  fetchStravaActivities.mockResolvedValue({ activities: [act1(), yesterday], failedDays: 0 });
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  AsyncStorage.setItem.mockClear();
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); delete global.__router; delete global.__units; });

describe('the Strava activities screen', () => {
  it('says it is private, credits Strava in words, and shows no Strava logo', async () => {
    const utils = await open();
    expect(utils.getByTestId('header').props.children).toBe('Strava activities');
    expect(utils.getByTestId('strava-note').props.children).toBe(PRIVATE_NOTE);
    expect(utils.getByTestId('strava-powered').props.children).toBe(POWERED_BY);
    expect(utils.UNSAFE_queryAllByType('Image')).toHaveLength(0);
  });

  it('asks for the last 14 days, as the person lives them, once', async () => {
    await open();
    expect(fetchStravaActivities).toHaveBeenCalledTimes(1);
    expect(fetchStravaActivities).toHaveBeenCalledWith(pageDays(0, NOW));
    expect(pageDays(0, NOW)[0]).toBe('2026-12-13');
  });

  it('shows a spinner while loading, then the activities by day, newest first', async () => {
    let finish;
    fetchStravaActivities.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const utils = render(<StravaActivitiesScreen />);
    await flush();
    expect(utils.getByTestId('strava-loading')).toBeTruthy();
    await act(async () => { finish({ activities: [act1(), yesterday], failedDays: 0 }); });
    expect(utils.queryByTestId('strava-loading')).toBeNull();
    expect(utils.getByTestId('strava-day-2026-12-13')).toBeTruthy();
    expect(utils.getByText('Today')).toBeTruthy();
    expect(utils.getByText('Yesterday')).toBeTruthy();
    expect(utils.getByText('Running')).toBeTruthy();
    expect(utils.getByText('7:00 AM')).toBeTruthy();
    expect(utils.getByText('5.00 km · 30:00 · 6:00 /km · 310 kcal · 152 bpm avg')).toBeTruthy();
    expect(utils.getByText('Ride')).toBeTruthy();
    expect(utils.getByText('20.00 km · 1:00:00 · 600 kcal')).toBeTruthy();
  });

  it('follows Settings > Distance Units', async () => {
    global.__units = 'imperial';
    const utils = await open();
    expect(utils.getByText('3.11 mi · 30:00 · 9:39 /mi · 310 kcal · 152 bpm avg')).toBeTruthy();
  });

  it('reads each activity to a screen reader as one line', async () => {
    const utils = await open();
    expect(utils.getByTestId('strava-activity-2026-12-13T12:00:00.000Z').props.accessibilityLabel).toBe(
      'Running, 7:00 AM. 5.00 km · 30:00 · 6:00 /km · 310 kcal · 152 bpm avg',
    );
  });

  it('says so when there are none, and that they can take a few minutes to arrive', async () => {
    fetchStravaActivities.mockResolvedValue({ activities: [], failedDays: 0 });
    const utils = await open();
    expect(utils.getByTestId('strava-empty').props.children).toMatch(/No Strava activities in the last 14 days\. Activities can take a few minutes/);
  });

  it('says some days could not be loaded, keeping what did load', async () => {
    fetchStravaActivities.mockResolvedValue({ activities: [act1()], failedDays: 3 });
    const utils = await open();
    expect(utils.getByTestId('strava-partial')).toBeTruthy();
    expect(utils.getByText('Running')).toBeTruthy();
  });

  it('says what went wrong, in plain words, and tries again on request', async () => {
    fetchStravaActivities.mockRejectedValueOnce(Object.assign(new Error('ROOK activity request failed: 401'), { code: 'functions/internal' }));
    const utils = await open();
    expect(utils.getByTestId('strava-error')).toBeTruthy();
    expect(utils.getByText('Something went wrong loading your Strava activities. Please try again in a moment.')).toBeTruthy();
    expect(utils.queryByText(/401/)).toBeNull();
    fireEvent.press(utils.getByTestId('strava-retry'));
    await flush();
    expect(fetchStravaActivities).toHaveBeenCalledTimes(2);
    expect(utils.queryByTestId('strava-error')).toBeNull();
    expect(utils.getByText('Running')).toBeTruthy();
  });

  it('sends a person whose plan does not include it to the plans, with the feature', async () => {
    fetchStravaActivities.mockRejectedValue(planError());
    const utils = await open();
    expect(utils.getByTestId('strava-locked')).toBeTruthy();
    expect(utils.queryByTestId('strava-more')).toBeNull();
    fireEvent.press(utils.getByTestId('strava-plans'));
    expect(global.__router.push).toHaveBeenCalledWith({ pathname: '/paywall', params: { feature: 'wearableSync' } });
  });
});

describe('earlier days', () => {
  it('shows earlier activities from the next 14 days, merged in, without asking for the same days twice', async () => {
    const older = act1({ id: 'older', start: '2026-11-20T12:00:00.000Z' });
    const utils = await open();
    fetchStravaActivities.mockResolvedValueOnce({ activities: [older], failedDays: 0 });
    fireEvent.press(utils.getByTestId('strava-more'));
    await flush();
    expect(fetchStravaActivities).toHaveBeenLastCalledWith(pageDays(1, NOW));
    expect(utils.getByTestId('strava-day-2026-11-20')).toBeTruthy();
    expect(utils.getByTestId('strava-day-2026-12-13')).toBeTruthy();
    expect(pageDays(1, NOW).some((d) => pageDays(0, NOW).includes(d))).toBe(false);
  });

  it('stops offering more after the last page, and says how far back it looked when there is nothing', async () => {
    fetchStravaActivities.mockResolvedValue({ activities: [], failedDays: 0 });
    const utils = await open();
    for (let i = 1; i < MOST_PAGES; i += 1) {
      fireEvent.press(utils.getByTestId('strava-more'));
      await flush();
    }
    expect(fetchStravaActivities).toHaveBeenCalledTimes(MOST_PAGES);
    expect(utils.queryByTestId('strava-more')).toBeNull();
    expect(utils.getByTestId('strava-empty').props.children).toBe('No Strava activities in the last 84 days.');
  });

  it('keeps what is shown, and says some days could not be loaded, when earlier days fail', async () => {
    const utils = await open();
    fetchStravaActivities.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/unavailable' }));
    fireEvent.press(utils.getByTestId('strava-more'));
    await flush();
    expect(utils.getByText('Running')).toBeTruthy();
    expect(utils.getByTestId('strava-partial')).toBeTruthy();
    expect(utils.queryByTestId('strava-error')).toBeNull();
    // Another try asks for the same page again, not the one after it.
    fetchStravaActivities.mockResolvedValueOnce({ activities: [], failedDays: 0 });
    fireEvent.press(utils.getByTestId('strava-more'));
    await flush();
    expect(fetchStravaActivities).toHaveBeenLastCalledWith(pageDays(1, NOW));
  });
});

describe('pulling down', () => {
  it('asks for the last 14 days again and shows a new activity once', async () => {
    const utils = await open();
    const fresh = act1({ id: '2026-12-13T19:00:00.000Z', type: 'Walk', start: '2026-12-13T19:00:00.000Z', durationSeconds: 900, distanceMeters: 1200, calories: 60, avgHeartRate: null });
    fetchStravaActivities.mockResolvedValueOnce({ activities: [fresh, act1()], failedDays: 0 });
    const refresh = utils.UNSAFE_getByType(require('react-native').RefreshControl);
    await act(async () => { refresh.props.onRefresh(); });
    await flush();
    expect(fetchStravaActivities).toHaveBeenLastCalledWith(pageDays(0, NOW));
    expect(utils.getByText('Walk')).toBeTruthy();
    expect(utils.getAllByText('Running')).toHaveLength(1);
  });
});

describe('what the screen keeps', () => {
  it('saves nothing on the phone', async () => {
    await open();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it('does not touch the screen after it is closed', async () => {
    let finish;
    fetchStravaActivities.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const utils = render(<StravaActivitiesScreen />);
    await flush();
    utils.unmount();
    await act(async () => { finish({ activities: [act1()], failedDays: 0 }); });
    expect(console.error).not.toHaveBeenCalled();
  });
});
