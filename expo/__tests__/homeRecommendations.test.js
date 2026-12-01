// The Recommended Workouts row on Home (lib/homeRecommendations.js): workouts from the Community Workouts library (data/communityWorkouts.js), the
// ones that suit the person's level and reported injuries. These use the real library, the real exercise library and the real injury rules.
// The last block is the other thing the file holds: what the Today's Session screen starts with.
import {
  HOME_CARD_COUNT, recommendedCommunityWorkouts, buildHomeCards, startFromParams,
} from '../lib/homeRecommendations';
import * as exerciseLibrary from '../lib/exerciseLibrary';
import { findExercise, LEVELS } from '../lib/exerciseLibrary';
import { INJURY_IDS, blockedBy } from '../lib/injuryRules';
import { communityWorkoutMinutes, levelLabel } from '../lib/communityWorkouts';
import { COMMUNITY_WORKOUTS } from '../data/communityWorkouts';

afterEach(() => { jest.restoreAllMocks(); });

const slugs = (list) => list.map((w) => w.slug);
const ofLevel = (level) => COMMUNITY_WORKOUTS.filter((w) => w.difficulty === level);
const rank = (level) => LEVELS.indexOf(level);
// Every exercise of the workout that one of these injuries rules out, worked out here from the exercise library directly.
const blockedIn = (workout, injuries) => workout.exercises.filter((e) => blockedBy(findExercise(e.name), injuries).length > 0).map((e) => e.name);

describe('which community workouts the row offers', () => {
  it('offers four, all of them from the library, the way the library is written', () => {
    expect(HOME_CARD_COUNT).toBe(4);
    const offered = recommendedCommunityWorkouts({ level: 'beginner' });
    expect(offered).toHaveLength(4);
    offered.forEach((w) => expect(COMMUNITY_WORKOUTS).toContain(w));
    expect(slugs(offered)).toEqual(['living-room-reset', 'goblet-gang', 'core-in-ten', 'dumbbell-duo']);
  });

  it('gives a beginner the beginner workouts and an intermediate the intermediate ones, each in the order the library is written', () => {
    expect(slugs(recommendedCommunityWorkouts({ level: 'beginner' }))).toEqual(slugs(ofLevel('beginner')).slice(0, 4));
    expect(slugs(recommendedCommunityWorkouts({ level: 'intermediate' }))).toEqual(['sweat-equity', 'bar-crawl', 'boulder-shoulders', 'squat-rack-social']);
    expect(slugs(recommendedCommunityWorkouts({ level: 'intermediate' }))).toEqual(slugs(ofLevel('intermediate')).slice(0, 4));
  });

  it('gives an advanced person the advanced workouts first, then easier ones, never a harder one', () => {
    expect(slugs(recommendedCommunityWorkouts({ level: 'advanced' }))).toEqual(slugs(ofLevel('advanced')));
    const six = recommendedCommunityWorkouts({ level: 'advanced', count: 6 });
    expect(slugs(six).slice(0, 4)).toEqual(slugs(ofLevel('advanced')));
    expect(six.slice(4).map((w) => w.difficulty)).toEqual(['intermediate', 'intermediate']);
    expect(slugs(six).slice(4)).toEqual(slugs(ofLevel('intermediate')).slice(0, 2));
  });

  it('never offers a workout harder than the level, whatever the count', () => {
    LEVELS.forEach((level) => {
      const all = recommendedCommunityWorkouts({ level, count: 100 });
      expect(all.length).toBeGreaterThan(0);
      all.forEach((w) => expect(rank(w.difficulty)).toBeLessThanOrEqual(rank(level)));
      expect(all).toHaveLength(COMMUNITY_WORKOUTS.filter((w) => rank(w.difficulty) <= rank(level)).length);
    });
  });

  it('counts a level the profile does not say as beginner, and reads a level the way the engine does', () => {
    const beginner = slugs(recommendedCommunityWorkouts({ level: 'beginner' }));
    [undefined, null, '', 'expert', 42, {}, 'unknown'].forEach((odd) => expect(slugs(recommendedCommunityWorkouts({ level: odd }))).toEqual(beginner));
    expect(slugs(recommendedCommunityWorkouts({ level: ' Intermediate ' }))).toEqual(slugs(recommendedCommunityWorkouts({ level: 'intermediate' })));
    expect(slugs(recommendedCommunityWorkouts({ level: 'elite' }))).toEqual(slugs(recommendedCommunityWorkouts({ level: 'advanced' })));
    expect(slugs(recommendedCommunityWorkouts())).toEqual(beginner);
  });

  it('offers the number asked for, and none for zero', () => {
    expect(recommendedCommunityWorkouts({ level: 'intermediate', count: 2 })).toHaveLength(2);
    expect(recommendedCommunityWorkouts({ level: 'intermediate', count: 0 })).toEqual([]);
  });

  it('leaves the library as it was written', () => {
    const before = slugs(COMMUNITY_WORKOUTS);
    const offered = recommendedCommunityWorkouts({ level: 'advanced', count: 100 });
    expect(offered).not.toBe(COMMUNITY_WORKOUTS);
    expect(slugs(COMMUNITY_WORKOUTS)).toEqual(before);
  });
});

