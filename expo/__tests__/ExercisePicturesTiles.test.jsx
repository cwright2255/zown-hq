// The tiles on the Workouts tab (app/workouts.jsx) had a grey box with an icon where a picture goes. Now the box holds a picture of one of the tile's exercises
// (YMove's, from hooks/useExerciseThumbs.js, which jest.setup.js stands in for with "no pictures"), and no two tiles show the same one while another can be had.
// The Workouts screen is the real one; the workout store is stood in for with two saved workouts.
import React from 'react';
import { render, fireEvent, within } from '@testing-library/react-native';

jest.mock('../src/config/firebase', () => ({ db: {}, functions: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }), { virtual: true });
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { SafeAreaView: (props) => mockReact.createElement(mockRn.View, null, props.children) };
}, { virtual: true });
jest.mock('@/src/components/EmptyState', () => ({ __esModule: true, default: () => null }));
jest.mock('@/src/components/LoadingSkeleton', () => ({ __esModule: true, default: () => null }));
jest.mock('@/store/userStore', () => ({ useUserStore: () => ({ user: { uid: 'u1' } }) }));
jest.mock('@/store/exerciseStore', () => ({
  useExerciseStore: () => ({ exercises: [], isLoading: false, loadExercises: jest.fn() }),
}));
jest.mock('@/services/coachSnapshotService', () => ({ getProfileFromStores: () => ({}) }));
let mockWorkouts = [];
jest.mock('@/store/workoutStore', () => {
  const actual = jest.requireActual('../store/workoutStore');
  const hook = (selector) => {
    const state = {
      ...actual.useWorkoutStore.getState(),
      workouts: mockWorkouts, loadWorkoutTemplates: jest.fn(), loadWorkoutRecommendation: jest.fn(), loadWorkouts: jest.fn(),
      getWorkoutStreak: () => ({ current: 0, longest: 0 }), workoutRecommendation: null, isLoadingRecommendation: false,
      generateNewWorkoutRecommendation: jest.fn(),
    };
    return selector ? selector(state) : state;
  };
  return { ...actual, useWorkoutStore: Object.assign(hook, actual.useWorkoutStore) };
});

import { useExerciseThumbs } from '@/hooks/useExerciseThumbs';
import WorkoutsScreen from '../app/workouts';
import { COMMUNITY_WORKOUTS } from '../data/communityWorkouts';
import { allRoutines, routineStretches } from '../lib/stretchRoutines';
import { getFeaturedProgram } from '../data/workoutPrograms';

const pic = (name) => {
  const slug = encodeURIComponent(name.toLowerCase());
  return { square: `https://img.example.com/${slug}-s.jpg`, landscape: `https://img.example.com/${slug}-l.jpg`, portrait: `https://img.example.com/${slug}-p.jpg` };
};
const WORKOUTS = [
  { id: 'w1', name: 'Iron Hour', duration: 45, difficulty: 'Intermediate', exercises: [{ name: 'Zottman Curl' }, { name: 'Hammer Curl' }] },
  { id: 'w2', name: 'Quick Burn', duration: 20, difficulty: 'Beginner', exercises: [] },
];
const FIRST = COMMUNITY_WORKOUTS[0];
const SECOND = COMMUNITY_WORKOUTS[1];

// Every exercise name any tile could show has a picture.
const everyName = () => {
  const names = new Set();
  COMMUNITY_WORKOUTS.forEach((w) => w.exercises.forEach((e) => names.add(e.name)));
  allRoutines().forEach((r) => routineStretches(r).forEach((s) => names.add(s.name)));
  getFeaturedProgram().weeks[0].days.forEach((d) => d.exercises.forEach((e) => names.add(e.name)));
  WORKOUTS.forEach((w) => w.exercises.forEach((e) => names.add(e.name)));
  return Object.fromEntries([...names].map((n) => [n, pic(n)]));
};
const photoOf = (utils, testID) => utils.queryByTestId(`${testID}-photo`);

beforeEach(() => { mockWorkouts = WORKOUTS; });
afterEach(() => { useExerciseThumbs.mockReturnValue({}); });

