// functions/src/ymoveExercise.js
//
// The lookup behind getYmoveExercise (index.js): the demonstration video of an exercise from YMove's exercise API, found from the name the
// workout screen has (a program's, the AI planner's, the person's own).
//
// Three steps, two requests to YMove and no more per exercise:
//   1. GET /exercises?search=<name>: a page of exercises. This answer carries thumbnails and no videos.
//   2. Pick the one that really is the exercise asked for, or none (below). A wrong demonstration is worse than none, so the match is strict: the
//      app's other video source once sent a weighted sit-up for a bicep curl. Nothing is picked from a part of a name.
//   3. GET /exercises/{id}: that exercise whole, with its video. YMove's video links expire after 48 hours, so one is fetched when the person is
//      about to see it and nothing here (or in the app) keeps it. Only the video and its picture are sent back to the phone.
//
// The key is YMove's API key, held as a secret (YMOVE_API_KEY) and never in the app, and it is never logged. Nothing here writes anything down:
// YMove's plan allows streaming only, so no video is saved, copied or cached.

export const YMOVE_BASE_URL = 'https://exercise-api.ymove.app/api/v2';
/** How many exercises step 1 asks for: enough that the right one is on the page, few enough to stay a small answer. */
export const RESULTS_ASKED_FOR = 10;
/** How long YMove has to answer one request, so a slow answer never holds up the workout screen. */
export const TIMEOUT_MS = 8000;

const STOPWORDS = new Set(['the', 'a', 'an', 'with', 'and', 'or', 'for', 'of', 'on', 'to']);
// Words that name what the exercise is done with. "Dumbbell Bench Press" is not "Barbell Bench Press", so these may differ in what is asked for
// and what is found only when one side does not say.
const EQUIPMENT_WORDS = new Set(['bodyweight', 'barbell', 'dumbbell', 'kettlebell', 'cable', 'machine', 'band', 'smith', 'ez', 'trap']);
// "Pushups" and "Push-Ups" are one name written two ways.
const RUN_TOGETHER = /\b(push|pull|chin|sit|step)ups?\b/g;

const isEquipmentWord = (w) => EQUIPMENT_WORDS.has(w);

// One word, singular: "raises" -> "raise", "crunches" -> "crunch", "boxes" -> "box", "presses" -> "press"; "press" and "gluteus" are left alone.
function singular(w) {
  if (w.length <= 2 || w.endsWith('ss') || w.endsWith('us')) return w;
  if (/(?:ch|x|ss)es$/.test(w)) return w.slice(0, -2);
  return w.endsWith('s') ? w.slice(0, -1) : w;
}

/**
 * The words of an exercise name, for comparing: case, punctuation and hyphens ignored ("Push-Ups" and "push up" are the same words), a plural
 * ending taken off the same way on both sides, "body weight" read as one word. Not a stemmer: only what makes two spellings of one name equal.
 * Spellings seen in YMove's own titles are read as the usual ones: "Pushups", "Dumbell", "Farmers walk", and a side tag "(L)" or "(R)" is dropped.
 */
export function wordsOf(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/body[\s_-]*weight/g, 'bodyweight')
    .replace(/dumbell/g, 'dumbbell')
    .replace(/['’]/g, '')
    .replace(/\(\s*[lr]\s*\)/g, ' ')
    .replace(RUN_TOGETHER, '$1 up')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w && !STOPWORDS.has(w))
    .map(singular);
}

const keyOf = (words) => [...words].sort().join(' ');
const sameWords = (a, b) => a.length === b.length && keyOf(a) === keyOf(b);
const goesBothWays = (words) => words.includes('high') && words.includes('low');
const withoutEquipment = (words) => words.filter((w) => !isEquipmentWord(w));
const indexed = (table) => new Map(Object.entries(table).map(([name, value]) => [keyOf(wordsOf(name)), value]));

// The equipment a lift is done with when it is named without any. Only for lifts where that is what anyone means ("Deadlift" is the barbell
// deadlift; a kettlebell or cable deadlift is named as one). "Squat", "Curl" and "Row" are not here: they are done with too many things.
const USUAL_EQUIPMENT = indexed({
  Deadlift: 'barbell',
  'Overhead Press': 'barbell',
  'Bent-Over Row': 'barbell',
  'Front Squat': 'barbell',
  'Close-Grip Bench Press': 'barbell',
  'Incline Bench Press': 'barbell',
  'Upright Row': 'barbell',
  'Arnold Press': 'dumbbell',
  'Lateral Raise': 'dumbbell',
  'Overhead Tricep Extension': 'dumbbell',
  'Tricep Pushdown': 'cable',
  'Rope Triceps Pushdown': 'cable',
});

