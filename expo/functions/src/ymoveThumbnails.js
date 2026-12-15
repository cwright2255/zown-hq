// functions/src/ymoveThumbnails.js
//
// The pictures of exercises from YMove's exercise API, for the places in the app that showed a grey box where a picture belongs (the tiles on the Workouts
// tab, the exercises of a workout, the Next Moves cards): the app asks getYmoveThumbnails (index.js) with exercise names and gets back, for each, the address
// of a picture or "none".
//
// One request to YMove per name, and no more: GET /exercises?search=<name>&includeVideos=false (ymoveExercise.js, step 1) and the exercise that really is the
// one asked for, by the same strict match as the videos use: a picture of the wrong exercise is as wrong as a wrong video. YMove sends thumbnails with every
// exercise it lists, videos or not, and a list without videos counts nothing toward the plan's monthly limit of exercises. YMove's thumbnail addresses are
// static, carry no token and are meant to be kept, so the phone keeps them (services/exerciseThumbs.js); no video address is looked at or sent from here.
//
// The key is the same secret as the videos' (YMOVE_API_KEY), never in the app and never logged.
import { searchYmoveExercises, pickExercise, httpsUrl } from './ymoveExercise.js';

/** The most names one call may ask about: a few requests to YMove in one call, so that the call is over before the phone gives up on it. */
export const MOST_NAMES = 10;
/** The longest name taken (as the exercise videos' lookup does). */
export const LONGEST_NAME = 120;
/** How many requests to YMove run at once: YMove refuses requests that come too fast. */
export const REQUESTS_AT_ONCE = 2;

/**
 * The names to ask about, from what the phone sent: a list of text, each trimmed and none empty, each name once. null when there is nothing to ask about or
 * the list is not a list or has more than MOST_NAMES names; a name longer than LONGEST_NAME is left out.
 */
export function thumbnailNames(raw) {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MOST_NAMES) return null;
  const names = [...new Set(raw
    .filter((n) => typeof n === 'string')
    .map((n) => n.trim())
    .filter((n) => n && n.length <= LONGEST_NAME))];
  return names.length > 0 ? names : null;
}

/**
 * What is sent back for one exercise of YMove's list: { square, landscape, portrait }, the addresses of its picture cut each way (a cut it lacks is the
 * picture as it is, when it has that), or null when it has no picture at all.
 */
export function shapeThumbnails(exercise) {
  if (!exercise || typeof exercise !== 'object') return null;
  const cuts = exercise.thumbnails && typeof exercise.thumbnails === 'object' ? exercise.thumbnails : {};
  const plain = httpsUrl(cuts.default) || httpsUrl(exercise.thumbnailUrl) || httpsUrl(cuts.original);
  const shaped = {
    square: httpsUrl(cuts.square) || plain,
    landscape: httpsUrl(cuts.landscape) || plain,
    portrait: httpsUrl(cuts.portrait) || plain,
  };
  return shaped.square || shaped.landscape || shaped.portrait ? shaped : null;
}

/**
 * The pictures for `names`: { [name]: { square, landscape, portrait } | null }. null means YMove was asked and has no exercise by that name (or none with a
 * picture). A name that is missing from the answer could not be asked (YMove refused or could not be reached), so the app asks about it again later and does
 * not keep "none" for it.
 */
export async function lookupYmoveThumbnails({ names, apiKey, fetchFn = fetch, concurrency = REQUESTS_AT_ONCE }) {
  const answer = {};
  const waiting = [...names];
  const work = async () => {
    while (waiting.length > 0) {
      const name = waiting.shift();
      const list = await searchYmoveExercises({ query: name, apiKey, fetchFn });
      if (list === null) continue;
      const found = pickExercise(name, list);
      answer[name] = found ? shapeThumbnails(found) : null;
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, waiting.length) }, work));
  return answer;
}
