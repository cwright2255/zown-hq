// services/exerciseThumbs.js
//
// The pictures of exercises from YMove, for the boxes that were grey (the tiles on the Workouts tab, the exercises of a workout, the Next Moves cards). The phone
// never holds YMove's key and never calls YMove: it asks the getYmoveThumbnails function (functions/src/index.js, steps in functions/src/ymoveThumbnails.js) with
// exercise names and gets back, for each, the addresses of its picture or "none".
//
// Unlike YMove's videos, its picture addresses are static, carry no token and are meant to be kept, so what comes back is kept on the phone: a picture for 30
// days, a "none" for 3 (so that an exercise YMove adds later is found). A name that could not be asked about (the function not deployed, no signal, YMove busy)
// is kept as nothing and asked again next time. Nothing in here throws: a box that has no picture stays a grey box.
//
// What is asked is one call of up to 10 names at a time, one call after another, and a name already being asked about (by another screen) is not asked twice.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { callProxy } from './callProxy';

export const THUMBS_KEY = 'zown:exerciseThumbs:v1';
const DAY_MS = 24 * 60 * 60 * 1000;
export const PICTURE_KEPT_MS = 30 * DAY_MS;
export const NONE_KEPT_MS = 3 * DAY_MS;
/** The most names a call asks about (the function refuses more). */
export const NAMES_PER_CALL = 10;
/** The most names kept on the phone: the newest are kept. */
export const MOST_KEPT = 500;

const keyOf = (name) => name.trim().toLowerCase();
const httpsUrl = (v) => (typeof v === 'string' && /^https:\/\/\S+$/i.test(v.trim()) ? v.trim() : null);

// { [key]: { at, v } } where v is { square, landscape, portrait } or null ("none"); read from the phone once.
let kept = null;
let reading = null;
const asking = new Map(); // key -> the promise of the call that is asking about it
const listeners = new Set();
let clock = () => Date.now();
let warned = false;

/** For tests: the time the service goes by. */
export const setClock = (fn) => { clock = fn; };

function clean(v) {
  if (v === null) return null;
  if (!v || typeof v !== 'object') return undefined;
  const entry = { square: httpsUrl(v.square), landscape: httpsUrl(v.landscape), portrait: httpsUrl(v.portrait) };
  return entry.square || entry.landscape || entry.portrait ? entry : null;
}

function readKept() {
  if (kept) return Promise.resolve();
  if (reading) return reading;
  reading = (async () => {
    const found = {};
    try {
      const raw = await AsyncStorage.getItem(THUMBS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      Object.entries(parsed && typeof parsed === 'object' ? parsed : {}).forEach(([key, item]) => {
        const v = clean(item?.v);
        if (v !== undefined && Number.isFinite(item?.at)) found[key] = { at: item.at, v };
      });
    } catch (e) {
      // Nothing usable was kept: everything is asked again.
    }
    kept = found;
    reading = null;
  })();
  return reading;
}

const isFresh = (item) => !!item && clock() - item.at < (item.v ? PICTURE_KEPT_MS : NONE_KEPT_MS) && clock() >= item.at;

async function persist() {
  try {
    const entries = Object.entries(kept).filter(([, item]) => isFresh(item)).sort((a, b) => b[1].at - a[1].at).slice(0, MOST_KEPT);
    kept = Object.fromEntries(entries);
    await AsyncStorage.setItem(THUMBS_KEY, JSON.stringify(kept));
  } catch (e) {
    // Not kept this time: asked again next time.
  }
}

const notify = () => listeners.forEach((fn) => { try { fn(); } catch (e) { /* a screen that is gone */ } });

/** Calls `fn` each time pictures have arrived; returns the function that stops it. */
export function subscribeThumbs(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** What is known now, with no waiting: { [name]: { square, landscape, portrait } | null }, and no entry for a name that is not known (yet). */
export function knownThumbs(names) {
  const known = {};
  if (!kept) return known;
  (Array.isArray(names) ? names : []).forEach((name) => {
    if (typeof name !== 'string' || !name.trim()) return;
    const item = kept[keyOf(name)];
    if (isFresh(item)) known[name] = item.v;
  });
  return known;
}

async function askBatches(names) {
  for (let i = 0; i < names.length; i += NAMES_PER_CALL) {
    const batch = names.slice(i, i + NAMES_PER_CALL);
    let answer;
    try {
      answer = await callProxy('getYmoveThumbnails', { names: batch });
    } catch (e) {
      // The function is not there yet, or there is no signal: the rest is not asked now, and all of it is asked again next time.
      if (!warned) {
        warned = true;
        console.warn('[exerciseThumbs] getYmoveThumbnails failed:', e?.message);
      }
      return;
    }
    if (!kept) return; // logged out while it was being asked: the answer is for nobody now
    const thumbnails = answer && typeof answer === 'object' && answer.thumbnails && typeof answer.thumbnails === 'object' ? answer.thumbnails : {};
    batch.forEach((name) => {
      if (!Object.prototype.hasOwnProperty.call(thumbnails, name)) return; // could not be asked
      const v = clean(thumbnails[name]);
      if (v !== undefined) kept[keyOf(name)] = { at: clock(), v };
    });
    await persist();
    notify();
  }
}

/**
 * Makes sure the pictures for `names` are known (asking for the ones that are not, or no longer fresh) and returns what is known. `names` go in the order
 * they matter: the ones asked about first arrive first (and `subscribeThumbs` says so). It never throws.
 */
export async function loadThumbs(names) {
  const list = [...new Set((Array.isArray(names) ? names : []).filter((n) => typeof n === 'string' && n.trim()).map((n) => n.trim()))];
  try {
    await readKept();
    const unknown = list.filter((n) => !isFresh(kept[keyOf(n)]));
    const waits = [];
    const toAsk = [];
    unknown.forEach((n) => {
      const pending = asking.get(keyOf(n));
      if (pending) waits.push(pending);
      else toAsk.push(n);
    });
    if (toAsk.length > 0) {
      const call = askBatches(toAsk).finally(() => toAsk.forEach((n) => asking.delete(keyOf(n))));
      toAsk.forEach((n) => asking.set(keyOf(n), call));
      waits.push(call);
    }
    await Promise.all(waits);
  } catch (e) {
    console.warn('[exerciseThumbs] could not load the pictures:', e?.message);
  }
  return knownThumbs(list);
}

/** Forgets every picture held in memory (log out: the saved copy is removed with the other saved keys). */
export function forgetThumbs() {
  kept = null;
  reading = null;
  warned = false;
  asking.clear();
}
