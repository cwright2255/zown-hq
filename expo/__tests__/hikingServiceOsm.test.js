import { fetchOsmPaths, fetchRouteForMap, clearOsmPathCache } from '../services/hikingService';
import { callProxy } from '../services/callProxy';

// The trail service is asked through the app's cloud functions; none is called here.
jest.mock('../services/callProxy', () => ({ callProxy: jest.fn() }));

const line = (lat0, lon0, n) => Array.from({ length: n }, (_, i) => ({ lat: lat0 + i * 0.001, lon: lon0 }));
const way = (id, name, geometry) => ({ type: 'way', id, geometry, tags: { highway: 'path', name } });
const ANSWER = {
  version: 0.6,
  elements: [
    way(701, 'Blue Trail', line(39.9, -74.9, 6)),
    way(702, 'Red Trail', line(39.91, -74.9, 6)),
  ],
};
const NONE = { version: 0.6, elements: [] };
const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const failed = (status) => ({ ok: false, status, json: async () => ({}) });

const PRIMARY = 'https://overpass.private.coffee/api/interpreter';
const SECOND = 'https://maps.vk.com/osm/tools/overpass/api/interpreter';
const MAIN = 'https://overpass-api.de/api/interpreter'; // the community's own server, which says apps should not use it
const POINT = { latitude: 39.9, longitude: -74.9 };

const bodyOf = (init) => decodeURIComponent(init.body.slice(5));
// The question for the rest of a trail has the name in it (["name"="Blue Trail"]); the first question only asks for ["name"].
const isExtension = (q) => q.includes('["name"="');
const queries = () => global.fetch.mock.calls.map(([url, init]) => ({ url, q: bodyOf(init), init }));
const nearQueries = () => queries().filter((c) => !isExtension(c.q));
const extensionQueries = () => queries().filter((c) => isExtension(c.q));

// A pretend Overpass: one answer for the first question (near, then wide when it is asked about 6 km) and one for the rest-of-the-trail question.
// An answer can be a function of the address and the question.
const serve = ({ near = ANSWER, wide = NONE, extend = NONE } = {}) => {
  global.fetch.mockImplementation(async (url, init) => {
    const q = bodyOf(init);
    let answer = extend;
    if (!isExtension(q)) answer = Number(/around:(\d+),/.exec(q)[1]) >= 6000 ? wide : near;
    return typeof answer === 'function' ? answer(url, q, init) : ok(answer);
  });
};

let warn;
beforeEach(() => {
  clearOsmPathCache();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  global.fetch = jest.fn();
  callProxy.mockReset();
});
afterEach(() => {
  warn.mockRestore();
  delete global.fetch;
  jest.useRealTimers();
});

// Waits for a call that is going to fail, letting the pause before the second round go by.
const failure = async (call, ms = 0) => {
  const settled = call.then(() => null, (e) => e);
  await jest.advanceTimersByTimeAsync(ms);
  return settled;
};

