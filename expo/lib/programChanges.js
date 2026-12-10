// lib/programChanges.js
//
// The changes a person makes to a Training Program (data/workoutPrograms.js) for themselves. For now there is one kind: swapping an exercise
// on one day of a program for another exercise from the app's library. The program itself is never edited; what the person changed is kept on
// its own (store/programChangesStore.js) and laid over the program wherever a screen shows it, so the program can still be put back exactly.
//
// A swap is made for a day of the program and holds for every week (the program repeats the same exercises each week; only the sets and reps
// move up). The sets and reps stay as the program has them. It is kept under the exercise the program has there:
//
//   { v: 1, swaps: { 'push-pull-legs': { '1': { 'Deadlift': 'Trap Bar Deadlift' } } } }
//                      program id        day (0 = first)   what the program has -> what the person does instead
//
// A swap back to what the program has takes the entry away, so there is nothing left of it.
//
// checkSwap says whether a swap may be made, and why not when it may not. It is what stands between the AI coach and the program, so it does not
// take the model's word for any of it: the program, the day and the exercise to leave have to be there, the new exercise has to be in the library,
// it has to train a muscle the one it replaces trains, it cannot be one of the lifts the person has ruled out or one an injury they reported rules out.
//
// Pure functions: no store, no screen.
import { WORKOUT_PROGRAMS, getProgram } from '../data/workoutPrograms';
import { findExercise, normalizeName } from './exerciseLibrary';
import { blockedBy } from './injuryRules';
import { feedbackKey } from './trainingFeedback';

export const PROGRAM_CHANGE_RULES = Object.freeze({
  version: 1,
  /** The most programs, days of a program and swaps on a day that are kept. */
  maxPrograms: 20,
  maxDays: 14,
  maxPerDay: 12,
  /** The longest exercise name kept. */
  nameMax: 80,
});

/** Patterns that are not a lift done for sets and reps; they cannot take the place of one. */
const NOT_A_LIFT = ['conditioning', 'carry'];

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const nameOk = (name) => typeof name === 'string' && name.trim() !== '' && name.length <= PROGRAM_CHANGE_RULES.nameMax;
const idOk = (id) => typeof id === 'string' && /^[a-z0-9-]{1,60}$/.test(id);
const dayKeyOk = (key) => /^\d{1,2}$/.test(String(key)) && Number(key) < PROGRAM_CHANGE_RULES.maxDays;

/** No changes at all. */
export function emptyChanges() {
  return { v: PROGRAM_CHANGE_RULES.version, swaps: {} };
}

/**
 * A state that can be trusted from whatever was read (the phone's copy, the cloud's): each entry checked, anything wrong dropped, the lists capped. An
 * exercise that is not in the library is dropped, since nothing could be shown for it. Never throws.
 */
export function sanitizeChanges(raw) {
  const out = emptyChanges();
  if (!isPlain(raw) || !isPlain(raw.swaps)) return out;
  Object.keys(raw.swaps).slice(0, PROGRAM_CHANGE_RULES.maxPrograms).forEach((programId) => {
    const days = raw.swaps[programId];
    if (!idOk(programId) || !isPlain(days)) return;
    Object.keys(days).slice(0, PROGRAM_CHANGE_RULES.maxDays).forEach((dayKey) => {
      const map = days[dayKey];
      if (!dayKeyOk(dayKey) || !isPlain(map)) return;
      const kept = {};
      Object.keys(map).forEach((original) => {
        const to = map[original];
        if (Object.keys(kept).length >= PROGRAM_CHANGE_RULES.maxPerDay) return;
        if (!nameOk(original) || !nameOk(to) || !findExercise(to) || normalizeName(original) === normalizeName(to)) return;
        kept[original] = findExercise(to).name;
      });
      if (Object.keys(kept).length === 0) return;
      if (!has(out.swaps, programId)) out.swaps[programId] = {};
      out.swaps[programId][String(Number(dayKey))] = kept;
    });
  });
  return out;
}

/** How many swaps are held, for a program or (without one) for all of them. */
export function swapCount(changes, programId) {
  const state = sanitizeChanges(changes);
  return Object.keys(state.swaps)
    .filter((id) => programId === undefined || id === programId)
    .reduce((n, id) => n + Object.values(state.swaps[id]).reduce((m, map) => m + Object.keys(map).length, 0), 0);
}

/**
 * A new state with the exercise `original` (the one the program has) on day `dayIndex` of the program done as `replacement` instead. Doing the same exercise
 * the program has takes the swap away. An exercise that is not in the library changes nothing. Never throws.
 */
export function setSwap(changes, programId, dayIndex, original, replacement) {
  const state = sanitizeChanges(changes);
  const found = findExercise(replacement);
  if (!idOk(programId) || !Number.isInteger(dayIndex) || !nameOk(original) || !found) return state;
  const day = String(dayIndex);
  if (normalizeName(original) === normalizeName(found.name) || (findExercise(original) && findExercise(original).id === found.id)) {
    return clearSwap(state, programId, dayIndex, original);
  }
  if (!has(state.swaps, programId)) state.swaps[programId] = {};
  if (!has(state.swaps[programId], day)) state.swaps[programId][day] = {};
  const map = state.swaps[programId][day];
  map[original] = found.name;
  return sanitizeChanges(state);
}