// Names the app has, and the one title of YMove's that is the same exercise with a grip, a height or a second name added. Each was read from the
// match check's own report (what YMove calls the exercise), and each one is exactly that title, so "Pull-Up" is not "Assisted Pull-Up" or "Pull Up
// (Neutral Grip)". The match check lists every match made this way, to look over.
const ALIASES = indexed({
  'Pull-Up': ['Pull Up overhand'],
  'Chin-Up': ['Chin-Up (Underhand)'],
  'Chest Dip': ['Dips'],
  'Tricep Dip': ['Dips - Triceps Version'],
  'Incline Barbell Bench Press': ['Barbell Incline Bench Press - Medium Grip'],
  'Machine Chest Press': ['Chest Press Machine flat'],
  'Cable Crossover': ['Cable Crossover (Mid)'],
  'Low Cable Fly': ['Cable Fly Low to High'],
  'Face Pull': ['Cable Rope Face Pull'],
  'Hollow Hold': ['Hollow Body Hold'],
  'Back Extension': ['Back Extension (Hyperextension)'],
  'Seated Cable Row': ['Seated Cable Row Neutral Grip'],
  'Cable Crunch': ['Cable Crunch kneeling'],
  'One-Arm Dumbbell Row': ['One-Arm Dumbbell Row bench'],
  'Scapular Pull-Up': ['Hanging Scapular Pull'],
});

/** The equipment YMove names for an exercise (a word, a list of them, or nothing), as the words above. */
const equipmentOf = (candidate) => [].concat(candidate?.equipment ?? []).flatMap(wordsOf).filter(isEquipmentWord);

// How well the words of the name asked match the words of a title: 3 for the same words, 2 for the same words once the equipment is left out, else 0.
function scoreWords(asked, found, candidate) {
  if (sameWords(asked, found)) return 3;

  const askedEquipment = asked.filter(isEquipmentWord);
  const foundEquipment = found.filter(isEquipmentWord);
  const listed = foundEquipment.length > 0 ? foundEquipment : equipmentOf(candidate);
  if (askedEquipment.length > 0) {
    // Asked for with equipment: YMove has to say the same equipment, in the title or in its list. Bodyweight is the one that may go unsaid: a
    // title with no equipment, listed with none that is known, is a bodyweight exercise, which is what a bare title means.
    const bodyweightOnly = askedEquipment.every((w) => w === 'bodyweight');
    const agrees = listed.length === 0 ? bodyweightOnly : sameWords([...new Set(askedEquipment)], [...new Set(listed)]);
    if (!agrees) return 0;
  } else if (foundEquipment.some((w) => w !== 'bodyweight')) {
    // Not asked for with equipment, found with some (other than none at all): another exercise.
    return 0;
  }
  const askedRest = asked.filter((w) => !isEquipmentWord(w));
  const foundRest = found.filter((w) => !isEquipmentWord(w));
  return askedRest.length > 0 && sameWords(askedRest, foundRest) ? 2 : 0;
}

/**
 * How well one exercise of YMove's answer is the exercise asked for: 3 when the names are the same words, 2 when they are the same words once the
 * equipment is left out and nothing about the equipment disagrees (or by one of the two lists above), 0 for anything else (not that exercise).
 *   - Words that change the exercise (assisted, weighted, single arm, incline, decline, goblet...) are never left out: "Pull-Up" is not "Assisted Pull-Up".
 *   - Equipment asked for has to be there too, in the title or in the equipment YMove lists: "Dumbbell Curl" is not "Barbell Curl", and not a bare
 *     "Curl" whose equipment cannot be told.
 *   - Equipment in the title that was not asked for makes it another exercise too: "Squat" is not "Barbell Squat"... except that a name with no
 *     equipment at all ("Push-Up") may be a title with bodyweight, and the lifts in USUAL_EQUIPMENT are the ones done with that equipment.
 * @param {string} query the name the workout screen has
 * @param {{ title?: string, equipment?: string|string[] }} candidate an exercise of YMove's answer
 */
export function matchScore(query, candidate) {
  const asked = wordsOf(query);
  const found = wordsOf(candidate?.title);
  if (asked.length === 0 || found.length === 0) return 0;
  // An alias is that title and no other, word for word and in order.
  const titles = ALIASES.get(keyOf(asked));
  if (titles && titles.some((t) => wordsOf(t).join(' ') === found.join(' '))) return 2;
  // "Cable Fly High to Low" and "Cable Fly Low to High" are the same words in two orders, and two different exercises: where a name says both,
  // the words have to come in the same order too.
  if (goesBothWays(asked) && withoutEquipment(asked).join(' ') !== withoutEquipment(found).join(' ')) return 0;
  const direct = scoreWords(asked, found, candidate);
  if (direct > 0) return direct;
  const usual = USUAL_EQUIPMENT.get(keyOf(asked));
  if (usual && scoreWords([...asked, usual], found, candidate) > 0) return 2;
  return 0;
}

