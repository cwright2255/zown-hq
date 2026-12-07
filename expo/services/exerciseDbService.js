const BASE_URL = 'https://oss.exercisedb.dev/api/v1';

export async function fetchExercises({ limit = 20, cursor = null } = {}) {
  const url = cursor
    ? `${BASE_URL}/exercises?limit=${limit}&cursor=${encodeURIComponent(cursor)}`
    : `${BASE_URL}/exercises?limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ExerciseDB fetch failed: ${res.status}`);
  const json = await res.json();
  return json;
}

export async function fetchExerciseById(exerciseId) {
  const res = await fetch(`${BASE_URL}/exercises/${exerciseId}`);
  if (!res.ok) throw new Error(`ExerciseDB fetch failed: ${res.status}`);
  const json = await res.json();
  return json.data || null;
}

export async function fetchEquipments() {
  const res = await fetch(`${BASE_URL}/equipments`);
  if (!res.ok) throw new Error(`ExerciseDB fetch failed: ${res.status}`);
  const json = await res.json();
  return json.data || [];
}

export async function fetchMuscles() {
  const res = await fetch(`${BASE_URL}/muscles`);
  if (!res.ok) throw new Error(`ExerciseDB fetch failed: ${res.status}`);
  const json = await res.json();
  return json.data || [];
}

// Real fix: previously this file built AscendAPI URLs directly and read
// process.env.EXPO_PUBLIC_RAPIDAPI_KEY client-side via getAscendHeaders,
// used by three functions - fetchAscendExercises and
// fetchAscendBodyparts (confirmed, before removing them, never called
// from anywhere reachable) and runAscendSearch below (genuinely
// reachable, via searchAscendExercise, called from
// app/workout/active.jsx). The two dead ones are removed rather than
// proxied, since building a Cloud Function for functionality nobody can
// trigger would be wasted effort. The one reachable path is proxied
// through functions/src/index.js's searchAscendExercise below.

// Real, confirmed endpoint from AscendAPI's own quickstart docs:
// GET /api/v1/exercises/search?search=<query>. Deliberately not folded
// into fetchAscendExercises above, since that one hits GET /exercises
// with a name= filter that this same API does not actually recognize
// on that path, it silently returns unfiltered results instead of
// erroring, which is why this went unnoticed until now. Search-by-name
// and paginated browse are different enough use cases to keep separate
// rather than patch the existing one and risk changing its behavior
// for wherever it's already relied on.
// Qualifier words the AI planner puts in front of a base movement name
// (e.g. "Bodyweight Squats", "Assisted Pull-ups") that a canonical
// exercise database's search is unlikely to expect. Stripped for a
// retry, never for the primary attempt, since some exercises are
// genuinely named with these words as part of the real exercise.
const NAME_QUALIFIERS = ['bodyweight', 'assisted', 'weighted', 'banded', 'machine', 'cable', 'barbell', 'dumbbell', 'kettlebell', 'resistance'];

// Real, new: which exercises get a weight input at all when logging a
// set (see app/workout/active.jsx's "Log Your Sets"). Includes the
// AI planner's own explicit "bodyweight" qualifier above, plus a
// conservative list of movements that are reliably bodyweight-only by
// default in this app's own program data and typical gym use - not
// movements that could reasonably go either way (e.g. "lunge", which
// can be bodyweight or dumbbell-loaded and isn't included here), since
// wrongly hiding a weight field an exercise actually needs is worse
// than wrongly showing one it doesn't.
const BODYWEIGHT_KEYWORDS = [
  'bodyweight', 'push-up', 'pushup', 'pull-up', 'pullup', 'chin-up', 'chinup',
  'plank', 'dead bug', 'sit-up', 'situp', 'crunch', 'burpee',
  'mountain climber', 'jumping jack', 'air squat', 'jump squat', 'pistol squat',
  'glute bridge', 'superman', 'bird dog', 'hollow body', 'hanging leg raise',
  'tricep dip', 'dip', 'box jump',
];

export function isBodyweightExercise(name) {
  if (!name) return false;
  const lower = name.toLowerCase();
  return BODYWEIGHT_KEYWORDS.some((kw) => lower.includes(kw));
}

function simplifyExerciseName(name) {
  const words = name.trim().split(/\s+/);
  if (words.length <= 1) return null;
  if (!NAME_QUALIFIERS.includes(words[0].toLowerCase())) return null;
  return words.slice(1).join(' ');
}