/** A new state with the swap of `original` on that day taken away. */
export function clearSwap(changes, programId, dayIndex, original) {
  const state = sanitizeChanges(changes);
  const day = String(dayIndex);
  if (!has(state.swaps, programId) || !has(state.swaps[programId], day)) return state;
  delete state.swaps[programId][day][original];
  if (Object.keys(state.swaps[programId][day]).length === 0) delete state.swaps[programId][day];
  if (Object.keys(state.swaps[programId]).length === 0) delete state.swaps[programId];
  return state;
}

/** Every swap held for a program: [{ dayIndex, original, replacement }], by day. */
export function swapsOf(changes, programId) {
  const state = sanitizeChanges(changes);
  if (!has(state.swaps, programId)) return [];
  return Object.keys(state.swaps[programId])
    .map(Number)
    .flatMap((dayIndex) => Object.keys(state.swaps[programId][String(dayIndex)]).map((original) => ({
      dayIndex, original, replacement: state.swaps[programId][String(dayIndex)][original],
    })));
}

/**
 * The program with the person's swaps laid over it: every week, the exercise the program has on that day is the one they chose, with the sets and reps
 * of the week; it carries `swappedFrom` (the exercise the program has). The program given is not changed; with no swaps for it, it comes back as it is.
 */
export function applyChanges(program, changes) {
  if (!program || !Array.isArray(program.weeks)) return program;
  const state = sanitizeChanges(changes);
  if (!has(state.swaps, program.id)) return program;
  const byDay = state.swaps[program.id];
  return {
    ...program,
    weeks: program.weeks.map((week) => ({
      ...week,
      days: (week.days || []).map((day, i) => {
        if (!has(byDay, String(i))) return day;
        const map = byDay[String(i)];
        return {
          ...day,
          exercises: (day.exercises || []).map((ex) => (has(map, ex.name) ? { ...ex, name: map[ex.name], swappedFrom: ex.name } : ex)),
        };
      }),
    })),
  };
}

/** The program by its id, or by its name when the model wrote that where the id goes ("Push Pull Powerhouse"), in any case; null when there is none. */
export function findProgram(value) {
  const key = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!key) return null;
  return WORKOUT_PROGRAMS.find((p) => p.id === key || p.title.toLowerCase() === key) || null;
}

/** The program by its id with the person's swaps on it (null when the program does not exist). */
export const personalProgram = (programId, changes) => applyChanges(getProgram(programId), changes) || null;

/** One week of the program with the person's swaps on it (null when there is no such program or week). */
export function personalWeek(programId, weekNumber, changes) {
  const program = personalProgram(programId, changes);
  return (program && Array.isArray(program.weeks) && program.weeks.find((w) => w.week === weekNumber)) || null;
}

// ---- What may be swapped ----------------------------------------------------------------------------------------------

const clean = (text) => String(text).replace(/\s+/g, ' ').trim();

/** The day of the program the person or the model means: its name ("Pull", "pull day", "Upper A"), or its place counted from 1. -1 when it is not one day. */
export function findDayIndex(program, value) {
  const days = Array.isArray(program?.weeks) && program.weeks[0] ? program.weeks[0].days || [] : [];
  if (typeof value === 'number' && Number.isInteger(value)) return value >= 1 && value <= days.length ? value - 1 : -1;
  const text = typeof value === 'string' ? clean(value).toLowerCase() : '';
  if (!text) return -1;
  const matches = (key) => days.map((d, i) => (clean(d.day).toLowerCase() === key ? i : -1)).filter((i) => i >= 0);
  let found = matches(text);
  if (found.length === 0 && /^[a-z]+ day$/.test(text)) found = matches(text.replace(/ day$/, ''));
  if (found.length === 0 && /^\d{1,2}$/.test(text)) return Number(text) >= 1 && Number(text) <= days.length ? Number(text) - 1 : -1;
  return found.length === 1 ? found[0] : -1;
}

const sameExercise = (a, b) => {
  if (normalizeName(a) !== '' && normalizeName(a) === normalizeName(b)) return true;
  const x = findExercise(a);
  const y = findExercise(b);
  return !!x && !!y && x.id === y.id;
};

const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || '');

const no = (code, note) => ({ ok: false, code, note });