describe('fetchOsmPaths: the question', () => {
  it('asks Overpass for the paths around the point, as a form post', async () => {
    serve();
    await fetchOsmPaths(POINT);
    const [first] = nearQueries();
    expect(first.url).toBe(PRIMARY);
    expect(first.init.method).toBe('POST');
    expect(first.init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(first.init.body.startsWith('data=')).toBe(true);
    expect(first.q).toContain('way(around:2000,39.900000,-74.900000)');
    expect(first.q).toContain('["name"]');
    // sent encoded, as a form post must be: no raw brackets, quotes, spaces or bars in it
    expect(first.init.body).toBe(`data=${encodeURIComponent(first.q)}`);
    expect(first.init.body).not.toMatch(/[\s"[\]|^]/);
  });

  it('asks for little, so a busy server takes it: 15 seconds and 16 MiB', async () => {
    serve();
    await fetchOsmPaths(POINT);
    queries().forEach((c) => {
      expect(c.q.startsWith('[out:json][timeout:15][maxsize:16777216];')).toBe(true);
    });
  });

  it('asks for a different distance when told to', async () => {
    serve();
    await fetchOsmPaths({ ...POINT, radiusM: 800 });
    expect(nearQueries()[0].q).toContain('around:800,');
  });

  it('gives the paths for the picker and their lines, nearest first', async () => {
    serve();
    const { maps, routes } = await fetchOsmPaths(POINT);
    expect(maps.map((m) => m.name)).toEqual(['Blue Trail', 'Red Trail']);
    expect(maps.map((m) => m.id)).toEqual(['osm-way-701', 'osm-way-702']);
    expect(maps[0].distanceKm).toBeCloseTo(0.56, 2);
    expect(Object.keys(routes)).toEqual(['osm-way-701', 'osm-way-702']);
    expect(routes['osm-way-701'].coordinates).toHaveLength(6);
    expect(routes['osm-way-701'].elevationGainM).toBeNull();
  });

  it('gives no paths, and no error, when the park has none marked', async () => {
    serve({ near: NONE, wide: NONE });
    await expect(fetchOsmPaths(POINT)).resolves.toEqual({ maps: [], routes: {} });
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not ask at all without a point on the map', async () => {
    await expect(fetchOsmPaths({ latitude: undefined, longitude: -74.9 })).resolves.toEqual({ maps: [], routes: {} });
    await expect(fetchOsmPaths({ latitude: 'x', longitude: NaN })).resolves.toEqual({ maps: [], routes: {} });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe('fetchOsmPaths: which paths come first', () => {
  const answer = {
    elements: [
      way(1, 'Lake Trail', line(39.9, -74.9, 6)), // right at the trailhead
      way(2, 'Meadow Loop', line(39.9005, -74.9, 6)),
      way(3, 'Old Rag Ridge Trail', line(39.913, -74.9, 6)), // 1.4 km away
    ],
  };

  it('puts a path named like the trail before nearer ones', async () => {
    serve({ near: answer });
    const { maps } = await fetchOsmPaths({ ...POINT, name: 'Old Rag Mountain' });
    expect(maps.map((m) => m.name)).toEqual(['Old Rag Ridge Trail', 'Lake Trail', 'Meadow Loop']);
  });

  it('keeps the nearest first when no path has the trail\'s name', async () => {
    serve({ near: answer });
    const { maps } = await fetchOsmPaths({ ...POINT, name: 'Palmyra Cove Nature Park' });
    expect(maps[0].name).toBe('Lake Trail');
  });

  it('does not let a long way off path push the one named like the trail out of the eight', async () => {
    const many = Array.from({ length: 12 }, (_, i) => way(10 + i, `Spur ${i + 1}`, line(39.9 + i * 0.001, -74.9, 6)));
    serve({ near: { elements: [...many, way(99, 'Old Rag Ridge Trail', line(39.915, -74.9, 6))] } });
    const { maps } = await fetchOsmPaths({ ...POINT, name: 'Old Rag Mountain' });
    expect(maps).toHaveLength(8);
    expect(maps[0].name).toBe('Old Rag Ridge Trail');
  });
});

describe('fetchOsmPaths: the rest of a trail that runs on', () => {
  // Blue Trail goes on north of where the first answer ends (39.905), and there is a Blue Trail far away that is another trail.
  const REST = {
    elements: [
      way(703, 'Blue Trail', line(39.905, -74.9, 8)), // 39.905 to 39.912: joins the first piece
      way(704, 'Blue Trail', line(39.98, -74.9, 6)), // 9 km north: not this trail's
    ],
  };

  it('asks for every path found, by name, within 10 km', async () => {
    serve({ extend: REST });
    await fetchOsmPaths(POINT);
    const rest = extensionQueries();
    expect(rest).toHaveLength(1);
    expect(rest[0].q).toContain('(around:10000,39.900000,-74.900000)["name"="Blue Trail"]');
    expect(rest[0].q).toContain('(around:10000,39.900000,-74.900000)["name"="Red Trail"]');
    expect(rest[0].q).toContain('["highway"~"^(path|footway|track|bridleway)$"]');
    expect(rest[0].q).toMatch(/\);out tags geom \d+;$/);
  });

  it('makes the trail as long as it really is, not as long as the circle', async () => {
    serve({ extend: REST });
    const { maps, routes } = await fetchOsmPaths(POINT);
    const blue = maps.find((m) => m.name === 'Blue Trail');
    expect(blue.distanceKm).toBeGreaterThan(1.2); // 0.56 km inside the circle, 1.33 km in all
    expect(blue.distanceKm).toBeLessThan(1.5);
    expect(routes[blue.id].coordinates.length).toBeGreaterThan(10);
  });

  it('does not take a trail of the same name far away for part of this one', async () => {
    serve({ extend: REST });
    const { maps } = await fetchOsmPaths(POINT);
    expect(maps.filter((m) => /^Blue Trail/.test(m.name))).toHaveLength(1);
  });

  it('keeps what it found first when the second question fails', async () => {
    serve({ extend: () => failed(503) });
    const { maps } = await fetchOsmPaths(POINT);
    expect(maps.map((m) => m.name)).toEqual(['Blue Trail', 'Red Trail']);
    expect(maps[0].distanceKm).toBeCloseTo(0.56, 2);
    expect(warn).toHaveBeenCalledWith('[hikingService] could not ask for the rest of the trails:', expect.any(String));
  });

  it('is not asked when there are no paths', async () => {
    serve({ near: NONE, wide: NONE });
    await fetchOsmPaths(POINT);
    expect(extensionQueries()).toHaveLength(0);
  });

  it('puts a name with a quote mark or a backslash in safely', async () => {
    serve({ near: { elements: [way(5, 'Devil\'s "Back" Trail \\ East', line(39.9, -74.9, 6))] } });
    await fetchOsmPaths(POINT);
    expect(extensionQueries()[0].q).toContain('["name"="Devil\'s \\"Back\\" Trail \\\\ East"]');
  });
});

describe('fetchOsmPaths: when nothing is near', () => {
  const FAR = { elements: [way(31, 'Ridge Trail', line(39.94, -74.9, 6)), way(32, 'Too Far Trail', line(39.97, -74.9, 6))] }; // 4.4 km and 7.8 km

  it('looks again within 6 km, says so, and offers what is there', async () => {
    serve({ near: NONE, wide: FAR });
    const found = await fetchOsmPaths(POINT);
    expect(nearQueries().map((c) => /around:(\d+),/.exec(c.q)[1])).toEqual(['2000', '6000']);
    expect(found.maps.map((m) => m.name)).toEqual(['Ridge Trail']);
    expect(found.widened).toBe(true);
  });

  it('does not say it widened when something was near', async () => {
    serve();
    const found = await fetchOsmPaths(POINT);
    expect(nearQueries()).toHaveLength(1);
    expect('widened' in found).toBe(false);
  });

  it('gives no paths, and does not fail, when the wider look fails', async () => {
    serve({ near: NONE, wide: () => failed(503) });
    jest.useFakeTimers();
    const found = fetchOsmPaths(POINT);
    await jest.advanceTimersByTimeAsync(2000);
    await expect(found).resolves.toEqual({ maps: [], routes: {} });
    expect(warn).toHaveBeenCalledWith('[hikingService] wider Overpass request failed:', expect.any(String));
  });

  it('does not widen a look that was already 6 km or more', async () => {
    serve({ near: NONE, wide: NONE });
    await expect(fetchOsmPaths({ ...POINT, radiusM: 6000 })).resolves.toEqual({ maps: [], routes: {} });
    expect(nearQueries()).toHaveLength(1);
  });
});

describe('fetchOsmPaths: the servers', () => {
  it('asks the first server, and the second only when the first fails', async () => {
    serve();
    await fetchOsmPaths(POINT);
    expect(queries().every((c) => c.url === PRIMARY)).toBe(true);
  });

  it('asks the second server at once when the first is busy', async () => {
    serve({ near: (url) => (url === PRIMARY ? failed(429) : ok(ANSWER)) });
    const { maps } = await fetchOsmPaths(POINT);
    expect(nearQueries().map((c) => c.url)).toEqual([PRIMARY, SECOND]);
    expect(maps).toHaveLength(2);
  });

  it('asks the second server at once when the first cannot be reached', async () => {
    serve({ near: (url) => { if (url === PRIMARY) throw new Error('Network request failed'); return ok(ANSWER); } });
    const { maps } = await fetchOsmPaths(POINT);
    expect(nearQueries().map((c) => c.url)).toEqual([PRIMARY, SECOND]);
    expect(maps).toHaveLength(2);
  });

  it('counts a "timed out" answer with nothing in it as a failure, not as "no paths here"', async () => {
    const busy = { version: 0.6, elements: [], remark: 'runtime error: Query timed out in "query" at line 1 after 26 seconds.' };
    serve({ near: (url) => ok(url === PRIMARY ? busy : ANSWER) });
    const { maps } = await fetchOsmPaths(POINT);
    expect(maps).toHaveLength(2);
    expect(nearQueries().map((c) => c.url)).toEqual([PRIMARY, SECOND]);
  });

  it('uses an answer that has a remark but also has paths in it', async () => {
    serve({ near: { ...ANSWER, remark: 'runtime error: Query timed out' } });
    const { maps } = await fetchOsmPaths(POINT);
    expect(maps).toHaveLength(2);
    expect(nearQueries()).toHaveLength(1);
  });

  it('says who is asking, with a User-Agent and a request for JSON', async () => {
    serve();
    await fetchOsmPaths(POINT);
    queries().forEach((c) => {
      expect(c.init.headers['User-Agent']).toBe('ZownHQ/1.0 (hiking trail paths; https://github.com/cwright2255/zown-hq)');
      expect(c.init.headers.Accept).toBe('application/json');
      expect(c.init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    });
  });

  it('never asks the community\'s main server, which says apps should not use it', async () => {
    serve({ near: (url) => (url === MAIN ? ok(ANSWER) : failed(500)) });
    await fetchOsmPaths(POINT).catch(() => null);
    expect(queries().some((c) => c.url === MAIN)).toBe(false);
  });

  describe('after a "busy" or "refused" answer', () => {
    beforeEach(() => { jest.useFakeTimers({ now: new Date('2026-12-16T12:00:00Z') }); });
    const urls = () => nearQueries().map((c) => c.url);
    const asked = (url) => urls().filter((u) => u === url).length;

    it('leaves a server that said "busy" (429) alone for a minute, asking the other one meanwhile', async () => {
      serve({ near: (url) => (url === PRIMARY ? failed(429) : ok(ANSWER)) });
      await fetchOsmPaths(POINT);
      expect(urls()).toEqual([PRIMARY, SECOND]);
      await fetchOsmPaths({ ...POINT, name: 'Other', fresh: true });
      expect(asked(PRIMARY)).toBe(1);
      await jest.advanceTimersByTimeAsync(59 * 1000);
      await fetchOsmPaths({ ...POINT, name: 'Another', fresh: true });
      expect(asked(PRIMARY)).toBe(1);
      await jest.advanceTimersByTimeAsync(2 * 1000);
      await fetchOsmPaths({ ...POINT, name: 'Third', fresh: true });
      expect(asked(PRIMARY)).toBe(2); // asked again once the minute is up
    });

    it.each([[403], [406]])('leaves a server that refused us (%i) alone for five minutes', async (status) => {
      serve({ near: (url) => (url === PRIMARY ? failed(status) : ok(ANSWER)) });
      await fetchOsmPaths(POINT);
      await jest.advanceTimersByTimeAsync(4 * 60 * 1000);
      await fetchOsmPaths({ ...POINT, name: 'Other', fresh: true });
      expect(asked(PRIMARY)).toBe(1);
      await jest.advanceTimersByTimeAsync(61 * 1000);
      await fetchOsmPaths({ ...POINT, name: 'Third', fresh: true });
      expect(asked(PRIMARY)).toBe(2);
    });

    it('leaves a server that did not understand the question (400) alone for five minutes', async () => {
      serve({ near: (url) => (url === PRIMARY ? failed(400) : ok(ANSWER)) });
      await fetchOsmPaths(POINT);
      await jest.advanceTimersByTimeAsync(4 * 60 * 1000);
      await fetchOsmPaths({ ...POINT, name: 'Other', fresh: true });
      expect(asked(PRIMARY)).toBe(1);
      await jest.advanceTimersByTimeAsync(61 * 1000);
      await fetchOsmPaths({ ...POINT, name: 'Third', fresh: true });
      expect(asked(PRIMARY)).toBe(2);
    });

    it('counts a refusal from every server as "busy" for the message, and gives each one\'s answer', async () => {
      global.fetch.mockImplementation(async (url) => failed(url === PRIMARY ? 403 : 406));
      const error = await failure(fetchOsmPaths(POINT), 5000);
      expect(global.fetch).toHaveBeenCalledTimes(2); // no second round
      expect(error.busy).toBe(true);
      expect(error.details).toBe('overpass.private.coffee refused (403); maps.vk.com refused (406)');
    });

    it('tells a server that did not answer in time from one that could not be reached', async () => {
      global.fetch.mockImplementation((url, init) => new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new Error('Aborted')));
      }));
      const error = await failure(fetchOsmPaths(POINT), 30000);
      expect(error.busy).toBe(false);
      expect(error.details).toBe('overpass.private.coffee no answer in 12 s; maps.vk.com no answer in 12 s');
      expect(global.fetch).toHaveBeenCalledTimes(2); // after such a wait the person is told, not made to wait for another round
    });

    it('tells an answer that cannot be read from one that was not given, and asks a second round', async () => {
      global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } });
      const error = await failure(fetchOsmPaths(POINT), 1500);
      expect(global.fetch).toHaveBeenCalledTimes(4);
      expect(error.busy).toBe(false);
      expect(error.details).toBe('overpass.private.coffee unreadable answer; maps.vk.com unreadable answer');
    });

    it('does not ask again at once when every server said "busy": no second round', async () => {
      global.fetch.mockResolvedValue(failed(429));
      const error = await failure(fetchOsmPaths(POINT), 5000);
      expect(global.fetch).toHaveBeenCalledTimes(2); // each server once
      expect(error.busy).toBe(true);
      expect(error.details).toBe('overpass.private.coffee busy (429); maps.vk.com busy (429)');
    });

    it('does not ask at all while every server is being left alone, and says so', async () => {
      global.fetch.mockResolvedValue(failed(429));
      await failure(fetchOsmPaths(POINT), 5000);
      global.fetch.mockClear();
      const error = await failure(fetchOsmPaths({ ...POINT, fresh: true }), 5000);
      expect(global.fetch).not.toHaveBeenCalled();
      expect(error.busy).toBe(true);
      expect(error.details).toBe('overpass.private.coffee paused after a refusal; maps.vk.com paused after a refusal');
      await jest.advanceTimersByTimeAsync(61 * 1000);
      serve();
      const { maps } = await fetchOsmPaths({ ...POINT, fresh: true });
      expect(maps).toHaveLength(2); // and asks again when the minute is up
    });

    it('gives what was kept from earlier while every server is being left alone', async () => {
      serve();
      await fetchOsmPaths(POINT);
      global.fetch.mockResolvedValue(failed(429));
      await failure(fetchOsmPaths({ ...POINT, fresh: true }), 5000);
      global.fetch.mockClear();
      const { maps } = await fetchOsmPaths({ ...POINT, fresh: true });
      expect(maps).toHaveLength(2);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('forgets which servers were being left alone when the kept answers are cleared', async () => {
      global.fetch.mockResolvedValue(failed(429));
      await failure(fetchOsmPaths(POINT), 5000);
      clearOsmPathCache();
      serve();
      const { maps } = await fetchOsmPaths(POINT);
      expect(maps).toHaveLength(2);
    });

    it('still asks a second round when the failures may pass: a server error and no answer', async () => {
      global.fetch.mockImplementation(async (url) => { if (url === PRIMARY) return failed(504); throw new Error('Network request failed'); });
      const error = await failure(fetchOsmPaths(POINT), 1500);
      expect(global.fetch).toHaveBeenCalledTimes(4);
      expect(error.busy).toBe(false);
      expect(error.details).toBe('overpass.private.coffee server error (504); maps.vk.com no connection');
    });

    it('does not ask a second round after a 400: the question would fail again', async () => {
      global.fetch.mockResolvedValue(failed(400));
      const error = await failure(fetchOsmPaths(POINT), 5000);
      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(error.details).toBe('overpass.private.coffee did not understand (400); maps.vk.com did not understand (400)');
    });
  });

  describe('the question for the rest of a trail', () => {
    beforeEach(() => { jest.useFakeTimers({ now: new Date('2026-12-16T12:00:00Z') }); });

    it('is not asked again once a server did not understand it, and does not stop the first question being asked', async () => {
      global.fetch.mockImplementation(async (url, init) => (isExtension(bodyOf(init)) ? failed(400) : ok(ANSWER)));
      const first = await fetchOsmPaths(POINT);
      expect(first.maps).toHaveLength(2); // the first answer stands
      expect(extensionQueries()).toHaveLength(2); // asked of each server once
      global.fetch.mockClear();
      const second = await fetchOsmPaths({ ...POINT, name: 'Other', fresh: true });
      expect(second.maps).toHaveLength(2);
      expect(nearQueries()).toHaveLength(1); // the servers are still asked the first question
      expect(extensionQueries()).toHaveLength(0); // and not the one they did not understand
    });

    it('is asked again after the kept answers are cleared (a new start)', async () => {
      global.fetch.mockImplementation(async (url, init) => (isExtension(bodyOf(init)) ? failed(400) : ok(ANSWER)));
      await fetchOsmPaths(POINT);
      clearOsmPathCache();
      global.fetch.mockClear();
      serve();
      await fetchOsmPaths(POINT);
      expect(extensionQueries().length).toBeGreaterThan(0);
    });
  });


  describe('when every server turns it down', () => {
    beforeEach(() => { jest.useFakeTimers(); });

    it('tries both once more after a short pause, and then says why it failed', async () => {
      global.fetch.mockImplementation(async (url) => { if (url === PRIMARY) return failed(504); throw new Error('Network request failed'); });
      const error = await failure(fetchOsmPaths(POINT), 1500);
      expect(error.message).toBe('Network request failed');
      expect(global.fetch).toHaveBeenCalledTimes(4);
      expect(warn).toHaveBeenCalledWith('[hikingService] Overpass request failed:', PRIMARY, 'Overpass request failed: 504');
    });

    it('does not ask the second round before the pause is over', async () => {
      global.fetch.mockResolvedValue(failed(503));
      const call = fetchOsmPaths(POINT);
      const settled = call.then(() => null, (e) => e);
      await jest.advanceTimersByTimeAsync(1499);
      expect(global.fetch).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(1);
      expect(global.fetch).toHaveBeenCalledTimes(4);
      await settled;
    });

    it('gives the paths when the second round works', async () => {
      let round = 0;
      global.fetch.mockImplementation(async (url, init) => {
        const q = bodyOf(init);
        if (isExtension(q)) return ok(NONE);
        if (url === PRIMARY) round += 1;
        return round <= 1 ? failed(503) : ok(ANSWER);
      });
      const call = fetchOsmPaths(POINT);
      await jest.advanceTimersByTimeAsync(1500);
      const { maps } = await call;
      expect(maps).toHaveLength(2);
    });

    it('fails when the answer is not JSON', async () => {
      global.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } });
      const error = await failure(fetchOsmPaths(POINT), 1500);
      expect(error.message).toContain('Unexpected token');
    });

    it('counts an out-of-memory answer with nothing in it as a failure too', async () => {
      global.fetch.mockResolvedValue(ok({ elements: [], remark: 'runtime error: Query run out of memory using about 2048 MB of RAM.' }));
      const error = await failure(fetchOsmPaths(POINT), 1500);
      expect(error.message).toMatch(/out of memory/);
    });

    it('leaves no timer running after it has failed', async () => {
      global.fetch.mockResolvedValue(failed(500));
      const error = await failure(fetchOsmPaths(POINT), 1500);
      expect(error.message).toContain('500');
      expect(jest.getTimerCount()).toBe(0);
    });
  });

  describe('on a weak signal', () => {
    beforeEach(() => { jest.useFakeTimers(); });

    // The first server never answers (it is only cancelled); the second answers at once.
    const hangFirst = () => {
      const signals = [];
      let first = true;
      global.fetch.mockImplementation((url, init) => {
        const q = bodyOf(init);
        signals.push(init.signal);
        if (first && url === PRIMARY && !isExtension(q)) {
          first = false;
          return new Promise((resolve, reject) => { init.signal.addEventListener('abort', () => reject(new Error('Aborted'))); });
        }
        return Promise.resolve(ok(isExtension(q) ? NONE : ANSWER));
      });
      return signals;
    };

    it('asks the second server too when the first has not answered in 5 seconds, and uses whoever answers first', async () => {
      const signals = hangFirst();
      const call = fetchOsmPaths(POINT);
      await jest.advanceTimersByTimeAsync(4999);
      expect(global.fetch).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);
      const { maps } = await call;
      expect(maps).toHaveLength(2);
      expect(nearQueries().map((c) => c.url)).toEqual([PRIMARY, SECOND]);
      expect(signals[0].aborted).toBe(true); // the slow one is cancelled
    });

    it('gives up on a request after 12 seconds', async () => {
      const signals = [];
      global.fetch.mockImplementation((url, init) => {
        signals.push(init.signal);
        return new Promise((resolve, reject) => { init.signal.addEventListener('abort', () => reject(new Error('Aborted'))); });
      });
      const call = fetchOsmPaths(POINT);
      const settled = call.then(() => null, (e) => e);
      await jest.advanceTimersByTimeAsync(11999);
      expect(signals[0].aborted).toBe(false);
      await jest.advanceTimersByTimeAsync(1);
      expect(signals[0].aborted).toBe(true);
      await jest.advanceTimersByTimeAsync(5000);
      expect((await settled).message).toBe('Aborted');
    });

    it('does not ask a second round after a long wait: the person is told, and can press Try again', async () => {
      global.fetch.mockImplementation((url, init) => {
        if (url === SECOND) return Promise.resolve(failed(503));
        return new Promise((resolve, reject) => { init.signal.addEventListener('abort', () => reject(new Error('Aborted'))); });
      });
      const settled = fetchOsmPaths(POINT).then(() => null, (e) => e);
      await jest.advanceTimersByTimeAsync(20000);
      expect(await settled).toBeTruthy();
      expect(global.fetch).toHaveBeenCalledTimes(2); // the first server, then the second after 5 seconds
    });

    it('leaves no timer running once a server has answered', async () => {
      serve();
      await fetchOsmPaths(POINT);
      expect(jest.getTimerCount()).toBe(0);
    });
  });
});

