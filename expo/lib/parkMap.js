// lib/parkMap.js
//
// What a printed park map has besides its trails: the land (woods, open fields,
// wetland, water, built-up ground), streams, roads, the park boundary, and the
// places a visitor looks for (parking, restrooms, a visitor centre, picnic
// areas, a scenic view). It comes from OpenStreetMap, the same source as the
// trails, in one extra question to the same free servers.
//
// Everything here is plain functions (no network, no storage), so it is easy to
// test. services/hikingService.js asks and caches; lib/parkScene.js turns what
// is found into a picture; lib/offlineTrails.js keeps it on the phone.
//
// What is found ("park details"), kept small:
//   { version, box: { south, west, north, east },
//     areas:      [{ k: 'wood'|'open'|'scrub'|'wet'|'water'|'built', rings: [[[lat, lon], ...], ...] }],
//     waterways:  [{ k: 'river'|'stream', line: [[lat, lon], ...] }],
//     roads:      [{ k: 'major'|'minor'|'service', name, line: [[lat, lon], ...] }],
//     places:     [{ k: 'parking'|'toilets'|'info'|'viewpoint'|'picnic', lat, lon, name }],
//     boundaries: [{ rings: [[[lat, lon], ...], ...] }] }
// Every ring and line is thinned and rounded (about a metre), so a whole park is a few tens of KB.

import { thin } from './offlineTrails';

export const PARK_VERSION = 1;
/** The widest area (in degrees, about 13 km) the details are asked for; a longer trail is drawn without them. */
export const PARK_MAX_SPAN_DEG = 0.12;
// How much wider than the picture the details are asked for, each side, so a nearby path (or a small move) needs no second question.
const GROW = 0.4;
// A box is rounded outwards to this many degrees (about 550 m): two visits ask about the same box, and a cached answer is shared.
const GRID_DEG = 0.005;

// The most of each thing kept (and asked for): a printed map shows the park, not every driveway.
export const MAX_AREAS = 200;
export const MAX_WATERWAYS = 120;
export const MAX_ROADS = 260;
export const MAX_PLACES = 160;
export const MAX_BOUNDARIES = 12;
const MAX_RING_POINTS = 90;
const MAX_LINE_POINTS = 70;
const MAX_NAME = 40;

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const r5 = (n) => Math.round(n * 1e5) / 1e5;

const validBox = (b) => !!b && isNum(b.south) && isNum(b.west) && isNum(b.north) && isNum(b.east) && b.north > b.south && b.east > b.west;

/**
 * The area to ask for, from the ground the picture shows ({ south, west, north, east }): that ground with some room round
 * it, snapped to a grid. null when the ground is not usable or is wider than PARK_MAX_SPAN_DEG (then the room is dropped,
 * and if it is still too wide there are no details for it).
 */
export function parkBox(view) {
  if (!validBox(view)) return null;
  const snap = (b) => ({
    south: Math.floor(b.south / GRID_DEG) * GRID_DEG,
    west: Math.floor(b.west / GRID_DEG) * GRID_DEG,
    north: Math.ceil(b.north / GRID_DEG) * GRID_DEG,
    east: Math.ceil(b.east / GRID_DEG) * GRID_DEG,
  });
  const fixed = (b) => ({
    south: Number(b.south.toFixed(3)), west: Number(b.west.toFixed(3)), north: Number(b.north.toFixed(3)), east: Number(b.east.toFixed(3)),
  });
  const fits = (b) => b.north - b.south <= PARK_MAX_SPAN_DEG + 1e-9 && b.east - b.west <= PARK_MAX_SPAN_DEG + 1e-9;
  const dLat = (view.north - view.south) * GROW;
  const dLon = (view.east - view.west) * GROW;
  const grown = fixed(snap({ south: view.south - dLat, north: view.north + dLat, west: view.west - dLon, east: view.east + dLon }));
  if (fits(grown)) return grown;
  const plain = fixed(snap(view));
  return fits(plain) ? plain : null;
}

/** Whether `outer` holds all of `inner`. */
export function boxContains(outer, inner) {
  if (!validBox(outer) || !validBox(inner)) return false;
  return outer.south <= inner.south && outer.west <= inner.west && outer.north >= inner.north && outer.east >= inner.east;
}

