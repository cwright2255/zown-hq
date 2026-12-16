import {
  OSM_PATH_PREFIX, OSM_RADIUS_M, OSM_WIDE_RADIUS_M, OSM_EXTEND_RADIUS_M, MAX_OSM_PATHS, MIN_PATH_KM, JOIN_TOLERANCE_M,
  osmPathId, isOsmPathId, buildOverpassQuery, buildExtensionQuery, mergeAnswers, nameWords, matchesTrailName,
  chainPieces, parseOverpassPaths, splitPaths, trailPoint, describeOsmFailure,
} from '../lib/osmTrails';
import { distanceM } from '../lib/gpsFilter';

// A straight line of `n` points starting at [lat0, lon0], one step apart (0.001 degrees of latitude is about 111 m).
const line = (lat0, lon0, n, dLat = 0.001, dLon = 0) => Array.from({ length: n }, (_, i) => [lat0 + i * dLat, lon0 + i * dLon]);
// A way as Overpass sends it for `out tags geom`.
const way = (id, name, points, tags = {}) => ({
  type: 'way',
  id,
  bounds: { minlat: 0, minlon: 0, maxlat: 0, maxlon: 0 },
  geometry: points.map(([lat, lon]) => ({ lat, lon })),
  tags: { highway: 'path', ...(name === null ? {} : { name }), ...tags },
});
const answer = (...elements) => ({ version: 0.6, generator: 'Overpass API', elements });
const ORIGIN = { latitude: 40, longitude: -75 };

describe('path ids', () => {
  it('start with a prefix no TrailAPI map id has', () => {
    expect(OSM_PATH_PREFIX).toBe('osm-way-');
    expect(osmPathId(1234)).toBe('osm-way-1234');
    expect(isOsmPathId('osm-way-1234')).toBe(true);
  });

  it('are told apart from TrailAPI map ids, which are numbers or plain digits', () => {
    expect(isOsmPathId(11)).toBe(false);
    expect(isOsmPathId('11')).toBe(false);
    expect(isOsmPathId('osm-5')).toBe(false); // a trail id, not a path id
    expect(isOsmPathId(null)).toBe(false);
    expect(isOsmPathId(undefined)).toBe(false);
  });
});

describe('buildOverpassQuery', () => {
  it('asks for named footpaths, tracks and bridleways around the point, with their shape', () => {
    const q = buildOverpassQuery(39.9876543, -75.0123456, 2000);
    expect(q).toContain('[out:json]');
    expect(q).toContain('way(around:2000,39.987654,-75.012346)');
    expect(q).toContain('["highway"~"^(path|footway|track|bridleway)$"]');
    expect(q).toContain('["name"]');
    expect(q).toMatch(/out tags geom \d+;$/);
  });

  it('leaves out private ways, no-walking ways and the sidewalks beside roads', () => {
    const q = buildOverpassQuery(40, -75);
    expect(q).toContain('["access"!~"^(private|no)$"]');
    expect(q).toContain('["foot"!~"^(no|private)$"]');
    expect(q).toContain('["footway"!~"^(sidewalk|crossing|access_aisle)$"]');
  });

  it('looks 2 km around by default and rounds the radius to whole metres', () => {
    expect(OSM_RADIUS_M).toBe(2000);
    expect(buildOverpassQuery(40, -75)).toContain('around:2000,');
    expect(buildOverpassQuery(40, -75, 1500.6)).toContain('around:1501,');
  });
});

describe('the limits asked of the server', () => {
  it('give each question 15 seconds and 16 MiB, well under what a busy public server accepts by default', () => {
    const settings = '[out:json][timeout:15][maxsize:16777216];';
    expect(buildOverpassQuery(40, -75).startsWith(settings)).toBe(true);
    expect(buildExtensionQuery(40, -75, ['Blue Trail']).startsWith(settings)).toBe(true);
  });

  it('look 2 km around at first, then 6 km when nothing is near, and 10 km for the rest of a trail', () => {
    expect(OSM_RADIUS_M).toBe(2000);
    expect(OSM_WIDE_RADIUS_M).toBe(6000);
    expect(OSM_EXTEND_RADIUS_M).toBe(10000);
  });
});

