const mockStorage = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (k in mockStorage ? mockStorage[k] : null)),
    setItem: jest.fn(async (k, v) => { mockStorage[k] = String(v); }),
    removeItem: jest.fn(async (k) => { delete mockStorage[k]; }),
  },
}));

// How many screens are listening, so a screen that closes can be seen to stop.
global.__listening = 0;
jest.mock('../services/hikeMapLayer', () => {
  const actual = jest.requireActual('../services/hikeMapLayer');
  return {
    ...actual,
    subscribeHikeMapLayer: (fn) => {
      global.__listening += 1;
      const stop = actual.subscribeHikeMapLayer(fn);
      let stopped = false;
      return () => { if (!stopped) { stopped = true; global.__listening -= 1; } stop(); };
    },
  };
});

import React from 'react';
import { Text, Pressable } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import { useHikeMapLayer } from '../hooks/useHikeMapLayer';
import { setHikeMapLayer, HIKE_MAP_LAYER_KEY } from '../services/hikeMapLayer';

// A screen that shows the layer and has a button to switch it.
function Screen({ name }) {
  const [layer, setLayer] = useHikeMapLayer();
  return (
    <>
      <Text testID={`${name}-layer`}>{layer}</Text>
      <Pressable testID={`${name}-satellite`} onPress={() => setLayer('satellite')} />
      <Pressable testID={`${name}-map`} onPress={() => setLayer('map')} />
    </>
  );
}
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(async () => {
  Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
  await setHikeMapLayer('map');
});

describe('useHikeMapLayer', () => {
  it('shows the grey map when nothing is kept', async () => {
    const utils = render(<Screen name="a" />);
    await settle();
    expect(utils.getByTestId('a-layer').props.children).toBe('map');
  });

  it('shows the kept satellite choice once it has been read', async () => {
    mockStorage[HIKE_MAP_LAYER_KEY] = 'satellite';
    const utils = render(<Screen name="a" />);
    await settle();
    expect(utils.getByTestId('a-layer').props.children).toBe('satellite');
  });

  it('switches, and keeps the choice on the phone', async () => {
    const utils = render(<Screen name="a" />);
    await settle();
    fireEvent.press(utils.getByTestId('a-satellite'));
    await settle();
    expect(utils.getByTestId('a-layer').props.children).toBe('satellite');
    expect(mockStorage[HIKE_MAP_LAYER_KEY]).toBe('satellite');
    fireEvent.press(utils.getByTestId('a-map'));
    await settle();
    expect(utils.getByTestId('a-layer').props.children).toBe('map');
    expect(HIKE_MAP_LAYER_KEY in mockStorage).toBe(false);
  });

  it('gives two screens that are open at once (the trail page under the hike) the same choice', async () => {
    const page = render(<Screen name="page" />);
    const hike = render(<Screen name="hike" />);
    await settle();
    fireEvent.press(hike.getByTestId('hike-satellite'));
    await settle();
    expect(hike.getByTestId('hike-layer').props.children).toBe('satellite');
    expect(page.getByTestId('page-layer').props.children).toBe('satellite');
  });

  it('starts a screen opened later on the choice already made', async () => {
    await setHikeMapLayer('satellite');
    const utils = render(<Screen name="a" />);
    expect(utils.getByTestId('a-layer').props.children).toBe('satellite'); // at once, with no flash of grey
  });

  it('stops listening when the screen closes, and only that screen', async () => {
    const before = global.__listening;
    const first = render(<Screen name="a" />);
    const second = render(<Screen name="b" />);
    await settle();
    expect(global.__listening).toBe(before + 2);
    first.unmount();
    expect(global.__listening).toBe(before + 1);
    await act(async () => { await setHikeMapLayer('satellite'); });
    expect(second.getByTestId('b-layer').props.children).toBe('satellite'); // the one still open keeps up
    second.unmount();
    expect(global.__listening).toBe(before);
  });
});
