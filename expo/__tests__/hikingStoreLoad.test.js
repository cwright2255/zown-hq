// store/hikingStore.js, loadNearbyTrails: how Hiking Near You gets its list quickly (lib/nearbyTrails.js has the rules).
jest.mock('../src/config/firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn((...args) => ({ path: args.slice(1).join('/') })),
  getDoc: jest.fn(),
  setDoc: jest.fn(async () => undefined),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}), { virtual: true });
jest.mock('@/services/hikingService', () => ({ searchNearbyTrails: jest.fn() }));

import * as Location from 'expo-location';
import { searchNearbyTrails } from '@/services/hikingService';
import { useHikingStore } from '../store/hikingStore';

const HERE = { latitude: 40.0, longitude: -75.0 };
const fix = ({ latitude, longitude }) => ({ coords: { latitude, longitude } });
const trail = (id, distanceKm) => ({ id, name: id, distanceKm });
const MIN = 60 * 1000;
const state = () => useHikingStore.getState();
const load = (...args) => state().loadNearbyTrails(...args);

// A search the test settles itself.
function pending() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

// Every value isLoading takes while a call runs.
function watchLoading() {
  const seen = [state().isLoading];
  const stop = useHikingStore.subscribe((s) => { if (seen[seen.length - 1] !== s.isLoading) seen.push(s.isLoading); });
  return { seen, stop };
}

let warn;
beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  useHikingStore.setState({ trails: [], trailsAt: null, trailsFor: null, userLocation: null, isLoading: false, error: null });
  Location.requestForegroundPermissionsAsync.mockReset().mockResolvedValue({ status: 'granted' });
  Location.getLastKnownPositionAsync.mockReset().mockResolvedValue(fix(HERE));
  Location.getCurrentPositionAsync.mockReset().mockResolvedValue(fix({ latitude: 41, longitude: -76 }));
  searchNearbyTrails.mockReset().mockResolvedValue([trail('far', 9), trail('near', 1)]);
});
afterEach(() => warn.mockRestore());

describe('the first search', () => {
  it('starts from the phone\'s last fix, shows a spinner meanwhile, and keeps the closest trail first', async () => {
    const { seen, stop } = watchLoading();
    await load();
    stop();
    expect(seen).toEqual([false, true, false]);
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
    expect(searchNearbyTrails).toHaveBeenCalledWith({ ...HERE, radiusMeters: 24000 });
    expect(state().trails.map((t) => t.id)).toEqual(['near', 'far']);
    expect(state().userLocation).toEqual(HERE);
    expect(state().trailsFor).toEqual(HERE);
    expect(Date.now() - state().trailsAt).toBeLessThan(5000);
    expect(state().error).toBeNull();
  });

  it('asks for a new fix when the phone has no recent one', async () => {
    Location.getLastKnownPositionAsync.mockResolvedValue(null);
    await load();
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 3 });
    expect(searchNearbyTrails).toHaveBeenCalledWith({ latitude: 41, longitude: -76, radiusMeters: 24000 });
  });

  it('takes the radius it is given', async () => {
    await load(8000);
    expect(searchNearbyTrails).toHaveBeenCalledWith({ ...HERE, radiusMeters: 8000 });
  });

  it('says so when the search fails and there is nothing to show', async () => {
    searchNearbyTrails.mockRejectedValue(new Error('Places search failed: 403'));
    await load();
    expect(state().error).toBe('Places search failed: 403');
    expect(state().isLoading).toBe(false);
    expect(state().trails).toEqual([]);
  });

  it('says so when no position can be had', async () => {
    Location.getLastKnownPositionAsync.mockResolvedValue(null);
    Location.getCurrentPositionAsync.mockRejectedValue(new Error('Location request timed out'));
    await load();
    expect(state().error).toBe('Location request timed out');
    expect(searchNearbyTrails).not.toHaveBeenCalled();
  });

  it('says the location is not allowed, and clears any list', async () => {
    useHikingStore.setState({ trails: [trail('a', 1)], trailsAt: Date.now(), trailsFor: HERE });
    Location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
    await load();
    expect(state().error).toBe('location_permission_denied');
    expect(state().isLoading).toBe(false);
    expect(state().trails).toEqual([]);
    expect(state().trailsAt).toBeNull();
    expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
  });
});

