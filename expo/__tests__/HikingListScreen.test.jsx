import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

// These read Settings > Distance Units from the real settings store; the next two keep it off the network and the phone's storage.
// The tests below were written in kilometres, so they start there (the miles tests set 'imperial' themselves).
jest.mock('../src/config/firebase', () => ({ db: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('expo-router', () => ({ useRouter: () => global.__router }), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { SafeAreaView: (props) => mockReact.createElement(mockRn.View, null, props.children) };
}, { virtual: true });
jest.mock('@/components/ScreenHeader', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return {
    __esModule: true,
    default: ({ title, rightAction }) => mockReact.createElement(
      mockRn.View,
      null,
      mockReact.createElement(mockRn.Text, null, title),
      rightAction,
    ),
  };
});
jest.mock('@/components/PrimaryButton', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return {
    __esModule: true,
    default: ({ title, onPress }) => mockReact.createElement(
      mockRn.TouchableOpacity,
      { onPress, accessibilityRole: 'button' },
      mockReact.createElement(mockRn.Text, null, title),
    ),
  };
});
jest.mock('@/store/hikingStore', () => ({ useHikingStore: () => global.__hiking }));
jest.mock('@/store/userStore', () => ({ useUserStore: () => ({ user: { uid: 'u1' } }) }));
jest.mock('@/services/hikingService', () => ({ getPhotoUri: jest.fn(async () => null), peekPhotoUri: jest.fn(() => null) }));

import HikingListScreen from '../app/running/hiking/index';
import { useSettingsStore } from '../store/settingsStore';

beforeEach(() => { useSettingsStore.setState({ units: 'metric' }); });

const open = (hiking = {}) => {
  global.__router = { push: jest.fn(), back: jest.fn() };
  global.__hiking = {
    trails: [], isLoading: false, error: null, savedTrailIds: [],
    loadNearbyTrails: jest.fn(), loadSavedTrails: jest.fn(),
    ...hiking,
  };
  return render(<HikingListScreen />);
};

describe('HikingListScreen header', () => {
  it('has a button that opens the hike history', () => {
    const utils = open();
    fireEvent.press(utils.getByTestId('hiking-history-button'));
    expect(global.__router.push).toHaveBeenCalledWith('/running/hiking/history');
  });

  it('keeps the saved-trails button, beside the history one', () => {
    const utils = open();
    fireEvent.press(utils.getByTestId('hiking-saved-button'));
    expect(global.__router.push).toHaveBeenCalledWith('/running/hiking/saved');
    expect(utils.UNSAFE_getAllByType('Ionicons').map((i) => i.props.name)).toEqual(
      expect.arrayContaining(['time-outline', 'bookmark-outline']),
    );
  });

  it('offers the history even when no trails were found or location is off', () => {
    expect(open({ trails: [] }).getByTestId('hiking-history-button')).toBeTruthy();
    expect(open({ error: 'location_permission_denied' }).getByTestId('hiking-history-button')).toBeTruthy();
    expect(open({ isLoading: true }).getByTestId('hiking-history-button')).toBeTruthy();
  });

  it('still looks for trails and opens one when it is tapped', () => {
    const utils = open({
      trails: [{ id: 'osm-5', name: 'Bear Rock', address: 'Here', distanceKm: 3 }],
    });
    expect(global.__hiking.loadNearbyTrails).toHaveBeenCalled();
    fireEvent.press(utils.getByText('Bear Rock'));
    expect(global.__router.push).toHaveBeenCalledWith('/running/hiking/osm-5');
  });
});

describe('HikingListScreen distances', () => {
  const trails = [{ id: 'osm-5', name: 'Bear Rock', address: 'Here', distanceKm: 3, lengthMiles: 9.2 }];

  it('gives how far away a trail is and how long it is in kilometres when Settings are in km', () => {
    const utils = open({ trails });
    expect(utils.getByText('3.0 km away')).toBeTruthy();
    expect(utils.getByText('14.8 km')).toBeTruthy(); // the trail service gives 9.2 miles
  });

  it('gives them in miles when Settings say so, and the trail keeps the length it was listed with', () => {
    useSettingsStore.setState({ units: 'imperial' });
    const utils = open({ trails });
    expect(utils.getByText('1.9 mi away')).toBeTruthy(); // 3 km
    expect(utils.getByText('9.2 mi')).toBeTruthy();
  });

  it('shows no length for a trail that has none', () => {
    useSettingsStore.setState({ units: 'imperial' });
    const utils = open({ trails: [{ id: 'osm-6', name: 'No Length', address: 'There', distanceKm: 3 }] });
    expect(utils.getByText('1.9 mi away')).toBeTruthy();
    expect(utils.queryByText(/^0\.0 mi$/)).toBeNull();
  });
});

