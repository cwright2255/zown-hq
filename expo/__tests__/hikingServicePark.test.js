import { fetchParkFeatures, fetchOsmPaths, clearOsmPathCache } from '../services/hikingService';
import { parkBox, buildParkQuery } from '../lib/parkMap';

jest.mock('../services/callProxy', () => ({ callProxy: jest.fn() }));

const PRIMARY = 'https://ovp.dresel.systems/api-na/interpreter'; // North America only; asked first there
const SECOND = 'https://overpass.private.coffee/api/interpreter'; // the whole world
const BOX = { south: 39.99, west: -74.82, north: 40.02, east: -74.78 };
const ABROAD = { south: 51.49, west: -0.15, north: 51.52, east: -0.1 }; // London: outside what the first server holds

const g = (lat, lon) => ({ lat, lon });
const ANSWER = {
  version: 0.6,
  elements: [
    { type: 'way', id: 1, tags: { natural: 'wood' }, geometry: [g(40, -74.8), g(40, -74.79), g(40.01, -74.79), g(40, -74.8)] },
    { type: 'way', id: 2, tags: { highway: 'primary', name: 'Main Road' }, geometry: [g(40, -74.81), g(40.01, -74.81)] },
    { type: 'node', id: 3, lat: 40.005, lon: -74.8, tags: { amenity: 'parking' } },
  ],
};
const NONE = { version: 0.6, elements: [] };
const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const failed = (status) => ({ ok: false, status, json: async () => ({}) });
const bodyOf = (init) => decodeURIComponent(init.body.slice(5));
const calls = () => global.fetch.mock.calls.map(([url, init]) => ({ url, q: bodyOf(init), init }));

let warn;
beforeEach(() => {
  clearOsmPathCache();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  global.fetch = jest.fn(async () => ok(ANSWER));
});
afterEach(() => {
  warn.mockRestore();
  delete global.fetch;
  jest.useRealTimers();
});

