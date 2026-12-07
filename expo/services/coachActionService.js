// services/coachActionService.js
//
// Runs the actions the AI coach proposed AFTER the user tapped Yes in the
// chat (app/coach.jsx). The actions have already been validated and cleaned
// by lib/coachActions.js normalizeActions - this file only writes them to
// the app's real stores:
//   workout_plan   -> store/workoutStore.js addWorkout (shows in My Workouts)
//   schedule       -> store/scheduleStore.js (shows on the Calendar); the phone's
//                     reminders are then set from the calendar
//                     (services/calendarReminders.js)
//   schedule_program -> the same, for a Training Program's sessions on the days
//                     the person chose; asking again moves them, not repeats them
//   nutrition_plan -> store/nutritionStore.js daily targets, and each meal
//                     as a Calendar event
//   goal           -> store/goalsStore.js (shows on the Progress tab)
// Each action runs on its own, so one failing does not undo or block the
// others, and the result reports exactly what did and did not happen.
import { useWorkoutStore } from '../store/workoutStore';
import { useNutritionStore } from '../store/nutritionStore';
import { useScheduleStore } from '../store/scheduleStore';
import { useGoalsStore } from '../store/goalsStore';
import { useSettingsStore } from '../store/settingsStore';
import { askForReminderPermission, reconcileReminders } from './calendarReminders';
import { buildEventRecords } from '../lib/scheduleUtils';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const CALENDAR_LEFT_ALONE = 'I left your calendar alone because "Let the coach add to my calendar" is off in Settings.';

async function saveWorkouts(action, user, created) {
  const baseId = Date.now();
  for (let i = 0; i < action.workouts.length; i += 1) {
    const workout = action.workouts[i];
    // Unique ids: addWorkout falls back to a millisecond timestamp, which
    // would collide when several workouts are saved in one go.
    const saved = await useWorkoutStore.getState().addWorkout({ ...workout, id: `coach-${baseId}-${i}` }, user?.uid);
    created.push({ id: saved.id, name: workout.name });
  }
  return `saved ${plural(action.workouts.length, 'workout')} to My Workouts`;
}

async function addToCalendar(events, workoutIdsByName) {
  const records = buildEventRecords(events, workoutIdsByName);

  // A reminder is wanted when one of the new events has its reminder time still ahead.
  const wantsReminder = records.some(
    (r) => r.remindMinutes !== null && new Date(r.start).getTime() - r.remindMinutes * 60 * 1000 > Date.now()
  );
  // Asked now, right after the user said yes, so the prompt makes sense.
  if (wantsReminder) await askForReminderPermission();

  const kept = useScheduleStore.getState().addEvents(records);
  if (kept.length === 0 && records.length > 0) throw new Error('no event was added to the calendar');

  // Meals show on the calendar but do not buzz the phone unless the person turns a reminder on for them (a plan can hold 20+
  // meals and iOS only keeps 64 pending notifications in total); lib/scheduleUtils.js buildEventRecords sets that.
  const { scheduled, blocked } = await reconcileReminders();
  return { count: kept.length, reminders: scheduled, remindersBlocked: blocked && wantsReminder };
}

// A Training Program's sessions go on the calendar with a fixed id each, so a program put there before is moved, not added twice.
async function addProgramToCalendar(action) {
  const records = buildEventRecords(action.events);
  const wantsReminder = records.some(
    (r) => r.remindMinutes !== null && new Date(r.start).getTime() - r.remindMinutes * 60 * 1000 > Date.now()
  );
  if (wantsReminder) await askForReminderPermission();

  const result = useScheduleStore.getState().setProgramEvents(action.programId, records);
  const count = result.added + result.moved + result.same;
  if (count === 0 && result.skippedDone === 0) throw new Error('no session was added to the calendar');

  const { scheduled, blocked } = await reconcileReminders();
  return { ...result, count, reminders: scheduled, remindersBlocked: blocked && wantsReminder };
}

/**
 * @param {object[]} actions  output of normalizeActions().actions
 * @param {object} user       the signed-in user (uses user.uid)
 * @returns {Promise<{ message: string, links: {label:string, route:string}[], failures: string[] }>}
 */
