// lib/stretchRoutines.js
//
// What the Stretch & Mobility screens and the timed player (components/StretchPlayer.jsx) need from data/stretchRoutines.js: finding a
// routine, the areas and length it covers, the filters, and the list of timed steps a routine plays. Pure functions and constants: no
// screen, no store, no clock. The player keeps the clock; locate() below says which step a given number of milliseconds into a routine is.

import { STRETCHES, STRETCH_ROUTINES, STRETCH_AREAS } from '@/data/stretchRoutines';

/** Time to get into position before each stretch, in seconds. The first one is "Get ready". */
export const PREP_SECONDS = 6;

/** Time to change sides between the two sides of a stretch, in seconds. */
export const SWITCH_SECONDS = 4;

/** The first side done and then the second. */
export const SIDES = ['left', 'right'];

/** Focus chips: every routine, then those that include work for one area, then those that cover all four. */
export const FOCUS_CHOICES = [
  { id: 'all', label: 'All' },
  ...STRETCH_AREAS,
  { id: 'full', label: 'Full body' },
];

/** Length chips. min and max are whole minutes, both counted in. */
export const TIME_CHOICES = [
  { id: 'any', label: 'Any length' },
  { id: 'short', label: 'Up to 5 min', max: 5 },
  { id: 'medium', label: '6 to 10 min', min: 6, max: 10 },
  { id: 'long', label: '11 min or more', min: 11 },
];

const stretchIndex = new Map(STRETCHES.map((s) => [s.id, s]));
const routineIndex = new Map(STRETCH_ROUTINES.map((r) => [r.id, r]));

/** One stretch, or undefined. */
export function stretchById(id) {
  return stretchIndex.get(id);
}

/** One routine, or undefined. */
export function routineById(id) {
  return routineIndex.get(id);
}

/** Every routine, in the order the screens show them. */
export function allRoutines() {
  return STRETCH_ROUTINES;
}

/** A routine's stretches in order, as the full entries. An id that is not a stretch is left out. */
export function routineStretches(routine) {
  if (!routine || !Array.isArray(routine.stretches)) return [];
  return routine.stretches.map(stretchById).filter(Boolean);
}

/** The ids of the areas a routine works, in the order STRETCH_AREAS lists them. */
export function routineAreas(routine) {
  const used = new Set();
  routineStretches(routine).forEach((s) => s.areas.forEach((a) => used.add(a)));
  return STRETCH_AREAS.map((a) => a.id).filter((id) => used.has(id));
}

