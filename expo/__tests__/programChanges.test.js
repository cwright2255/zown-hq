// The changes a person makes to a Training Program for themselves (lib/programChanges.js): what is kept, how it is laid over the program, and the rules a
// swap has to pass before the AI coach or a screen may make it.
import {
  PROGRAM_CHANGE_RULES, emptyChanges, sanitizeChanges, swapCount, setSwap, clearSwap, swapsOf, applyChanges, personalProgram, personalWeek, findProgram, findDayIndex,
  checkSwap, describeSwap, swapChoices,
} from '../lib/programChanges';
import { WORKOUT_PROGRAMS, getProgram } from '../data/workoutPrograms';
import { LIBRARY, findExercise } from '../lib/exerciseLibrary';
import { feedbackKey } from '../lib/trainingFeedback';

const ppl = getProgram('push-pull-legs'); // Push, Pull, Legs
const split = getProgram('upper-lower-strength'); // Upper A, Lower A, Upper B, Lower B
const swapped = (programId, day, original, replacement, from = emptyChanges()) => setSwap(from, programId, day, original, replacement);
const names = (day) => day.exercises.map((e) => e.name);

describe('what is kept', () => {
  it('starts with nothing', () => {
    expect(emptyChanges()).toEqual({ v: 1, swaps: {} });
    expect(swapCount(emptyChanges())).toBe(0);
  });

  it('keeps a swap under the program, the day (counted from 0) and the exercise the program has there', () => {
    expect(swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown')).toEqual({ v: 1, swaps: { 'push-pull-legs': { 1: { 'Pull-Up': 'Lat Pulldown' } } } });
  });

  it('writes the exercise the way the library does, whatever the person or the model called it', () => {
    expect(swapped('push-pull-legs', 1, 'Pull-Up', 'lat pull-down').swaps['push-pull-legs'][1]).toEqual({ 'Pull-Up': 'Lat Pulldown' });
  });

  it('takes the swap away when the program\'s own exercise is chosen again, and leaves nothing behind', () => {
    const one = swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    expect(setSwap(one, 'push-pull-legs', 1, 'Pull-Up', 'Pull-Up')).toEqual(emptyChanges());
    expect(setSwap(one, 'push-pull-legs', 1, 'Pull-Up', 'pullup')).toEqual(emptyChanges());
    expect(clearSwap(one, 'push-pull-legs', 1, 'Pull-Up')).toEqual(emptyChanges());
  });

  it('keeps the other swaps when one is taken away, and counts them', () => {
    const two = swapped('push-pull-legs', 1, 'Barbell Curl', 'Dumbbell Curl', swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown'));
    expect(swapCount(two)).toBe(2);
    expect(clearSwap(two, 'push-pull-legs', 1, 'Pull-Up').swaps['push-pull-legs'][1]).toEqual({ 'Barbell Curl': 'Dumbbell Curl' });
    const other = swapped('upper-lower-strength', 0, 'Lat Pulldown', 'Pull-Up', two);
    expect(swapCount(other)).toBe(3);
    expect(swapCount(other, 'push-pull-legs')).toBe(2);
    expect(swapCount(other, 'upper-lower-strength')).toBe(1);
    expect(swapCount(other, 'full-body-foundations')).toBe(0);
    expect(clearSwap(other, 'upper-lower-strength', 0, 'Lat Pulldown').swaps).not.toHaveProperty('upper-lower-strength');
  });

  it('changes nothing for an exercise that is not in the library, a program or day that cannot be, or a name that is not text', () => {
    const base = swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    expect(setSwap(base, 'push-pull-legs', 1, 'Barbell Curl', 'Imaginary Curl')).toEqual(base);
    expect(setSwap(base, 'Push Pull', 1, 'Barbell Curl', 'Dumbbell Curl')).toEqual(base);
    expect(setSwap(base, 'push-pull-legs', 1.5, 'Barbell Curl', 'Dumbbell Curl')).toEqual(base);
    expect(setSwap(base, 'push-pull-legs', 99, 'Barbell Curl', 'Dumbbell Curl')).toEqual(base);
    expect(setSwap(base, 'push-pull-legs', 1, '', 'Dumbbell Curl')).toEqual(base);
    expect(setSwap(base, 'push-pull-legs', 1, 42, 'Dumbbell Curl')).toEqual(base);
    expect(setSwap(base, 'push-pull-legs', 1, 'Barbell Curl', null)).toEqual(base);
    expect(clearSwap(base, 'push-pull-legs', 2, 'Pull-Up')).toEqual(base);
    expect(clearSwap(base, 'nothing', 1, 'Pull-Up')).toEqual(base);
  });

  it('does not keep more than a day can hold', () => {
    let state = emptyChanges();
    const originals = Array.from({ length: PROGRAM_CHANGE_RULES.maxPerDay + 3 }, (_, i) => `Original ${i}`);
    originals.forEach((o) => { state = setSwap(state, 'push-pull-legs', 0, o, 'Lat Pulldown'); });
    expect(Object.keys(state.swaps['push-pull-legs'][0])).toHaveLength(PROGRAM_CHANGE_RULES.maxPerDay);
    // one already there can still be changed
    expect(setSwap(state, 'push-pull-legs', 0, 'Original 0', 'Pull-Up').swaps['push-pull-legs'][0]['Original 0']).toBe('Pull-Up');
  });

  it('lists the swaps of a program by day', () => {
    const state = swapped('push-pull-legs', 2, 'Calf Raise', 'Seated Calf Raise', swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown'));
    expect(swapsOf(state, 'push-pull-legs')).toEqual([
      { dayIndex: 1, original: 'Pull-Up', replacement: 'Lat Pulldown' },
      { dayIndex: 2, original: 'Calf Raise', replacement: 'Seated Calf Raise' },
    ]);
    expect(swapsOf(state, 'upper-lower-strength')).toEqual([]);
    expect(swapsOf(null, 'push-pull-legs')).toEqual([]);
  });
});

describe('what is trusted when it is read back', () => {
  it('gives an empty state for anything that is not a state', () => {
    [undefined, null, 5, 'swaps', [], {}, { swaps: null }, { swaps: [] }, { swaps: 'x' }].forEach((raw) => expect(sanitizeChanges(raw)).toEqual(emptyChanges()));
  });

  it('keeps a good state as it is', () => {
    const good = swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    expect(sanitizeChanges(good)).toEqual(good);
    expect(sanitizeChanges(JSON.parse(JSON.stringify(good)))).toEqual(good);
  });

  it('leaves out what is wrong, entry by entry, and keeps the rest', () => {
    const raw = {
      v: 99,
      swaps: {
        'push-pull-legs': {
          1: { 'Pull-Up': 'Lat Pulldown', 'Barbell Curl': 'Not An Exercise', 'Hammer Curl': 'Hammer Curl', 'Face Pull': 7, '': 'Lat Pulldown', Deadlift: '' },
          x: { 'Pull-Up': 'Lat Pulldown' },
          99: { 'Pull-Up': 'Lat Pulldown' },
          2: 'nope',
          0: {},
        },
        'Bad Id!': { 0: { 'Bench Press': 'Dumbbell Bench Press' } },
        'upper-lower-strength': 'nope',
        '__proto__': { 0: { 'Bench Press': 'Dumbbell Bench Press' } },
      },
    };
    expect(sanitizeChanges(raw)).toEqual({ v: 1, swaps: { 'push-pull-legs': { 1: { 'Pull-Up': 'Lat Pulldown' } } } });
  });

  it('drops a name that is too long, and an original named __proto__, and does not let either reach the object\'s own behaviour', () => {
    const long = 'x'.repeat(PROGRAM_CHANGE_RULES.nameMax + 1);
    const raw = JSON.parse(`{"swaps":{"push-pull-legs":{"1":{"${long}":"Lat Pulldown","__proto__":"Lat Pulldown","Pull-Up":"Lat Pulldown"}}}}`);
    const state = sanitizeChanges(raw);
    expect(state.swaps['push-pull-legs'][1]).toEqual({ 'Pull-Up': 'Lat Pulldown' });
    expect(Object.getPrototypeOf(state.swaps['push-pull-legs'][1])).toBe(Object.prototype);
    expect({}.polluted).toBeUndefined();
  });

  it('caps the programs, the days and the swaps on a day', () => {
    const swaps = {};
    for (let p = 0; p < PROGRAM_CHANGE_RULES.maxPrograms + 5; p += 1) {
      const days = {};
      for (let d = 0; d < PROGRAM_CHANGE_RULES.maxDays + 3; d += 1) {
        const map = {};
        for (let i = 0; i < PROGRAM_CHANGE_RULES.maxPerDay + 4; i += 1) map[`Original ${i}`] = 'Lat Pulldown';
        days[d] = map;
      }
      swaps[`program-${p}`] = days;
    }
    const state = sanitizeChanges({ swaps });
    expect(Object.keys(state.swaps)).toHaveLength(PROGRAM_CHANGE_RULES.maxPrograms);
    const first = state.swaps['program-0'];
    expect(Object.keys(first)).toHaveLength(PROGRAM_CHANGE_RULES.maxDays);
    expect(Object.keys(first[0])).toHaveLength(PROGRAM_CHANGE_RULES.maxPerDay);
  });

  it('writes the day without leading zeros and does not mind how it was written', () => {
    const state = sanitizeChanges({ swaps: { 'push-pull-legs': { '01': { 'Pull-Up': 'Lat Pulldown' } } } });
    expect(state.swaps['push-pull-legs']).toEqual({ 1: { 'Pull-Up': 'Lat Pulldown' } });
  });
});

describe('laying the changes over a program', () => {
  it('hands back the program itself when it has no swaps', () => {
    expect(applyChanges(ppl, emptyChanges())).toBe(ppl);
    expect(applyChanges(ppl, null)).toBe(ppl);
    expect(applyChanges(ppl, swapped('upper-lower-strength', 0, 'Lat Pulldown', 'Pull-Up'))).toBe(ppl);
  });

  it('puts the exercise on that day in every week, with the sets and reps of the week, and says what it was', () => {
    const mine = applyChanges(ppl, swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown'));
    expect(mine.weeks).toHaveLength(ppl.weeks.length);
    mine.weeks.forEach((week, w) => {
      expect(names(week.days[1])).toEqual(['Deadlift', 'Lat Pulldown', 'Bent-Over Row', 'Face Pull', 'Barbell Curl', 'Hammer Curl']);
      expect(week.days[1].exercises[1]).toEqual({ name: 'Lat Pulldown', swappedFrom: 'Pull-Up', sets: ppl.weeks[w].days[1].exercises[1].sets, reps: ppl.weeks[w].days[1].exercises[1].reps });
      // the other days, and the week's own words, are as they were
      expect(week.days[0]).toEqual(ppl.weeks[w].days[0]);
      expect(week.days[2]).toEqual(ppl.weeks[w].days[2]);
      expect(week.title).toBe(ppl.weeks[w].title);
    });
    expect(mine.id).toBe('push-pull-legs');
    expect(mine.title).toBe(ppl.title);
  });

  it('changes only the day it was made for, even when another day has the same exercise', () => {
    // Bench Press is on both Upper A (day 0) and... Upper B has Incline Bench Press; Deadlift is on both Pull (1) in ppl; use the split's Bench Press on Upper A only
    const mine = applyChanges(split, swapped('upper-lower-strength', 0, 'Bench Press', 'Dumbbell Bench Press'));
    expect(names(mine.weeks[0].days[0])).toContain('Dumbbell Bench Press');
    expect(names(mine.weeks[0].days[2])).toEqual(names(split.weeks[0].days[2]));
    const pplPull = applyChanges(ppl, swapped('push-pull-legs', 0, 'Hammer Curl', 'Dumbbell Curl'));
    expect(names(pplPull.weeks[0].days[1])).toContain('Hammer Curl');
  });

  it('never changes the program it was given', () => {
    const before = JSON.stringify(ppl);
    applyChanges(ppl, swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown'));
    expect(JSON.stringify(ppl)).toBe(before);
    expect(JSON.stringify(getProgram('push-pull-legs'))).toBe(before);
  });

  it('leaves a swap alone that has no such exercise on its day any more, and passes through what is not a program', () => {
    const state = { v: 1, swaps: { 'push-pull-legs': { 1: { 'Not On This Day': 'Lat Pulldown' } } } };
    expect(applyChanges(ppl, state).weeks[0].days[1]).toEqual(ppl.weeks[0].days[1]);
    expect(applyChanges(null, state)).toBeNull();
    expect(applyChanges({ id: 'x' }, state)).toEqual({ id: 'x' });
    expect(applyChanges(undefined, state)).toBeUndefined();
  });

  it('gives the program, or one of its weeks, by id', () => {
    const state = swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    expect(names(personalProgram('push-pull-legs', state).weeks[2].days[1])).toContain('Lat Pulldown');
    expect(names(personalWeek('push-pull-legs', 3, state).days[1])).toContain('Lat Pulldown');
    expect(personalWeek('push-pull-legs', 3, null)).toEqual(ppl.weeks[2]);
    expect(personalWeek('push-pull-legs', 99, state)).toBeNull();
    expect(personalWeek('nope', 1, state)).toBeNull();
    expect(personalProgram('nope', state)).toBeNull();
  });
});

describe('finding a program and a day', () => {
  it('finds a program by its id or its name, in any case', () => {
    expect(findProgram('push-pull-legs')).toBe(ppl);
    expect(findProgram('Push Pull Powerhouse')).toBe(ppl);
    expect(findProgram('  SPLIT DECISION ')).toBe(split);
    ['', '  ', 'nope', null, undefined, 5, {}, 'push'].forEach((v) => expect(findProgram(v)).toBeNull());
    expect(WORKOUT_PROGRAMS.every((p) => findProgram(p.id) === p)).toBe(true);
  });

  it('finds a day by its name, with or without "day", or by its place counted from 1', () => {
    expect(findDayIndex(ppl, 'Pull')).toBe(1);
    expect(findDayIndex(ppl, '  pull ')).toBe(1);
    expect(findDayIndex(ppl, 'Pull day')).toBe(1);
    expect(findDayIndex(split, 'Upper A')).toBe(0);
    expect(findDayIndex(split, 'lower b')).toBe(3);
    expect(findDayIndex(ppl, 3)).toBe(2);
    expect(findDayIndex(ppl, '3')).toBe(2);
    expect(findDayIndex(ppl, 1)).toBe(0);
  });

  it('does not guess: a day that is not there, a place out of range, or a name that is not one day is not found', () => {
    [0, 4, -1, 1.5, '0', '4', '', '  ', 'Upper', 'Chest', null, undefined, {}, [], true].forEach((v) => expect(findDayIndex(ppl, v)).toBe(-1));
    expect(findDayIndex(split, 'Upper')).toBe(-1);
    expect(findDayIndex({ weeks: [] }, 'Pull')).toBe(-1);
    expect(findDayIndex(null, 'Pull')).toBe(-1);
    expect(findDayIndex({ weeks: [{ days: [{ day: 'Same' }, { day: 'Same' }] }] }, 'same')).toBe(-1);
  });
});

describe('whether a swap may be made', () => {
  const check = (o) => checkSwap({ program: ppl, day: 'Pull', from: 'Pull-Up', to: 'Lat Pulldown', ...o });

  it('says yes to an exercise that trains the same muscle, and what it comes to', () => {
    expect(check()).toEqual({
      ok: true,
      swap: { programId: 'push-pull-legs', programTitle: 'Push Pull Powerhouse', dayIndex: 1, dayName: 'Pull', original: 'Pull-Up', from: 'Pull-Up', to: 'Lat Pulldown', restores: false },
    });
    const s = checkSwap({ program: split, day: 'upper a', from: 'lat pull-down', to: 'chin up' }).swap;
    expect(s).toMatchObject({ programId: 'upper-lower-strength', dayIndex: 0, dayName: 'Upper A', original: 'Lat Pulldown', from: 'Lat Pulldown', to: 'Chin-Up' });
  });

  it('takes the day by name or by its place, and the exercises by any name the library knows them by', () => {
    expect(check({ day: 2 }).ok).toBe(true); // the second day is Pull
    expect(check({ day: 3 }).code).toBe('swap_from'); // the third is Legs: no Pull-Up there
    expect(check({ day: 'Pull day' }).ok).toBe(true);
    expect(check({ day: '2' }).ok).toBe(true);
    expect(check({ from: 'pullup', to: 'LAT PULL-DOWN' }).ok).toBe(true);
    expect(check({ from: ' Pull-Up ' }).ok).toBe(true);
  });

  it('says what the program has where the swap is made on a swapped day: the exercise there now is the one it leaves', () => {
    const changes = swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    const again = check({ changes, from: 'Lat Pulldown', to: 'Chin-Up' });
    expect(again.ok).toBe(true);
    // the swap is kept under what the program has, so a chain of swaps is one entry, not a pile
    expect(again.swap).toMatchObject({ original: 'Pull-Up', from: 'Lat Pulldown', to: 'Chin-Up', restores: false });
    expect(check({ changes, from: 'Pull-Up', to: 'Chin-Up' }).code).toBe('swap_from');
  });

  it('allows the program\'s own exercise back, which is how a swap is undone', () => {
    const changes = swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    const back = check({ changes, from: 'Lat Pulldown', to: 'Pull-Up' });
    expect(back).toMatchObject({ ok: true, swap: { original: 'Pull-Up', from: 'Lat Pulldown', to: 'Pull-Up', restores: true } });
    // even when an injury or the person's own list would rule it out as a new choice
    expect(check({ changes, from: 'Lat Pulldown', to: 'Pull-Up', injuries: ['shoulder'], excluded: [feedbackKey(findExercise('Pull-Up'))] }).ok).toBe(true);
  });

  it('turns it down when there is no such program', () => {
    [null, undefined, {}, { weeks: [] }].forEach((program) => expect(check({ program }).code).toBe('swap_program'));
    expect(check({ program: null }).note).toBe("I couldn't tell which of your training programs you meant, so I haven't changed anything. Tell me which one and I'll try again.");
  });

  it('turns it down when it is not one day of the program, and lists the days', () => {
    ['Chest', 'Pull and Push', 9, '', null, undefined].forEach((day) => expect(check({ day }).code).toBe('swap_day'));
    expect(check({ day: 'Chest' }).note).toBe("I couldn't tell which day of Push Pull Powerhouse you meant. Its days are Push, Pull and Legs. Which one do you want to change?");
  });

  it('turns it down when the exercise is not on that day, and lists what is', () => {
    const r = check({ from: 'Squat' });
    expect(r.code).toBe('swap_from');
    expect(r.note).toBe("Squat isn't on Pull of Push Pull Powerhouse. That day has Deadlift, Pull-Up, Bent-Over Row, Face Pull, Barbell Curl and Hammer Curl. Which one do you want to swap?");
    ['', null, undefined, 7, {}].forEach((from) => expect(check({ from }).code).toBe('swap_from'));
    expect(check({ from: null }).note).toMatch(/^That exercise isn't on Pull of/);
  });

  it('turns it down when the new exercise is not in the library', () => {
    const r = check({ to: 'Zottman Curl Of Doom' });
    expect(r.code).toBe('swap_to');
    expect(r.note).toBe('I can only swap in exercises from the ZOWN exercise list, and I couldn\'t find "Zottman Curl Of Doom" in it. Name another one and I\'ll try again.');
    ['', null, undefined, 7].forEach((to) => expect(check({ to }).code).toBe('swap_to'));
    expect(check({ to: 'x'.repeat(200) }).note).toContain(`"${'x'.repeat(60)}"`);
    expect(check({ to: 'x'.repeat(200) }).note).not.toContain('x'.repeat(61));
  });

  it('turns it down when it is the exercise that is already there', () => {
    expect(check({ to: 'Pull-Up' }).code).toBe('swap_same');
    expect(check({ to: 'pullup' }).note).toBe('Pull-Up is already what Pull has, so I haven\'t changed it.');
  });

  it('turns it down when the new exercise is already on the day', () => {
    const r = check({ to: 'Bent-Over Row', from: 'Pull-Up' });
    expect(r.code).toBe('swap_there');
    expect(r.note).toBe("Barbell Row is already on Pull of Push Pull Powerhouse, so I haven't swapped it in a second time. Which other exercise do you want instead?");
    // an exercise that was swapped in is on the day too
    const changes = swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    expect(check({ changes, from: 'Deadlift', to: 'Lat Pulldown' }).code).toBe('swap_there');
  });

  it('turns it down for an exercise that is not a lift done for sets and reps', () => {
    const burpee = checkSwap({ program: ppl, day: 'Push', from: 'Bench Press', to: 'Burpee' });
    expect(burpee.code).toBe('swap_kind');
    expect(burpee.note).toBe("Burpee isn't a lift done for sets and reps, so it can't take the place of Bench Press in Push Pull Powerhouse. Which other exercise do you want instead?");
    expect(checkSwap({ program: ppl, day: 'Legs', from: 'Squat', to: 'Jump Squat' }).code).toBe('swap_kind');
    expect(checkSwap({ program: getProgram('full-body-foundations'), day: 'Day A', from: 'Plank', to: 'Suitcase Carry' }).code).toBe('swap_kind');
  });

  it('turns it down when it does not train a muscle the one it replaces trains, and says which', () => {
    const r = checkSwap({ program: ppl, day: 'Push', from: 'Bench Press', to: 'Barbell Back Squat' });
    expect(r.code).toBe('swap_muscle');
    expect(r.note).toBe("Barbell Back Squat doesn't train the same muscle as Bench Press, so I haven't swapped it in. I can swap in an exercise for chest.");
    expect(checkSwap({ program: ppl, day: 'Pull', from: 'Deadlift', to: 'Lat Pulldown' }).note).toContain('for glutes, hamstrings and lower back');
  });

  it('judges a swapped day against what the program has there, not against the last swap', () => {
    // Pull-Up -> Lat Pulldown is fine (lats). Lat Pulldown -> Face Pull-like shoulders would not be fine for Pull-Up's lats even if it suits Lat Pulldown.
    const changes = swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown');
    expect(check({ changes, from: 'Lat Pulldown', to: 'Chin-Up' }).ok).toBe(true);
    expect(check({ changes, from: 'Lat Pulldown', to: 'Barbell Back Squat' }).code).toBe('swap_muscle');
  });

  it('turns it down when an injury the person reported rules the new exercise out', () => {
    const r = check({ injuries: ['shoulder'], to: 'Chin-Up' });
    expect(r.code).toBe('swap_injury');
    expect(r.note).toBe("Chin-Up stresses an injury you told me about, so I haven't swapped it in. Which other exercise do you want instead?");
    expect(check({ injuries: ['knee'], to: 'Chin-Up' }).ok).toBe(true);
    expect(check({ injuries: ['not-an-injury', 5, null], to: 'Chin-Up' }).ok).toBe(true);
    expect(check({ injuries: null, to: 'Chin-Up' }).ok).toBe(true);
  });

  it('turns it down when the person has ruled the new exercise out themselves', () => {
    const key = feedbackKey(findExercise('Chin-Up'));
    const r = check({ excluded: [key], to: 'Chin-Up' });
    expect(r.code).toBe('swap_excluded');
    expect(r.note).toBe("You've excluded Chin-Up from your workouts, so I haven't swapped it in. Which other exercise do you want instead?");
    expect(check({ excluded: ['something-else'], to: 'Chin-Up' }).ok).toBe(true);
    expect(check({ excluded: null, to: 'Chin-Up' }).ok).toBe(true);
  });

  it('asks about the day before the exercise, and the exercise to leave before the one to bring in', () => {
    expect(check({ day: 'Chest', from: 'Squat', to: 'Zottman' }).code).toBe('swap_day');
    expect(check({ from: 'Squat', to: 'Zottman' }).code).toBe('swap_from');
    expect(check({ to: 'Zottman' }).code).toBe('swap_to');
  });

  it('checks the injury before the person\'s own list, and both after the muscle', () => {
    const key = feedbackKey(findExercise('Chin-Up'));
    expect(check({ injuries: ['shoulder'], excluded: [key], to: 'Chin-Up' }).code).toBe('swap_injury');
    expect(check({ injuries: ['shoulder'], to: 'Barbell Back Squat' }).code).toBe('swap_muscle');
  });

  it('works with no options at all', () => {
    expect(checkSwap().code).toBe('swap_program');
    expect(checkSwap({ program: ppl, day: 'Pull', from: 'Pull-Up', to: 'Chin-Up' }).ok).toBe(true);
  });
});

describe('the words for a swap', () => {
  const swap = { programTitle: 'Push Pull Powerhouse', dayName: 'Pull', from: 'Pull-Up', to: 'Lat Pulldown', restores: false };
  it('says what changes, where, and that the sets and reps stay', () => {
    expect(describeSwap(swap)).toBe('Swap Pull-Up for Lat Pulldown on Pull of Push Pull Powerhouse, every week (sets and reps stay)');
  });
  it('says that the program\'s own exercise is put back', () => {
    expect(describeSwap({ ...swap, from: 'Lat Pulldown', to: 'Pull-Up', restores: true })).toBe('Put Pull-Up back on Pull of Push Pull Powerhouse, in place of Lat Pulldown, every week');
  });
});

describe('the exercises a swap can bring in', () => {
  const choices = swapChoices(LIBRARY);

  it('are listed by the muscle they train, and every exercise is under each of its main muscles', () => {
    expect(choices.chest).toEqual(expect.arrayContaining(['Dumbbell Bench Press', 'Incline Dumbbell Press']));
    expect(choices.lats).toEqual(expect.arrayContaining(['Pull-Up', 'Lat Pulldown', 'Chin-Up']));
    LIBRARY.filter((e) => e.pattern !== 'conditioning' && e.pattern !== 'carry').forEach((e) => {
      e.primary.forEach((m) => expect(choices[m]).toContain(e.name));
    });
  });

  it('leave out conditioning and carries, which a swap would turn down', () => {
    const all = Object.values(choices).flat();
    ['Burpee', 'Jump Squat', 'Box Jump', 'Mountain Climber', 'Farmer\'s Walk', 'Suitcase Carry'].forEach((n) => expect(all).not.toContain(n));
  });

  it('are exactly the ones a swap can be made to', () => {
    // for every program exercise, every listed exercise that trains one of its muscles is accepted, and none is turned down for being "not a lift"
    WORKOUT_PROGRAMS.forEach((program) => {
      const day = program.weeks[0].days[0];
      day.exercises.forEach((ex) => {
        const lib = findExercise(ex.name);
        lib.primary.forEach((m) => choices[m].forEach((to) => {
          const r = checkSwap({ program, day: day.day, from: ex.name, to });
          if (r.ok) return;
          expect(['swap_same', 'swap_there']).toContain(r.code);
        }));
      });
    });
  });

  it('are nothing for anything that is not a library', () => {
    [null, undefined, 'x', {}, [null, 5, { name: 'No Primary' }, { name: 'Mystery', primary: 'chest' }, { pattern: 'isolation', primary: ['chest'] }]].forEach((v) => expect(swapChoices(v)).toEqual({}));
  });
});

describe('what the programs hold against the ways they could be fed', () => {
  it('reads the day keys of one program only up to the days it can have, so a copy of a day cannot overwrite the first', () => {
    const days = {};
    for (let i = 0; i < PROGRAM_CHANGE_RULES.maxDays; i += 1) days[String(i)] = i === 0 ? { 'Pull-Up': 'Lat Pulldown' } : {};
    days['00'] = { 'Bench Press': 'Dumbbell Bench Press' };
    expect(sanitizeChanges({ v: 1, swaps: { 'push-pull-legs': days } }).swaps).toEqual({ 'push-pull-legs': { 0: { 'Pull-Up': 'Lat Pulldown' } } });
  });

  it('writes the library\'s name for the new exercise when it reads what was saved, whatever way it was saved', () => {
    expect(sanitizeChanges({ v: 1, swaps: { 'push-pull-legs': { 1: { 'Pull-Up': 'lat pull-down' } } } }).swaps['push-pull-legs'][1]).toEqual({ 'Pull-Up': 'Lat Pulldown' });
    expect(sanitizeChanges({ v: 1, swaps: { 'push-pull-legs': { 1: { 'Pull-Up': 'LAT PULLDOWN' } } } }).swaps['push-pull-legs'][1]).toEqual({ 'Pull-Up': 'Lat Pulldown' });
  });

  it('takes a swap only for a day that is a whole number', () => {
    [1.5, '1', NaN, null, undefined, Infinity, {}, [], true].forEach((day) => {
      expect(setSwap(emptyChanges(), 'push-pull-legs', day, 'Pull-Up', 'Lat Pulldown')).toEqual(emptyChanges());
    });
    [-1, 14, 99, 1e21].forEach((day) => {
      expect(setSwap(emptyChanges(), 'push-pull-legs', day, 'Pull-Up', 'Lat Pulldown')).toEqual(emptyChanges());
    });
  });

  it('takes the same lift under another name as the program\'s own, which takes the swap away', () => {
    // "Lateral Raise" is how the program names Dumbbell Lateral Raise
    expect(setSwap(emptyChanges(), 'push-pull-legs', 0, 'Lateral Raise', 'Dumbbell Lateral Raise')).toEqual(emptyChanges());
    const withOne = setSwap(emptyChanges(), 'push-pull-legs', 0, 'Lateral Raise', 'Cable Lateral Raise');
    expect(setSwap(withOne, 'push-pull-legs', 0, 'Lateral Raise', 'side raise')).toEqual(emptyChanges());
  });

  it('keeps no more swaps for a day than it is allowed, and the ones it has', () => {
    let state = emptyChanges();
    const library = LIBRARY.filter((e) => e.name.length < 30).slice(0, PROGRAM_CHANGE_RULES.maxPerDay + 3);
    library.forEach((e, i) => { state = setSwap(state, 'push-pull-legs', 0, `Original ${i}`, e.name); });
    expect(Object.keys(state.swaps['push-pull-legs'][0])).toHaveLength(PROGRAM_CHANGE_RULES.maxPerDay);
    expect(Object.keys(state.swaps['push-pull-legs'][0])[0]).toBe('Original 0');
    // one it already has can still be changed
    const again = setSwap(state, 'push-pull-legs', 0, 'Original 0', 'Lat Pulldown');
    expect(again.swaps['push-pull-legs'][0]['Original 0']).toBe('Lat Pulldown');
  });

  it('lists the swaps of a program from the first day to the last, whatever order they were made in', () => {
    let state = swapped('push-pull-legs', 2, 'Calf Raise', 'Seated Calf Raise');
    state = swapped('push-pull-legs', 0, 'Bench Press', 'Dumbbell Bench Press', state);
    state = swapped('push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown', state);
    expect(swapsOf(state, 'push-pull-legs').map((x) => x.dayIndex)).toEqual([0, 1, 2]);
  });

  it('does not take a prototype name for an exercise or a program', () => {
    const parsed = JSON.parse('{"v":1,"swaps":{"push-pull-legs":{"1":{"__proto__":"Lat Pulldown","Pull-Up":"Chin-Up"}}}}');
    expect(sanitizeChanges(parsed).swaps['push-pull-legs'][1]).toEqual({ 'Pull-Up': 'Chin-Up' });
    expect(Object.getPrototypeOf(sanitizeChanges(parsed).swaps['push-pull-legs'][1])).toBe(Object.prototype);
    expect(sanitizeChanges(JSON.parse('{"v":1,"swaps":{"__proto__":{"1":{"Pull-Up":"Lat Pulldown"}}}}')).swaps).toEqual({});
  });
});

describe('a swap on a day that already has a swap', () => {
  // The program's Legs day has Leg Press (quadriceps, glutes). Sumo Deadlift (glutes, hamstrings) shares glutes with it, so it may take its place.
  // Seated Leg Curl (hamstrings) shares a muscle with Sumo Deadlift but not with the Leg Press the program has, so it may not follow it.
  const afterSumo = swapped('push-pull-legs', 2, 'Leg Press', 'Sumo Deadlift');
  const check = (to, from = 'Sumo Deadlift') => checkSwap({ program: ppl, changes: afterSumo, day: 'Legs', from, to });

  it('may become another exercise for a muscle the program\'s own exercise trains', () => {
    expect(check('Goblet Squat')).toMatchObject({ ok: true, swap: { original: 'Leg Press', from: 'Sumo Deadlift', to: 'Goblet Squat', restores: false } });
  });

  it('may not drift to a muscle only the swapped exercise trains: it is the program\'s exercise that is kept to', () => {
    expect(check('Seated Leg Curl')).toMatchObject({ ok: false, code: 'swap_muscle' });
    expect(check('Seated Leg Curl').note).toContain("doesn't train the same muscle as Leg Press");
  });

  it('may always go back to the program\'s own exercise', () => {
    expect(check('Leg Press')).toMatchObject({ ok: true, swap: { original: 'Leg Press', restores: true } });
  });
});
