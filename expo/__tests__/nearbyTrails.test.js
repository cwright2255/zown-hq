import {
  LAST_FIX_MAX_AGE_MS, LAST_FIX_MAX_UNCERTAINTY_M, LIST_FRESH_MS, LIST_SHOWN_MS, SAME_PLACE_KM,
  canShowKept, keptUse, kmBetween, startingPoint,
} from '../lib/nearbyTrails';

const HERE = { latitude: 40.0, longitude: -75.0 };
const NOW = 1_700_000_000_000;
const LIST = [{ id: 'a' }];
const kept = (over = {}) => ({ trails: LIST, at: NOW - 60_000, origin: HERE, ...over });
// A point this far due north of HERE (a degree of latitude is about 111.2 km).
const northBy = (km) => ({ latitude: HERE.latitude + km / 111.195, longitude: HERE.longitude });

describe('kmBetween', () => {
  it('is zero for the same point and symmetric', () => {
    expect(kmBetween(HERE, HERE)).toBe(0);
    const there = { latitude: 40.5, longitude: -74.2 };
    expect(kmBetween(HERE, there)).toBeCloseTo(kmBetween(there, HERE), 9);
  });

  it('knows a degree of latitude', () => {
    expect(kmBetween(HERE, { latitude: 41, longitude: -75 })).toBeCloseTo(111.19, 1);
  });
});

describe('canShowKept', () => {
  it('shows a list that is not too old', () => {
    expect(canShowKept(kept(), NOW)).toBe(true);
    expect(canShowKept(kept({ at: NOW - (LIST_SHOWN_MS - 1) }), NOW)).toBe(true);
  });

  it('does not show a list that is too old, empty, or has no time', () => {
    expect(canShowKept(kept({ at: NOW - LIST_SHOWN_MS }), NOW)).toBe(false);
    expect(canShowKept(kept({ trails: [] }), NOW)).toBe(false);
    expect(canShowKept(kept({ trails: null }), NOW)).toBe(false);
    expect(canShowKept(kept({ at: null }), NOW)).toBe(false);
    expect(canShowKept(kept({ at: undefined }), NOW)).toBe(false);
    expect(canShowKept(null, NOW)).toBe(false);
    expect(canShowKept(undefined, NOW)).toBe(false);
  });

  it('does not show a list from the future (a clock that was set back)', () => {
    expect(canShowKept(kept({ at: NOW + 1000 }), NOW)).toBe(false);
  });
});

describe('keptUse', () => {
  it('uses a list found a moment ago near here as it is', () => {
    expect(keptUse(kept(), HERE, NOW)).toBe('fresh');
    expect(keptUse(kept({ at: NOW - (LIST_FRESH_MS - 1) }), HERE, NOW)).toBe('fresh');
  });

  it('keeps an older list on screen while a new search runs', () => {
    expect(keptUse(kept({ at: NOW - LIST_FRESH_MS }), HERE, NOW)).toBe('stale');
    expect(keptUse(kept({ at: NOW - (LIST_SHOWN_MS - 1) }), HERE, NOW)).toBe('stale');
  });

  it('drops a list that is too old', () => {
    expect(keptUse(kept({ at: NOW - LIST_SHOWN_MS }), HERE, NOW)).toBe('elsewhere');
  });

  it('drops a list found somewhere else', () => {
    expect(keptUse(kept(), northBy(SAME_PLACE_KM - 0.1), NOW)).toBe('fresh');
    expect(keptUse(kept(), northBy(SAME_PLACE_KM + 0.1), NOW)).toBe('elsewhere');
    expect(keptUse(kept({ at: NOW - LIST_FRESH_MS }), northBy(SAME_PLACE_KM + 0.1), NOW)).toBe('elsewhere');
  });

  it('drops a list that does not say where it was found, or when the place now is not known', () => {
    expect(keptUse(kept({ origin: null }), HERE, NOW)).toBe('elsewhere');
    expect(keptUse(kept({ origin: undefined }), HERE, NOW)).toBe('elsewhere');
    expect(keptUse(kept(), null, NOW)).toBe('elsewhere');
  });

  it('has nothing to use when nothing is kept', () => {
    expect(keptUse(null, HERE, NOW)).toBe('elsewhere');
    expect(keptUse(kept({ trails: [] }), HERE, NOW)).toBe('elsewhere');
  });
});

describe('startingPoint', () => {
  const fix = (latitude, longitude) => ({ coords: { latitude, longitude, accuracy: 20 } });
  const location = (over = {}) => ({
    getLastKnownPositionAsync: jest.fn(async () => fix(40.1, -75.2)),
    getCurrentPositionAsync: jest.fn(async () => fix(41, -76)),
    Accuracy: { Balanced: 3 },
    ...over,
  });

  it('uses the last fix the phone has, and asks for no new one', async () => {
    const loc = location();
    await expect(startingPoint(loc)).resolves.toEqual({ latitude: 40.1, longitude: -75.2 });
    expect(loc.getLastKnownPositionAsync).toHaveBeenCalledWith({ maxAge: LAST_FIX_MAX_AGE_MS, requiredAccuracy: LAST_FIX_MAX_UNCERTAINTY_M });
    expect(loc.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('asks for a new fix, at the accuracy the screen always used, when there is no recent one', async () => {
    const loc = location({ getLastKnownPositionAsync: jest.fn(async () => null) });
    await expect(startingPoint(loc)).resolves.toEqual({ latitude: 41, longitude: -76 });
    expect(loc.getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 3 });
  });

  it('asks for a new fix when the last one cannot be read', async () => {
    const loc = location({ getLastKnownPositionAsync: jest.fn(async () => { throw new Error('unavailable'); }) });
    await expect(startingPoint(loc)).resolves.toEqual({ latitude: 41, longitude: -76 });
    const noCoords = location({ getLastKnownPositionAsync: jest.fn(async () => ({})) });
    await expect(startingPoint(noCoords)).resolves.toEqual({ latitude: 41, longitude: -76 });
  });

  it('fails when there is no last fix and no new one can be had', async () => {
    const loc = location({
      getLastKnownPositionAsync: jest.fn(async () => null),
      getCurrentPositionAsync: jest.fn(async () => { throw new Error('Location request timed out'); }),
    });
    await expect(startingPoint(loc)).rejects.toThrow('Location request timed out');
  });
});