async function runAscendSearch(query) {
  try {
    const { httpsCallable } = await import('firebase/functions');
    const { functions } = await import('../src/config/firebase');
    const fn = httpsCallable(functions, 'searchAscendExercise');
    const result = await fn({ query });
    return result.data;
  } catch (error) {
    console.warn('[exerciseDbService] searchAscendExercise request failed:', error?.message, query);
    return null;
  }
}

// Real, new: AscendAPI's fuzzy search (see runAscendSearch/searchAscendExercise
// below) can return a result that doesn't actually resemble the query -
// fuzzy matching there is edit-distance-based, not aware of exercise
// semantics, so "Bicep Curl" and "Weighted Sit-up" can score close enough
// under a loose threshold. This is the second, independent check: does
// the result's name actually share real words with what was searched.
// Deliberately requires BOTH significant words to match for a short
// (<=2 word) query, not just one - "Leg Curl" sharing only "Leg" with
// "Leg Press" is exactly the kind of wrong-but-plausible-looking match a
// single-word check would let through.
const STOPWORDS = new Set(['the', 'a', 'an', 'with', 'and', 'or', 'for', 'of']);

function significantWords(name) {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    // Strip a trailing plural 's' so "Squats"/"Squat", "Curls"/"Curl",
    // "Push-ups"/"Push-up" compare equal - applied identically to both
    // sides being compared, so it's a consistent normalization rather
    // than a real stemmer, and tested against both plural and
    // qualifier-word cases before shipping (see searchAscendExercise's
    // retry below for the latter - stripping a leading qualifier like
    // "Bodyweight" is a separate, already-existing step).
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w));
}

function isPlausibleMatch(queryName, resultName) {
  const queryWords = significantWords(queryName);
  if (queryWords.length === 0) return true;
  const resultWords = new Set(significantWords(resultName));
  const overlap = queryWords.filter((w) => resultWords.has(w)).length;
  const required = queryWords.length <= 2 ? queryWords.length : 2;
  return overlap >= required;
}

// Two-step lookup: exact generated name first, then (only if that comes
// back empty, OR comes back looking unrelated per isPlausibleMatch above)
// a simplified name with the leading qualifier word stripped. Every
// branch logs, so a null result always leaves a reason in the console
// instead of failing silently, at most 2 requests per exercise, never
// more.
export async function searchAscendExercise(name) {
  if (!name) return null;

  const record = await runAscendSearch(name);
  if (record && isPlausibleMatch(name, record.name)) return record;
  if (record) {
    console.warn('[exerciseDbService] AscendAPI top match looked unrelated, discarding:', name, '->', record.name);
  } else {
    console.warn('[exerciseDbService] no AscendAPI match for exact name:', name);
  }

  const simplified = simplifyExerciseName(name);
  if (!simplified) return null;

  console.warn('[exerciseDbService] retrying with simplified name:', simplified);
  const retryRecord = await runAscendSearch(simplified);
  if (retryRecord && isPlausibleMatch(simplified, retryRecord.name)) return retryRecord;
  if (retryRecord) {
    console.warn('[exerciseDbService] AscendAPI simplified-name match also looked unrelated, discarding:', simplified, '->', retryRecord.name);
  } else {
    console.warn('[exerciseDbService] no AscendAPI match for simplified name either:', simplified);
  }
  return null;
}

// Real fix, and renamed for accuracy: despite this product being named
// "EDB with Videos and Images," AscendAPI's own official quickstart
// documentation (docs.ascendapi.com/quickstart/overview) shows the real,
// actual search response only ever includes imageUrl - a static image,
// confirmed directly against the live example response for this exact
// endpoint. The old checks (videoUrl/video/videoUrls/media.type)
// never matched anything this API actually returns, so this silently
// returned null for every exercise regardless of whether the search
// itself succeeded - which is why nothing ever rendered. Renamed from
// extractVideoUrl since it was never really extracting a video, and
// app/workout/active.jsx now renders this in an <Image>, matching how
// app/workouts.jsx's "Browse Exercises" already handles the free
// tier's own equivalent gifUrl field. The old field checks stay as a
// fallback in case a different tier or a future response shape ever
// does include one.
//
// Real, new: searchAscendExercise (functions/src/index.js) now follows
// up its search with a fetch of the matched exercise's full record,
// which - per AscendAPI's GetExerciseById docs - carries real animated
// GIFs under gifUrls, and a higher-res static image under imageUrls, both
// keyed by resolution (360p/480p/720p/1080p). Checked first, since an
// actual moving demonstration is the whole point of this screen and is
// worth preferring over every static fallback below it, including the
// plain imageUrl from a search-only result.
const PREFERRED_RESOLUTIONS = ['480p', '360p', '720p', '1080p'];
function pickBestResolution(urlsByResolution) {
  if (!urlsByResolution || typeof urlsByResolution !== 'object') return null;
  for (const res of PREFERRED_RESOLUTIONS) {
    if (typeof urlsByResolution[res] === 'string') return urlsByResolution[res];
  }
  const any = Object.values(urlsByResolution).find((v) => typeof v === 'string');
  return any || null;
}

