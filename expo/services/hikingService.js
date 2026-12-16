// services/hikingService.js
//
// Two real data sources, tried in order:
//
// 1. TrailAPI (RapidAPI, built on Singletracks' trail database) — tried
//    first because its data is genuinely more hiking-specific than
//    Google's: a real trail length in miles, a dedicated activity type
//    (hiking vs. mountain biking vs. skiing), real driving directions text,
//    and GPX route downloads for a specific trail. Confidence level, to be
//    upfront about it:
//      - Base URL, header names (x-rapidapi-host, x-rapidapi-key), and two
//        endpoints — GET /trails/map/{id}/gpx/ and GET /trails/{id}/maps/
//        — are CONFIRMED directly: both verified against real curl
//        examples copied from RapidAPI's own docs for this API (checked
//        the constructed URLs are byte-identical to the real examples,
//        not just similar-looking).
//      - The lat/lon/radius nearby-search query pattern and the /trails/{id}
//        trail-detail endpoint — confirmed from a real third-party
//        project's working fetch() call plus a real example response
//        TrailAPI's own team posted in a support thread. Concrete, but
//        several years old.
//      - What's still genuinely unconfirmed: the *response shape* of
//        GET /trails/{id}/maps/. A curl example only shows what gets sent,
//        not what comes back — the endpoint path is now verified, but
//        getTrailMaps() below is still guessing at how to parse the
//        response (tries a couple of plausible shapes, fails soft rather
//        than assuming one is right). This is the one piece left to
//        actually smoke-test.
//      - A newer "MCP server" listing for the same API was checked
//        specifically for anything more current than the above — it
//        turned out to be a single-commit README with no verifiable
//        parameters, so it confirmed the tool *categories* (nearby search,
//        trail detail, GPX, maps list) without adding field-level detail.
//    Freemium: ~500 requests/day before billing, per a real developer's
//    account of using it. Needs a RapidAPI account + subscription to the
//    TrailAPI product; its key is the TRAILAPI_KEY secret of the cloud functions.
//
// 2. Google Places API (New) — the fallback. This one WAS verified with a
//    real live search against a real location before any code was written
//    (see the audit) and is kept rather than discarded, specifically so a
//    TrailAPI outage, empty result set, or an unverified field mismatch
//    doesn't take the whole feature down. Its key is the GOOGLE_PLACES_API_KEY
//    secret of the cloud functions.
//
// Both keys stay on the server: the app asks the proxy functions in
// functions/src/index.js (through services/callProxy.js) and turns the answers into
// trail records here. Nothing in this file holds a key.
//
// 3. OpenStreetMap (Overpass API) — not a search source, a source of trail PATHS:
//    fetchOsmPaths() below returns the named footpaths around a trail's point with
//    their shape, whichever of the two sources above found the trail. The trail
//    service has a drawn line for only some trails; OpenStreetMap covers most parks.
//
// Neither Trek4Free nor AllTrails were used directly — neither exposes a
// public API for third-party apps (confirmed by checking, not assumed).

import { parseGpxToRoute } from '@/lib/parseGpx';
import { callProxy } from '@/services/callProxy';
import {
  buildOverpassQuery, buildExtensionQuery, mergeAnswers, isOsmPathId, parseOverpassPaths, splitPaths, nameWords,
  OSM_RADIUS_M, OSM_WIDE_RADIUS_M,
} from '@/lib/osmTrails';

