// services/ymoveService.js
//
// The demonstration video of an exercise from YMove, for the workout screen. The phone never holds YMove's key and never calls YMove: it asks the
// getYmoveExercise function (functions/src/index.js, steps in functions/src/ymoveExercise.js) with the exercise's name, and that sends back the
// video to play and its picture, or nothing.
//
// YMove's video links expire after 48 hours and its plan allows streaming only, so what comes back is used for the exercise on screen and kept
// nowhere: not in storage, not in a file, not in the person's workout. Ask again each time a workout shows the exercise.
import { callProxy } from './callProxy';

/** { videoUrl, imageUrl } from what the function sent, or null when it did not send a video the phone can play (https only). */
export function readYmoveDemo(data) {
  if (!data || typeof data !== 'object') return null;
  const url = (v) => (typeof v === 'string' && /^https:\/\/\S+$/i.test(v.trim()) ? v.trim() : null);
  const videoUrl = url(data.videoUrl);
  if (!videoUrl) return null;
  return { videoUrl, imageUrl: url(data.imageUrl) };
}

/**
 * The video of the exercise called `name`, as { videoUrl, imageUrl }, or null when YMove has no match, no video, could not be reached or the
 * function is not deployed yet. It never throws, so the caller can go on to its other source.
 */
export async function findYmoveDemo(name) {
  if (typeof name !== 'string' || !name.trim()) return null;
  try {
    return readYmoveDemo(await callProxy('getYmoveExercise', { query: name.trim() }));
  } catch (error) {
    console.warn('[ymoveService] getYmoveExercise failed:', error?.message, name);
    return null;
  }
}
