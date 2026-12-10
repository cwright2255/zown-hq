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
//   calendar_change -> moves or deletes events that are already on the Calendar (a missed session to a new day, one day of a repeat)
//   swap_exercise  -> store/programChangesStore.js: an exercise on one day of a Training Program done as another from now on (the program
//                     screens and the workout read it); the notes of that program's sessions already on the Calendar are kept in step
//   log_water      -> store/healthStore.js glasses for today (the same count the Home and Nutrition tabs show)
//   log_weight     -> store/weightLogStore.js and the profile's weight, the way the Progress tab logs it
//   log_food       -> store/nutritionStore.js food diary, as a quick add (so it earns no XP and is not kept in Recent foods)
// Each action runs on its own, so one failing does not undo or block the
// others, and the result reports exactly what did and did not happen.
import { useWorkoutStore } from '../store/workoutStore';
import { useNutritionStore } from '../store/nutritionStore';
import { useScheduleStore } from '../store/scheduleStore';
import { useGoalsStore } from '../store/goalsStore';
import { useSettingsStore } from '../store/settingsStore';
import { useHealthStore } from '../store/healthStore';
import { useWeightLogStore } from '../store/weightLogStore';
import { useUserStore } from '../store/userStore';
import { useProgramChangesStore } from '../store/programChangesStore';
import { getProgram } from '../data/workoutPrograms';
import { applyChanges, checkSwap } from '../lib/programChanges';
import { programNotesUpdates } from '../lib/programSchedule';
import { askForReminderPermission, reconcileReminders } from './calendarReminders';
import { buildEventRecords, newEventId } from '../lib/scheduleUtils';
import { formFromEvent, occursOn } from '../lib/calendarEvents';
import { localDateKey } from '../lib/localDate';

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

const pad2 = (n) => String(n).padStart(2, '0');

// Moves and deletes events the person already has. Each change is looked up again here, because the calendar may have changed since the
// card was shown: an event that is no longer there is left alone and counted, never guessed at. A day of a repeat is moved by taking it off
// the repeat and adding one event on the new day (added first, so a failure never loses the original).
async function changeCalendar(action) {
  const result = { moved: 0, removed: 0, missing: 0, failed: 0, movedEvents: [] };
  const schedule = () => useScheduleStore.getState();
  for (const c of action.changes) {
    const event = schedule().events.find((e) => e.id === c.eventId);
    const isRepeatDay = !!event && event.repeat && c.scope === 'one';
    if (!event || (isRepeatDay && !occursOn(event, c.on))) {
      result.missing += 1;
      continue;
    }
    if (c.op === 'delete') {
      if (isRepeatDay) schedule().skipOccurrence(event.id, c.on);
      else schedule().removeEvent(event.id);
      result.removed += 1;
      continue;
    }
    const target = new Date(c.toStart);
    if (!event.repeat) {
      const saved = schedule().updateEvent(event.id, { ...formFromEvent(event), date: localDateKey(target), time: `${pad2(target.getHours())}:${pad2(target.getMinutes())}` });
      if (!saved.ok) {
        result.failed += 1;
        continue;
      }
      result.movedEvents.push(saved.event);
    } else {
      const copy = {
        id: newEventId(), title: event.title, kind: event.kind, start: c.toStart, notes: event.notes, workoutId: event.workoutId,
        source: 'coach', remindMinutes: event.remindMinutes, repeat: null,
      };
      const kept = schedule().addEvents([copy]);
      if (kept.length === 0) {
        result.failed += 1;
        continue;
      }
      schedule().skipOccurrence(event.id, c.on);
      result.movedEvents.push(kept[0]);
    }
    result.moved += 1;
  }
  if (result.moved + result.removed === 0) throw new Error('none of those events could be changed');

  const wantsReminder = result.movedEvents.some(
    (e) => e.remindMinutes !== null && new Date(e.start).getTime() - e.remindMinutes * 60 * 1000 > Date.now()
  );
  let remindersBlocked = false;
  try {
    if (wantsReminder) await askForReminderPermission();
    const { blocked } = await reconcileReminders();
    remindersBlocked = blocked && wantsReminder;
  } catch (e) {
    // The calendar is already changed; only the phone's reminders could not be brought up to date.
    console.warn('[coachActions] reminders not updated:', e?.message);
  }
  return { ...result, remindersBlocked };
}

