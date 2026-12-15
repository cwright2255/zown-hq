// lib/thumbnailPick.js
//
// Which picture goes where. The pictures are YMove's, one per exercise (services/exerciseThumbs.js asks for them), cut three ways: square, landscape and
// portrait. A tile on the Workouts tab has no picture of its own, so it shows one of its exercises' pictures, and no two tiles on a screen should show the
// same one when that can be helped. Pure functions: no screen, no storage, no network.

const CUTS = ['square', 'landscape', 'portrait'];

const httpsUrl = (v) => (typeof v === 'string' && /^https:\/\/\S+$/i.test(v.trim()) ? v.trim() : null);

/** The address of an exercise's picture in the cut asked for (another cut when it has not that one: any picture beats a grey box), or null when it has none. */
export function thumbUrl(entry, cut = 'square') {
  if (!entry || typeof entry !== 'object') return null;
  return httpsUrl(entry[cut]) || CUTS.map((c) => httpsUrl(entry[c])).find(Boolean) || null;
}

/** The first `count` different exercise names of a list of exercises (or of names), in order. */
export function firstNames(exercises, count = 3) {
  const names = [];
  (Array.isArray(exercises) ? exercises : []).forEach((e) => {
    const name = typeof e === 'string' ? e : e?.name;
    const clean = typeof name === 'string' ? name.trim() : '';
    if (clean && !names.some((n) => n.toLowerCase() === clean.toLowerCase())) names.push(clean);
  });
  return names.slice(0, Math.max(0, count));
}

/**
 * The names to ask about for several places that each have a list of names they could show, in the order that puts every place's first name before any place's
 * second: the pictures that matter most arrive first, and a place that has its first name has no need of its second. Each name once.
 */
export function askOrder(lists) {
  const lists2 = (lists || []).map((l) => (Array.isArray(l) ? l : []));
  const out = [];
  const seen = new Set();
  const longest = Math.max(0, ...lists2.map((l) => l.length));
  for (let rank = 0; rank < longest; rank += 1) {
    lists2.forEach((l) => {
      const name = l[rank];
      if (typeof name === 'string' && name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        out.push(name);
      }
    });
  }
  return out;
}

/**
 * One picture for each place. `lists[i]` are the names place i could show, best first; `thumbs` is what is known: { [name]: entry | null | undefined }, where
 * entry is { square, landscape, portrait }, null is "no picture" and undefined is "not known yet". First each place, in order, takes the first of its names
 * whose picture no place before it has taken; a place left with none then takes the first picture it has at all (a repeated picture is better than a grey
 * box). Returns, for each place, { name, url } or null (grey box: nothing known for any of its names).
 */
export function pickDistinct(lists, thumbs, cut = 'landscape') {
  const known = thumbs && typeof thumbs === 'object' ? thumbs : {};
  const taken = new Set();
  const picks = (lists || []).map(() => null);
  const options = (list) => (Array.isArray(list) ? list : [])
    .map((name) => ({ name, url: thumbUrl(known[name], cut) }))
    .filter((o) => o.url);
  (lists || []).forEach((list, i) => {
    const free = options(list).find((o) => !taken.has(o.url));
    if (free) {
      picks[i] = free;
      taken.add(free.url);
    }
  });
  (lists || []).forEach((list, i) => {
    if (picks[i]) return;
    const any = options(list)[0];
    if (any) picks[i] = any;
  });
  return picks;
}

/**
 * `pickDistinct` for places that are known by a key rather than a position: `entries` is [{ key, names }] in the order the screen shows them (the first place
 * has first choice), and the answer is { [key]: url } with a key only for a place that has a picture.
 */
export function picturesByKey(entries, thumbs, cut = 'landscape') {
  const list = Array.isArray(entries) ? entries : [];
  const picks = pickDistinct(list.map((e) => e?.names), thumbs, cut);
  const out = {};
  list.forEach((e, i) => {
    if (e && e.key !== undefined && picks[i]) out[e.key] = picks[i].url;
  });
  return out;
}