export async function executeCoachActions(actions, user) {
  const done = [];
  const links = [];
  const failures = [];
  const created = [];
  let remindersBlocked = false;
  // Settings > "Let the coach add to my calendar". Checked here as well as when the proposal was made, so a proposal that was already on
  // screen when the switch was turned off still cannot put anything on the calendar.
  const calendarOn = useSettingsStore.getState().coachCanAddToCalendar !== false;
  let calendarSkipped = false;

  // Workouts first so calendar events in the same plan can link to them.
  const ordered = [...actions].sort((a, b) => (a.type === 'workout_plan' ? -1 : 0) - (b.type === 'workout_plan' ? -1 : 0));

  for (const action of ordered) {
    try {
      if (action.type === 'workout_plan') {
        done.push(await saveWorkouts(action, user, created));
        links.push({ label: 'Open My Workouts', route: '/workouts' });
      } else if (action.type === 'schedule') {
        if (!calendarOn) {
          calendarSkipped = true;
          continue;
        }
        const byName = Object.fromEntries(created.map((c) => [c.name.toLowerCase(), c.id]));
        const result = await addToCalendar(action.events, byName);
        remindersBlocked = remindersBlocked || result.remindersBlocked;
        done.push(`added ${plural(result.count, 'event')} to your calendar`);
        links.push({ label: 'Open Calendar', route: '/calendar' });
      } else if (action.type === 'schedule_program') {
        if (!calendarOn) {
          calendarSkipped = true;
          continue;
        }
        const result = await addProgramToCalendar(action);
        remindersBlocked = remindersBlocked || result.remindersBlocked;
        let line = `put ${action.programTitle} on your calendar (${plural(result.count, 'session')})`;
        const extras = [];
        if (result.moved > 0) extras.push(`${result.moved} that ${result.moved === 1 ? 'was' : 'were'} already there ${result.moved === 1 ? 'was' : 'were'} moved to the new days`);
        if (result.removed > 0) extras.push(`${plural(result.removed, 'later session')} it no longer needs ${result.removed === 1 ? 'was' : 'were'} taken off`);
        if (extras.length > 0) line += `, and ${extras.join(' and ')}`;
        done.push(line);
        if (!links.some((l) => l.route === '/calendar')) links.push({ label: 'Open Calendar', route: '/calendar' });
      } else if (action.type === 'goal') {
        let saved = 0;
        for (const goal of action.goals) {
          await useGoalsStore.getState().addGoal({ uid: user?.uid, ...goal });
          saved += 1;
        }
        done.push(`added ${plural(saved, 'goal')} to your Progress tab`);
        links.push({ label: 'Open Progress', route: '/progress' });
      } else if (action.type === 'nutrition_plan') {
        if (action.dailyGoals && Object.keys(action.dailyGoals).length > 0) {
          useNutritionStore.getState().updateDailyGoals(action.dailyGoals);
          // Marks the targets as freshly set so the automatic 14-day
          // recalculation does not immediately overwrite them.
          useNutritionStore.setState({ dailyGoalsUpdatedAt: new Date().toISOString() });
          done.push('updated your daily nutrition targets');
          links.push({ label: 'Open Nutrition', route: '/nutrition' });
        }
        if (action.meals && action.meals.length > 0 && !calendarOn) {
          calendarSkipped = true;
        } else if (action.meals && action.meals.length > 0) {
          const byName = {};
          const result = await addToCalendar(action.meals, byName);
          done.push(`added ${plural(result.count, 'meal')} to your calendar`);
          if (!links.some((l) => l.route === '/calendar')) links.push({ label: 'Open Calendar', route: '/calendar' });
        }
      }
    } catch (e) {
      console.warn('[coachActions] action failed:', action.type, e?.message);
      failures.push(action.type);
    }
  }

  let message;
  if (done.length > 0) {
    const joined = done.length > 1 ? `${done.slice(0, -1).join(', ')} and ${done[done.length - 1]}` : done[0];
    message = `Done - I ${joined}.`;
    if (calendarSkipped) message += ` ${CALENDAR_LEFT_ALONE}`;
    if (remindersBlocked) {
      message += ' Notifications are off for ZOWN, so there will be no reminder pings; turn them on in your phone settings if you want them.';
    }
    if (failures.length > 0) {
      message += ` Something went wrong with ${failures.length === 1 ? 'one part' : 'some parts'}, so that part was not saved.`;
    }
  } else if (calendarSkipped && failures.length === 0) {
    message = `I didn't add anything. ${CALENDAR_LEFT_ALONE} You can turn it on there and ask me again.`;
  } else {
    message = "Sorry, I couldn't save that. Nothing was changed - please try again.";
  }
  return { message, links, failures };
}
