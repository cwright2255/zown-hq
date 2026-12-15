// hooks/useExerciseThumbs.js: the pictures for a list of exercise names, what is kept at once and the rest as it arrives. The function that answers is stood in for.
import { act, renderHook } from '@testing-library/react-native';

const mockStore = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key) => (key in mockStore ? mockStore[key] : null)),
    setItem: jest.fn(async (key, value) => { mockStore[key] = value; }),
  },
}));
const mockCallProxy = jest.fn();
jest.mock('../services/callProxy', () => ({ callProxy: (...args) => mockCallProxy(...args) }));

// jest.setup.js stands this hook in for every screen's test; this file is about the real one.
const { useExerciseThumbs } = jest.requireActual('../hooks/useExerciseThumbs');
import { forgetThumbs, THUMBS_KEY } from '../services/exerciseThumbs';

const pic = (id) => ({ square: `https://img.example.com/${id}-s.jpg`, landscape: `https://img.example.com/${id}-l.jpg`, portrait: null });
const answerFrom = (table) => async (name, { names }) => ({ thumbnails: Object.fromEntries(names.map((n) => [n, n in table ? table[n] : null])) });

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockCallProxy.mockReset();
  forgetThumbs();
});

describe('useExerciseThumbs', () => {
  it('starts with nothing, then has the pictures once they have come', async () => {
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank') }));
    const { result } = renderHook(() => useExerciseThumbs(['Plank', 'Zottman']));
    expect(result.current).toEqual({});
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(result.current).toEqual({ Plank: pic('plank'), Zottman: null });
  });

  it('has what was kept from before at once, with no call', async () => {
    mockStore[THUMBS_KEY] = JSON.stringify({ plank: { at: Date.now(), v: pic('plank') } });
    // Read the phone's copy once (a first screen did), as happens before any screen of this one.
    mockCallProxy.mockImplementation(answerFrom({}));
    const first = renderHook(() => useExerciseThumbs(['Plank']));
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    first.unmount();
    mockCallProxy.mockClear();
    const { result } = renderHook(() => useExerciseThumbs(['Plank']));
    expect(result.current).toEqual({ Plank: pic('plank') });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(mockCallProxy).not.toHaveBeenCalled();
  });

  it('asks again when the names change, and only for the new ones', async () => {
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank'), Squat: pic('squat') }));
    const { result, rerender } = renderHook(({ names }) => useExerciseThumbs(names), { initialProps: { names: ['Plank'] } });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(result.current).toEqual({ Plank: pic('plank') });
    rerender({ names: ['Plank', 'Squat'] });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(result.current).toEqual({ Plank: pic('plank'), Squat: pic('squat') });
    expect(mockCallProxy).toHaveBeenCalledTimes(2);
    expect(mockCallProxy).toHaveBeenLastCalledWith('getYmoveThumbnails', { names: ['Squat'] });
  });

  it('does not ask again when only a new list with the same names is given', async () => {
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank') }));
    const { rerender } = renderHook(({ names }) => useExerciseThumbs(names), { initialProps: { names: ['Plank'] } });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    rerender({ names: ['Plank'] });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(mockCallProxy).toHaveBeenCalledTimes(1);
  });

  it('copes with no names, and with names that are not text', async () => {
    const { result } = renderHook(() => useExerciseThumbs(undefined));
    expect(result.current).toEqual({});
    const second = renderHook(() => useExerciseThumbs([null, 3, '', '  ']));
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(second.result.current).toEqual({});
    expect(mockCallProxy).not.toHaveBeenCalled();
  });

  it('stops listening for pictures when the screen is gone', async () => {
    const service = require('../services/exerciseThumbs');
    const stop = jest.fn();
    const subscribe = jest.spyOn(service, 'subscribeThumbs').mockReturnValue(stop);
    mockCallProxy.mockImplementation(answerFrom({ Plank: pic('plank') }));
    const { unmount } = renderHook(() => useExerciseThumbs(['Plank']));
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    unmount();
    expect(stop).toHaveBeenCalledTimes(1);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    subscribe.mockRestore();
  });

  it('listens again, once, when the names change (the old listener is stopped first)', async () => {
    const service = require('../services/exerciseThumbs');
    const stops = [];
    const subscribe = jest.spyOn(service, 'subscribeThumbs').mockImplementation(() => { const stop = jest.fn(); stops.push(stop); return stop; });
    mockCallProxy.mockImplementation(answerFrom({}));
    const { rerender } = renderHook(({ names }) => useExerciseThumbs(names), { initialProps: { names: ['Plank'] } });
    rerender({ names: ['Squat'] });
    expect(subscribe).toHaveBeenCalledTimes(2);
    expect(stops[0]).toHaveBeenCalledTimes(1);
    expect(stops[1]).not.toHaveBeenCalled();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    subscribe.mockRestore();
  });
});
