// lib/osmTrails.js
//
// Trail paths from OpenStreetMap, for the trail page's "Choose a Path". The trail
// service (TrailAPI) only has a drawn line for some trails; OpenStreetMap has the
// named paths of most parks, so this is what makes a trail show lines at all.
//
// Pure functions (no network): the question to ask OpenStreetMap's Overpass
// service, and how to turn its answer into paths. services/hikingService.js does
// the asking.
//
// OpenStreetMap stores a trail as many short pieces ("ways") that share end
// points, so the pieces with the same name are joined end to end into one line.
// Where a named trail is in two separate parts, each part is a path of its own.
//
// Which paths are offered, and in what order: the ones named like the trail first, then
// by how near the trail's point they come (in steps of 150 m, the longer first within a step).
// A trail that runs on past the search circle is finished with a second, small question
// (buildExtensionQuery) that asks for the rest of each of those trails by name.

import { distanceM } from './gpsFilter';
import { thin } from './offlineTrails';

/** A path from here starts with this, so it is never taken for a TrailAPI map id. */
export const OSM_PATH_PREFIX = 'osm-way-';
/** How far from the trail's point to look for paths, in metres. */
export const OSM_RADIUS_M = 2000;
/** When nothing is that near, how far to look instead. */
export const OSM_WIDE_RADIUS_M = 6000;
/** How far to look for the rest of a trail that was found, by its name. */
export const OSM_EXTEND_RADIUS_M = 10000;
// Within a step this long, how near a path comes to the trail's point is not worth telling apart, so the longer one first.
const NEAR_STEP_M = 150;
// Overpass settings: a query is given 15 seconds and 16 MiB. Asking for less than the server's defaults (3 minutes and
// 512 MiB) is how a busy public server decides to take a question at all.
const OVERPASS_SETTINGS = '[out:json][timeout:15][maxsize:16777216];';
const WAY_FILTERS = '["highway"~"^(path|footway|track|bridleway)$"]'
  + '["access"!~"^(private|no)$"]'
  + '["foot"!~"^(no|private)$"]'
  + '["footway"!~"^(sidewalk|crossing|access_aisle)$"]';
/** The most paths offered for one trail. */
export const MAX_OSM_PATHS = 8;
/** Pieces shorter than this in total are side links and parking-lot paths, not trails. */
export const MIN_PATH_KM = 0.25;
// A line is thinned to this many points: plenty to draw a trail, light to keep.
const MAX_POINTS = 800;
// Pieces of a trail whose ends are this close (a road crossing between them) are one trail.
export const JOIN_TOLERANCE_M = 15;

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);

const toCoordinate = (value) => (
  (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) && Number.isFinite(Number(value)) ? Number(value) : null
);

/**
 * Where a trail is on the map, as { latitude, longitude }, or null when it has no usable
 * point. Numbers and numeric strings both count. Paths are looked for here, so the trail
 * page and the hike screen ask about the same spot and share one answer.
 */
export function trailPoint(trail) {
  if (!trail) return null;
  const latitude = toCoordinate(trail.latitude);
  const longitude = toCoordinate(trail.longitude);
  return latitude === null || longitude === null ? null : { latitude, longitude };
}

export const osmPathId = (wayId) => `${OSM_PATH_PREFIX}${wayId}`;
export const isOsmPathId = (id) => typeof id === 'string' && id.startsWith(OSM_PATH_PREFIX);

/**
 * The question for Overpass: every named footpath, track or bridleway within
 * `radiusM` of the point, with its shape. Private and no-walking ways, and the
 * sidewalks and crossings beside roads, are left out.
 */
export function buildOverpassQuery(latitude, longitude, radiusM = OSM_RADIUS_M) {
  const lat = Number(latitude).toFixed(6);
  const lon = Number(longitude).toFixed(6);
  const radius = Math.max(1, Math.round(radiusM));
  return (
    OVERPASS_SETTINGS
    + `way(around:${radius},${lat},${lon})`
    + '["highway"~"^(path|footway|track|bridleway)$"]'
    + '["name"]'
    + '["access"!~"^(private|no)$"]'
    + '["foot"!~"^(no|private)$"]'
    + '["footway"!~"^(sidewalk|crossing|access_aisle)$"];'
    + 'out tags geom 800;'
  );
}