/** A box as a short text, to tell one from another (and for a cache). */
export const boxKey = (box) => (validBox(box) ? [box.south, box.west, box.north, box.east].map((n) => n.toFixed(3)).join(',') : '');

/**
 * The question for Overpass: the land, water, streams, roads, places and park boundary inside `box`. Six answers
 * in one, each with its own limit so a crowd of one thing (roads) cannot push another (water) out.
 */
export function buildParkQuery(box) {
  const b = [box.south, box.west, box.north, box.east].map((n) => Number(n).toFixed(5)).join(',');
  const at = `(${b})`;
  const COVER = '^(wood|scrub|heath|grassland|wetland)$';
  const USE = '^(forest|meadow|grass|farmland|orchard|vineyard|recreation_ground|cemetery|residential|commercial|industrial|retail)$';
  const BOUNDARY = '^(protected_area|national_park)$';
  const PARK_NAME = '(State|National|County|Regional) Park';
  return [
    '[out:json][timeout:20][maxsize:16777216];',
    `(way["natural"~"${COVER}"]${at};way["landuse"~"${USE}"]${at};`
      + `relation["type"="multipolygon"]["natural"~"${COVER}"]${at};relation["type"="multipolygon"]["landuse"~"^(forest|meadow|grass|farmland|recreation_ground)$"]${at};);`
      + `out tags geom ${MAX_AREAS - 40};`,
    `(way["natural"="water"]${at};way["landuse"~"^(reservoir|basin)$"]${at};relation["type"="multipolygon"]["natural"="water"]${at};);out tags geom 80;`,
    `way["waterway"~"^(river|stream|canal)$"]${at};out tags geom ${MAX_WATERWAYS - 20};`,
    `way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)$"]`
      + `["service"!~"^(parking_aisle|driveway|drive-through|emergency_access)$"]["access"!~"^(private|no)$"]${at};out tags geom ${MAX_ROADS - 40};`,
    `(nwr["amenity"~"^(parking|toilets)$"]["access"!~"^(private|no|customers)$"]${at};nwr["tourism"~"^(viewpoint|picnic_site|museum)$"]${at};`
      + `nwr["leisure"="picnic_table"]${at};nwr["tourism"="information"]["information"~"^(office|visitor_centre)$"]${at};);out tags center ${MAX_PLACES - 20};`,
    `(way["boundary"~"${BOUNDARY}"]${at};relation["boundary"~"${BOUNDARY}"]${at};way["leisure"="nature_reserve"]${at};relation["leisure"="nature_reserve"]${at};`
      + `way["leisure"="park"]["name"~"${PARK_NAME}"]${at};relation["leisure"="park"]["name"~"${PARK_NAME}"]${at};);out tags geom ${MAX_BOUNDARIES};`,
  ].join('');
}

// ---- reading the answer -------------------------------------------------------------------------------------------------

const NATURAL_KIND = { wood: 'wood', scrub: 'scrub', heath: 'scrub', grassland: 'open', wetland: 'wet', water: 'water' };
const LANDUSE_KIND = {
  forest: 'wood', meadow: 'open', grass: 'open', farmland: 'open', orchard: 'open', vineyard: 'open', recreation_ground: 'open', cemetery: 'open',
  residential: 'built', commercial: 'built', industrial: 'built', retail: 'built', reservoir: 'water', basin: 'water',
};
const MAJOR_ROADS = new Set(['motorway', 'trunk', 'primary', 'secondary']);
const MINOR_ROADS = new Set(['tertiary', 'unclassified', 'residential', 'living_street']);
const PARK_NAME_RE = /\b(state|national|county|regional) park\b/i;

const tagsOf = (el) => (el && el.tags && typeof el.tags === 'object' ? el.tags : {});
const nameOf = (text) => (typeof text === 'string' ? text.split(';')[0].trim().slice(0, MAX_NAME) : '');

/** What kind of ground an element is ('wood', 'open', ...), or null when it is not drawn as ground. */
function areaKind(tags) {
  return NATURAL_KIND[tags.natural] || LANDUSE_KIND[tags.landuse] || null;
}

/** Whether an element is the boundary of a park or reserve. */
function isBoundary(tags) {
  if (tags.boundary === 'protected_area' || tags.boundary === 'national_park') return true;
  if (tags.leisure === 'nature_reserve') return true;
  return tags.leisure === 'park' && PARK_NAME_RE.test(String(tags.name || ''));
}