describe('buildExtensionQuery', () => {
  it('asks for each name around the point, with the same filters as the first question', () => {
    const q = buildExtensionQuery(39.9876543, -75.0123456, ['Blue Trail', 'Red Loop']);
    expect(q).toContain('way(around:10000,39.987654,-75.012346)["name"="Blue Trail"]');
    expect(q).toContain('way(around:10000,39.987654,-75.012346)["name"="Red Loop"]');
    expect(q).toContain('["highway"~"^(path|footway|track|bridleway)$"]');
    expect(q).toContain('["access"!~"^(private|no)$"]');
    expect(q).toContain('["foot"!~"^(no|private)$"]');
    expect(q).toContain('["footway"!~"^(sidewalk|crossing|access_aisle)$"]');
    expect(q).toMatch(/\);out tags geom 1600;$/);
    expect(q).toContain(';(way('); // the names are one union
  });

  it('takes another radius, in whole metres', () => {
    expect(buildExtensionQuery(40, -75, ['A Trail'], 7500.4)).toContain('around:7500,');
  });

  it('escapes the quote mark and the backslash in a name, so a name cannot change the question', () => {
    const q = buildExtensionQuery(40, -75, ['Joe\'s "Loop" \\ East']);
    expect(q).toContain('["name"="Joe\'s \\"Loop\\" \\\\ East"]');
    expect(q).not.toContain('"Loop" ');
  });

  it('asks for each name once, trimmed, and skips blanks and anything that is not text', () => {
    const q = buildExtensionQuery(40, -75, ['  Blue Trail ', 'Blue Trail', '', '   ', null, undefined, 42, {}]);
    expect(q.match(/\["name"=/g)).toHaveLength(1);
    expect(q).toContain('["name"="Blue Trail"]');
  });

  it('asks for at most as many names as there are paths offered', () => {
    const names = Array.from({ length: 12 }, (_, i) => `Trail ${i}`);
    const q = buildExtensionQuery(40, -75, names);
    expect(q.match(/\["name"=/g)).toHaveLength(MAX_OSM_PATHS);
    expect(q).toContain(`"Trail ${MAX_OSM_PATHS - 1}"`);
    expect(q).not.toContain(`"Trail ${MAX_OSM_PATHS}"`);
  });

  it.each([[[]], [['', ' ']], [null], [undefined], ['Blue Trail']])('asks nothing when there is no name to ask for (%j)', (names) => {
    expect(buildExtensionQuery(40, -75, names)).toBeNull();
  });
});

describe('mergeAnswers', () => {
  it('puts the ways of several answers together, a way that is in both kept once', () => {
    const a = answer(way(1, 'Blue Trail', line(40, -75, 3)), way(2, 'Blue Trail', line(40.002, -75, 3)));
    const b = answer(way(2, 'Blue Trail', line(40.002, -75, 3)), way(3, 'Blue Trail', line(40.004, -75, 3)));
    expect(mergeAnswers(a, b).elements.map((e) => e.id)).toEqual([1, 2, 3]);
  });

  it('tells a way from a node or relation that has the same number', () => {
    const merged = mergeAnswers(
      { elements: [{ type: 'way', id: 5 }] },
      { elements: [{ type: 'node', id: 5 }, { type: 'relation', id: 5 }, { type: 'way', id: 5 }] },
    );
    expect(merged.elements.map((e) => e.type)).toEqual(['way', 'node', 'relation']);
  });

  it('copes with an answer that is missing, empty or not an answer', () => {
    const a = answer(way(1, 'Blue Trail', line(40, -75, 3)));
    expect(mergeAnswers(a, null, undefined, {}, { elements: 'x' }, { elements: [null] }).elements).toHaveLength(1);
    expect(mergeAnswers()).toEqual({ elements: [] });
  });

  it('gives something parseOverpassPaths reads as one trail when the pieces come from two answers', () => {
    const near = answer(way(11, 'Red Trail', line(40, -75, 4)));
    const rest = answer(way(11, 'Red Trail', line(40, -75, 4)), way(12, 'Red Trail', line(40.003, -75, 4)));
    const [path] = parseOverpassPaths(mergeAnswers(near, rest), { origin: ORIGIN });
    expect(path.route.coordinates).toHaveLength(7);
    expect(path.route.distanceKm).toBeCloseTo(0.67, 1);
  });
});

describe('nameWords', () => {
  it('keeps the words that tell one trail from another, in lower case', () => {
    expect(nameWords('Old Rag Mountain')).toEqual(['old', 'rag', 'mountain']);
  });

  it('leaves out words that only say it is a path', () => {
    expect(nameWords('Blue Ridge Loop Trail')).toEqual(['blue', 'ridge']);
    expect(nameWords('Rancocas Nature Preserve Trailhead')).toEqual(['rancocas']);
  });

  it('ignores accents, punctuation and one-letter words', () => {
    expect(nameWords('Café   du Parc-Nord, A')).toEqual(['cafe', 'du', 'parc', 'nord']);
    expect(nameWords("Joe's Loop")).toEqual(['joe']);
  });

  it.each([[null], [undefined], [42], [{}], [''], ['   '], ['Loop Trail']])('is empty for %j', (name) => {
    expect(nameWords(name)).toEqual([]);
  });
});

describe('matchesTrailName', () => {
  it('is true when the path shares two of the words that tell the trail from others', () => {
    expect(matchesTrailName('Old Rag Ridge Trail', 'Old Rag Mountain')).toBe(true);
    expect(matchesTrailName('old rag', 'Old Rag Loop')).toBe(true);
  });

  it('is false for a path that shares one word of a longer name, or none', () => {
    expect(matchesTrailName('Old Mill Trail', 'Old Rag Mountain')).toBe(false);
    expect(matchesTrailName('Honeysuckle Trail', 'Little Round Tree Park')).toBe(false);
  });

  it('is not fooled by the words every trail has', () => {
    expect(matchesTrailName('Blue Trail', 'Red Trail')).toBe(false);
    expect(matchesTrailName('Park Loop Trail', 'Rancocas Nature Preserve Loop Trail')).toBe(false);
  });

  it('needs the one word when the trail has only one', () => {
    expect(matchesTrailName('Appalachian Trail Spur', 'Appalachian Trail')).toBe(true);
    expect(matchesTrailName('Rancocas Woods Trail', 'Rancocas State Park')).toBe(true);
    expect(matchesTrailName('Blue Trail', 'Appalachian Trail')).toBe(false);
  });

  it('is false when the trail has no name to go by', () => {
    expect(matchesTrailName('Old Rag Ridge Trail', '')).toBe(false);
    expect(matchesTrailName('Old Rag Ridge Trail', 'Loop Trail')).toBe(false);
    expect(matchesTrailName('Old Rag Ridge Trail', null)).toBe(false);
    expect(matchesTrailName(undefined, 'Old Rag Mountain')).toBe(false);
  });

  it('counts a repeated word once', () => {
    expect(matchesTrailName('Rag Rag Rag', 'Old Rag Mountain')).toBe(false);
  });
});

describe('chainPieces', () => {
  it('joins pieces that meet end to start', () => {
    const lines = chainPieces([
      { id: 1, points: line(40, -75, 3).map(([latitude, longitude]) => ({ latitude, longitude })) },
      { id: 2, points: line(40.002, -75, 3).map(([latitude, longitude]) => ({ latitude, longitude })) },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0].ids).toEqual([1, 2]);
    expect(lines[0].points).toHaveLength(5); // the shared point once
    expect(lines[0].points[0].latitude).toBeCloseTo(40, 6);
    expect(lines[0].points[4].latitude).toBeCloseTo(40.004, 6);
  });

  const pts = (arr) => arr.map(([latitude, longitude]) => ({ latitude, longitude }));

  it('turns a piece around when it is drawn the other way', () => {
    const a = pts(line(40, -75, 3)); // north to 40.002
    const b = pts(line(40.002, -75, 3)).reverse(); // drawn from 40.004 back to 40.002
    const [joined] = chainPieces([{ id: 1, points: a }, { id: 2, points: b }]);
    expect(joined.points.map((p) => +p.latitude.toFixed(3))).toEqual([40, 40.001, 40.002, 40.003, 40.004]);
  });

  it('adds a piece in front, whichever way it is drawn', () => {
    const tail = pts(line(40.002, -75, 3));
    const frontForward = pts(line(40, -75, 3));
    const frontBackward = pts(line(40, -75, 3)).reverse();
    [frontForward, frontBackward].forEach((front) => {
      // the lower id is taken first, so the piece to add in front has the higher id
      const [joined] = chainPieces([{ id: 1, points: tail }, { id: 2, points: front }]);
      expect(joined.points.map((p) => +p.latitude.toFixed(3))).toEqual([40, 40.001, 40.002, 40.003, 40.004]);
      expect(joined.ids.slice().sort()).toEqual([1, 2]);
    });
  });

  it('joins a long chain of pieces given out of order', () => {
    const lines = chainPieces([
      { id: 30, points: pts(line(40.006, -75, 4)) },
      { id: 10, points: pts(line(40, -75, 4)) },
      { id: 20, points: pts(line(40.003, -75, 4)) },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0].points).toHaveLength(10);
    expect(lines[0].ids.slice().sort((x, y) => x - y)).toEqual([10, 20, 30]);
  });

  it('keeps separate parts as separate lines', () => {
    const lines = chainPieces([
      { id: 1, points: pts(line(40, -75, 3)) },
      { id: 2, points: pts(line(41, -75, 3)) },
    ]);
    expect(lines).toHaveLength(2);
    expect(lines.map((l) => l.ids)).toEqual([[1], [2]]);
  });

  it('treats points a hair apart as the same point, as OpenStreetMap shares one node', () => {
    const lines = chainPieces([
      { id: 1, points: pts([[40, -75], [40.001, -75]]) },
      { id: 2, points: pts([[40.00100000001, -75], [40.002, -75]]) },
    ]);
    expect(lines).toHaveLength(1);
  });

  it('joins pieces cut by a road crossing: ends a few metres apart', () => {
    expect(JOIN_TOLERANCE_M).toBe(15);
    const [joined, ...rest] = chainPieces([
      { id: 1, points: pts([[40, -75], [40.001, -75]]) },
      { id: 2, points: pts([[40.0011, -75], [40.002, -75]]) }, // 11 m on
    ]);
    expect(rest).toEqual([]);
    expect(joined.points).toHaveLength(4); // both ends of the gap are kept
  });

  it('does not join pieces that are further apart than that', () => {
    const lines = chainPieces([
      { id: 1, points: pts([[40, -75], [40.001, -75]]) },
      { id: 2, points: pts([[40.0013, -75], [40.002, -75]]) }, // 33 m on
    ]);
    expect(lines).toHaveLength(2);
  });

  it('can be told how big a gap to close', () => {
    const input = [
      { id: 1, points: pts([[40, -75], [40.001, -75]]) },
      { id: 2, points: pts([[40.0013, -75], [40.002, -75]]) },
    ];
    expect(chainPieces(input, { toleranceM: 50 })).toHaveLength(1);
    expect(chainPieces(input, { toleranceM: 0 })).toHaveLength(2);
  });

  it('joins across a gap whichever way the piece is drawn', () => {
    const a = pts([[40, -75], [40.001, -75]]);
    const b = pts([[40.0011, -75], [40.002, -75]]);
    [b, b.slice().reverse()].forEach((second) => {
      const [joined] = chainPieces([{ id: 1, points: a }, { id: 2, points: second }]);
      expect(joined.points.map((p) => +p.latitude.toFixed(4))).toEqual([40, 40.001, 40.0011, 40.002]);
    });
    const front = pts([[39.999, -75], [40.001, -75]]); // ends 11 m short of the start of the piece below
    [front, front.slice().reverse()].forEach((before) => {
      const [joined] = chainPieces([{ id: 1, points: b }, { id: 2, points: before }]);
      expect(joined.points.map((p) => +p.latitude.toFixed(4))).toEqual([39.999, 40.001, 40.0011, 40.002]);
    });
  });

  it('gives nothing for nothing', () => {
    expect(chainPieces([])).toEqual([]);
  });

  it('does not change the pieces it is given', () => {
    const a = pts(line(40, -75, 3));
    const b = pts(line(40.002, -75, 3)).reverse();
    const input = [{ id: 1, points: a }, { id: 2, points: b }];
    chainPieces(input);
    expect(a).toHaveLength(3);
    expect(b[0].latitude).toBeCloseTo(40.004, 6);
    expect(input).toHaveLength(2);
  });
});

describe('parseOverpassPaths', () => {
  it('turns a named way into a path with its line, length and no heights', () => {
    const [path] = parseOverpassPaths(answer(way(500, 'Blue Trail', line(40, -75, 6))), { origin: ORIGIN });
    expect(path.id).toBe('osm-way-500');
    expect(path.name).toBe('Blue Trail');
    expect(path.route.coordinates).toHaveLength(6);
    expect(path.route.coordinates[0]).toEqual({ latitude: 40, longitude: -75 });
    expect(path.route.distanceKm).toBe(0.56); // 5 steps of about 111 m, to the nearest 10 m
    expect(path.route.elevationGainM).toBeNull();
    expect(path.route.elevationProfile).toBeNull();
    expect(path.nearestM).toBe(0);
  });

  it('joins the pieces of one trail into one path, named by the trail', () => {
    const paths = parseOverpassPaths(answer(
      way(11, 'Red Trail', line(40, -75, 4)),
      way(12, 'Red Trail', line(40.003, -75, 4)),
      way(13, 'Red Trail', line(40.006, -75, 4)),
    ), { origin: ORIGIN });
    expect(paths).toHaveLength(1);
    expect(paths[0].route.coordinates).toHaveLength(10);
    expect(paths[0].route.distanceKm).toBeCloseTo(1.0, 1);
    expect(paths[0].id).toBe('osm-way-11'); // the lowest piece, so the id is the same each time
  });

  it('draws the line the same way round whatever order the pieces come in, even when some are drawn backwards', () => {
    const pieces = [
      way(11, 'Red Trail', line(40, -75, 4)), // north to 40.003
      way(12, 'Red Trail', line(40.003, -75, 4).reverse()), // drawn from 40.006 back to 40.003
      way(13, 'Red Trail', line(40.006, -75, 4).reverse()), // drawn from 40.009 back to 40.006
    ];
    const forward = parseOverpassPaths(answer(...pieces), { origin: ORIGIN });
    const backward = parseOverpassPaths(answer(...pieces.slice().reverse()), { origin: ORIGIN });
    const lats = (paths) => paths[0].route.coordinates.map((p) => +p.latitude.toFixed(3));
    expect(lats(forward)).toEqual([40, 40.001, 40.002, 40.003, 40.004, 40.005, 40.006, 40.007, 40.008, 40.009]);
    expect(lats(backward)).toEqual(lats(forward));
  });

  it('gives the same id whatever order the pieces come in', () => {
    const pieces = [
      way(11, 'Red Trail', line(40, -75, 4)),
      way(12, 'Red Trail', line(40.003, -75, 4)),
      way(13, 'Red Trail', line(40.006, -75, 4)),
    ];
    const forward = parseOverpassPaths(answer(...pieces), { origin: ORIGIN });
    const backward = parseOverpassPaths(answer(...pieces.slice().reverse()), { origin: ORIGIN });
    expect(backward.map((p) => p.id)).toEqual(forward.map((p) => p.id));
    expect(backward[0].route.coordinates).toEqual(forward[0].route.coordinates);
  });

  it('takes pieces with the same name in different letters as one trail', () => {
    const paths = parseOverpassPaths(answer(
      way(1, 'Pine Loop', line(40, -75, 4)),
      way(2, 'pine loop ', line(40.003, -75, 4)),
    ), { origin: ORIGIN });
    expect(paths).toHaveLength(1);
    expect(paths[0].name).toBe('Pine Loop');
  });

  it('makes two paths of a trail that is in two separate parts, and numbers the second', () => {
    const paths = parseOverpassPaths(answer(
      way(1, 'Ridge Trail', line(40, -75, 5)),
      way(2, 'Ridge Trail', line(40.02, -75, 5)),
    ), { origin: ORIGIN });
    expect(paths.map((p) => p.name)).toEqual(['Ridge Trail', 'Ridge Trail 2']);
    expect(paths[0].id).not.toBe(paths[1].id);
  });

  it('leaves out bits shorter than a quarter of a kilometre', () => {
    expect(MIN_PATH_KM).toBe(0.25);
    const paths = parseOverpassPaths(answer(
      way(1, 'Parking Link', line(40, -75, 2)), // 111 m
      way(2, 'Real Trail', line(40.01, -75, 4)), // 333 m
    ), { origin: ORIGIN });
    expect(paths.map((p) => p.name)).toEqual(['Real Trail']);
  });

  it('keeps a bit that is exactly the shortest allowed', () => {
    const two = [[40, -75], [40.002, -75]];
    const exactKm = distanceM({ latitude: 40, longitude: -75 }, { latitude: 40.002, longitude: -75 }) / 1000;
    expect(parseOverpassPaths(answer(way(1, 'Exact', two)), { origin: ORIGIN, minKm: exactKm })).toHaveLength(1);
  });

  it('does not take a single point for a path, even when no length is too short', () => {
    expect(parseOverpassPaths(answer(way(1, 'Dot', [[40, -75]])), { origin: ORIGIN, minKm: 0 })).toEqual([]);
  });

  it('can be asked for shorter bits or longer ones', () => {
    const data = answer(way(1, 'Short', line(40, -75, 2)));
    expect(parseOverpassPaths(data, { origin: ORIGIN, minKm: 0.05 })).toHaveLength(1);
    expect(parseOverpassPaths(data, { origin: ORIGIN, minKm: 0.2 })).toHaveLength(0);
  });

  it('lists the path nearest the trail point first, and says how near', () => {
    const paths = parseOverpassPaths(answer(
      way(1, 'Far Trail', line(40.01, -75, 6)),
      way(2, 'Near Trail', line(40.0005, -75, 6)),
      way(3, 'Middle Trail', line(40.005, -75, 6)),
    ), { origin: ORIGIN });
    expect(paths.map((p) => p.name)).toEqual(['Near Trail', 'Middle Trail', 'Far Trail']);
    expect(paths[0].nearestM).toBeCloseTo(distanceM(ORIGIN, { latitude: 40.0005, longitude: -75 }), 0);
    expect(paths[0].nearestM).toBeLessThan(paths[1].nearestM);
  });

  it('puts the longer one first when two are equally near', () => {
    // both start at the trail point itself
    const paths = parseOverpassPaths(answer(
      way(1, 'Short', line(40, -75, 4)),
      way(2, 'Long', line(40, -75, 9)),
    ), { origin: ORIGIN });
    expect(paths.map((p) => p.name)).toEqual(['Long', 'Short']);
  });

  it('offers at most eight paths, and a different number when asked', () => {
    expect(MAX_OSM_PATHS).toBe(8);
    const many = Array.from({ length: 12 }, (_, i) => way(i + 1, `Trail ${i + 1}`, line(40 + i * 0.01, -75, 4)));
    expect(parseOverpassPaths(answer(...many), { origin: ORIGIN })).toHaveLength(8);
    expect(parseOverpassPaths(answer(...many), { origin: ORIGIN, max: 3 })).toHaveLength(3);
    // and the ones kept are the nearest
    expect(parseOverpassPaths(answer(...many), { origin: ORIGIN, max: 3 }).map((p) => p.name)).toEqual(['Trail 1', 'Trail 2', 'Trail 3']);
  });

  it('thins a line with very many points to 800, keeping the first and the last', () => {
    const dense = line(40, -75, 3000, 0.00001, 0);
    const [path] = parseOverpassPaths(answer(way(1, 'Dense', dense)), { origin: ORIGIN, minKm: 0 });
    expect(path.route.coordinates).toHaveLength(800);
    expect(path.route.coordinates[0]).toEqual({ latitude: 40, longitude: -75 });
    expect(path.route.coordinates[799].latitude).toBeCloseTo(40 + 2999 * 0.00001, 6);
    // and the length is of the whole line, not the thinned one
    expect(path.route.distanceKm).toBeCloseTo(3.33, 1);
  });

  it('skips ways with no name, a blank name or no usable shape', () => {
    const paths = parseOverpassPaths(answer(
      way(1, null, line(40, -75, 6)),
      way(2, '   ', line(40, -75, 6)),
      way(3, 'One Point', line(40, -75, 1)),
      { type: 'way', id: 4, tags: { name: 'No Shape', highway: 'path' } },
      { type: 'way', id: 5, tags: { name: 'Bad Shape', highway: 'path' }, geometry: [{ lat: 40 }, { lon: -75 }, null] },
      way(6, 'Good Trail', line(40, -75, 6)),
    ), { origin: ORIGIN });
    expect(paths.map((p) => p.name)).toEqual(['Good Trail']);
  });

  it('skips points without coordinates inside a way and keeps the rest', () => {
    const w = way(1, 'Gappy', line(40, -75, 6));
    w.geometry.splice(2, 0, null, { lat: 'x', lon: 'y' });
    const [path] = parseOverpassPaths(answer(w), { origin: ORIGIN });
    expect(path.route.coordinates).toHaveLength(6);
  });

  it('ignores things that are not ways', () => {
    const paths = parseOverpassPaths(answer(
      { type: 'node', id: 1, lat: 40, lon: -75, tags: { name: 'A Node' } },
      { type: 'relation', id: 2, tags: { name: 'A Relation' }, members: [] },
      { type: 'relation', id: 4, tags: { name: 'Shaped Relation' }, geometry: line(40, -75, 6).map(([lat, lon]) => ({ lat, lon })) },
      { type: 'node', id: 5, tags: { name: 'Shaped Node' }, geometry: line(40, -75, 6).map(([lat, lon]) => ({ lat, lon })) },
      way(3, 'A Way', line(40, -75, 6)),
    ), { origin: ORIGIN });
    expect(paths.map((p) => p.name)).toEqual(['A Way']);
  });

  it('gives no paths for an answer it cannot read', () => {
    [undefined, null, {}, { elements: null }, { elements: 'no' }, 'text', 5, { elements: [] }, { elements: [null, 3, 'x'] }].forEach((bad) => {
      expect(parseOverpassPaths(bad, { origin: ORIGIN })).toEqual([]);
    });
  });

  it('works without a point to measure from, keeping the answer in order of length', () => {
    const paths = parseOverpassPaths(answer(
      way(1, 'Shorter', line(40, -75, 4)),
      way(2, 'Longer', line(41, -75, 8)),
    ));
    expect(paths.map((p) => p.name)).toEqual(['Longer', 'Shorter']);
    expect(paths.every((p) => p.nearestM === 0)).toBe(true);
  });
});

describe('parseOverpassPaths: which paths come first', () => {
  // A line going north from the origin's latitude, `east` thousandths of a degree of longitude from it (about 85 m each).
  const north = (id, name, east, n) => way(id, name, line(40, -75 + east * 0.001, n));

  it('puts paths named like the trail first, even when others are nearer', () => {
    const paths = parseOverpassPaths(answer(
      north(1, 'Blue Trail', 0, 4), // at the trailhead
      north(2, 'Old Rag Ridge Trail', 12, 6), // about 1 km away
    ), { origin: ORIGIN, trailName: 'Old Rag Mountain' });
    expect(paths.map((p) => p.name)).toEqual(['Old Rag Ridge Trail', 'Blue Trail']);
    expect(paths.map((p) => p.matched)).toEqual([true, false]);
  });

  it('puts the nearest first when no trail name is given', () => {
    const paths = parseOverpassPaths(answer(
      north(2, 'Far Trail', 20, 6),
      north(1, 'Near Trail', 0, 4),
    ), { origin: ORIGIN });
    expect(paths.map((p) => p.name)).toEqual(['Near Trail', 'Far Trail']);
    expect(paths.every((p) => p.matched === false)).toBe(true);
  });

  it('puts the longer first among paths about as near as each other, as a trail is longer than a spur', () => {
    const paths = parseOverpassPaths(answer(
      north(1, 'Short Spur', 0.5, 4), // 43 m away, 0.33 km
      north(2, 'Long Loop', 1, 8), // 85 m away, 0.78 km
    ), { origin: ORIGIN });
    expect(paths.map((p) => p.name)).toEqual(['Long Loop', 'Short Spur']);
  });

  it('puts a path 150 m or more nearer first, however long the other is', () => {
    const paths = parseOverpassPaths(answer(
      north(1, 'Very Long Trail', 3, 12), // 256 m away
      north(2, 'Spur', 0, 4), // at the trailhead
    ), { origin: ORIGIN });
    expect(paths.map((p) => p.name)).toEqual(['Spur', 'Very Long Trail']);
  });

  it('gives the same order whatever order Overpass listed the ways in', () => {
    const ways = [north(1, 'A Trail', 0.5, 4), north(2, 'B Trail', 1, 8), north(3, 'C Trail', 3, 12), north(4, 'Old Rag Trail', 14, 5)];
    const forward = parseOverpassPaths(answer(...ways), { origin: ORIGIN, trailName: 'Old Rag Mountain' });
    const backward = parseOverpassPaths(answer(...ways.slice().reverse()), { origin: ORIGIN, trailName: 'Old Rag Mountain' });
    expect(backward.map((p) => p.id)).toEqual(forward.map((p) => p.id));
  });

  it('keeps matched paths first when the list is cut to the most offered', () => {
    const ways = Array.from({ length: 10 }, (_, i) => north(100 + i, `Spur ${i}`, 0, 4));
    ways.push(north(1, 'Old Rag Ridge Trail', 20, 6));
    const paths = parseOverpassPaths(answer(...ways), { origin: ORIGIN, trailName: 'Old Rag Mountain' });
    expect(paths).toHaveLength(MAX_OSM_PATHS);
    expect(paths[0].name).toBe('Old Rag Ridge Trail');
  });
});

describe('parseOverpassPaths: how far from the trail a path may come', () => {
  const north = (id, name, east, n) => way(id, name, line(40, -75 + east * 0.001, n));

  it('drops a line that comes no nearer than candidateRadiusM to the trail point', () => {
    const data = answer(north(1, 'Near Trail', 0, 4), north(2, 'Same Name Elsewhere', 100, 6), north(3, 'Edge Trail', 20, 4));
    const names = (radius) => parseOverpassPaths(data, { origin: ORIGIN, candidateRadiusM: radius }).map((p) => p.name).sort();
    expect(names(2000)).toEqual(['Edge Trail', 'Near Trail']); // 100 thousandths is about 8.5 km away; 20 is 1.7 km
    expect(names(1000)).toEqual(['Near Trail']);
    expect(names(Infinity)).toEqual(['Edge Trail', 'Near Trail', 'Same Name Elsewhere']);
  });

  it('keeps every line by default', () => {
    const data = answer(north(1, 'Near Trail', 0, 4), north(2, 'Far Trail', 100, 6));
    expect(parseOverpassPaths(data, { origin: ORIGIN })).toHaveLength(2);
  });

  it('keeps a trail whose line passes within the radius even if it runs on for kilometres', () => {
    const data = answer(way(1, 'Long Ridge Trail', line(40, -75, 60))); // 6.5 km north from the trail point
    const [path] = parseOverpassPaths(data, { origin: ORIGIN, candidateRadiusM: 2000 });
    expect(path.route.distanceKm).toBeGreaterThan(6);
    expect(path.nearestM).toBe(0);
  });
});

describe('parseOverpassPaths: names', () => {
  it('keeps the OpenStreetMap name of each path, also when a second part of the trail is numbered', () => {
    const paths = parseOverpassPaths(answer(
      way(1, 'Red Trail', line(40, -75, 4)),
      way(2, 'Red Trail', line(40.01, -75, 4)), // a separate part, 1 km on
    ), { origin: ORIGIN });
    expect(paths.map((p) => p.name)).toEqual(['Red Trail', 'Red Trail 2']);
    expect(paths.map((p) => p.osmName)).toEqual(['Red Trail', 'Red Trail']);
  });
});

describe('splitPaths', () => {
  it('gives the list for the picker, with lengths, and the lines by id', () => {
    const paths = parseOverpassPaths(answer(
      way(1, 'Blue Trail', line(40, -75, 6)),
      way(2, 'Red Trail', line(40.01, -75, 6)),
    ), { origin: ORIGIN });
    const { maps, routes } = splitPaths(paths);
    expect(maps).toEqual([
      { id: 'osm-way-1', name: 'Blue Trail', distanceKm: paths[0].route.distanceKm },
      { id: 'osm-way-2', name: 'Red Trail', distanceKm: paths[1].route.distanceKm },
    ]);
    expect(Object.keys(routes)).toEqual(['osm-way-1', 'osm-way-2']);
    expect(routes['osm-way-2']).toBe(paths[1].route);
  });

  it('gives empty lists for nothing', () => {
    expect(splitPaths([])).toEqual({ maps: [], routes: {} });
    expect(splitPaths(undefined)).toEqual({ maps: [], routes: {} });
  });
});

describe('trailPoint', () => {
  it('is the trail\'s latitude and longitude', () => {
    expect(trailPoint({ latitude: 39.9924, longitude: -74.8342 })).toEqual({ latitude: 39.9924, longitude: -74.8342 });
  });

  it('reads numbers sent as text', () => {
    expect(trailPoint({ latitude: '39.9924', longitude: ' -74.8342 ' })).toEqual({ latitude: 39.9924, longitude: -74.8342 });
  });

  it('counts 0 as a place (the equator and the prime meridian)', () => {
    expect(trailPoint({ latitude: 0, longitude: 0 })).toEqual({ latitude: 0, longitude: 0 });
  });

  it('is null for no trail, or a trail with no point', () => {
    expect(trailPoint(null)).toBeNull();
    expect(trailPoint(undefined)).toBeNull();
    expect(trailPoint({})).toBeNull();
    expect(trailPoint({ id: 'trailapi-7', name: 'Old Rag' })).toBeNull();
  });

  it('is null when either half is missing or not a number', () => {
    expect(trailPoint({ latitude: 39.9 })).toBeNull();
    expect(trailPoint({ longitude: -74.8 })).toBeNull();
    expect(trailPoint({ latitude: 39.9, longitude: '' })).toBeNull();
    expect(trailPoint({ latitude: '   ', longitude: -74.8 })).toBeNull();
    expect(trailPoint({ latitude: 'north', longitude: -74.8 })).toBeNull();
    expect(trailPoint({ latitude: NaN, longitude: -74.8 })).toBeNull();
    expect(trailPoint({ latitude: 39.9, longitude: Infinity })).toBeNull();
    expect(trailPoint({ latitude: null, longitude: null })).toBeNull();
    expect(trailPoint({ latitude: true, longitude: false })).toBeNull();
  });
});

describe('describeOsmFailure', () => {
  it('says the servers were busy or turned us away, with each one\'s reason, when the error says so', () => {
    const error = Object.assign(new Error('Overpass request failed: 429'), { busy: true, details: 'overpass.private.coffee busy (429); ovp.dresel.systems busy (429)' });
    expect(describeOsmFailure(error)).toEqual({ busy: true, details: 'overpass.private.coffee busy (429); ovp.dresel.systems busy (429)' });
  });

  it('gives the reasons but not "busy" for failures that are not a refusal', () => {
    const error = Object.assign(new Error('x'), { busy: false, details: 'overpass.private.coffee no connection' });
    expect(describeOsmFailure(error)).toEqual({ busy: false, details: 'overpass.private.coffee no connection' });
  });

  it('is busy only when the error says exactly so', () => {
    expect(describeOsmFailure({ busy: 'yes' }).busy).toBe(false);
    expect(describeOsmFailure({ busy: 1 }).busy).toBe(false);
  });

  it('gives nothing for an error that is not from the servers, and shows no raw message', () => {
    expect(describeOsmFailure(new Error('Network request failed'))).toEqual({ busy: false, details: '' });
    expect(describeOsmFailure(null)).toEqual({ busy: false, details: '' });
    expect(describeOsmFailure(undefined)).toEqual({ busy: false, details: '' });
    expect(describeOsmFailure('timeout')).toEqual({ busy: false, details: '' });
    expect(describeOsmFailure({ details: 42 })).toEqual({ busy: false, details: '' });
  });

  it('trims the details and keeps them short', () => {
    expect(describeOsmFailure({ details: '  a  ' }).details).toBe('a');
    expect(describeOsmFailure({ details: 'x'.repeat(500) }).details).toHaveLength(300);
  });
});
