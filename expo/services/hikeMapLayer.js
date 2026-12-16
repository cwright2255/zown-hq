// services/hikeMapLayer.js
//
// Which picture the hiking maps show: the grey map ('map', the default) or the satellite picture ('satellite'). One choice for both hiking
// maps (the route on the trail page and the live map on a hike), kept on this phone between visits and removed on log out. It is not sent to
// Zown or anyone. Every call is safe when the phone cannot read or write what is kept: the grey map is shown and the choice is just not kept.

import AsyncStorage from '@react-native-async-storage/async-storage';

export const HIKE_MAP_LAYER_KEY = 'zown:hikeMap:layer:v1';
export const MAP_LAYER = 'map';
export const SATELLITE_LAYER = 'satellite';

let layer = MAP_LAYER; // until the saved choice has been read
let changes = 0; // how many times the choice was made, so a read that was started before a choice does not undo it
const listeners = new Set();

const clean = (value) => (value === SATELLITE_LAYER ? SATELLITE_LAYER : MAP_LAYER);

function tell() {
  listeners.forEach((fn) => {
    try {
      fn(layer);
    } catch (e) {
      // one screen failing to take the news does not stop the others
    }
  });
}

/** The choice as last read or made. */
export const getHikeMapLayer = () => layer;

/** Calls `fn` with the new choice whenever it changes. Returns the function that stops it. */
export function subscribeHikeMapLayer(fn) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Reads the kept choice ('map' when none was kept or it cannot be read), tells whoever is listening if it changed, and returns it. */
export async function loadHikeMapLayer() {
  const before = changes;
  let next = MAP_LAYER;
  try {
    next = clean(await AsyncStorage.getItem(HIKE_MAP_LAYER_KEY));
  } catch (e) {
    next = MAP_LAYER;
  }
  if (changes !== before) return layer; // a choice was made while this was reading: that choice stands
  if (next !== layer) {
    layer = next;
    tell();
  }
  return layer;
}

/** Makes `value` the choice ('satellite', or anything else for the grey map), tells whoever is listening, and keeps it. Never throws. */
export async function setHikeMapLayer(value) {
  const next = clean(value);
  changes += 1;
  if (next !== layer) {
    layer = next;
    tell();
  }
  try {
    if (next === SATELLITE_LAYER) await AsyncStorage.setItem(HIKE_MAP_LAYER_KEY, SATELLITE_LAYER);
    else await AsyncStorage.removeItem(HIKE_MAP_LAYER_KEY); // the grey map is what none kept means, so nothing is left behind
  } catch (e) {
    console.warn('[hikeMapLayer] could not keep the choice:', e?.message);
  }
  return layer;
}