// A name as a quoted string in Overpass's language: the quote mark and the backslash are the only characters to escape.
const qlString = (text) => `"${String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/**
 * The second question, for trails that run on past the search circle: every way with one of these names within
 * `radiusM` of the point, so the rest of each trail comes with it. null when there are no names to ask for.
 */
export function buildExtensionQuery(latitude, longitude, names, radiusM = OSM_EXTEND_RADIUS_M) {
  const list = Array.from(new Set((Array.isArray(names) ? names : []).filter((n) => typeof n === 'string' && n.trim() !== '').map((n) => n.trim())))
    .slice(0, MAX_OSM_PATHS);
  if (list.length === 0) return null;
  const lat = Number(latitude).toFixed(6);
  const lon = Number(longitude).toFixed(6);
  const radius = Math.max(1, Math.round(radiusM));
  const parts = list.map((n) => `way(around:${radius},${lat},${lon})["name"=${qlString(n)}]${WAY_FILTERS};`);
  return `${OVERPASS_SETTINGS}(${parts.join('')});out tags geom 1600;`;
}

/** Two answers from Overpass as one, with a way that is in both kept once. */
export function mergeAnswers(...answers) {
  const seen = new Set();
  const elements = [];
  answers.forEach((a) => {
    (a && Array.isArray(a.elements) ? a.elements : []).forEach((el) => {
      if (!el) return;
      const key = `${el.type}/${el.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      elements.push(el);
    });
  });
  return { elements };
}

// Words that say "this is a path" and nothing of which one, so "Old Rag Loop" and "Old Rag Ridge Trail" are alike.
const COMMON_WORDS = new Set([
  'the', 'of', 'and', 'to', 'at', 'in', 'trail', 'trails', 'path', 'paths', 'loop', 'route', 'walk', 'way', 'hike', 'trailhead',
  'park', 'nature', 'preserve', 'reserve', 'state', 'national', 'forest', 'area', 'recreation', 'trl', 'tr',
]);

/** The words of a name that tell one trail from another, lower case and without accents. */
export function nameWords(name) {
  if (typeof name !== 'string') return [];
  const plain = typeof name.normalize === 'function' ? name.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : name;
  return plain.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
    .filter((w) => w.length > 1 && !COMMON_WORDS.has(w));
}

/**
 * Whether a path is named like the trail: they share two of the words that tell trails apart (one, when the trail's name
 * has only one). "Old Rag Mountain" and "Old Rag Ridge Trail" share "old" and "rag".
 */
export function matchesTrailName(pathName, trailName) {
  const wanted = new Set(nameWords(trailName));
  if (wanted.size === 0) return false;
  let shared = 0;
  new Set(nameWords(pathName)).forEach((w) => { if (wanted.has(w)) shared += 1; });
  return shared >= Math.min(2, wanted.size);
}

/** The way's points as { latitude, longitude }, or null when it has fewer than two usable ones. */
function wayPoints(element) {
  if (!element || !Array.isArray(element.geometry)) return null;
  const points = element.geometry
    .filter((g) => g && isNum(g.lat) && isNum(g.lon))
    .map((g) => ({ latitude: g.lat, longitude: g.lon }));
  return points.length >= 2 ? points : null;
}

/** Length of a line of points, in km. */
function lineKm(points) {
  let metres = 0;
  for (let i = 1; i < points.length; i += 1) metres += distanceM(points[i - 1], points[i]);
  return metres / 1000;
}

/**
 * Joins pieces that meet at an end point into lines, as many lines as there are
 * separate parts. Each piece is { id, points }; returns [{ ids, points }].
 * OpenStreetMap pieces of one trail share a point, but a trail is often cut by a
 * road crossing, so ends within `toleranceM` of each other are joined too.
 */
export function chainPieces(pieces, { toleranceM = JOIN_TOLERANCE_M } = {}) {
  const near = (a, b) => distanceM(a, b) <= toleranceM;
  // The same point twice (a shared node) is kept once; two points a few metres apart are both kept.
  const same = (a, b) => distanceM(a, b) < 0.5;
  const left = [...pieces].sort((a, b) => a.id - b.id);
  const lines = [];
  while (left.length > 0) {
    const first = left.shift();
    let points = first.points.slice();
    const ids = [first.id];
    let grew = true;
    while (grew) {
      grew = false;
      const head = points[0];
      const tail = points[points.length - 1];
      for (let i = 0; i < left.length; i += 1) {
        const piece = left[i].points;
        const from = piece[0];
        const to = piece[piece.length - 1];
        const back = piece.slice().reverse();
        if (near(tail, from)) points = points.concat(piece.slice(same(tail, from) ? 1 : 0));
        else if (near(tail, to)) points = points.concat(back.slice(same(tail, to) ? 1 : 0));
        else if (near(head, to)) points = piece.slice(0, same(head, to) ? -1 : piece.length).concat(points);
        else if (near(head, from)) points = back.slice(0, same(head, from) ? -1 : back.length).concat(points);
        else continue;
        ids.push(left[i].id);
        left.splice(i, 1);
        grew = true;
        break;
      }
    }
    lines.push({ ids, points });
  }
  return lines;
}

