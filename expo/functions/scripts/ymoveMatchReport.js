// functions/scripts/ymoveMatchReport.js
//
// The parts of the YMove match check (ymoveMatch.js) that need no network: which exercise names the app asks YMove about, how a list of answers
// becomes "matched" and "not matched", and the report. The check is for answering one question before the app is updated: for the exercises the
// app really shows, how many does YMove have under a name the lookup (ymoveExercise.js) accepts, and for the ones it does not, what does YMove call them.
import { matchScore, pickExercise } from '../src/ymoveExercise.js';

/**
 * Every exercise name the workout screen can ask about, each once (not counting case): the exercise library's, then the names in the training
 * programs, then the ones in the community workouts.
 * @param {{ library?: { name: string }[], programs?: object[], community?: object[] }} data
 */
export function collectNames({ library = [], programs = [], community = [] } = {}) {
  const names = [];
  const seen = new Set();
  const add = (name) => {
    const clean = typeof name === 'string' ? name.trim() : '';
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      names.push(clean);
    }
  };
  library.forEach((e) => add(e && e.name));
  programs.forEach((p) => (p.weeks || []).forEach((w) => (w.days || []).forEach((d) => (d.exercises || []).forEach((e) => add(e && e.name)))));
  community.forEach((c) => (c.exercises || []).forEach((e) => add(e && e.name)));
  return names;
}

/**
 * Asks about every name, `concurrency` at a time, and says how each came out. `search(name)` gives YMove's list for the name, or null when YMove could
 * not be asked. Stops asking after `giveUpAfter` failures in a row (a wrong key or a limit reached would fail every name the same way).
 * @returns {Promise<{ name: string, status: 'exact'|'looser'|'miss'|'not-asked', title?: string, nearest?: string[] }[]>}
 */
export async function matchAll({ names, search, concurrency = 3, giveUpAfter = 5 }) {
  const results = new Array(names.length);
  let next = 0;
  let failuresInARow = 0;
  const worker = async () => {
    while (next < names.length && failuresInARow < giveUpAfter) {
      const index = next;
      next += 1;
      const name = names[index];
      const list = await search(name);
      if (list === null) {
        failuresInARow += 1;
        results[index] = { name, status: 'not-asked' };
        continue;
      }
      failuresInARow = 0;
      const picked = pickExercise(name, list);
      if (picked) {
        results[index] = { name, status: matchScore(name, picked) === 3 ? 'exact' : 'looser', title: String(picked.title) };
      } else {
        results[index] = { name, status: 'miss', nearest: list.slice(0, 3).map((e) => String(e && e.title)) };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  // names never reached because the check gave up
  return names.map((name, i) => results[i] || { name, status: 'not-asked' });
}

/** The report, as lines of text. */
export function formatReport(results) {
  const by = (status) => results.filter((r) => r.status === status);
  const exact = by('exact');
  const looser = by('looser');
  const miss = by('miss');
  const notAsked = by('not-asked');
  const asked = results.length - notAsked.length;
  const matched = exact.length + looser.length;
  const lines = [`Matched ${matched} of ${asked} exercise names asked about (${exact.length} with the same name, ${looser.length} by the looser rule).`];
  if (asked > 0) lines.push(`That is ${Math.round((matched / asked) * 100)}%. The names that did not match fall back to the app's other video source.`);
  if (notAsked.length > 0) {
    lines.push('', `NOT ASKED: ${notAsked.length} names, because YMove refused or could not be reached (the lines above say the status). A wrong key, a plan limit or no network does this.`);
  }
  if (looser.length > 0) {
    lines.push('', 'Matched by the looser rule (the title leaves the equipment out and YMove lists it): look these over, a wrong one is a wrong video.');
    looser.forEach((r) => lines.push(`  ${r.name}  ->  ${r.title}`));
  }
  if (miss.length > 0) {
    lines.push('', 'No match (what YMove sent first for the name, up to three):');
    miss.forEach((r) => lines.push(`  ${r.name}  ->  ${r.nearest.length ? r.nearest.join(' | ') : 'nothing'}`));
  }
  lines.push('', 'Search only: no video was fetched, so none of this counted toward the monthly limit of exercises.');
  return lines;
}
