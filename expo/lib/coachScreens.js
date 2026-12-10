// lib/coachScreens.js
//
// Where the AI coach may send the person: a short, fixed list of screens in the app, and one day of a Training Program. The model names a screen
// ("open_screen" in lib/coachActions.js); this turns it into a button the person taps (a label and a route). Nothing is ever opened by the model: the
// button is only shown, and opening a screen changes nothing. A workout is never started from here either: "start today's session" opens the screen
// the person taps Start on.
//
// The list is closed. A screen that is not on it, a program that is not the app's, or a week or day the program does not have is left off, and the
// person is told why, so a route the model made up never reaches the navigator.
//
// Pure functions: no store, no screen.
import { findDayIndex, findProgram } from './programChanges';
import { nextProgramSession, programProgress } from './trainingProgramProgress';

/** The most buttons one reply can carry. */
export const MAX_OPENS = 3;

/** The screens that can be opened by name. */
export const COACH_SCREENS = Object.freeze({
  calendar: { route: '/calendar', label: 'Open Calendar' },
  nutrition: { route: '/nutrition', label: 'Open Nutrition' },
  progress: { route: '/progress', label: 'Open Progress' },
  health: { route: '/health', label: 'Open Health' },
  workouts: { route: '/workouts', label: 'Open My Workouts' },
  recipes: { route: '/recipes', label: 'Open Recipes' },
  todays_session: { route: '/workout/session', label: "Open Today's Session" },
});

const ALIASES = { my_workouts: 'workouts', today_session: 'todays_session' };

/** The program screen: where a program's weeks are. */
export const programRoute = (programId) => `/workout/program/${programId}`;

/** One day of a program, the screen that has Start Session on it. */
export const programSessionRoute = (programId, week, dayIndex) => `/workout/program/session/${programId}-w${week}-d${dayIndex}`;

const problem = (code, note) => ({ problem: { code, note } });

function screenKey(value) {
  if (typeof value !== 'string') return '';
  const key = value.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return Object.prototype.hasOwnProperty.call(ALIASES, key) ? ALIASES[key] : key;
}

const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || '');

/**
 * What one open_screen action from the coach comes to.
 * @param {object} raw  { screen, programId, week, day }
 * @param {object} [o]
 * @param {object[]} [o.completedWorkouts]  the finished workouts (where the person is in a program)
 * @returns {{ link?: {label: string, route: string}, problem?: {code: string, note: string}, dropped?: number }}
 */
export function resolveOpenScreen(raw, { completedWorkouts = [] } = {}) {
  if (!raw || typeof raw !== 'object' || typeof raw.screen !== 'string' || raw.screen.trim() === '') return { dropped: 1 };
  const key = screenKey(raw.screen);

  if (Object.prototype.hasOwnProperty.call(COACH_SCREENS, key)) {
    const { route, label } = COACH_SCREENS[key];
    return { link: { label, route } };
  }
  if (key !== 'program' && key !== 'program_session') {
    return problem('open_unknown', "I can't open that screen from here, but you can find it in the app.");
  }

  const program = findProgram(raw.programId);
  if (!program) {
    return problem('open_program', "I couldn't tell which of your training programs you meant, so I haven't opened anything. Tell me which one and I'll try again.");
  }
  if (key === 'program') return { link: { label: `Open ${program.title}`, route: programRoute(program.id) } };

  const days = (program.weeks[0] && program.weeks[0].days) || [];
  const hasValue = (v) => v !== undefined && v !== null && v !== '';
  let week;
  let dayIndex;
  if (!hasValue(raw.week) && !hasValue(raw.day)) {
    // The next session they have not done; with the program finished, the program itself.
    const next = nextProgramSession(program, completedWorkouts);
    if (!next) return { link: { label: `Open ${program.title}`, route: programRoute(program.id) } };
    ({ week, dayIndex } = next);
  } else {
    week = hasValue(raw.week) ? Number(raw.week) : Math.max(1, programProgress(program, completedWorkouts).week);
    if (!Number.isInteger(week) || week < 1 || week > program.weeks.length) {
      return problem('open_week', `${program.title} runs ${program.weeks.length} weeks, so there is no week ${hasValue(raw.week) ? String(raw.week).slice(0, 12) : '?'} to open. Which week do you want?`);
    }
    dayIndex = hasValue(raw.day) ? findDayIndex(program, raw.day) : -1;
    if (dayIndex < 0) {
      return problem('open_day', `I couldn't tell which day of ${program.title} you meant. Its days are ${list(days.map((d) => d.day))}. Which one do you want to open?`);
    }
  }
  const dayName = program.weeks.find((w) => w.week === week).days[dayIndex].day;
  return { link: { label: `Open ${program.title}: ${dayName}, Week ${week}`, route: programSessionRoute(program.id, week, dayIndex) } };
}