/** What kind of place an element is ('parking', 'toilets', ...), or null. */
function placeKind(tags) {
  if (tags.amenity === 'parking') return tags.access === 'private' || tags.access === 'no' || tags.access === 'customers' ? null : 'parking';
  if (tags.amenity === 'toilets') return 'toilets';
  if (tags.tourism === 'viewpoint') return 'viewpoint';
  if (tags.tourism === 'picnic_site' || tags.leisure === 'picnic_table') return 'picnic';
  if (tags.tourism === 'museum') return 'info';
  if (tags.tourism === 'information' && (tags.information === 'office' || tags.information === 'visitor_centre')) return 'info';
  return null;
}

const pair = (g) => (g && isNum(g.lat) && isNum(g.lon) ? [r5(g.lat), r5(g.lon)] : null);
const pairs = (geometry) => (Array.isArray(geometry) ? geometry.map(pair).filter(Boolean) : []);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** Pieces of an outline that meet end to end, joined into rings (a lake whose shore is several ways). */
export function joinRings(pieces) {
  const pool = (Array.isArray(pieces) ? pieces : []).filter((p) => Array.isArray(p) && p.length >= 2).map((p) => p.slice());
  const rings = [];
  while (pool.length > 0) {
    let ring = pool.shift();
    let grew = true;
    while (grew && !same(ring[0], ring[ring.length - 1])) {
      grew = false;
      for (let i = 0; i < pool.length && !grew; i += 1) {
        const piece = pool[i];
        const end = ring[ring.length - 1];
        if (same(piece[0], end)) {
          ring = ring.concat(piece.slice(1));
          grew = true;
        } else if (same(piece[piece.length - 1], end)) {
          ring = ring.concat(piece.slice(0, -1).reverse());
          grew = true;
        }
        if (grew) pool.splice(i, 1);
      }
    }
    rings.push(ring);
  }
  return rings;
}

/** The outlines of an element: one for a way, the joined rings of its members for a relation. */
function ringsOf(el) {
  if (el.type === 'way') {
    const ring = pairs(el.geometry);
    return ring.length >= 3 ? [ring] : [];
  }
  if (el.type === 'relation' && Array.isArray(el.members)) {
    const pieces = el.members.filter((m) => m && m.type === 'way').map((m) => pairs(m.geometry));
    return joinRings(pieces).filter((r) => r.length >= 3);
  }
  return [];
}

const thinRings = (rings) => rings.map((r) => thin(r, MAX_RING_POINTS));

/** The point of a place: a node's own, or the centre Overpass worked out for a way or a relation. */
function placePoint(el) {
  const p = isNum(el.lat) && isNum(el.lon) ? el : el.center;
  return p && isNum(p.lat) && isNum(p.lon) ? { lat: r5(p.lat), lon: r5(p.lon) } : null;
}

/** An empty set of park details. */
export const emptyPark = (box = null) => ({
  version: PARK_VERSION, box, areas: [], waterways: [], roads: [], places: [], boundaries: [],
});

/** Whether there is anything to draw in the park details. */
export function hasParkDetail(park) {
  return !!park && ['areas', 'waterways', 'roads', 'places', 'boundaries'].some((key) => Array.isArray(park[key]) && park[key].length > 0);
}

/**
 * Overpass's answer for buildParkQuery, as park details for `box`. Anything that is not understood is left out.
 */