describe('reusing an answer', () => {
  it('does not ask again for the same trail within fifteen minutes', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-10-13T12:00:00Z'));
    serve();
    const first = await fetchOsmPaths(POINT);
    const calls = global.fetch.mock.calls.length;
    jest.setSystemTime(new Date('2026-10-13T12:14:59Z'));
    const second = await fetchOsmPaths(POINT);
    expect(global.fetch).toHaveBeenCalledTimes(calls);
    expect(second).toEqual(first);
  });

  it('asks again after fifteen minutes', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-10-13T12:00:00Z'));
    serve();
    await fetchOsmPaths(POINT);
    jest.setSystemTime(new Date('2026-10-13T12:15:00Z'));
    await fetchOsmPaths(POINT);
    expect(nearQueries()).toHaveLength(2);
  });

  it('treats a point a few metres off as the same trail, and one further off as another', async () => {
    serve();
    await fetchOsmPaths({ latitude: 39.90001, longitude: -74.90001 });
    await fetchOsmPaths({ latitude: 39.90003, longitude: -74.90004 });
    expect(nearQueries()).toHaveLength(1);
    await fetchOsmPaths({ latitude: 39.9005, longitude: -74.9 }); // about 55 m north: another trailhead
    expect(nearQueries()).toHaveLength(2);
    await fetchOsmPaths({ latitude: 39.91, longitude: -74.9 });
    expect(nearQueries()).toHaveLength(3);
  });

  it('does not share an answer between two search distances', async () => {
    serve();
    await fetchOsmPaths({ ...POINT, radiusM: 2000 });
    await fetchOsmPaths({ ...POINT, radiusM: 500 });
    expect(nearQueries()).toHaveLength(2);
  });

  it('shares an answer between the trail page and the hike screen, which ask with the same name', async () => {
    serve();
    await fetchOsmPaths({ ...POINT, name: 'Old Rag Mountain' });
    await fetchOsmPaths({ ...POINT, name: 'old rag mountain trail' });
    expect(nearQueries()).toHaveLength(1);
  });

  it('keeps answers for two names of one place apart, since the order differs', async () => {
    serve();
    await fetchOsmPaths({ ...POINT, name: 'Blue Lake' });
    await fetchOsmPaths({ ...POINT, name: 'Red Fork' });
    expect(nearQueries()).toHaveLength(2);
  });

  it('does not keep a failure: the next visit asks again', async () => {
    jest.useFakeTimers();
    global.fetch.mockResolvedValue(failed(500));
    expect(await failure(fetchOsmPaths(POINT), 1500)).toBeTruthy();
    global.fetch.mockReset();
    serve();
    const { maps } = await fetchOsmPaths(POINT);
    expect(maps).toHaveLength(2);
  });

  it('keeps an answer of "no paths here" for a minute, not fifteen: a server can be wrong', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-10-13T12:00:00Z'));
    serve({ near: NONE, wide: NONE });
    await fetchOsmPaths(POINT);
    const calls = global.fetch.mock.calls.length;
    jest.setSystemTime(new Date('2026-10-13T12:00:59Z'));
    await fetchOsmPaths(POINT);
    expect(global.fetch).toHaveBeenCalledTimes(calls);
    jest.setSystemTime(new Date('2026-10-13T12:01:00Z'));
    await fetchOsmPaths(POINT);
    expect(global.fetch.mock.calls.length).toBeGreaterThan(calls);
  });

  it('asks again when told to, even within the time', async () => {
    serve();
    await fetchOsmPaths(POINT);
    await fetchOsmPaths({ ...POINT, fresh: true });
    expect(nearQueries()).toHaveLength(2);
  });

  it('can be cleared', async () => {
    serve();
    await fetchOsmPaths(POINT);
    clearOsmPathCache();
    await fetchOsmPaths(POINT);
    expect(nearQueries()).toHaveLength(2);
  });

  it('gives the paths from earlier, however old, when the servers cannot be reached now', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-10-13T12:00:00Z'));
    serve();
    const first = await fetchOsmPaths(POINT);
    jest.setSystemTime(new Date('2026-10-14T12:00:00Z'));
    global.fetch.mockReset();
    global.fetch.mockResolvedValue(failed(504));
    const again = fetchOsmPaths(POINT);
    await jest.advanceTimersByTimeAsync(1500);
    await expect(again).resolves.toEqual(first);
    expect(warn).toHaveBeenCalledWith('[hikingService] using the paths kept from earlier:', expect.any(String));
  });

  it('still fails when it has nothing from earlier either', async () => {
    jest.useFakeTimers();
    global.fetch.mockResolvedValue(failed(504));
    expect(await failure(fetchOsmPaths(POINT), 1500)).toBeTruthy();
  });

  it('gives the earlier answer, not an error, when told to ask again and the servers cannot be reached', async () => {
    jest.useFakeTimers();
    serve();
    await fetchOsmPaths(POINT);
    global.fetch.mockReset();
    global.fetch.mockResolvedValue(failed(504));
    const again = fetchOsmPaths({ ...POINT, fresh: true });
    await jest.advanceTimersByTimeAsync(1500);
    await expect(again).resolves.toBeTruthy(); // the earlier answer is still better than an error
  });
});

describe('fetchRouteForMap and a path from OpenStreetMap', () => {
  it('does not ask the trail service for the line: the path came with it', async () => {
    await expect(fetchRouteForMap('osm-way-701')).resolves.toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(callProxy).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('still asks for the line of a trail service map', async () => {
    const gpx = '<gpx><trk><trkseg>'
      + '<trkpt lat="39.9" lon="-74.9"><ele>10</ele></trkpt>'
      + '<trkpt lat="39.91" lon="-74.9"><ele>20</ele></trkpt>'
      + '</trkseg></trk></gpx>';
    callProxy.mockResolvedValue({ gpx });
    const route = await fetchRouteForMap(55);
    expect(callProxy).toHaveBeenCalledTimes(1);
    expect(callProxy).toHaveBeenCalledWith('getTrailApiGpx', { mapId: 55 });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(route.coordinates).toHaveLength(2);
    expect(route.elevationGainM).toBe(10);
  });

  it('gives nothing for no id at all', async () => {
    await expect(fetchRouteForMap(null)).resolves.toBeNull();
    await expect(fetchRouteForMap(undefined)).resolves.toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(callProxy).not.toHaveBeenCalled();
  });
});
