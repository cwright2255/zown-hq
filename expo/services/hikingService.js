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
import { buildParkQuery, parseParkFeatures, hasParkDetail, boxKey } from '@/lib/parkMap';

// OpenStreetMap's Overpass service: the named paths of a park, with their shape,
// for the trail page's "Choose a Path". Free, no key. These are public servers the
// OpenStreetMap wiki lists as open to any project, apps included; the first is asked
// first, and the second is asked as well when the first is slow, or at once when it
// fails. The main server (overpass-api.de) is not used: it says it is for the
// OpenStreetMap community, that apps should not use it, and it bans callers that keep
// asking after a "busy" or "refused" answer.
//   - ovp.dresel.systems/api-na: a copy of North America only (so quick), free, no key; asks apps to send a
//     User-Agent that says who they are.
//   - overpass.private.coffee: the whole world, no rate limit; asks for a User-Agent with the project's name and a contact.
const OVERPASS_ENDPOINTS = [
  'https://ovp.dresel.systems/api-na/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
// A server that holds only part of the world answers a place outside it with an empty list, not an error, which would read as "no paths here".
// So it is asked only about places inside what it holds: the contiguous US and the south of Canada (the second box is Florida's west coast, the
// Gulf and Texas, kept clear of the Bahamas, which are not in that copy). Anywhere else only the world-wide server is asked.
const NORTH_AMERICA = [
  { south: 27.5, north: 55, west: -125, east: -66 },
  { south: 24, north: 27.5, west: -98, east: -80 },
];
const OVERPASS_REGION = { 'https://ovp.dresel.systems/api-na/interpreter': NORTH_AMERICA };
function servesPoint(url, near) {
  const boxes = OVERPASS_REGION[url];
  if (!boxes) return true;
  if (!near || !Number.isFinite(near.latitude) || !Number.isFinite(near.longitude)) return false;
  return boxes.some((b) => near.latitude >= b.south && near.latitude <= b.north && near.longitude >= b.west && near.longitude <= b.east);
}
// Who is asking. The public servers ask apps to say who they are, and turn away callers that do not.
const OVERPASS_USER_AGENT = 'ZownHQ/1.0 (hiking trail paths; https://github.com/cwright2255/zown-hq)';
// A weak signal can leave a request hanging; after this long that request is given up on.
const OVERPASS_TIMEOUT_MS = 12000;
// If the first server has not answered in this long, the second is asked too, and whichever answers first is used.
const OVERPASS_HEDGE_MS = 5000;
// When every server failed in a way that may pass (a server error, no answer, no connection), one more round is tried after this pause.
const OVERPASS_RETRY_PAUSE_MS = 1500;
// ...but only if the first round was quick: after a long wait the person is told, and can press Try again.
const OVERPASS_RETRY_WITHIN_MS = 8000;
// A server that said "busy" (429) is left alone for a minute, as the servers ask (at least 30 seconds); one that refused us (403, 406) or did not
// understand the question (400) for five minutes. Callers that keep asking after those answers are banned, and a ban lasts for everyone on that phone's address.
const OVERPASS_REST_MS = { busy: 60 * 1000, refused: 5 * 60 * 1000, bad: 5 * 60 * 1000 };
// Failures that can pass by themselves, so a second try is worth making.
const TRANSIENT_KINDS = new Set(['server', 'timeout', 'network', 'remark', 'bad-answer', 'http']);
const hostRest = new Map(); // server address -> the time it may be asked again
let extensionRefused = false; // the server did not understand the question for the rest of a trail: it is not asked again
// The paths around a point do not change from one visit to the next, so an answer
// is reused for a while (opening the same trail again, coming back from the hike
// screen): quicker for the person, and kinder to a free public service.
const OSM_CACHE_MS = 15 * 60 * 1000;
// An answer of "no paths here" is kept only briefly: a busy or out-of-date server can give one by mistake.
const OSM_EMPTY_CACHE_MS = 60 * 1000;
const osmCache = new Map(); // "lat,lon,radius,name" -> { at, found }
// The park details (land, water, roads, places) behind the trail map are a bigger answer than the paths, so they are given longer
// to arrive; the map is drawn without them while they come, and for good if they do not.
const PARK_TIMEOUT_MS = 20000;
const PARK_CACHE_MS = 15 * 60 * 1000;
const PARK_EMPTY_CACHE_MS = 60 * 1000;
const parkCache = new Map(); // box -> { at, park }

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

const hostOf = (url) => String(url).replace(/^https?:\/\//, '').split('/')[0];

// Marks a failure with where it came from and what kind it was, so what to do next (and what to tell the person) can be worked out.
function tagFailure(error, url, kind, status) {
  const e = error instanceof Error ? error : new Error(String(error));
  e.host = hostOf(url);
  e.kind = kind;
  if (status !== undefined) e.status = status;
  return e;
}

const kindOfStatus = (status) => {
  if (status === 429) return 'busy';
  if (status === 403 || status === 406) return 'refused';
  if (status === 400) return 'bad';
  return status >= 500 ? 'server' : 'http';
};

// A failure in a few words, for the small line under "Couldn't load the trail paths".
function reasonText(e) {
  const where = e.host || 'server';
  switch (e.kind) {
    case 'busy': return `${where} busy (429)`;
    case 'refused': return `${where} refused (${e.status})`;
    case 'bad': return `${where} did not understand (400)`;
    case 'server': return `${where} server error (${e.status})`;
    case 'timeout': return `${where} no answer in ${(e.waitedMs || OVERPASS_TIMEOUT_MS) / 1000} s`;
    case 'network': return `${where} no connection`;
    case 'bad-answer': return `${where} unreadable answer${e.glimpse ? ` (${e.glimpse})` : ''}`;
    case 'remark': return `${where} could not answer`;
    default: return `${where} HTTP ${e.status ?? '?'}`;
  }
}

// What an answer that was not paths looked like, in a few words: its kind and its first characters (for the small "Details" line).
async function glimpse(res, copy) {
  try {
    const kind = String((res.headers && typeof res.headers.get === 'function' && res.headers.get('content-type')) || '').split(';')[0].trim().slice(0, 30);
    let text = '';
    try {
      text = copy ? await copy.text() : '';
    } catch (e) {
      text = '';
    }
    const plain = Array.from(String(text).slice(0, 400), (c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c)).join('');
    const start = plain.replace(/\s+/g, ' ').trim().slice(0, 60);
    return [kind, start ? `"${start}"` : (copy ? 'empty' : '')].filter(Boolean).join(' ');
  } catch (e) {
    return '';
  }
}

async function askOverpass(url, query, controller, timeoutMs = OVERPASS_TIMEOUT_MS) {
  let timedOut = false;
  const timer = controller ? setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs) : null;
  try {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': OVERPASS_USER_AGENT,
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller ? controller.signal : undefined,
      });
    } catch (e) {
      const failure = tagFailure(e, url, timedOut ? 'timeout' : 'network');
      if (timedOut) failure.waitedMs = timeoutMs;
      throw failure;
    }
    if (!res.ok) throw tagFailure(new Error(`Overpass request failed: ${res.status}`), url, kindOfStatus(res.status), res.status);
    let copy = null; // a second reading of the answer, to show what it was if it cannot be read as paths
    try {
      copy = typeof res.clone === 'function' ? res.clone() : null;
    } catch (e) {
      copy = null;
    }
    let data;
    try {
      data = await res.json();
    } catch (e) {
      const failure = tagFailure(e, url, 'bad-answer');
      failure.glimpse = await glimpse(res, copy);
      throw failure;
    }
    // A busy server can answer 200 with a remark and nothing else; that is a failure, not "no paths here".
    const empty = !data || !Array.isArray(data.elements) || data.elements.length === 0;
    if (empty && data && typeof data.remark === 'string' && /error|timed out|out of memory/i.test(data.remark)) {
      throw tagFailure(new Error(`Overpass could not answer: ${data.remark}`), url, 'remark');
    }
    return data;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// What the person and the log are told when no server gave an answer: the last failure's own message, with each server's reason