/**
 * Overpass's answer as paths, the ones named like the trail first, then the nearest to `origin` (in steps of 150 m, the
 * longer first within a step):
 *   [{ id, name, osmName, route: { coordinates, distanceKm, elevationGainM, elevationProfile }, nearestM, matched }]
 * `candidateRadiusM` keeps only the paths that come that close to `origin`: the answer to the second question holds
 * the rest of each trail, and also trails of the same name elsewhere that are not this trail's.
 * OpenStreetMap has no heights, so the route has none. Anything unreadable gives [].
 */
export function parseOverpassPaths(data, {
  origin, minKm = MIN_PATH_KM, max = MAX_OSM_PATHS, trailName = '', candidateRadiusM = Infinity,
} = {}) {
  const elements = data && Array.isArray(data.elements) ? data.elements : [];
  const byName = new Map();
  elements.forEach((el) => {
    if (!el || el.type !== 'way' || !isNum(el.id)) return;
    const name = el.tags && typeof el.tags.name === 'string' ? el.tags.name.trim() : '';
    const points = wayPoints(el);
    if (!name || !points) return;
    const key = name.toLowerCase();
    if (!byName.has(key)) byName.set(key, { name, pieces: [] });
    byName.get(key).pieces.push({ id: el.id, points });
  });

  const found = [];
  byName.forEach(({ name, pieces }) => {
    chainPieces(pieces).forEach((line) => {
      const km = lineKm(line.points);
      if (km < minKm) return;
      const nearestM = origin && isNum(origin.latitude) && isNum(origin.longitude)
        ? line.points.reduce((least, p) => Math.min(least, distanceM(origin, p)), Infinity)
        : 0;
      if (nearestM > candidateRadiusM) return;
      found.push({ name, ids: line.ids, points: line.points, km, nearestM, matched: matchesTrailName(name, trailName) });
    });
  });

  const step = (line) => Math.floor(line.nearestM / NEAR_STEP_M);
  found.sort((a, b) => (Number(b.matched) - Number(a.matched))
    || (step(a) - step(b)) || (b.km - a.km) || (a.nearestM - b.nearestM) || (Math.min(...a.ids) - Math.min(...b.ids)));

  // Two separate parts of one trail get "2", "3"... after the name so they can be told apart.
  const seen = {};
  return found.slice(0, max).map((line) => {
    const key = line.name.toLowerCase();
    seen[key] = (seen[key] || 0) + 1;
    return {
      id: osmPathId(Math.min(...line.ids)),
      name: seen[key] > 1 ? `${line.name} ${seen[key]}` : line.name,
      osmName: line.name,
      route: {
        coordinates: thin(line.points, MAX_POINTS),
        distanceKm: Math.round(line.km * 100) / 100,
        elevationGainM: null,
        elevationProfile: null,
      },
      nearestM: Math.round(line.nearestM),
      matched: line.matched,
    };
  });
}

/** What the trail page keeps of the parsed paths: the list for the picker and the lines by id. */
export function splitPaths(paths) {
  const list = Array.isArray(paths) ? paths : [];
  const routes = {};
  list.forEach((p) => { routes[p.id] = p.route; });
  return {
    maps: list.map((p) => ({ id: p.id, name: p.name, distanceKm: p.route.distanceKm })),
    routes,
  };
}

/**
 * What a screen says when the paths could not be loaded: { busy, details }. `busy` is true when the servers answered "busy" or turned us away
 * (so "check your signal" would be the wrong advice), and `details` is each server's reason in a few words, for the small line under the
 * message (a screenshot of it says what went wrong). Anything that is not a failure from the servers gives { busy: false, details: '' }.
 */
export function describeOsmFailure(error) {
  const details = error && typeof error.details === 'string' ? error.details.trim().slice(0, 200) : '';
  return { busy: !!error && error.busy === true, details };
}