describe('the pictures on the Workouts tab', () => {
  it('are grey boxes with their icons while nothing is known, as before', () => {
    const utils = render(<WorkoutsScreen />);
    expect(photoOf(utils, `community-card-${FIRST.slug}`)).toBeNull();
    expect(photoOf(utils, 'workout-card-w1')).toBeNull();
    expect(photoOf(utils, 'program-card')).toBeNull();
    expect(utils.getByTestId(`community-card-${FIRST.slug}`)).toBeTruthy();
  });

  it('show, on a community workout, the wide picture of the first of its exercises that has one', () => {
    useExerciseThumbs.mockReturnValue({ [FIRST.exercises[1].name]: pic(FIRST.exercises[1].name), [FIRST.exercises[2].name]: pic(FIRST.exercises[2].name) });
    const utils = render(<WorkoutsScreen />);
    expect(photoOf(utils, `community-card-${FIRST.slug}`).props.source).toEqual({ uri: pic(FIRST.exercises[1].name).landscape });
  });

  it('look only at the first three exercises of a tile', () => {
    useExerciseThumbs.mockReturnValue({ [FIRST.exercises[3].name]: pic(FIRST.exercises[3].name) });
    const utils = render(<WorkoutsScreen />);
    expect(photoOf(utils, `community-card-${FIRST.slug}`)).toBeNull();
  });

  it('show, on a My Workouts card, a picture of its exercises', () => {
    useExerciseThumbs.mockReturnValue({ 'Hammer Curl': pic('Hammer Curl') });
    const utils = render(<WorkoutsScreen />);
    expect(photoOf(utils, 'workout-card-w1').props.source).toEqual({ uri: pic('Hammer Curl').landscape });
    expect(photoOf(utils, 'workout-card-w2')).toBeNull(); // a workout with no exercises stays grey
  });

  it('show, on the Training Program card, a picture of the first exercises of its first week', () => {
    const first = getFeaturedProgram().weeks[0].days[0].exercises[0].name;
    useExerciseThumbs.mockReturnValue({ [first]: pic(first) });
    const utils = render(<WorkoutsScreen />);
    expect(photoOf(utils, 'program-card').props.source).toEqual({ uri: pic(first).landscape });
  });

  it('show, on a stretch routine, a picture of one of its stretches', () => {
    const routine = allRoutines()[0];
    const name = routineStretches(routine)[1].name;
    useExerciseThumbs.mockReturnValue({ [name]: pic(name) });
    const utils = render(<WorkoutsScreen />);
    expect(photoOf(utils, `stretch-card-${routine.id}`).props.source).toEqual({ uri: pic(name).landscape });
  });

  it('keep a tile\'s own icon when its exercises have no picture', () => {
    useExerciseThumbs.mockReturnValue({ [FIRST.exercises[0].name]: null });
    const utils = render(<WorkoutsScreen />);
    expect(photoOf(utils, `community-card-${FIRST.slug}`)).toBeNull();
    const icons = within(utils.getByTestId(`community-card-${FIRST.slug}`)).UNSAFE_getAllByType('Ionicons').map((i) => i.props.name);
    expect(icons).toEqual(['clipboard-outline']);
  });

  it('keep the stretch tiles\' own icon when their stretches have no picture', () => {
    const routine = allRoutines()[0];
    const utils = render(<WorkoutsScreen />);
    const icons = within(utils.getByTestId(`stretch-card-${routine.id}`)).UNSAFE_getAllByType('Ionicons').map((i) => i.props.name);
    expect(icons).toEqual(['body-outline']);
  });
});