// OpenStreetMap's Overpass service: the named paths of a park, with their shape,
// for the trail page's "Choose a Path". Free, no key. These are the public servers
// the OpenStreetMap wiki lists as open to anyone; the first is asked first, and the
// second is asked as well when the first is slow, or at once when it fails. The
// busiest of the public servers (overpass-api.de) has timed out and refused
// questions for much of 2026, and says it is meant for the OpenStreetMap community
// rather than for apps, so it is the second choice here, not the first.
const OVERPASS_ENDPOINTS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];
// A weak signal can leave a request hanging; after this long that request is given up on.
const OVERPASS_TIMEOUT_MS = 12000;
// If the first server has not answered in this long, the second is asked too, and whichever answers first is used.
const OVERPASS_HEDGE_MS = 5000;
// When every server refused at once (they say "busy" quickly), one more round is tried after this pause.
const OVERPASS_RETRY_PAUSE_MS = 1500;
// ...but only if the first round was quick: after a long wait the person is told, and can press Try again.
const OVERPASS_RETRY_WITHIN_MS = 8000;
// The paths around a point do not change from one visit to the next, so an answer
// is reused for a while (opening the same trail again, coming back from the hike
// screen): quicker for the person, and kinder to a free public service.
const OSM_CACHE_MS = 15 * 60 * 1000;
// An answer of "no paths here" is kept only briefly: a busy or out-of-date server can give one by mistake.
const OSM_EMPTY_CACHE_MS = 60 * 1000;
const osmCache = new Map(); // "lat,lon,radius,name" -> { at, found }