/** The exercise of `candidates` that is the one asked for (the best match; the first of YMove's answer when two are as good), or null. */
export function pickExercise(query, candidates) {
  let best = null;
  let bestScore = 1;
  for (const candidate of Array.isArray(candidates) ? candidates : []) {
    if (!candidate || typeof candidate !== 'object' || candidate.id === undefined || candidate.id === null) continue;
    const score = matchScore(query, candidate);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

export const httpsUrl = (v) => (typeof v === 'string' && /^https:\/\/\S+$/i.test(v.trim()) ? v.trim() : null);

/**
 * What the phone is sent for an exercise: its id, its name, the video to play and the picture to show first (or while that loads). The video
 * is the one YMove marks as the main one, else the first it has, else the exercise's own videoUrl. Null when there is no video to play (then the
 * app's other source is tried), with YMove's reason logged when it gave one.
 */
export function shapeExercise(exercise) {
  if (!exercise || typeof exercise !== 'object') return null;
  const videos = (Array.isArray(exercise.videos) ? exercise.videos : []).filter((v) => v && typeof v === 'object' && httpsUrl(v.videoUrl));
  const main = videos.find((v) => v.isPrimary) || videos[0] || null;
  const videoUrl = httpsUrl(main?.videoUrl) || httpsUrl(exercise.videoUrl);
  if (!videoUrl) {
    if (exercise.videoExcludedReason) console.warn('[getYmoveExercise] no video for this exercise:', String(exercise.videoExcludedReason).slice(0, 200));
    return null;
  }
  return {
    id: exercise.id === undefined || exercise.id === null ? '' : String(exercise.id),
    title: typeof exercise.title === 'string' ? exercise.title : '',
    videoUrl,
    imageUrl: httpsUrl(main?.thumbnailUrl) || httpsUrl(exercise.thumbnailUrl),
  };
}

// One GET to YMove: the answer as JSON, or null with the status logged (never the key, never the address with a name in it).
// `tag` is the name the log lines carry; ymoveNutrition.js asks the same way for foods and recipes.
export async function getJson({ fetchFn, apiKey, url, label, tag = 'getYmoveExercise' }) {
  let res;
  try {
    res = await fetchFn(url, { headers: { 'X-API-Key': apiKey, Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    console.warn(`[${tag}] ${label} could not be reached`);
    return null;
  }
  if (!res.ok) {
    console.warn(`[${tag}] ${label} failed`, { status: res.status });
    return null;
  }
  return res.json().catch(() => null);
}

/** Step 1: the page of exercises YMove sends for `query` (with no videos), or null when YMove could not be asked. */
export async function searchYmoveExercises({ query, apiKey, fetchFn = fetch }) {
  // includeVideos=false: the page is for choosing, and every exercise a list sends with its video counts toward the plan's monthly limit of exercises
  // (older keys send videos unless told not to). Only the one exercise fetched in step 3 counts.
  const url = `${YMOVE_BASE_URL}/exercises?search=${encodeURIComponent(query)}&pageSize=${RESULTS_ASKED_FOR}&includeVideos=false`;
  const json = await getJson({ fetchFn, apiKey, url, label: 'search' });
  if (!json) return null;
  // The list is under `data`; a bare list is read the same way, since the shape of YMove's answer could not be checked when this was written.
  const list = Array.isArray(json) ? json : json.data;
  return Array.isArray(list) ? list : [];
}

/** Step 1 and 2: the exercise of YMove's list that is the one asked for (as listed, with no video), or null. */
export async function findYmoveExercise({ query, apiKey, fetchFn = fetch }) {
  const exercise = pickExercise(query, await searchYmoveExercises({ query, apiKey, fetchFn }));
  if (!exercise) console.info('[getYmoveExercise] no matching exercise');
  return exercise;
}

/** All three steps: what the phone is sent for the exercise named `query`, or null (not found, no video, or YMove could not be asked). */
export async function lookupYmoveExercise({ query, apiKey, fetchFn = fetch }) {
  const found = await findYmoveExercise({ query, apiKey, fetchFn });
  if (!found) return null;
  const json = await getJson({ fetchFn, apiKey, url: `${YMOVE_BASE_URL}/exercises/${encodeURIComponent(String(found.id))}`, label: 'detail' });
  // The exercise is under `data`; a bare exercise is read the same way (see the list in searchYmoveExercises).
  const shaped = shapeExercise(json?.data ?? json);
  // Past the plan's monthly limit of exercises, YMove still answers but leaves the video out of exercises not fetched before, and says why.
  const warning = json?._warning?.reason ?? json?.data?._warning?.reason;
  if (!shaped && typeof warning === 'string') console.warn('[getYmoveExercise] YMove sent no video:', warning.slice(0, 100));
  return shaped;
}