describe('HikingListScreen trail photos', () => {
  const { Image } = require('react-native');
  const Service = require('@/services/hikingService');
  const uris = (utils) => utils.UNSAFE_queryAllByType(Image).map((i) => i.props.source.uri);
  const flush = async () => { await act(async () => {}); };
  beforeEach(() => {
    Service.getPhotoUri.mockClear();
    Service.peekPhotoUri.mockReset();
    Service.peekPhotoUri.mockReturnValue(null);
  });

  it('shows the picture a trail comes with, and asks for no other', async () => {
    const utils = open({ trails: [{ id: 'trailapi-1', name: 'Pine Loop', address: 'Medford', photoUrl: 'https://img/pine.jpg' }] });
    await flush();
    expect(uris(utils)).toEqual(['https://img/pine.jpg']);
    expect(Service.getPhotoUri).not.toHaveBeenCalled();
  });

  it('shows a placeholder until the address of a Places photo arrives, then the photo, asked for 500 wide', async () => {
    Service.getPhotoUri.mockResolvedValueOnce('https://lh3/late.jpg');
    const utils = open({ trails: [{ id: 'ChIJ1', name: 'Wharton', address: 'Hammonton', photoName: 'places/ChIJ1/photos/AbC' }] });
    expect(uris(utils)).toEqual([]);
    expect(utils.UNSAFE_getAllByType('Ionicons').some((i) => i.props.name === 'image-outline')).toBe(true);
    await flush();
    expect(Service.getPhotoUri).toHaveBeenCalledWith('places/ChIJ1/photos/AbC', 500);
    expect(uris(utils)).toEqual(['https://lh3/late.jpg']);
  });

  it('keeps the placeholder for a trail with no photo at all', async () => {
    const utils = open({ trails: [{ id: 'osm-5', name: 'Bear Rock', address: 'Here' }] });
    await flush();
    expect(uris(utils)).toEqual([]);
    expect(Service.getPhotoUri).not.toHaveBeenCalled();
  });
});

describe('HikingListScreen when the nearby trails cannot be loaded', () => {
  it('offers the saved trails, which are kept on the phone', () => {
    const utils = open({ error: 'Network request failed', savedTrailIds: ['trailapi-1'] });
    expect(utils.getByText("Couldn't load nearby trails.")).toBeTruthy();
    fireEvent.press(utils.getByText('Open saved trails'));
    expect(global.__router.push).toHaveBeenCalledWith('/running/hiking/saved');
  });

  it('still lets the person try again', () => {
    const utils = open({ error: 'Network request failed', savedTrailIds: ['trailapi-1'] });
    global.__hiking.loadNearbyTrails.mockClear();
    fireEvent.press(utils.getByText('Try Again'));
    expect(global.__hiking.loadNearbyTrails).toHaveBeenCalledTimes(1);
    // Search again whatever the screen has kept: a list from before is no reason to skip it.
    expect(global.__hiking.loadNearbyTrails).toHaveBeenCalledWith(undefined, { force: true });
  });

  it('does not offer saved trails when none are saved', () => {
    const utils = open({ error: 'Network request failed', savedTrailIds: [] });
    expect(utils.queryByText('Open saved trails')).toBeNull();
  });

  it('does not offer them while the trails are loading, or when they loaded', () => {
    expect(open({ isLoading: true, savedTrailIds: ['trailapi-1'] }).queryByText('Open saved trails')).toBeNull();
    expect(open({ trails: [{ id: 'osm-5', name: 'Bear Rock', address: 'Here' }], savedTrailIds: ['trailapi-1'] }).queryByText('Open saved trails')).toBeNull();
  });
});
