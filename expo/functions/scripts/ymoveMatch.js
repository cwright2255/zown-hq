// functions/scripts/ymoveMatch.js
//
// Before the app is updated to play YMove's videos: how many of the exercises the app shows does YMove have, under a name the lookup accepts?
// Asks YMove's search about every exercise name in the app (the exercise library, the training programs and the community workouts) with the
// same code the cloud function uses, and prints what matched, what matched only by the looser rule, and what did not, with what YMove called it.
// Search only: no video is fetched, so nothing counts toward the plan's monthly limit of exercises.
//
// Run from expo/functions, with the key in this terminal only (it is not printed and goes nowhere but YMove):
//   export YMOVE_API_KEY="ym_..."
//   node scripts/ymoveMatch.js
// Options: --limit=20 (the first 20 names, to try it), --names="Push-Up,Lat Pulldown" (only these).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { searchYmoveExercises } from '../src/ymoveExercise.js';
import { collectNames, matchAll, formatReport } from './ymoveMatchReport.js';

const apiKey = process.env.YMOVE_API_KEY;
if (!apiKey) {
  console.error('YMOVE_API_KEY is not set in this terminal. Run: export YMOVE_API_KEY="ym_..." and then this again.');
  process.exit(2);
}

const options = { limit: 0, names: [] };
for (const arg of process.argv.slice(2)) {
  const [name, value] = arg.split(/=(.*)/s);
  if (name === '--limit' && /^\d+$/.test(value || '')) options.limit = Number(value);
  else if (name === '--names' && value) options.names = value.split(',').map((n) => n.trim()).filter(Boolean);
  else {
    console.error(`Unknown option: ${arg}`);
    process.exit(2);
  }
}

// The app's own data files: plain lists, no imports, so Node reads them as they are.
const here = path.dirname(fileURLToPath(import.meta.url));
const load = (file) => import(pathToFileURL(path.join(here, '..', '..', 'data', file)).href);
const [{ EXERCISE_LIBRARY }, { WORKOUT_PROGRAMS }, { COMMUNITY_WORKOUTS }] = await Promise.all([load('exerciseLibrary.js'), load('workoutPrograms.js'), load('communityWorkouts.js')]);

let names = options.names.length > 0 ? options.names : collectNames({ library: EXERCISE_LIBRARY, programs: WORKOUT_PROGRAMS, community: COMMUNITY_WORKOUTS });
if (options.limit > 0) names = names.slice(0, options.limit);
console.log(`Asking YMove's search about ${names.length} exercise names...`);

const results = await matchAll({ names, search: (query) => searchYmoveExercises({ query, apiKey }) });
console.log('');
formatReport(results).forEach((line) => console.log(line));