// in a few words (details), whether it was a "busy" or "refused" answer from all of them (busy), whether asking again soon could help (retryable),
// and whether a server did not understand the question (questionRefused).
function failureOf(failures, paused) {
  const last = failures[failures.length - 1];
  const error = new Error(last ? last.message : 'Overpass is paused after a refusal');
  error.details = failures.map(reasonText).concat(paused.map((u) => `${hostOf(u)} paused after a refusal`)).join('; ');
  error.busy = failures.every((f) => f.kind === 'busy' || f.kind === 'refused' || f.kind === 'bad');
  error.retryable = failures.length > 0 && failures.every((f) => TRANSIENT_KINDS.has(f.kind));
  error.questionRefused = failures.some((f) => f.kind === 'bad'); // a server did not understand the question itself
  return error;
}

// Leaves a server alone for a while after it said "busy", refused us, or did not understand. `optional` is a question the app can do without:
// a server not understanding that one is not a reason to leave it alone for the main one.
function restServer(url, error, optional) {
  const ms = OVERPASS_REST_MS[error.kind];
  if (!ms || (optional && error.kind === 'bad')) return;
  hostRest.set(url, Date.now() + ms);
}

// Asks the servers in turn: the next one is asked at once when one fails, and also when one is only slow, and the
// first good answer is used (the requests still running are cancelled). A server being left alone (see restServer) is not asked.
// Fails, with the last reason and each server's, when all fail.
function askOverpassAnywhere(query, { optional = false, near = null, timeoutMs = OVERPASS_TIMEOUT_MS } = {}) {
  const now = Date.now();
  const serving = OVERPASS_ENDPOINTS.filter((u) => servesPoint(u, near));
  const hosts = serving.filter((u) => (hostRest.get(u) || 0) <= now);
  const paused = serving.filter((u) => !hosts.includes(u));
  if (hosts.length === 0) return Promise.reject(failureOf([], paused));
  return new Promise((resolve, reject) => {
    const controllers = [];
    const timers = [];
    let settled = false;
    let started = 0;
    const failures = [];
    const finish = (settle, value) => {
      if (settled) return;
      settled = true;
      timers.forEach(clearTimeout);
      controllers.forEach((c) => c.abort());
      settle(value);
    };
    const start = (i) => {
      if (settled || started > i || i >= hosts.length) return;
      started = i + 1;
      const url = hosts[i];
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      if (controller) controllers.push(controller);
      askOverpass(url, query, controller, timeoutMs).then((data) => finish(resolve, data)).catch((e) => {
        if (settled) return;
        const failure = e && e.kind ? e : tagFailure(e, url, 'network');
        failures.push(failure);
        restServer(url, failure, optional);
        console.warn('[hikingService] Overpass request failed:', url, failure?.message);
        if (failures.length >= hosts.length) finish(reject, failureOf(failures, paused));
        else start(i + 1);
      });
      if (i + 1 < hosts.length) timers.push(setTimeout(() => start(i + 1), OVERPASS_HEDGE_MS));
    };
    start(0);
  });
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One question, with one more round when every server failed quickly in a way that may pass.
async function askOverpassWithRetry(query, near) {
  const began = Date.now();
  try {
    return await askOverpassAnywhere(query, { near });
  } catch (e) {
    // A "busy" or "refused" answer is not asked again at once (the servers ban callers that do), and after a long wait the person is told.
    if (e.retryable !== true || Date.now() - began > OVERPASS_RETRY_WITHIN_MS) throw e;
    await pause(OVERPASS_RETRY_PAUSE_MS);
    return askOverpassAnywhere(query, { near });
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
    let data = await askOverpassWithRetry(buildOverpassQuery(latitude, longitude, radiusM), origin);
    let radius = radiusM;
    let paths = parseOverpassPaths(data, options(radius));
    let widened = false;
    if (paths.length === 0 && radiusM < OSM_WIDE_RADIUS_M) {
      try {
        const wide = await askOverpassWithRetry(buildOverpassQuery(latitude, longitude, OSM_WIDE_RADIUS_M), origin);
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
    if (paths.length > 0 && !extensionRefused) {
      try {
        const rest = buildExtensionQuery(latitude, longitude, paths.map((p) => p.osmName));
        if (rest) paths = parseOverpassPaths(mergeAnswers(data, await askOverpassAnywhere(rest, { optional: true, near: origin })), options(radius));
      } catch (e) {
        // A server that does not understand this question is not sent it again (callers that keep sending questions that fail are banned).
        if (e && e.questionRefused === true) extensionRefused = true;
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

/**
 * The land, water, streams, roads, places and park boundary inside `box` ({ south, west, north, east }, see lib/parkMap.js
 * parkBox), from OpenStreetMap, for the trail map. One question, asked of the same servers as the paths, once (an answer that
 * fails is not asked again here: the map is drawn without the details, and the page offers "Try again"). Reused for a
 * quarter of an hour. Throws when no server answers; if an answer for the box was kept from earlier, that is given instead.
 * `fresh` skips what was kept.
 */
export async function fetchParkFeatures(box, { fresh = false } = {}) {
  const key = boxKey(box);
  if (!key) throw new Error('No area to look up');
  const cached = parkCache.get(key);
  if (!fresh && cached && Date.now() - cached.at < (hasParkDetail(cached.park) ? PARK_CACHE_MS : PARK_EMPTY_CACHE_MS)) return cached.park;
  const near = { latitude: (box.south + box.north) / 2, longitude: (box.west + box.east) / 2 };
  try {
    const data = await askOverpassAnywhere(buildParkQuery(box), { optional: true, near, timeoutMs: PARK_TIMEOUT_MS });
    const park = parseParkFeatures(data, box);
    parkCache.set(key, { at: Date.now(), park });
    return park;
  } catch (e) {
    if (cached) {
      console.warn('[hikingService] using the park details kept from earlier:', e?.message);
      return cached.park;
    }
    throw e;
  }
}

/** Forgets the paths reused from earlier answers (the next call asks again), and which servers were being left alone. */
export function clearOsmPathCache() {
  osmCache.clear();
  parkCache.clear();
  hostRest.clear();
  extensionRefused = false;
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
