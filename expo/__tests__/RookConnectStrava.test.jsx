// Connect Health Data (app/rook-connect.jsx): Strava is the one provider that brings activities, not heart rate, HRV or sleep, so its row
// says so and, once it is connected, has the way to the Strava activities screen.
import React from 'react';
import { Alert, Linking } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('expo-router', () => ({ useRouter: () => global.__router }), { virtual: true });
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('../src/config/firebase', () => ({ db: {}, functions: {} }));
jest.mock('firebase/firestore', () => ({}));
jest.mock('firebase/functions', () => ({ httpsCallable: (_functions, name) => async (data) => global.__callable(name, data) }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('@/components/ScreenHeader', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { __esModule: true, default: () => mockReact.createElement(mockRn.View, { testID: 'header' }) };
});
jest.mock('@/components/PrimaryButton', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return {
    __esModule: true,
    default: ({ title, onPress, disabled }) => mockReact.createElement(
      mockRn.Pressable,
      { onPress: disabled ? undefined : onPress, accessibilityRole: 'button' },
      mockReact.createElement(mockRn.Text, null, title),
    ),
  };
});
jest.mock('@/services/appleHealthService', () => ({
  appleHealthService: {
    getTodayRecovery: jest.fn(async () => null),
    isAvailable: jest.fn(async () => true),
    requestAuthorization: jest.fn(async () => true),
  },
}));

import RookConnectScreen from '../app/rook-connect';
import { useEntitlementStore } from '../store/entitlementStore';

const NOTE = 'Shows your Strava activities, for you only. It adds no heart rate, HRV or sleep.';
const as = (tier) => act(() => {
  useEntitlementStore.setState({ plan: tier === 'free' ? null : { tier, status: 'active', expiresAt: null, source: 'manual' }, isLoaded: true });
});
const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });

let connected;
beforeEach(() => {
  connected = [];
  global.__router = { push: jest.fn(), back: jest.fn() };
  global.__callable = jest.fn(async (name) => {
    if (name === 'getRookConnectedSources') return { data: { dataSources: connected } };
    return { data: {} };
  });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
  act(() => { useEntitlementStore.setState({ plan: null, isLoaded: false }); });
  delete global.__router;
  delete global.__callable;
});

describe('Strava on Connect Health Data', () => {
  it('says under its row what it brings, before it is connected, and has no activities link yet', async () => {
    as('pro');
    const utils = render(<RookConnectScreen />);
    await flush();
    expect(utils.getAllByTestId('rook-strava-note')).toHaveLength(1);
    expect(utils.getByTestId('rook-strava-note').props.children).toBe(NOTE);
    expect(utils.queryByTestId('rook-strava-activities')).toBeNull();
  });

  it('has the way to the Strava activities once it is connected, and still the note', async () => {
    as('pro');
    connected = [{ data_source: 'Strava', authorized: true }];
    const utils = render(<RookConnectScreen />);
    await flush();
    expect(utils.getByText('Activities')).toBeTruthy();
    expect(utils.getAllByTestId('rook-strava-note')).toHaveLength(1);
    fireEvent.press(utils.getByTestId('rook-strava-activities'));
    expect(global.__router.push).toHaveBeenCalledWith('/strava-activities');
  });

  it('has the link for a Free person who is still connected (the screen itself says what the plan needs)', async () => {
    as('free');
    connected = [{ data_source: 'Strava', authorized: true }];
    const utils = render(<RookConnectScreen />);
    await flush();
    expect(utils.getByTestId('rook-strava-activities')).toBeTruthy();
  });

  it('has no activities link for any other source, and no note under it', async () => {
    as('pro');
    connected = [{ data_source: 'Oura', authorized: true }];
    const utils = render(<RookConnectScreen />);
    await flush();
    expect(utils.queryByTestId('rook-strava-activities')).toBeNull();
    expect(utils.getAllByTestId('rook-strava-note')).toHaveLength(1); // Strava is still in Available
  });

  it('still disconnects Strava as before', async () => {
    as('pro');
    connected = [{ data_source: 'Strava', authorized: true }];
    const utils = render(<RookConnectScreen />);
    await flush();
    fireEvent.press(utils.getByText('Disconnect'));
    await flush();
    expect(global.__callable.mock.calls.filter(([n]) => n === 'revokeRookDataSource')).toEqual([['revokeRookDataSource', { dataSource: 'Strava' }]]);
  });
});