/**
 * Whether the exercise `from`, on a day of the program, may be done as `to` instead.
 * @param {object} o
 * @param {object} o.program   the program as the app has it (unchanged; the person's swaps are laid on it here)
 * @param {object} [o.changes] what the person has already swapped
 * @param {string|number} o.day  the day's name, or its place counted from 1
 * @param {string} o.from      the exercise on that day now (what the person sees, which may itself be a swap)
 * @param {string} o.to        the exercise to do instead
 * @param {string[]} [o.injuries]  the injury ids the person reported (lib/injuryRules.js)
 * @param {string[]} [o.excluded]  the feedback keys of the exercises the person ruled out (lib/trainingFeedback.js excludedKeys)
 * @returns {{ ok: true, swap: object } | { ok: false, code: string, note: string }}
 *   swap  { programId, programTitle, dayIndex, dayName, original (what the program has), from (what is there now), to, restores }
 *   note  what to tell the person; code  a short word for the counts (lib/coachFeedback.js)
 */
export function checkSwap({ program, changes, day, from, to, injuries = [], excluded = [] } = {}) {
  if (!program || !Array.isArray(program.weeks) || program.weeks.length === 0) {
    return no('swap_program', "I couldn't tell which of your training programs you meant, so I haven't changed anything. Tell me which one and I'll try again.");
  }
  const title = program.title;
  const days = program.weeks[0].days || [];
  const dayIndex = findDayIndex(program, day);
  if (dayIndex < 0) {
    return no('swap_day', `I couldn't tell which day of ${title} you meant. Its days are ${list(days.map((d) => d.day))}. Which one do you want to change?`);
  }

  const shown = applyChanges(program, changes).weeks[0].days[dayIndex];
  const dayName = shown.day;
  const current = typeof from === 'string' ? shown.exercises.find((e) => sameExercise(e.name, from)) : null;
  if (!current) {
    return no('swap_from', `${typeof from === 'string' && from.trim() ? clean(from) : 'That exercise'} isn't on ${dayName} of ${title}. That day has ${list(shown.exercises.map((e) => e.name))}. Which one do you want to swap?`);
  }
  const original = current.swappedFrom || current.name;

  const wanted = typeof to === 'string' ? findExercise(to) : null;
  if (!wanted) {
    return no('swap_to', `I can only swap in exercises from the ZOWN exercise list, and I couldn't find ${typeof to === 'string' && to.trim() ? `"${clean(to).slice(0, 60)}"` : 'that exercise'} in it. Name another one and I'll try again.`);
  }
  if (sameExercise(current.name, wanted.name)) {
    return no('swap_same', `${current.name} is already what ${dayName} has, so I haven't changed it.`);
  }

  const swap = {
    programId: program.id, programTitle: title, dayIndex, dayName, original, from: current.name, to: wanted.name, restores: sameExercise(original, wanted.name),
  };
  // Doing what the program has again is always allowed: it is how a swap is undone.
  if (swap.restores) return { ok: true, swap };

  if (shown.exercises.some((e) => e !== current && sameExercise(e.name, wanted.name))) {
    return no('swap_there', `${wanted.name} is already on ${dayName} of ${title}, so I haven't swapped it in a second time. Which other exercise do you want instead?`);
  }
  if (NOT_A_LIFT.includes(wanted.pattern)) {
    return no('swap_kind', `${wanted.name} isn't a lift done for sets and reps, so it can't take the place of ${current.name} in ${title}. Which other exercise do you want instead?`);
  }
  const was = findExercise(original);
  const sameMuscle = !!was && was.primary.some((m) => wanted.primary.includes(m));
  if (!sameMuscle) {
    return no('swap_muscle', `${wanted.name} doesn't train the same muscle as ${original}, so I haven't swapped it in. I can swap in an exercise for ${was ? list(was.primary.map((m) => m.replace(/_/g, ' '))) : 'the same muscle'}.`);
  }
  if (blockedBy(wanted, injuries).length > 0) {
    return no('swap_injury', `${wanted.name} stresses an injury you told me about, so I haven't swapped it in. Which other exercise do you want instead?`);
  }
  if ((Array.isArray(excluded) ? excluded : []).includes(feedbackKey(wanted))) {
    return no('swap_excluded', `You've excluded ${wanted.name} from your workouts, so I haven't swapped it in. Which other exercise do you want instead?`);
  }
  return { ok: true, swap };
}

/** One swap for the Yes / No card. */
export function describeSwap(swap) {
  if (swap.restores) return `Put ${swap.to} back on ${swap.dayName} of ${swap.programTitle}, in place of ${swap.from}, every week`;
  return `Swap ${swap.from} for ${swap.to} on ${swap.dayName} of ${swap.programTitle}, every week (sets and reps stay)`;
}

/**
 * The exercises a swap can bring in, by the muscle they train: { muscle: [names] }. Only lifts done for sets and reps. This is what the coach is told
 * it may choose from (lib/coachCatalog.js), so it names exercises the app has.
 */
export function swapChoices(library) {
  const byMuscle = {};
  (Array.isArray(library) ? library : []).forEach((e) => {
    if (!e || NOT_A_LIFT.includes(e.pattern) || !Array.isArray(e.primary) || typeof e.name !== 'string') return;
    e.primary.forEach((m) => {
      if (!byMuscle[m]) byMuscle[m] = [];
      byMuscle[m].push(e.name);
    });
  });
  return byMuscle;
}