export function parseParkFeatures(data, box = null) {
  const out = emptyPark(validBox(box) ? { ...box } : null);
  const elements = data && Array.isArray(data.elements) ? data.elements : [];
  // An answer holds an element once for each part of the question it matched, so each kind of thing is counted once.
  const seen = {};
  const fresh = (kind, el) => {
    if (el.id === undefined) return true;
    const set = seen[kind] || (seen[kind] = new Set());
    const key = `${el.type}/${el.id}`;
    if (set.has(key)) return false;
    set.add(key);
    return true;
  };
  elements.forEach((el) => {
    if (!el || typeof el !== 'object') return;
    const tags = tagsOf(el);

    const kind = areaKind(tags);
    if (kind && out.areas.length < MAX_AREAS && fresh('area', el)) {
      const rings = thinRings(ringsOf(el));
      if (rings.length > 0) out.areas.push({ k: kind, rings });
    }
    if (isBoundary(tags) && out.boundaries.length < MAX_BOUNDARIES && fresh('boundary', el)) {
      const rings = thinRings(ringsOf(el));
      if (rings.length > 0) out.boundaries.push({ rings });
    }
    if (el.type === 'way' && tags.waterway && out.waterways.length < MAX_WATERWAYS && fresh('waterway', el)) {
      const line = pairs(el.geometry);
      if (line.length >= 2 && (tags.waterway === 'river' || tags.waterway === 'stream' || tags.waterway === 'canal')) {
        out.waterways.push({ k: tags.waterway === 'stream' ? 'stream' : 'river', line: thin(line, MAX_LINE_POINTS) });
      }
    }
    if (el.type === 'way' && tags.highway && out.roads.length < MAX_ROADS && fresh('road', el)) {
      const line = pairs(el.geometry);
      const roadKind = MAJOR_ROADS.has(tags.highway) ? 'major' : (MINOR_ROADS.has(tags.highway) ? 'minor' : (tags.highway === 'service' ? 'service' : null));
      if (roadKind && line.length >= 2) {
        out.roads.push({ k: roadKind, name: nameOf(tags.name) || nameOf(tags.ref), line: thin(line, MAX_LINE_POINTS) });
      }
    }
    const placeKindFound = placeKind(tags);
    if (placeKindFound && out.places.length < MAX_PLACES && fresh('place', el)) {
      const point = placePoint(el);
      if (point) out.places.push({ k: placeKindFound, lat: point.lat, lon: point.lon, name: nameOf(tags.name) });
    }
  });
  return out;
}

// ---- keeping --------------------------------------------------------------------------------------------------------------

const PLACE_KINDS = new Set(['parking', 'toilets', 'info', 'viewpoint', 'picnic']);
const AREA_KINDS = new Set(['wood', 'open', 'scrub', 'wet', 'water', 'built']);
const ROAD_KINDS = new Set(['major', 'minor', 'service']);
const validPair = (p) => Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]);
const cleanLine = (line, max) => (Array.isArray(line) ? thin(line.filter(validPair).map((p) => [r5(p[0]), r5(p[1])]), max) : []);

/**
 * Park details as they are kept on the phone and handed to the picture: only what is understood, within the limits,
 * or null when there is no usable area (so a damaged or old record is just left out).
 */
export function slimPark(park) {
  if (!park || park.version !== PARK_VERSION || !validBox(park.box)) return null;
  const list = (value) => (Array.isArray(value) ? value : []);
  const out = emptyPark({ south: park.box.south, west: park.box.west, north: park.box.north, east: park.box.east });
  list(park.areas).slice(0, MAX_AREAS).forEach((a) => {
    const rings = list(a && a.rings).map((r) => cleanLine(r, MAX_RING_POINTS)).filter((r) => r.length >= 3);
    if (a && AREA_KINDS.has(a.k) && rings.length > 0) out.areas.push({ k: a.k, rings });
  });
  list(park.waterways).slice(0, MAX_WATERWAYS).forEach((w) => {
    const line = cleanLine(w && w.line, MAX_LINE_POINTS);
    if (w && line.length >= 2) out.waterways.push({ k: w.k === 'stream' ? 'stream' : 'river', line });
  });
  list(park.roads).slice(0, MAX_ROADS).forEach((r) => {
    const line = cleanLine(r && r.line, MAX_LINE_POINTS);
    if (r && ROAD_KINDS.has(r.k) && line.length >= 2) out.roads.push({ k: r.k, name: nameOf(r.name), line });
  });
  list(park.places).slice(0, MAX_PLACES).forEach((p) => {
    if (p && PLACE_KINDS.has(p.k) && isNum(p.lat) && isNum(p.lon)) out.places.push({ k: p.k, lat: r5(p.lat), lon: r5(p.lon), name: nameOf(p.name) });
  });
  list(park.boundaries).slice(0, MAX_BOUNDARIES).forEach((b) => {
    const rings = list(b && b.rings).map((r) => cleanLine(r, MAX_RING_POINTS)).filter((r) => r.length >= 3);
    if (rings.length > 0) out.boundaries.push({ rings });
  });
  return out;
}