/** The line under a routine's name that says where it works: "Legs, hips and back", or "Full body" when it works every area. */
export function areasLabel(routine) {
  const ids = routineAreas(routine);
  if (ids.length === 0) return '';
  if (ids.length === STRETCH_AREAS.length) return 'Full body';
  const names = ids.map((id) => STRETCH_AREAS.find((a) => a.id === id).label.toLowerCase());
  if (names.length === 1) return names[0].charAt(0).toUpperCase() + names[0].slice(1);
  const last = names.pop();
  const text = `${names.join(', ')} and ${last}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The steps a routine plays, in order. Each stretch is a "prep" step (get into position, with the stretch's name and instructions shown
 * so there is time to read them), then a "work" step, or two (left then right) with a "switch" step between them.
 * Every step: { key, phase: 'prep' | 'work' | 'switch', seconds, stretchId, name, kind, cue, how, side: 'left' | 'right' | null,
 * perSide, stretchIndex (from 0), stretchCount }.
 */
export function buildTimeline(routine) {
  const stretches = routineStretches(routine);
  const steps = [];
  stretches.forEach((s, i) => {
    const base = {
      stretchId: s.id, name: s.name, kind: s.kind, cue: s.cue, how: s.how, perSide: !!s.perSide,
      stretchIndex: i, stretchCount: stretches.length,
    };
    steps.push({ ...base, key: `${s.id}-prep`, phase: 'prep', seconds: PREP_SECONDS, side: s.perSide ? SIDES[0] : null });
    if (s.perSide) {
      steps.push({ ...base, key: `${s.id}-${SIDES[0]}`, phase: 'work', seconds: s.seconds, side: SIDES[0] });
      steps.push({ ...base, key: `${s.id}-switch`, phase: 'switch', seconds: SWITCH_SECONDS, side: SIDES[1] });
      steps.push({ ...base, key: `${s.id}-${SIDES[1]}`, phase: 'work', seconds: s.seconds, side: SIDES[1] });
    } else {
      steps.push({ ...base, key: `${s.id}-work`, phase: 'work', seconds: s.seconds, side: null });
    }
  });
  return steps;
}

/** How long a list of steps takes, in seconds. */
export function timelineSeconds(timeline) {
  return (Array.isArray(timeline) ? timeline : []).reduce((sum, step) => sum + step.seconds, 0);
}

/** How long a routine takes from start to finish, in seconds. */
export function routineSeconds(routine) {
  return timelineSeconds(buildTimeline(routine));
}

/** How long a routine takes, in whole minutes (at least 1), counting the time to get into position and to change sides. */
export function routineMinutes(routine) {
  const seconds = routineSeconds(routine);
  return seconds === 0 ? 0 : Math.max(1, Math.round(seconds / 60));
}

/** The routines that match a focus choice and a length choice (ids from FOCUS_CHOICES and TIME_CHOICES; anything else counts as "all"). */
export function routinesFor({ focus = 'all', time = 'any' } = {}) {
  const length = TIME_CHOICES.find((t) => t.id === time) || TIME_CHOICES[0];
  return STRETCH_ROUTINES.filter((routine) => {
    const areas = routineAreas(routine);
    if (focus === 'full') {
      if (areas.length !== STRETCH_AREAS.length) return false;
    } else if (STRETCH_AREAS.some((a) => a.id === focus) && !areas.includes(focus)) {
      return false;
    }
    const minutes = routineMinutes(routine);
    if (length.min !== undefined && minutes < length.min) return false;
    if (length.max !== undefined && minutes > length.max) return false;
    return true;
  });
}

/** When each step starts, in milliseconds from the start of the routine. */
export function stepStartsMs(timeline) {
  let at = 0;
  return (Array.isArray(timeline) ? timeline : []).map((step) => {
    const start = at;
    at += step.seconds * 1000;
    return start;
  });
}

/**
 * Where a routine is `elapsedMs` milliseconds after it started: { index, intoMs, remainingMs, done }.
 * `index` is the step, `intoMs` how far into it, `remainingMs` how much of it is left. Past the end, or for no steps, it is done:
 * index is the number of steps, and nothing is left. Before the start it is the start.
 */
export function locate(timeline, elapsedMs) {
  const steps = Array.isArray(timeline) ? timeline : [];
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  let start = 0;
  for (let index = 0; index < steps.length; index += 1) {
    const length = steps[index].seconds * 1000;
    if (elapsed < start + length) return { index, intoMs: elapsed - start, remainingMs: start + length - elapsed, done: false };
    start += length;
  }
  return { index: steps.length, intoMs: 0, remainingMs: 0, done: true };
}

/** The words said when a step starts, or '' for a step that says nothing. */
export function spokenLine(step) {
  if (!step) return '';
  if (step.phase === 'prep') {
    const lead = step.stretchIndex === 0 ? 'Get ready.' : 'Up next.';
    const side = step.perSide ? ' Left side first.' : '';
    return `${lead} ${step.name}.${side} ${step.cue}`;
  }
  if (step.phase === 'switch') return 'Switch sides.';
  const side = step.side ? `${sideLabel(step)}. ` : '';
  return `${side}${step.kind === 'move' ? 'Move slowly.' : 'Hold.'}`;
}

/** What the person is asked to do, as the small label above the clock: "Get ready", "Up next", "Hold", "Move" or "Switch sides". */
export function phaseLabel(step) {
  if (!step) return '';
  if (step.phase === 'prep') return step.stretchIndex === 0 ? 'Get ready' : 'Up next';
  if (step.phase === 'switch') return 'Switch sides';
  return step.kind === 'move' ? 'Move' : 'Hold';
}

/** "Left side" or "Right side" for a step on one side, '' for the rest. */
export function sideLabel(step) {
  if (!step || !step.side) return '';
  return `${step.side === 'left' ? 'Left' : 'Right'} side`;
}

/** How long a stretch lasts, as the routine page says it: "30 sec each side", "40 sec". */
export function holdLabel(stretch) {
  if (!stretch) return '';
  return `${stretch.seconds} sec${stretch.perSide ? ' each side' : ''}`;
}

/**
 * Where the "stretch" button on the finished screen goes, by what was just finished ('run', 'hike' or anything else for a workout):
 * { route, label }. A run and a hike open the routine for tired legs; a workout opens the list, since it is not known what was worked.
 */
export function coolDownLink(type) {
  if (type === 'run') return { route: '/workout/stretch/after-a-run', label: 'Stretch after your run' };
  if (type === 'hike') return { route: '/workout/stretch/after-leg-day', label: 'Stretch your legs' };
  return { route: '/workout/stretch', label: 'Cool down with a stretch' };
}