describe('coming back to the screen', () => {
  const keep = (ageMs, over = {}) => useHikingStore.setState({ trails: [trail('old', 2)], trailsAt: Date.now() - ageMs, trailsFor: HERE, ...over });

  it('uses a list found a moment ago as it is: no search, no spinner', async () => {
    keep(1 * MIN);
    const { seen, stop } = watchLoading();
    await load();
    stop();
    expect(seen).toEqual([false]);
    expect(searchNearbyTrails).not.toHaveBeenCalled();
    expect(state().trails.map((t) => t.id)).toEqual(['old']);
    expect(state().error).toBeNull();
  });

  it('keeps an older list on screen, with no spinner, while a new search runs, then swaps it in', async () => {
    keep(10 * MIN);
    const search = pending();
    searchNearbyTrails.mockReturnValue(search.promise);
    const { seen, stop } = watchLoading();
    const done = load();
    await new Promise((resolve) => setImmediate(resolve));
    expect(searchNearbyTrails).toHaveBeenCalledTimes(1);
    expect(state().trails.map((t) => t.id)).toEqual(['old']);
    expect(state().isLoading).toBe(false);
    search.resolve([trail('new', 3)]);
    await done;
    stop();
    expect(seen).toEqual([false]);
    expect(state().trails.map((t) => t.id)).toEqual(['new']);
    expect(Date.now() - state().trailsAt).toBeLessThan(5000);
  });

  it('keeps the older list, and shows no error, when only the new search failed', async () => {
    keep(10 * MIN);
    searchNearbyTrails.mockRejectedValue(new Error('offline'));
    await load();
    expect(state().trails.map((t) => t.id)).toEqual(['old']);
    expect(state().error).toBeNull();
    expect(state().isLoading).toBe(false);
    expect(warn).toHaveBeenCalledWith('[hikingStore] loadNearbyTrails error:', 'offline');
  });

  it('clears an earlier error when it starts again', async () => {
    keep(10 * MIN, { error: 'old problem' });
    await load();
    expect(state().error).toBeNull();
  });

  it('does not show a list that is too old: it is a spinner again', async () => {
    keep(31 * MIN);
    const search = pending();
    searchNearbyTrails.mockReturnValue(search.promise);
    const done = load();
    await new Promise((resolve) => setImmediate(resolve));
    expect(state().isLoading).toBe(true);
    search.resolve([trail('new', 3)]);
    await done;
    expect(state().trails.map((t) => t.id)).toEqual(['new']);
  });

  it('does not show a list found somewhere else: it is dropped, with a spinner, until the new one is in', async () => {
    keep(1 * MIN, { trailsFor: { latitude: 40.5, longitude: -75 } }); // about 55 km away
    const search = pending();
    searchNearbyTrails.mockReturnValue(search.promise);
    const done = load();
    await new Promise((resolve) => setImmediate(resolve));
    expect(state().trails).toEqual([]);
    expect(state().isLoading).toBe(true);
    search.resolve([trail('here', 1)]);
    await done;
    expect(state().trails.map((t) => t.id)).toEqual(['here']);
    expect(state().trailsFor).toEqual(HERE);
    expect(state().isLoading).toBe(false);
  });

  it('does not use a list that does not say where it was found', async () => {
    keep(1 * MIN, { trailsFor: null });
    await load();
    expect(searchNearbyTrails).toHaveBeenCalledTimes(1);
  });

  it('searches again when asked to (Try Again), whatever is kept', async () => {
    keep(1 * MIN);
    await load(undefined, { force: true });
    expect(searchNearbyTrails).toHaveBeenCalledTimes(1);
    expect(state().trails.map((t) => t.id)).toEqual(['near', 'far']);
  });
});

describe('two searches at once', () => {
  it('shares one when the screen asks twice', async () => {
    const search = pending();
    searchNearbyTrails.mockReturnValue(search.promise);
    const first = load();
    const second = load();
    await new Promise((resolve) => setImmediate(resolve));
    search.resolve([trail('a', 1)]);
    await Promise.all([first, second]);
    expect(searchNearbyTrails).toHaveBeenCalledTimes(1);
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('can search again once the last one is done', async () => {
    await load();
    await load(undefined, { force: true });
    expect(searchNearbyTrails).toHaveBeenCalledTimes(2);
  });

  it('drops the answer of an older search when a forced one has started, even if the older one is the last to finish', async () => {
    const older = pending();
    const newer = pending();
    searchNearbyTrails.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const first = load();
    await new Promise((resolve) => setImmediate(resolve));
    const second = load(undefined, { force: true });
    await new Promise((resolve) => setImmediate(resolve));
    newer.resolve([trail('newer', 1)]);
    await second;
    older.resolve([trail('older', 1)]);
    await first;
    expect(state().trails.map((t) => t.id)).toEqual(['newer']);
    expect(state().isLoading).toBe(false);
  });

  it('drops the failure of an older search while a forced one is still running', async () => {
    const older = pending();
    const newer = pending();
    searchNearbyTrails.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const first = load();
    await new Promise((resolve) => setImmediate(resolve));
    const second = load(undefined, { force: true });
    await new Promise((resolve) => setImmediate(resolve));
    older.reject(new Error('stale failure'));
    await first;
    // The newer search is still looking: the screen is not told of the older one's failure, nor that it has stopped.
    expect(state().error).toBeNull();
    expect(state().isLoading).toBe(true);
    newer.resolve([trail('newer', 1)]);
    await second;
    expect(state().error).toBeNull();
    expect(state().trails.map((t) => t.id)).toEqual(['newer']);
    expect(state().isLoading).toBe(false);
  });
});

describe('what stays on the phone', () => {
  it('is not the list of trails, when it was found, or where: those come from Google Places and the trail service and are kept in memory only', () => {
    useHikingStore.setState({ trails: [trail('a', 1)], trailsAt: Date.now(), trailsFor: HERE, userLocation: HERE });
    const kept = useHikingStore.persist.getOptions().partialize(state());
    expect(Object.keys(kept).sort()).toEqual(['completedHikes', 'savedTrailIds', 'savedTrailsUid']);
  });
});
