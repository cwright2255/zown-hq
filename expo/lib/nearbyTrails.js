// lib/nearbyTrails.js
//
// The rules behind how fast Hiking Near You opens (store/hikingStore.js, loadNearbyTrails), as plain functions so each is tested on
// its own.
//
//   - The place the search starts from. The search covers 24 km, so a fix a few minutes old and a few hundred metres uncertain is as
//     good as a new one, and the phone has one already almost always: it is read straight away. Waiting for a new fix is what
//     opened the screen with a spinner for several seconds first.
//   - The list from the last search. It is kept in memory only, for as long as the app is open (never saved to the phone: the
//     places and their ratings come from Google Places and the trail service, whose terms limit how long their data may be
//     kept). Coming back to the screen shows it at once and searches again quietly if it is no longer new, instead of a spinner
//     over a list the phone already had.

/** A fix from before is used if it is no older than this and no less sure than MAX_UNCERTAINTY_M (the search is 24 km wide). */
export const LAST_FIX_MAX_AGE_MS = 5 * 60 * 1000;
export const LAST_FIX_MAX_UNCERTAINTY_M = 500;

/** A list found this recently, near here, is used as it is: the screen does not search again. */
export const LIST_FRESH_MS = 3 * 60 * 1000;
/** A list older than LIST_FRESH_MS but younger than this is shown at once while a new search runs; an older one is not shown. */
export const LIST_SHOWN_MS = 30 * 60 * 1000;
/** A list found further than this from where the person is now is for somewhere else, and is not shown. */
export const SAME_PLACE_KM = 3;

/** Distance in km between two { latitude, longitude } points. */
export function kmBetween(a, b) {
  const R = 6371;
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Whether the list kept from the last search can be put on screen straight away, before the person's position is known.
 * `kept` is { trails, at }: the list and when it was found (ms).
 */
export function canShowKept(kept, now = Date.now()) {
  return !!kept && Array.isArray(kept.trails) && kept.trails.length > 0
    && Number.isFinite(kept.at) && now - kept.at >= 0 && now - kept.at < LIST_SHOWN_MS;
}

/**
 * What the kept list is good for at `here`:
 *   'fresh'      found a moment ago, near here: use it, search for nothing
 *   'stale'      near here but older: keep it on screen while a new search runs
 *   'elsewhere'  not near here, or nothing usable is kept: drop it and search with a spinner
 * `kept` is { trails, at, origin }: the list, when it was found (ms) and the point it was found from.
 */
export function keptUse(kept, here, now = Date.now()) {
  if (!canShowKept(kept, now) || !kept.origin || !here) return 'elsewhere';
  if (kmBetween(kept.origin, here) > SAME_PLACE_KM) return 'elsewhere';
  return now - kept.at < LIST_FRESH_MS ? 'fresh' : 'stale';
}

/**
 * The place to search from, as { latitude, longitude }. `location` is expo-location. The last fix the phone has is used when it
 * is recent and sure enough; otherwise a new one is asked for, at the accuracy the screen always used.
 */
export async function startingPoint(location) {
  let fix = null;
  try {
    fix = await location.getLastKnownPositionAsync({ maxAge: LAST_FIX_MAX_AGE_MS, requiredAccuracy: LAST_FIX_MAX_UNCERTAINTY_M });
  } catch (e) {
    fix = null; // not available here: a new fix is asked for below
  }
  if (!fix || !fix.coords) fix = await location.getCurrentPositionAsync({ accuracy: location.Accuracy.Balanced });
  return { latitude: fix.coords.latitude, longitude: fix.coords.longitude };
}