// Swaps exercises in the person's programs. Each swap is checked again here, because the program may have changed since the card was shown (a swap
// made on its screen, or by an earlier swap in this same list): one that no longer fits is left alone and counted, never guessed at. The person's
// injuries and exclusions were checked when the card was made, and they have just said yes to what it shows, so they are not checked a second time.
// The notes of that program's sessions already on the calendar list its exercises, so they are brought in step.
function swapExercises(action) {
  const result = { swapped: 0, restored: 0, skipped: 0, notes: 0, programs: [] };
  action.swaps.forEach((s) => {
    const program = getProgram(s.programId);
    const checked = program
      ? checkSwap({ program, changes: useProgramChangesStore.getState().changes, day: s.dayIndex + 1, from: s.from, to: s.to })
      : { ok: false };
    if (!checked.ok || checked.swap.original !== s.original) {
      result.skipped += 1;
      return;
    }
    useProgramChangesStore.getState().swap(s.programId, s.dayIndex, checked.swap.original, checked.swap.to);
    if (checked.swap.restores) result.restored += 1;
    else result.swapped += 1;
    if (!result.programs.some((p) => p.id === program.id)) result.programs.push({ id: program.id, title: program.title });
  });
  if (result.swapped + result.restored === 0) throw new Error('none of those swaps could be made');
  // The swap is made. Keeping the calendar's notes in step is a courtesy that must not turn a swap that happened into one reported as lost.
  result.programs.forEach((p) => {
    try {
      const mine = applyChanges(getProgram(p.id), useProgramChangesStore.getState().changes);
      result.notes += useScheduleStore.getState().setEventNotes(programNotesUpdates(mine, useScheduleStore.getState().events));
    } catch (e) {
      console.warn('[coachActions] calendar notes not refreshed:', e?.message);
    }
  });
  return result;
}

// The weight goes in the weight log and on the profile, the way the Progress tab logs it. Saving the profile to the cloud is not waited for.
async function logWeight(action, user) {
  await useWeightLogStore.getState().addLog(user?.uid, action.weightKg);
  useUserStore.getState().updateUser({ weightKg: action.weightKg });
  if (user?.uid) {
    Promise.resolve()
      .then(() => useUserStore.getState().saveProfile(user.uid))
      .catch((e) => console.warn('[coachActions] profile not saved:', e?.message));
  }
}

// Food the person says they ate, as a quick add: the numbers are the coach's estimate, so it earns no XP and is not kept in Recent foods.
function logFoods(action) {
  action.foods.forEach((f) => {
    useNutritionStore.getState().addFoodToMeal(f.date, f.meal, {
      id: 'quick-add', name: f.name, servingSize: '1 serving', calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat, quickAdd: true, source: 'ai_coach',
    });
  });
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
  const addLink = (label, route) => {
    if (!links.some((l) => l.route === route)) links.push({ label, route });
  };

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
      } else if (action.type === 'calendar_change') {
        if (!calendarOn) {
          calendarSkipped = true;
          continue;
        }
        const result = await changeCalendar(action);
        remindersBlocked = remindersBlocked || result.remindersBlocked;
        const what = [];
        if (result.moved > 0) what.push(`moved ${plural(result.moved, 'event')}`);
        if (result.removed > 0) what.push(`removed ${plural(result.removed, 'event')}`);
        const left = result.missing + result.failed;
        done.push(`${what.join(' and ')} on your calendar${left > 0 ? ` (${plural(left, 'other change')} could not be made, because the event was no longer there or could not be saved)` : ''}`);
        addLink('Open Calendar', '/calendar');
      } else if (action.type === 'swap_exercise') {
        const result = swapExercises(action);
        const what = [];
        if (result.swapped > 0) what.push(`swapped ${plural(result.swapped, 'exercise')}`);
        if (result.restored > 0) what.push(`put ${plural(result.restored, 'exercise')} back`);
        done.push(`${what.join(' and ')} in your training program${result.programs.length > 1 ? 's' : ''}${result.skipped > 0 ? ` (${plural(result.skipped, 'other swap')} could not be made, because that day had changed)` : ''}`);
        result.programs.forEach((p) => addLink(`Open ${p.title}`, `/workout/program/${p.id}`));
      } else if (action.type === 'log_water') {
        for (let i = 0; i < action.glasses; i += 1) useHealthStore.getState().addGlass(user?.uid);
        done.push(`added ${action.glasses} ${action.glasses === 1 ? 'glass' : 'glasses'} of water to today`);
        addLink('Open Nutrition', '/nutrition');
      } else if (action.type === 'log_weight') {
        await logWeight(action, user);
        done.push(`logged your weight as ${action.value} ${action.unit}`);
        addLink('Open Progress', '/progress');
      } else if (action.type === 'log_food') {
        logFoods(action);
        done.push(`logged ${plural(action.foods.length, 'food')} in your food diary as an estimate`);
        addLink('Open Nutrition', '/nutrition');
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