describe('leaving out what a reported injury rules out', () => {
  it('leaves out a workout with an exercise that a knee injury rules out', () => {
    // Both of these start with a squat, which the knee rule leaves out; the others in the row's usual four are untouched by it.
    expect(blockedIn(COMMUNITY_WORKOUTS.find((w) => w.slug === 'living-room-reset'), ['knee'])).toContain('Bodyweight Squat');
    expect(blockedIn(COMMUNITY_WORKOUTS.find((w) => w.slug === 'goblet-gang'), ['knee'])).toContain('Goblet Squat');
    expect(slugs(recommendedCommunityWorkouts({ level: 'beginner', injuries: ['knee'] }))).toEqual(['core-in-ten', 'press-and-pull-party', 'sleeve-busters', 'cable-car']);
  });

  it('holds for every injury the profile offers, at every level: no exercise it rules out is in anything offered', () => {
    INJURY_IDS.forEach((injury) => {
      LEVELS.forEach((level) => {
        const offered = recommendedCommunityWorkouts({ level, injuries: [injury], count: 100 });
        offered.forEach((w) => expect(blockedIn(w, [injury])).toEqual([]));
        // and nothing that was fit to offer is left out for no reason
        const fit = COMMUNITY_WORKOUTS.filter((w) => rank(w.difficulty) <= rank(level) && blockedIn(w, [injury]).length === 0);
        expect(offered).toHaveLength(fit.length);
      });
    });
  });

  it('leaves out what any of several injuries rules out', () => {
    const both = recommendedCommunityWorkouts({ level: 'intermediate', injuries: ['knee', 'shoulder'], count: 100 });
    both.forEach((w) => expect(blockedIn(w, ['knee', 'shoulder'])).toEqual([]));
    const justKnee = recommendedCommunityWorkouts({ level: 'intermediate', injuries: ['knee'], count: 100 });
    expect(both.length).toBeLessThan(justKnee.length);
  });

  it('still fills the row from easier workouts when the person\'s own level is mostly ruled out', () => {
    const offered = recommendedCommunityWorkouts({ level: 'advanced', injuries: ['shoulder'] });
    expect(offered).toHaveLength(4);
    expect(offered[0].difficulty).toBe('advanced');
    expect(offered.slice(1).every((w) => w.difficulty !== 'advanced')).toBe(true);
  });

  it('offers nothing when every injury is reported and nothing is left, so the row can say so', () => {
    LEVELS.forEach((level) => expect(recommendedCommunityWorkouts({ level, injuries: INJURY_IDS, count: 100 })).toEqual([]));
  });

  it('ignores an injury list it cannot read, and an injury it does not know', () => {
    const none = slugs(recommendedCommunityWorkouts({ level: 'intermediate' }));
    ['knee', null, undefined, 7, {}, [], [null, 3, 'toe', '__proto__']].forEach((odd) => {
      expect(slugs(recommendedCommunityWorkouts({ level: 'intermediate', injuries: odd }))).toEqual(none);
    });
  });

  it('leaves out a workout holding an exercise the library does not know, because it cannot be checked', () => {
    const real = exerciseLibrary.findExercise;
    jest.spyOn(exerciseLibrary, 'findExercise').mockImplementation((name) => (name === 'Goblet Squat' ? null : real(name)));
    const offered = slugs(recommendedCommunityWorkouts({ level: 'beginner', count: 100 }));
    expect(offered).not.toContain('goblet-gang');
    expect(offered).not.toContain('dumbbell-duo');
    expect(offered).toContain('living-room-reset');
  });
});