describe('no picture on the Workouts tab is shown twice while another can be had', () => {
  it('is true of every tile when every exercise has a picture', () => {
    useExerciseThumbs.mockReturnValue(everyName());
    const utils = render(<WorkoutsScreen />);
    const uris = [
      ...COMMUNITY_WORKOUTS.map((w) => photoOf(utils, `community-card-${w.slug}`)),
      ...allRoutines().map((r) => photoOf(utils, `stretch-card-${r.id}`)),
      photoOf(utils, 'program-card'),
      photoOf(utils, 'workout-card-w1'),
    ].map((p) => p && p.props.source.uri);
    expect(uris.every(Boolean)).toBe(true);
    expect(new Set(uris).size).toBe(uris.length);
  });

  it('gives the first tile the first choice, and the next tile its next best when two share an exercise', () => {
    const top3 = (w) => w.exercises.slice(0, 3).map((e) => e.name);
    // an exercise two tiles could both show, and one more that only the later of them has
    let setup = null;
    COMMUNITY_WORKOUTS.forEach((a, i) => {
      if (setup) return;
      top3(a).forEach((shared) => {
        COMMUNITY_WORKOUTS.slice(i + 1).forEach((b) => {
          const other = top3(b).find((n) => n !== shared && !top3(a).includes(n));
          if (!setup && top3(b).includes(shared) && other) setup = { a, b, shared, other };
        });
      });
    });
    expect(setup).not.toBeNull();
    // nothing before `a` and `b` in the list could take either picture
    useExerciseThumbs.mockReturnValue({ [setup.shared]: pic(setup.shared), [setup.other]: pic(setup.other) });
    const utils = render(<WorkoutsScreen />);
    const earlier = COMMUNITY_WORKOUTS.slice(0, COMMUNITY_WORKOUTS.indexOf(setup.a)).filter((w) => top3(w).includes(setup.shared) || top3(w).includes(setup.other));
    expect(earlier).toHaveLength(0);
    expect(photoOf(utils, `community-card-${setup.a.slug}`).props.source.uri).toBe(pic(setup.shared).landscape);
    expect(photoOf(utils, `community-card-${setup.b.slug}`).props.source.uri).toBe(pic(setup.other).landscape);
  });

  it('shows a picture again when it is the only one a tile has (a repeat is better than a grey box)', () => {
    const top3 = (w) => w.exercises.slice(0, 3).map((e) => e.name);
    const counts = {};
    COMMUNITY_WORKOUTS.forEach((w) => top3(w).forEach((n) => { counts[n] = (counts[n] || 0) + 1; }));
    const shared = Object.keys(counts).find((n) => counts[n] > 1);
    useExerciseThumbs.mockReturnValue({ [shared]: pic(shared) });
    const utils = render(<WorkoutsScreen />);
    const tiles = COMMUNITY_WORKOUTS.filter((w) => top3(w).includes(shared));
    expect(tiles.length).toBeGreaterThan(1);
    tiles.forEach((w) => expect(photoOf(utils, `community-card-${w.slug}`).props.source).toEqual({ uri: pic(shared).landscape }));
  });

  it('does not change when a category is chosen: a tile keeps its picture', () => {
    const top3 = (w) => w.exercises.slice(0, 3).map((e) => e.name);
    // Two tiles of different categories that both could show one exercise: the earlier one takes it, so the later one shows another of its own. Choosing the
    // later one's category takes the earlier one off the row, and the later one still shows what it did.
    let setup = null;
    COMMUNITY_WORKOUTS.forEach((a, i) => {
      top3(a).forEach((shared) => {
        COMMUNITY_WORKOUTS.slice(i + 1).forEach((b) => {
          const other = top3(b).find((n) => n !== shared && !top3(a).includes(n));
          if (!setup && a.category !== b.category && top3(b).includes(shared) && other) setup = { a, b, shared, other };
        });
      });
    });
    expect(setup).not.toBeNull();
    useExerciseThumbs.mockReturnValue({ [setup.shared]: pic(setup.shared), [setup.other]: pic(setup.other) });
    const utils = render(<WorkoutsScreen />);
    const before = photoOf(utils, `community-card-${setup.b.slug}`).props.source.uri;
    expect(before).toBe(pic(setup.other).landscape);
    fireEvent.press(utils.getByTestId(`chip-${setup.b.category}`));
    expect(utils.queryByTestId(`community-card-${setup.a.slug}`)).toBeNull(); // the choice did filter the row
    expect(photoOf(utils, `community-card-${setup.b.slug}`).props.source.uri).toBe(before);
  });
});

describe('what the Workouts tab asks for', () => {
  it('is the first exercise of every tile before the second of any, each name once', () => {
    useExerciseThumbs.mockClear();
    render(<WorkoutsScreen />);
    const asked = useExerciseThumbs.mock.calls.at(-1)[0];
    expect(asked[0]).toBe(FIRST.exercises[0].name);
    expect(asked[1]).toBe(SECOND.exercises[0].name);
    expect(new Set(asked.map((n) => n.toLowerCase())).size).toBe(asked.length);
    // the first exercise of every tile (community, stretch, program, saved) is asked before an exercise that is no tile's first
    const firsts = new Set([
      ...COMMUNITY_WORKOUTS.map((w) => w.exercises[0].name),
      ...allRoutines().map((r) => routineStretches(r)[0].name),
      getFeaturedProgram().weeks[0].days[0].exercises[0].name,
      'Zottman Curl',
    ].map((n) => n.toLowerCase()));
    const indexOf = (n) => asked.findIndex((a) => a.toLowerCase() === n);
    const lastFirst = Math.max(...[...firsts].map(indexOf));
    const laterOnes = asked.map((a, i) => ({ a, i })).filter(({ a }) => !firsts.has(a.toLowerCase()));
    expect(laterOnes.length).toBeGreaterThan(0);
    expect(Math.min(...laterOnes.map(({ i }) => i))).toBeGreaterThan(lastFirst);
  });

  it('holds the names of the saved workouts too, and no more than the first twenty of them', () => {
    mockWorkouts = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, name: `Mine ${i}`, exercises: [{ name: `Unique Move ${i}` }] }));
    useExerciseThumbs.mockClear();
    render(<WorkoutsScreen />);
    const asked = useExerciseThumbs.mock.calls.at(-1)[0];
    expect(asked).toContain('Unique Move 0');
    expect(asked).toContain('Unique Move 19');
    expect(asked).not.toContain('Unique Move 20');
  });
});