// Real fix, found from a screen-recording review: TrailAPI (the
// separate, non-Google data source merged in below) was observed
// returning the literal STRING "null" for at least one field
// (thumbnail) rather than actual JSON null when a value is genuinely
// absent - a plain `|| null`/`?? null` only catches real JS falsy
// values, so that string sails through as truthy. For a photo URL that
// crashed React Native's image loader outright; for rating/length,
// downstream .toFixed(1) calls on a non-numeric string would throw.
// Applied consistently across every TrailAPI field below rather than
// only the one that already crashed, since the same API quirk could
// affect any of them.
function sanitizeApiString(value) {
  if (!value || value === 'null' || value === 'undefined') return null;
  return value;
}
function sanitizeApiNumber(value) {
  if (value == null || value === 'null' || value === 'undefined') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

// How long the trail service has to answer on its own before Google Places is asked too. The two searches used to run one after
// the other (Places only once the trail service had failed or found nothing), so a slow or empty trail service cost its whole
// wait before Places was even started. Now Places starts when the trail service has failed or found nothing, or when it has
// not answered within this long, whichever comes first, and the first list with trails in it is used. A trail service that
// answers in time still wins and Places is never asked, so the usual case costs the same as before.
export const TRAIL_SERVICE_HEAD_START_MS = 1500;

/**
 * Real hiking trails / trail-bearing parks within radiusMeters of a real
 * GPS position. Tries TrailAPI first, falls back to Google Places if
 * TrailAPI isn't configured, errors, returns nothing usable, or is slow.
 */
export async function searchNearbyTrails({ latitude, longitude, radiusMeters = 24000 }) {
  const point = { latitude, longitude, radiusMeters };
  // Never rejects: a trail service that fails is the same as one that found nothing, and Places carries on.
  const trailService = searchTrailApi(point).catch((e) => {
    // Includes TrailAPI not being set up on the server.
    console.warn('[hikingService] TrailAPI failed, falling back to Places:', e?.message);
    return [];
  });
  const stillWaiting = Symbol('stillWaiting');
  let timer;
  const headStart = await Promise.race([
    trailService,
    new Promise((resolve) => { timer = setTimeout(() => resolve(stillWaiting), TRAIL_SERVICE_HEAD_START_MS); }),
  ]);
  clearTimeout(timer);
  if (headStart !== stillWaiting && headStart.length > 0) return headStart;
  const places = searchPlacesApi(point);
  if (headStart !== stillWaiting) return places; // the trail service had nothing: Places is the answer, as before
  return firstWithTrails(trailService, places);
}

// Both searches are under way: the first list with trails in it wins. A list with none only counts once the other one has
// answered too (an empty list when Places found nothing; Places' own failure when it failed and the trail service had nothing).
function firstWithTrails(trailService, places) {
  return new Promise((resolve, reject) => {
    let open = 2;
    let empty = null;
    let failure = null;
    const oneDone = () => {
      open -= 1;
      if (open > 0) return;
      if (empty) resolve(empty);
      else reject(failure);
    };
    trailService.then((list) => (list.length > 0 ? resolve(list) : oneDone()));
    places.then(
      (list) => {
        if (list.length > 0) resolve(list);
        else { empty = list; oneDone(); }
      },
      (e) => { failure = e; oneDone(); },
    );
  });
}

async function searchTrailApi({ latitude, longitude, radiusMeters }) {
  const radiusMiles = Math.round(radiusMeters / 1609.34);
  const data = await callProxy('searchTrailApiNearby', { latitude, longitude, radiusMiles });
  const places = (data && data.places) || [];

  const trails = [];
  places.forEach((place) => {
    // A single physical location can have multiple activity types (e.g. a
    // resort with both hiking and mountain biking) — only surface the
    // hiking-relevant ones here, this is the hiking section, not a general
    // outdoor-recreation directory.
    const hikingActivities = (place.activities || []).filter((a) =>
      /hik|trail|walk/i.test(a.activity_type_name || '')
    );
    const activity = hikingActivities[0] || place.activities?.[0];
    if (!place.lat || !place.lon) return;

    trails.push({
      id: `trailapi-${place.unique_id}`,
      name: sanitizeApiString(activity?.name) || place.name || 'Unnamed Trail',
      address: [place.city, place.state].filter(Boolean).join(', ') || place.country || '',
      latitude: place.lat,
      longitude: place.lon,
      rating: sanitizeApiNumber(activity?.rating),
      ratingCount: 0, // TrailAPI's example response doesn't include a review count
      isOpen: null, // no opening-hours concept for a trail in this data source
      types: ['hiking_area'],
      googleMapsUri: null,
      directions: place.directions || null,
      lengthMiles: sanitizeApiNumber(activity?.length),
      photoUrl: sanitizeApiString(activity?.thumbnail), // direct URL, no two-step fetch needed unlike Places
      photoName: null,
      distanceKm: haversineKm(latitude, longitude, place.lat, place.lon),
      source: 'trailapi',
    });
  });

  return trails;
}

async function searchPlacesApi({ latitude, longitude, radiusMeters }) {
  const data = await callProxy('searchPlacesNearby', { latitude, longitude, radiusMeters });
  const places = (data && data.places) || [];

  return places.map((p) => normalizePlacesTrail(p, latitude, longitude));
}

function normalizePlacesTrail(place, userLat, userLng) {
  const lat = place.location?.latitude;
  const lng = place.location?.longitude;
  return {
    id: place.id,
    name: place.displayName?.text || 'Unnamed Trail',
    address: place.formattedAddress || '',
    latitude: lat,
    longitude: lng,
    rating: place.rating ?? null,
    ratingCount: place.userRatingCount ?? 0,
    isOpen: place.regularOpeningHours?.openNow ?? null,
    types: place.types || [],
    googleMapsUri: place.googleMapsUri || null,
    directions: null,
    lengthMiles: null, // Places doesn't have a structured trail-length field
    photoUrl: null, // resolved on the screen via getPhotoUri() below, unlike TrailAPI's direct thumbnail
    photoName: place.photos?.[0]?.name || null,
    // The list-card sized (500 px) picture some places come with from the search itself (searchPlacesNearby in functions/src/index.js),
    // so the card has it when it is drawn. Kept apart from photoUrl: that one is shown at any size, this one only at card size
    // (hooks/useTrailPhoto.js), and the trail page asks for its own bigger picture.
    photoThumbUri: sanitizeApiString(place.photoUri),
    distanceKm: lat && lng ? haversineKm(userLat, userLng, lat, lng) : null,
    source: 'places',
  };
}

// Google's address for a photo is short-lived, so one is reused for a couple of minutes
// (scrolling back to a trail, opening it from the list) and then asked for again.
const PHOTO_CACHE_MS = 2 * 60 * 1000;
const photoCache = new Map(); // "name|width" -> { at, uri }
const photoPending = new Map(); // "name|width" -> the request on its way

/** The address already known for this photo, or null. Nothing is asked for. */
export function peekPhotoUri(photoName, maxWidthPx = 500) {
  const hit = photoCache.get(`${photoName}|${maxWidthPx}`);
  return hit && Date.now() - hit.at < PHOTO_CACHE_MS ? hit.uri : null;
}

/**
 * Resolves a Google Places photo resource name to an address the phone can show.
 * Only relevant for source:'places' trails - TrailAPI results already have a direct
 * photoUrl and don't need this. The key stays on the server (getPlacesPhotoUri in
 * functions/src/index.js). Never throws: a photo that cannot be found is null, and the
 * screen shows its placeholder.
 */
export async function getPhotoUri(photoName, maxWidthPx = 500) {
  if (!photoName) return null;
  const key = `${photoName}|${maxWidthPx}`;
  const known = peekPhotoUri(photoName, maxWidthPx);
  if (known) return known;
  if (photoPending.has(key)) return photoPending.get(key);
  const request = callProxy('getPlacesPhotoUri', { photoName, maxWidthPx })
    .then((data) => {
      const uri = data && typeof data.photoUri === 'string' && data.photoUri ? data.photoUri : null;
      if (uri) photoCache.set(key, { at: Date.now(), uri });
      return uri;
    })
    .catch((e) => {
      console.warn('[hikingService] Trail photo request failed:', e?.message);
      return null;
    })
    .finally(() => { photoPending.delete(key); });
  photoPending.set(key, request);
  return request;
}

export function clearPhotoCache() {
  photoCache.clear();
  photoPending.clear();
}

/**
 * Real trail route data (GPX format — lat/lon/elevation points along the
 * actual path, not just the trailhead location). CONFIRMED endpoint —
 * GET /trails/map/{id}/gpx/ — verified directly against a real curl
 * example from RapidAPI's own docs for this API, not inferred.
 *
 * Requires a real map id, which currently has no confirmed way to obtain
 * for an arbitrary trail (see getTrailMaps() below) — this function is
 * correct and ready to use once a real id is available (e.g. from a
 * response you've inspected directly, or once getTrailMaps() is verified).
 */
export async function getTrailGpx(mapId) {
  if (!mapId) throw new Error('getTrailGpx requires a real map id.');

  const data = await callProxy('getTrailApiGpx', { mapId });
  if (!data || typeof data.gpx !== 'string') throw new Error('TrailAPI GPX request sent no route.');

  // GPX is XML, not JSON — returned as text for the caller to parse or
  // hand off to a GPX-rendering library / share sheet as-is.
  return data.gpx;
}

/**
 * The endpoint itself is now CONFIRMED — GET /trails/{id}/maps/ — verified
 * directly against a real curl example (checked the constructed URL is
 * byte-identical to it, same as getTrailGpx() below). What's still
 * genuinely unconfirmed is the response *shape*: a curl request only shows
 * what gets sent, not what comes back, so the parsing below is still a
 * reasonable guess, not verified fact — tries a couple of plausible
 * response shapes rather than assuming one, but if you run this for real
 * and it comes back empty or wrong, the JSON parsing here (not the URL)
 * is where to look first.
 */
export async function getTrailMaps(trailId) {
  const data = await callProxy('getTrailApiMaps', { trailId });
  // Tries the two most likely shapes (a bare array, or {data: [...]} /
  // {maps: [...]} wrappers matching the shapes seen elsewhere in this
  // API) rather than assuming one is correct.
  const list = Array.isArray(data) ? data : ((data && (data.maps || data.data)) || []);
  // Real diagnostic, not decoration: a live test showed the path picker
  // never appearing at all, meaning this returned 0 or 1 maps for that
  // trail - logging the actual raw shape here (not guessing a fourth
  // time) tells us definitively whether that's because this trail
  // genuinely has no multi-path data, or because the response shape
  // guess above doesn't match what the API actually returns.
  console.log('[hikingService] getTrailMaps raw response:', JSON.stringify(data).slice(0, 500));
  console.log('[hikingService] getTrailMaps parsed list length:', list.length);
  return list.map((m) => ({ id: m.id ?? m.unique_id ?? m.map_id, name: m.name || 'Trail Map' }));
}

/**
 * Orchestrates the full real-route chain: list a trail's maps, download
 * the first one's GPX, parse it into coordinates. Built defensively on
 * purpose — every step in this chain has a different confidence level
 * (see the header comment), so any single failure returns null rather
 * than throwing, and the caller (the trail detail screen) treats null as
 * "no route available" and simply doesn't show that section, rather than
 * showing an error for something that was always an optional enhancement.
 */
export async function fetchTrailRoute(trailId) {
  if (!trailId) return null;
  try {
    const maps = await getTrailMaps(trailId);
    const firstMap = maps?.[0];
    if (!firstMap?.id) return null;

    return await fetchRouteForMap(firstMap.id);
  } catch (e) {
    console.warn('[hikingService] fetchTrailRoute failed (non-fatal, route section will just be hidden):', e?.message);
    return null;
  }
}

/**
 * Real route data for ONE specific map id - the piece fetchTrailRoute
 * above now delegates to, extracted so the trail detail screen can also
 * fetch a route for whichever specific path the user picks from
 * getTrailMaps()'s real list, not just automatically the first one.
 * Same defensive contract: returns null on any failure rather than
 * throwing, since a route is always an optional enhancement.
 */
export async function fetchRouteForMap(mapId) {
  if (!mapId) return null;
  // A path from OpenStreetMap comes with its line (fetchOsmPaths), and is not a TrailAPI map to download.
  if (isOsmPathId(String(mapId))) return null;
  try {
    const gpxXml = await getTrailGpx(mapId);
    return parseGpxToRoute(gpxXml);
  } catch (e) {
    console.warn('[hikingService] fetchRouteForMap failed:', e?.message);
    return null;
  }
}

async function askOverpass(url, query, controller) {
  const timer = controller ? setTimeout(() => controller.abort(), OVERPASS_TIMEOUT_MS) : null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) throw new Error(`Overpass request failed: ${res.status}`);
    const data = await res.json();
    // A busy server can answer 200 with a remark and nothing else; that is a failure, not "no paths here".
    const empty = !data || !Array.isArray(data.elements) || data.elements.length === 0;
    if (empty && data && typeof data.remark === 'string' && /error|timed out|out of memory/i.test(data.remark)) {
      throw new Error(`Overpass could not answer: ${data.remark}`);
    }
    return data;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Asks the servers in turn: the next one is asked at once when one fails, and also when one is only slow, and the
// first good answer is used (the requests still running are cancelled). Fails, with the last reason, when all fail.
function askOverpassAnywhere(query) {
  return new Promise((resolve, reject) => {
    const controllers = [];
    const timers = [];
    let settled = false;
    let started = 0;
    let failures = 0;
    let lastError = null;
    const finish = (settle, value) => {
      if (settled) return;
      settled = true;
      timers.forEach(clearTimeout);
      controllers.forEach((c) => c.abort());
      settle(value);
    };
    const start = (i) => {
      if (settled || started > i || i >= OVERPASS_ENDPOINTS.length) return;
      started = i + 1;
      const url = OVERPASS_ENDPOINTS[i];
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      if (controller) controllers.push(controller);
      askOverpass(url, query, controller).then((data) => finish(resolve, data)).catch((e) => {
        if (settled) return;
        lastError = e;
        failures += 1;
        console.warn('[hikingService] Overpass request failed:', url, e?.message);
        if (failures >= OVERPASS_ENDPOINTS.length) finish(reject, lastError);
        else start(i + 1);
      });
      if (i + 1 < OVERPASS_ENDPOINTS.length) timers.push(setTimeout(() => start(i + 1), OVERPASS_HEDGE_MS));
    };
    start(0);
  });
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One question, with one more round when every server turned it down quickly.
async function askOverpassWithRetry(query) {
  const began = Date.now();
  try {
    return await askOverpassAnywhere(query);
  } catch (e) {
    if (Date.now() - began > OVERPASS_RETRY_WITHIN_MS) throw e;
    await pause(OVERPASS_RETRY_PAUSE_MS);
    return askOverpassAnywhere(query);
  }
}

/**
 * The named paths of the park around a trail's point, from OpenStreetMap:
 * { maps: [{ id, name, distanceKm }], routes: { [id]: { coordinates, distanceKm, ... } }, widened? }.
 * Every path comes with its line, so choosing one needs no second request.
 *   - Paths named like `name` (the trail's name) come first, then the nearest.
 *   - When nothing is within `radiusM`, the search is widened to 6 km, and `widened` is true.
 *   - A trail that runs on past the search circle is asked for again by name, so its line is the whole trail
 *     (if that second question fails, the line found first stands).
 * `maps` is empty when OpenStreetMap has no named paths there. Throws when no server answers
 * (no signal), so the page can say "could not load" rather than "none found"; if an answer for the
 * trail was kept from earlier, that is given instead, however old. `fresh` skips what was kept.
 */
export async function fetchOsmPaths({
  latitude, longitude, radiusM = OSM_RADIUS_M, name = '', fresh = false,
}) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return { maps: [], routes: {} };
  // About 10 m: two visits to one trail ask about the same point even if the last digit differs.
  const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)},${Math.round(radiusM)},${nameWords(name).join(' ')}`;
  const cached = osmCache.get(cacheKey);
  if (!fresh && cached && Date.now() - cached.at < (cached.found.maps.length > 0 ? OSM_CACHE_MS : OSM_EMPTY_CACHE_MS)) return cached.found;
  const origin = { latitude, longitude };
  const options = (candidateRadiusM) => ({ origin, trailName: name, candidateRadiusM });
  try {
    let data = await askOverpassWithRetry(buildOverpassQuery(latitude, longitude, radiusM));
    let radius = radiusM;
    let paths = parseOverpassPaths(data, options(radius));
    let widened = false;
    if (paths.length === 0 && radiusM < OSM_WIDE_RADIUS_M) {
      try {
        const wide = await askOverpassWithRetry(buildOverpassQuery(latitude, longitude, OSM_WIDE_RADIUS_M));
        const widePaths = parseOverpassPaths(wide, options(OSM_WIDE_RADIUS_M));
        if (widePaths.length > 0) {
          data = wide;
          radius = OSM_WIDE_RADIUS_M;
          paths = widePaths;
          widened = true;
        }
      } catch (e) {
        console.warn('[hikingService] wider Overpass request failed:', e?.message);
      }
    }
    if (paths.length > 0) {
      try {
        const rest = buildExtensionQuery(latitude, longitude, paths.map((p) => p.osmName));
        if (rest) paths = parseOverpassPaths(mergeAnswers(data, await askOverpassAnywhere(rest)), options(radius));
      } catch (e) {
        console.warn('[hikingService] could not ask for the rest of the trails:', e?.message);
      }
    }
    const found = { ...splitPaths(paths), ...(widened ? { widened: true } : {}) };
    osmCache.set(cacheKey, { at: Date.now(), found });
    return found;
  } catch (e) {
    if (cached) {
      console.warn('[hikingService] using the paths kept from earlier:', e?.message);
      return cached.found;
    }
    throw e;
  }
}

/** Forgets the paths reused from earlier answers (the next call asks again). */
export function clearOsmPathCache() {
  osmCache.clear();
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