describe('the cards', () => {
  it('say what the Workouts tab says about each workout: length and level, how many exercises, what it needs, and the first two exercises', () => {
    const [first, second] = buildHomeCards({ level: 'beginner' });
    expect(first).toMatchObject({
      key: 'living-room-reset',
      title: 'Living Room Reset',
      focus: '17 min · Beginner',
      detail: '5 exercises',
      equipmentLabel: 'No equipment',
      preview: 'Bodyweight Squat, Knee Push-Up',
      icon: 'clipboard-outline',
    });
    expect(second).toMatchObject({ title: 'Goblet Gang', focus: '25 min · Beginner', detail: '6 exercises', equipmentLabel: 'Dumbbells and a bench', preview: 'Goblet Squat, Dumbbell Romanian Deadlift' });
  });

  it('are made from the workout itself, one for each, keyed by its slug', () => {
    const cards = buildHomeCards({ level: 'intermediate', injuries: ['elbow'] });
    const offered = recommendedCommunityWorkouts({ level: 'intermediate', injuries: ['elbow'] });
    expect(cards.map((c) => c.workout)).toEqual(offered);
    expect(cards.map((c) => c.key)).toEqual(slugs(offered));
    cards.forEach((c) => {
      expect(c.title).toBe(c.workout.name);
      expect(c.focus).toBe(`${communityWorkoutMinutes(c.workout)} min · ${levelLabel(c.workout.difficulty)}`);
      expect(c.detail).toBe(`${c.workout.exercises.length} exercises`);
      expect(c.equipmentLabel).toBe(c.workout.equipment);
      expect(c.preview).toBe(c.workout.exercises.slice(0, 2).map((e) => e.name).join(', '));
    });
  });

  it('carry no "today" mark: they are workouts to pick from, not a session worked out for today', () => {
    buildHomeCards({ level: 'intermediate' }).forEach((c) => expect(Object.keys(c)).not.toContain('today'));
  });

  it('are empty when nothing suits, and never throw on an empty or odd request', () => {
    expect(buildHomeCards({ level: 'beginner', injuries: INJURY_IDS })).toEqual([]);
    expect(() => buildHomeCards()).not.toThrow();
    expect(() => buildHomeCards({})).not.toThrow();
    expect(() => buildHomeCards({ level: {}, injuries: 'knee' })).not.toThrow();
    expect(buildHomeCards().map((c) => c.key)).toEqual(slugs(recommendedCommunityWorkouts({ level: 'beginner' })));
  });
});

describe('opening the session screen from a card', () => {
  it('starts with the time and equipment the card was for', () => {
    expect(startFromParams({ minutes: '45', equipment: 'dumbbells' }, 30)).toEqual({ minutes: 45, equipment: 'dumbbells' });
    expect(startFromParams({ minutes: 15, equipment: 'bodyweight' }, 30)).toEqual({ minutes: 15, equipment: 'bodyweight' });
  });

  it('starts with the person\'s own time and a full gym when opened any other way', () => {
    expect(startFromParams({}, 45)).toEqual({ minutes: 45, equipment: 'gym' });
    expect(startFromParams(undefined, 60)).toEqual({ minutes: 60, equipment: 'gym' });
    expect(startFromParams(null, 30)).toEqual({ minutes: 30, equipment: 'gym' });
  });

  it('takes only the times and the equipment the screen offers', () => {
    expect(startFromParams({ minutes: '20', equipment: 'pool' }, 30)).toEqual({ minutes: 30, equipment: 'gym' });
    expect(startFromParams({ minutes: 'abc', equipment: '' }, 45)).toEqual({ minutes: 45, equipment: 'gym' });
    expect(startFromParams({ minutes: '9999', equipment: '__proto__' }, 15)).toEqual({ minutes: 15, equipment: 'gym' });
    expect(startFromParams({ equipment: 'toString' }, 15).equipment).toBe('gym');
  });

  it('reads the first of a list, as the router can give one', () => {
    expect(startFromParams({ minutes: ['60', '15'], equipment: ['dumbbells', 'gym'] }, 30)).toEqual({ minutes: 60, equipment: 'dumbbells' });
  });
});
