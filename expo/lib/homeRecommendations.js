// lib/homeRecommendations.js
//
// The cards in the Recommended Workouts row on Home. Each one is a workout from the Community Workouts library (data/communityWorkouts.js, the same
// ones as on the Workouts tab), and tapping one saves it to My Workouts and opens it the way the Workouts tab does (lib/communityWorkouts.js).
//
// Which ones: the first few, in the order the library is written (a mix of categories on purpose), that suit the person.
//   - Level. A workout at the person's own level comes first, then easier ones; a harder one is never offered. A level the profile does not say
//     counts as beginner, the safer side (the same rule as the Today's Session engine, lib/loadRules.js levelKey).
//   - Injuries. A workout holding an exercise that one of the reported injuries rules out (lib/injuryRules.js) is left out, as the engine leaves
//     the exercise out. An exercise the library does not know cannot be checked, so its workout is left out too.
// When nothing suits, the row has no cards and says so.
//
// Also here: startFromParams, which the Today's Session screen (app/workout/session.jsx) reads its time and equipment from.
//
// Pure functions, no React and no stores: app/hq.jsx reads the profile and passes it in.
import { COMMUNITY_WORKOUTS } from '../data/communityWorkouts';
import { communityWorkoutMinutes, levelLabel } from './communityWorkouts';
import { LEVELS, findExercise } from './exerciseLibrary';
import { blockedBy } from './injuryRules';
import { levelKey } from './loadRules';
import { SESSION_RULES, EQUIPMENT_PRESETS } from './sessionPicker';

/** How many cards the row shows. */
export const HOME_CARD_COUNT = 4;

const rankOf = (level) => LEVELS.indexOf(level);

/** True when none of the workout's exercises is ruled out by the reported injuries (and every one is known to the library). */
function safeFor(workout, injuries) {
  return workout.exercises.every((e) => {
    const known = findExercise(e.name);
    return Boolean(known) && blockedBy(known, injuries).length === 0;
  });
}

/**
 * The workouts the row offers, from the Community Workouts library.
 * @param {object} args
 *   level     the profile's fitness level
 *   injuries  the profile's reported injury ids (lib/injuryRules.js)
 *   count     how many to offer (HOME_CARD_COUNT)
 * @returns {object[]} library entries, the person's own level first, then easier ones, each group in the order the library is written
 */
export function recommendedCommunityWorkouts({ level, injuries, count = HOME_CARD_COUNT } = {}) {
  const own = rankOf(levelKey(level));
  return COMMUNITY_WORKOUTS
    .map((workout, order) => ({ workout, order }))
    .filter(({ workout }) => rankOf(workout.difficulty) <= own && safeFor(workout, injuries))
    .sort((a, b) => rankOf(b.workout.difficulty) - rankOf(a.workout.difficulty) || a.order - b.order)
    .slice(0, count)
    .map(({ workout }) => workout);
}

/**
 * What the row draws, in the fields its card (app/hq.jsx WorkoutItem) reads. The words are the Workouts tab's: length and level, how many exercises,
 * what it needs; the first two exercises go under them.
 * @returns {object[]} { key, workout, title, focus, detail, equipmentLabel, preview, icon }
 */
export function buildHomeCards({ level, injuries, count } = {}) {
  return recommendedCommunityWorkouts({ level, injuries, count }).map((workout) => ({
    key: workout.slug,
    workout,
    title: workout.name,
    focus: `${communityWorkoutMinutes(workout)} min · ${levelLabel(workout.difficulty)}`,
    detail: `${workout.exercises.length} exercises`,
    equipmentLabel: workout.equipment,
    preview: workout.exercises.slice(0, 2).map((e) => e.name).join(', '),
    icon: 'clipboard-outline',
  }));
}

/**
 * The time and the equipment the Today's Session screen starts with, read back from the route's parameters: only the times and the equipment the
 * screen offers are taken, anything else is the screen's own default (`fallbackMinutes`, and a full gym).
 */
export function startFromParams(params, fallbackMinutes) {
  const p = params && typeof params === 'object' ? params : {};
  const minutes = Number(Array.isArray(p.minutes) ? p.minutes[0] : p.minutes);
  const equipment = Array.isArray(p.equipment) ? p.equipment[0] : p.equipment;
  return {
    minutes: SESSION_RULES.minutesOptions.includes(minutes) ? minutes : fallbackMinutes,
    equipment: typeof equipment === 'string' && Object.prototype.hasOwnProperty.call(EQUIPMENT_PRESETS, equipment) ? equipment : 'gym',
  };
}