describe('fetchParkFeatures: the question', () => {
  it('asks for the area in one form post, with the app\'s own name, to the server that holds North America', async () => {
    await fetchParkFeatures(BOX);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [first] = calls();
    expect(first.url).toBe(PRIMARY);
    expect(first.init.method).toBe('POST');
    expect(first.init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(first.init.headers['User-Agent']).toMatch(/^ZownHQ\//);
    expect(first.q).toBe(buildParkQuery(BOX));
    expect(first.init.body).toBe(`data=${encodeURIComponent(buildParkQuery(BOX))}`);
  });

  it('asks only the world-wide server about a place outside North America', async () => {
    await fetchParkFeatures(ABROAD);
    expect(calls().map((c) => c.url)).toEqual([SECOND]);
  });

  it('gives what it found as park details for the area', async () => {
    const park = await fetchParkFeatures(BOX);
    expect(park.box).toEqual(BOX);
    expect(park.areas).toHaveLength(1);
    expect(park.roads).toEqual([{ k: 'major', name: 'Main Road', line: [[40, -74.81], [40.01, -74.81]] }]);
    expect(park.places).toEqual([{ k: 'parking', lat: 40.005, lon: -74.8, name: '' }]);
  });

  it('refuses an area that is not one, without asking anyone', async () => {
    await expect(fetchParkFeatures(null)).rejects.toThrow('No area to look up');
    await expect(fetchParkFeatures({ south: 1 })).rejects.toThrow('No area to look up');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('takes the area the page works out as it is', async () => {
    const box = parkBox({ south: 40.0, west: -74.8, north: 40.01, east: -74.79 });
    const park = await fetchParkFeatures(box);
    expect(park.box).toEqual(box);
  });
});

describe('fetchParkFeatures: keeping answers', () => {
  it('does not ask twice for the same area within a quarter of an hour, but does after', async () => {
    jest.useFakeTimers();
    const first = await fetchParkFeatures(BOX);
    expect(await fetchParkFeatures(BOX)).toBe(first);
    jest.advanceTimersByTime(14 * 60 * 1000);
    await fetchParkFeatures(BOX);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(2 * 60 * 1000);
    await fetchParkFeatures(BOX);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('asks again for an area with nothing in it after a minute, since a busy server can say that by mistake', async () => {
    jest.useFakeTimers();
    global.fetch.mockImplementation(async () => ok(NONE));
    await fetchParkFeatures(BOX);
    jest.advanceTimersByTime(59 * 1000);
    await fetchParkFeatures(BOX);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(2 * 1000);
    await fetchParkFeatures(BOX);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('asks again when told to (fresh), and keeps the new answer', async () => {
    await fetchParkFeatures(BOX);
    global.fetch.mockImplementation(async () => ok({ elements: [ANSWER.elements[2]] }));
    const fresh = await fetchParkFeatures(BOX, { fresh: true });
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(fresh.areas).toHaveLength(0);
    expect(await fetchParkFeatures(BOX)).toBe(fresh);
  });

  it('treats two areas as two', async () => {
    await fetchParkFeatures(BOX);
    await fetchParkFeatures({ ...BOX, north: 40.025 });
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('forgets what it kept when the paths are forgotten', async () => {
    await fetchParkFeatures(BOX);
    clearOsmPathCache();
    await fetchParkFeatures(BOX);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('gives the answer kept from earlier, however old, when no server answers now', async () => {
    jest.useFakeTimers();
    const first = await fetchParkFeatures(BOX);
    jest.advanceTimersByTime(60 * 60 * 1000);
    global.fetch.mockImplementation(async () => { throw new Error('offline'); });
    expect(await fetchParkFeatures(BOX)).toBe(first);
  });
});

describe('fetchParkFeatures: when the servers do not answer well', () => {
  it('fails, with each server\'s reason, when none answers and nothing is kept', async () => {
    global.fetch.mockImplementation(async () => failed(500));
    const error = await fetchParkFeatures(BOX).then(() => null, (e) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error.details).toBe('ovp.dresel.systems server error (500); overpass.private.coffee server error (500)');
  });

  it('asks the second server when the first fails, and uses its answer', async () => {
    global.fetch.mockImplementation(async (url) => (url === PRIMARY ? failed(502) : ok(ANSWER)));
    const park = await fetchParkFeatures(BOX);
    expect(calls().map((c) => c.url)).toEqual([PRIMARY, SECOND]);
    expect(park.places).toHaveLength(1);
  });

  it('gives the answer of a busy or slow server up after twenty seconds, not twelve, since the answer is bigger', async () => {
    jest.useFakeTimers();
    const signals = [];
    global.fetch.mockImplementation((url, init) => {
      signals.push(init.signal);
      return new Promise((resolve, reject) => { init.signal.addEventListener('abort', () => reject(new Error('Aborted'))); });
    });
    const settled = fetchParkFeatures(BOX).then(() => null, (e) => e);
    await jest.advanceTimersByTimeAsync(13000);
    expect(signals[0].aborted).toBe(false); // the paths would have been given up on by now
    await jest.advanceTimersByTimeAsync(7100);
    expect(signals[0].aborted).toBe(true); // given up on at twenty
    await jest.advanceTimersByTimeAsync(5000); // the second server was asked five seconds later, and has its twenty too
    const error = await settled;
    expect(signals.every((s) => s.aborted)).toBe(true);
    expect(error.details).toBe('ovp.dresel.systems no answer in 20 s; overpass.private.coffee no answer in 20 s');
  });

  it('does not try a second round on its own: the page offers "Try again"', async () => {
    global.fetch.mockImplementation(async () => failed(503));
    await fetchParkFeatures(BOX).catch(() => null);
    expect(global.fetch).toHaveBeenCalledTimes(2); // one server each, once
  });

  it('leaves a server that said "busy" alone for a minute, for the paths as well', async () => {
    jest.useFakeTimers();
    global.fetch.mockImplementation(async (url) => (url === PRIMARY ? failed(429) : ok(ANSWER)));
    await fetchParkFeatures(BOX);
    global.fetch.mockClear();
    await fetchParkFeatures({ ...BOX, north: 40.03 });
    expect(calls().map((c) => c.url)).toEqual([SECOND]);
    jest.advanceTimersByTime(61 * 1000);
    global.fetch.mockClear();
    await fetchParkFeatures({ ...BOX, north: 40.04 });
    expect(calls()[0].url).toBe(PRIMARY);
  });

  it('does not leave a server alone for not understanding this question, which the app can do without: the paths still ask it', async () => {
    global.fetch.mockImplementation(async () => failed(400));
    await fetchParkFeatures(BOX).catch(() => null);
    global.fetch.mockClear();
    global.fetch.mockImplementation(async () => ok({ elements: [{ type: 'way', id: 9, tags: { highway: 'path', name: 'Blue Trail' }, geometry: [g(39.9, -74.9), g(39.91, -74.9), g(39.92, -74.9), g(39.93, -74.9), g(39.94, -74.9)] }] }));
    await fetchOsmPaths({ latitude: 39.9, longitude: -74.9 });
    expect(calls()[0].url).toBe(PRIMARY);
  });

  it('reads an answer that is not JSON as a failure, with a glimpse of what it was', async () => {
    global.fetch.mockImplementation(async () => ({
      ok: true, status: 200, headers: { get: () => 'text/html' }, json: async () => { throw new Error('bad json'); }, clone() { return { text: async () => '<html>Rate limited</html>' }; },
    }));
    const error = await fetchParkFeatures(BOX).then(() => null, (e) => e);
    expect(error.details).toContain('unreadable answer (text/html "<html>Rate limited</html>")');
  });

  it('reads a busy server\'s "out of memory" remark as a failure, not as an area with nothing in it', async () => {
    global.fetch.mockImplementation(async () => ok({ elements: [], remark: 'runtime error: Query timed out in "query" at line 3' }));
    await expect(fetchParkFeatures(BOX)).rejects.toThrow();
  });
});