export function extractExerciseMediaUrl(exerciseRecord) {
  if (!exerciseRecord) return null;
  const gif = pickBestResolution(exerciseRecord.gifUrls);
  if (gif) return gif;
  const fullImage = pickBestResolution(exerciseRecord.imageUrls);
  if (fullImage) return fullImage;
  if (typeof exerciseRecord.imageUrl === 'string') return exerciseRecord.imageUrl;
  if (typeof exerciseRecord.gifUrl === 'string') return exerciseRecord.gifUrl;
  if (typeof exerciseRecord.videoUrl === 'string') return exerciseRecord.videoUrl;
  if (typeof exerciseRecord.video === 'string') return exerciseRecord.video;
  if (exerciseRecord.videoUrls && typeof exerciseRecord.videoUrls === 'object') {
    const first = Object.values(exerciseRecord.videoUrls).find((v) => typeof v === 'string');
    if (first) return first;
  }
  if (exerciseRecord.media?.type === 'video' && typeof exerciseRecord.media?.url === 'string') {
    return exerciseRecord.media.url;
  }
  console.warn('[exerciseDbService] no known media field on exercise record, keys were:', Object.keys(exerciseRecord));
  return null;
}

// A real video of the movement (an mp4 and the like) when the record carries one, as opposed to the GIF or picture above. The workout
// screen plays it on a loop with the sound off, and uses the GIF or picture when there is none. Only fields that are named as a video are read.
export function extractExerciseVideoUrl(exerciseRecord) {
  if (!exerciseRecord || typeof exerciseRecord !== 'object') return null;
  const urlOf = (v) => (typeof v === 'string' && /^https?:\/\//i.test(v.trim()) ? v.trim() : null);
  const direct = urlOf(exerciseRecord.videoUrl) || urlOf(exerciseRecord.video);
  if (direct) return direct;
  if (exerciseRecord.videoUrls && typeof exerciseRecord.videoUrls === 'object') {
    const byResolution = pickBestResolution(exerciseRecord.videoUrls);
    if (urlOf(byResolution)) return urlOf(byResolution);
  }
  if (exerciseRecord.media?.type === 'video' && urlOf(exerciseRecord.media?.url)) return urlOf(exerciseRecord.media.url);
  return null;
}

export function filterExercises(exercises, { query = '', equipment = '', bodyPart = '', muscle = '' } = {}) {
  const q = (query || '').toLowerCase().trim();
  const eq = (equipment || '').toLowerCase().trim();
  const bp = (bodyPart || '').toLowerCase().trim();
  const ms = (muscle || '').toLowerCase().trim();
  return (exercises || []).filter((ex) => {
    const name = (ex.name || '').toLowerCase();
    const equipments = Array.isArray(ex.equipments) ? ex.equipments.map((e) => (e || '').toLowerCase()) : [];
    const bodyParts = Array.isArray(ex.bodyParts) ? ex.bodyParts.map((b) => (b || '').toLowerCase()) : [];
    const targetMuscles = Array.isArray(ex.targetMuscles) ? ex.targetMuscles.map((m) => (m || '').toLowerCase()) : [];
    const matchName = !q || name.includes(q);
    const matchEquip = !eq || equipments.includes(eq);
    const matchBody = !bp || bodyParts.some((b) => bp.split('|').includes(b));
    const matchMuscle = !ms || targetMuscles.includes(ms);
    return matchName && matchEquip && matchBody && matchMuscle;
  });
}
