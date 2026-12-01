import { searchNearbyTrails, TRAIL_SERVICE_HEAD_START_MS } from '../services/hikingService';
import { callProxy } from '../services/callProxy';

// The trail search asks the trail service first and gives it a short head start; Google Places is asked when the trail service has
// failed, found nothing, or has not answered in that time, and the first list with trails in it is used. The cloud functions are
// replaced by promises the test settles by hand, so the order and the timing are exactly what each test says.
jest.mock('../services/callProxy', () => ({ callProxy: jest.fn() }));

const POINT = { latitude: 39.9, longitude: -74.9 };
const TRAILAPI_LIST = { places: [{ unique_id: 't1', name: 'Pine Barrens', lat: 39.95, lon: -74.9, activities: [{ activity_type_name: 'hiking', name: 'Pine Loop' }] }] };
const PLACES_LIST = { places: [{ id: 'ChIJ1', displayName: { text: 'Wharton State Forest' }, location: { latitude: 39.7, longitude: -74.7 } }] };

// A request the test settles itself.
function pending() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

let calls; // { name: pending }
let warn;
beforeEach(() => {
  jest.useFakeTimers();
  calls = {};
  callProxy.mockReset();
  callProxy.mockImplementation((name) => {
    calls[name] = pending();
    return calls[name].promise;
  });
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const names = () => callProxy.mock.calls.map((c) => c[0]);
const tick = (ms) => jest.advanceTimersByTimeAsync(ms);

describe('the trail search: Places starts without waiting its turn', () => {
  it('asks only the trail service when it answers in time with trails', async () => {
    const search = searchNearbyTrails(POINT);
    expect(names()).toEqual(['searchTrailApiNearby']);
    calls.searchTrailApiNearby.resolve(TRAILAPI_LIST);
    const trails = await search;
    expect(trails.map((t) => t.source)).toEqual(['trailapi']);
    await tick(TRAIL_SERVICE_HEAD_START_MS * 2);
    expect(names()).toEqual(['searchTrailApiNearby']); // Places was never asked
    expect(jest.getTimerCount()).toBe(0); // and no timer is left running
  });

  it('asks Places at once when the trail service fails, without waiting out the head start', async () => {
    const search = searchNearbyTrails(POINT);
    calls.searchTrailApiNearby.reject(new Error('TrailAPI is not set up'));
    await tick(0);
    expect(names()).toEqual(['searchTrailApiNearby', 'searchPlacesNearby']);
    calls.searchPlacesNearby.resolve(PLACES_LIST);
    const trails = await search;
    expect(trails.map((t) => t.source)).toEqual(['places']);
    expect(warn).toHaveBeenCalledWith('[hikingService] TrailAPI failed, falling back to Places:', 'TrailAPI is not set up');
  });

  it('asks Places at once when the trail service finds nothing', async () => {
    const search = searchNearbyTrails(POINT);
    calls.searchTrailApiNearby.resolve({ places: [] });
    await tick(0);
    expect(names()).toEqual(['searchTrailApiNearby', 'searchPlacesNearby']);
    calls.searchPlacesNearby.resolve(PLACES_LIST);
    await expect(search).resolves.toHaveLength(1);
  });

  it('does not ask Places before the head start is over while the trail service is still working', async () => {
    searchNearbyTrails(POINT);
    await tick(TRAIL_SERVICE_HEAD_START_MS - 1);
    expect(names()).toEqual(['searchTrailApiNearby']);
    await tick(1);
    expect(names()).toEqual(['searchTrailApiNearby', 'searchPlacesNearby']);
  });

  describe('when the trail service is slow and both are under way', () => {
    // Returned inside an object: an async function that returned the promise itself would wait for it.
    const slow = async () => {
      const search = searchNearbyTrails(POINT);
      await tick(TRAIL_SERVICE_HEAD_START_MS);
      return { search };
    };

    it('uses Places when it answers first with trails', async () => {
      const { search } = await slow();
      calls.searchPlacesNearby.resolve(PLACES_LIST);
      await expect(search).resolves.toMatchObject([{ id: 'ChIJ1', source: 'places' }]);
    });

    it('uses the trail service when it answers first with trails', async () => {
      const { search } = await slow();
      calls.searchTrailApiNearby.resolve(TRAILAPI_LIST);
      await expect(search).resolves.toMatchObject([{ id: 'trailapi-t1', source: 'trailapi' }]);
    });

    it('does not take an empty answer from one while the other may still have trails', async () => {
      const { search } = await slow();
      let settled = false;
      search.then(() => { settled = true; }, () => { settled = true; });
      calls.searchTrailApiNearby.resolve({ places: [] });
      await tick(0);
      expect(settled).toBe(false);
      calls.searchPlacesNearby.resolve(PLACES_LIST);
      await expect(search).resolves.toMatchObject([{ source: 'places' }]);
    });

    it('does not take an empty answer from Places while the trail service may still have trails', async () => {
      const { search } = await slow();
      let settled = false;
      search.then(() => { settled = true; }, () => { settled = true; });
      calls.searchPlacesNearby.resolve({ places: [] });
      await tick(0);
      expect(settled).toBe(false);
      calls.searchTrailApiNearby.resolve(TRAILAPI_LIST);
      await expect(search).resolves.toMatchObject([{ source: 'trailapi' }]);
    });

    it('gives an empty list when neither finds a trail', async () => {
      const { search } = await slow();
      calls.searchPlacesNearby.resolve({ places: [] });
      calls.searchTrailApiNearby.resolve({ places: [] });
      await expect(search).resolves.toEqual([]);
    });

    it('uses the trail service when Places fails', async () => {
      const { search } = await slow();
      calls.searchPlacesNearby.reject(new Error('Places search failed: 403'));
      await tick(0);
      calls.searchTrailApiNearby.resolve(TRAILAPI_LIST);
      await expect(search).resolves.toMatchObject([{ source: 'trailapi' }]);
    });

    it('fails with the Places error when Places fails and the trail service has nothing', async () => {
      const { search } = await slow();
      const outcome = expect(search).rejects.toThrow('Places search failed: 403');
      calls.searchPlacesNearby.reject(new Error('Places search failed: 403'));
      calls.searchTrailApiNearby.resolve({ places: [] });
      await outcome;
    });

    it('fails with the Places error when Places fails and the trail service fails too', async () => {
      const { search } = await slow();
      const outcome = expect(search).rejects.toThrow('Places search failed: 500');
      calls.searchTrailApiNearby.reject(new Error('TrailAPI failed: 429'));
      calls.searchPlacesNearby.reject(new Error('Places search failed: 500'));
      await outcome;
    });
  });

  it('asks each service for the same point', async () => {
    const search = searchNearbyTrails({ ...POINT, radiusMeters: 30000 });
    await tick(TRAIL_SERVICE_HEAD_START_MS);
    expect(callProxy.mock.calls).toEqual([
      ['searchTrailApiNearby', { latitude: 39.9, longitude: -74.9, radiusMiles: 19 }],
      ['searchPlacesNearby', { latitude: 39.9, longitude: -74.9, radiusMeters: 30000 }],
    ]);
    calls.searchPlacesNearby.resolve(PLACES_LIST);
    await search;
  });

  it('is not disturbed by the trail service failing after Places has already won', async () => {
    const search = searchNearbyTrails(POINT);
    await tick(TRAIL_SERVICE_HEAD_START_MS);
    calls.searchPlacesNearby.resolve(PLACES_LIST);
    await expect(search).resolves.toHaveLength(1);
    calls.searchTrailApiNearby.reject(new Error('late failure'));
    await tick(10);
    expect(warn).toHaveBeenCalledWith('[hikingService] TrailAPI failed, falling back to Places:', 'late failure');
  });
});
