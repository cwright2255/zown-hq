// Stretch & Mobility: its row on the Workouts tab, the list of routines (app/workout/stretch/index.jsx) and one routine's page
// (app/workout/stretch/[id].jsx). The timed player has its own test (StretchPlayer.test.jsx); here it is stood in for.
import React from 'react';
import { act, fireEvent, render, within } from '@testing-library/react-native';

jest.mock('../src/config/firebase', () => ({ db: {}, functions: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => global.__params,
}), { virtual: true });
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return {
    SafeAreaView: (props) => mockReact.createElement(mockRn.View, null, props.children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
}, { virtual: true });
jest.mock('@/components/ScreenHeader', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return {
    __esModule: true,
    default: (props) => mockReact.createElement(mockRn.Text, { testID: 'header' }, props.title || ''),
  };
});
jest.mock('@/components/StretchPlayer', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return {
    __esModule: true,
    default: (props) => {
      global.__player = props;
      return mockReact.createElement(mockRn.View, { testID: 'player' });
    },
  };
});
jest.mock('@/src/components/EmptyState', () => ({ __esModule: true, default: () => null }));
jest.mock('@/src/components/LoadingSkeleton', () => ({ __esModule: true, default: () => null }));
jest.mock('@/store/userStore', () => ({ useUserStore: () => ({ user: { uid: 'u1', fitnessLevel: 'beginner' } }) }));
jest.mock('@/services/coachSnapshotService', () => ({ getProfileFromStores: () => ({}) }));
jest.mock('@/store/workoutStore', () => {
  const actual = jest.requireActual('../store/workoutStore');
  const hook = (selector) => {
    const state = {
      ...actual.useWorkoutStore.getState(),
      workouts: [], completedWorkouts: [], loadWorkoutTemplates: jest.fn(), loadWorkoutRecommendation: jest.fn(), loadWorkouts: jest.fn(),
      getWorkoutStreak: () => ({ current: 0, longest: 0 }), workoutRecommendation: null, isLoadingRecommendation: false,
      generateNewWorkoutRecommendation: jest.fn(),
    };
    return selector ? selector(state) : state;
  };
  return { ...actual, useWorkoutStore: Object.assign(hook, actual.useWorkoutStore) };
});

import { router } from 'expo-router';
import WorkoutsScreen from '../app/workouts';
import StretchScreen from '../app/workout/stretch/index';
import StretchRoutineScreen from '../app/workout/stretch/[id]';
import { STRETCH_ROUTINES } from '../data/stretchRoutines';
import { showsBottomNavigation } from '../lib/bottomNavigationRoutes';
import { TIME_CHOICES, FOCUS_CHOICES, areasLabel, routineMinutes, routineStretches, routinesFor } from '../lib/stretchRoutines';

beforeEach(() => {
  router.push.mockClear();
  global.__params = {};
  delete global.__player;
});

describe('the Stretch & Mobility row on the Workouts tab', () => {
  it('has a card for every routine, with its length and where it works', () => {
    const utils = render(<WorkoutsScreen />);
    const row = within(utils.getByTestId('stretch-row'));
    STRETCH_ROUTINES.forEach((r) => {
      const card = within(utils.getByTestId(`stretch-card-${r.id}`));
      expect(card.getByText(r.title)).toBeTruthy();
      expect(card.getByText(`${routineMinutes(r)} min`)).toBeTruthy();
      expect(card.getByText(areasLabel(r))).toBeTruthy();
    });
    expect(row.getAllByTestId(/^stretch-card-/)).toHaveLength(STRETCH_ROUTINES.length);
  });

  it('opens a routine from its card', () => {
    const utils = render(<WorkoutsScreen />);
    fireEvent.press(utils.getByTestId('stretch-card-desk-reset'));
    expect(router.push).toHaveBeenCalledWith('/workout/stretch/desk-reset');
  });

  it('opens the list from View All', () => {
    const utils = render(<WorkoutsScreen />);
    fireEvent.press(utils.getByText('View All'));
    expect(router.push).toHaveBeenCalledWith('/workout/stretch');
  });
});

describe('the list of routines', () => {
  const shownIds = (utils) => utils.queryAllByTestId(/^stretch-routine-/).map((n) => n.props.testID.replace('stretch-routine-', ''));

  it('starts with every routine, All and Any length chosen', () => {
    const utils = render(<StretchScreen />);
    expect(utils.getByTestId('header').props.children).toBe('Stretch & Mobility');
    expect(shownIds(utils)).toEqual(STRETCH_ROUTINES.map((r) => r.id));
    expect(utils.getByTestId('stretch-count').props.children).toBe(`${STRETCH_ROUTINES.length} routines`);
    expect(utils.getByTestId('stretch-focus-all').props.accessibilityState).toEqual({ selected: true });
    expect(utils.getByTestId('stretch-time-any').props.accessibilityState).toEqual({ selected: true });
  });

  it('shows each routine with its length, how many stretches, where it works, and what it is for', () => {
    const utils = render(<StretchScreen />);
    const r = STRETCH_ROUTINES.find((x) => x.id === 'after-a-run');
    const card = within(utils.getByTestId('stretch-routine-after-a-run'));
    expect(card.getByText(r.title)).toBeTruthy();
    expect(card.getByText(`${routineMinutes(r)} min · ${routineStretches(r).length} stretches · ${areasLabel(r)}`)).toBeTruthy();
    expect(card.getByText(r.description)).toBeTruthy();
  });

  it('filters by focus, and the chip chosen shows as chosen', () => {
    const utils = render(<StretchScreen />);
    fireEvent.press(utils.getByTestId('stretch-focus-upper'));
    expect(shownIds(utils)).toEqual(routinesFor({ focus: 'upper' }).map((r) => r.id));
    expect(utils.getByTestId('stretch-focus-upper').props.accessibilityState).toEqual({ selected: true });
    expect(utils.getByTestId('stretch-focus-all').props.accessibilityState).toEqual({ selected: false });
  });

  it('filters by length', () => {
    const utils = render(<StretchScreen />);
    fireEvent.press(utils.getByTestId('stretch-time-long'));
    expect(shownIds(utils)).toEqual(routinesFor({ time: 'long' }).map((r) => r.id));
  });

  it('filters by both, and counts them', () => {
    const utils = render(<StretchScreen />);
    fireEvent.press(utils.getByTestId('stretch-focus-hips'));
    fireEvent.press(utils.getByTestId('stretch-time-medium'));
    const expected = routinesFor({ focus: 'hips', time: 'medium' });
    expect(shownIds(utils)).toEqual(expected.map((r) => r.id));
    expect(utils.getByTestId('stretch-count').props.children).toBe(`${expected.length} routines`);
  });

  it('has a chip for every focus and every length', () => {
    const utils = render(<StretchScreen />);
    FOCUS_CHOICES.forEach((f) => expect(within(utils.getByTestId(`stretch-focus-${f.id}`)).getByText(f.label)).toBeTruthy());
    TIME_CHOICES.forEach((t) => expect(within(utils.getByTestId(`stretch-time-${t.id}`)).getByText(t.label)).toBeTruthy());
  });

  it('says so, and offers no card, when no routine matches', () => {
    const lib = require('../lib/stretchRoutines');
    const spy = jest.spyOn(lib, 'routinesFor').mockReturnValue([]);
    try {
      const utils = render(<StretchScreen />);
      expect(utils.getByTestId('stretch-none').props.children).toMatch(/try another focus or length/i);
      expect(utils.getByTestId('stretch-count').props.children).toBe('0 routines');
      expect(shownIds(utils)).toEqual([]);
    } finally {
      spy.mockRestore();
    }
  });

  it('says 1 routine, not 1 routines', () => {
    const lib = require('../lib/stretchRoutines');
    const spy = jest.spyOn(lib, 'routinesFor').mockReturnValue([STRETCH_ROUTINES[0]]);
    try {
      expect(render(<StretchScreen />).getByTestId('stretch-count').props.children).toBe('1 routine');
    } finally {
      spy.mockRestore();
    }
  });

  it('opens a routine\'s page from its card', () => {
    const utils = render(<StretchScreen />);
    fireEvent.press(utils.getByTestId('stretch-routine-before-bed'));
    expect(router.push).toHaveBeenCalledWith('/workout/stretch/before-bed');
  });
});

describe('a routine\'s page', () => {
  const open = (id) => {
    global.__params = { id };
    return render(<StretchRoutineScreen />);
  };

  it('shows the title, the length, how many stretches, where it works, and what it is for', () => {
    const r = STRETCH_ROUTINES.find((x) => x.id === 'after-a-run');
    const utils = open('after-a-run');
    expect(utils.getByTestId('header').props.children).toBe('After a Run');
    expect(utils.getByTestId('stretch-meta').props.children).toBe(`${routineMinutes(r)} min · ${routineStretches(r).length} stretches · ${areasLabel(r)}`);
    expect(utils.getByText(r.description)).toBeTruthy();
  });

  it('lists every stretch in order, with how long each lasts and whether to hold or move', () => {
    const utils = open('before-a-run');
    const r = STRETCH_ROUTINES.find((x) => x.id === 'before-a-run');
    routineStretches(r).forEach((s) => {
      const row = within(utils.getByTestId(`stretch-item-${s.id}`));
      expect(row.getByText(s.name)).toBeTruthy();
      expect(row.getByText(`Move · ${s.seconds} sec${s.perSide ? ' each side' : ''}`)).toBeTruthy();
    });
    const rows = utils.getAllByTestId(/^stretch-item-/).map((n) => n.props.testID.replace('stretch-item-', ''));
    expect(rows).toEqual(r.stretches);
    const hold = open('after-a-run');
    expect(within(hold.getByTestId('stretch-item-calf-wall')).getByText('Hold · 30 sec each side')).toBeTruthy();
    expect(within(hold.getByTestId('stretch-item-childs-pose')).getByText('Hold · 40 sec')).toBeTruthy();
  });

  it('tells the person to stretch gently and to stop if it hurts', () => {
    const utils = open('desk-reset');
    expect(utils.getByTestId('stretch-note').props.children).toMatch(/never sharp pain/i);
    expect(utils.getByTestId('stretch-note').props.children).toMatch(/stop if something hurts/i);
  });

  it('opens the player from Start with this routine, and closes it again', () => {
    const utils = open('morning-wake-up');
    expect(utils.queryByTestId('player')).toBeNull();
    fireEvent.press(utils.getByTestId('stretch-start'));
    expect(utils.getByTestId('player')).toBeTruthy();
    expect(global.__player.routine.id).toBe('morning-wake-up');
    act(() => { global.__player.onClose(); });
    expect(utils.queryByTestId('player')).toBeNull();
  });

  it('says so for a routine that is not there, or no id', () => {
    expect(open('nope').getByTestId('stretch-missing')).toBeTruthy();
    expect(open(undefined).getByTestId('stretch-missing')).toBeTruthy();
    expect(open(['a', 'b']).getByTestId('stretch-missing')).toBeTruthy();
    expect(open('nope').queryByTestId('stretch-start')).toBeNull();
  });
});

describe('where the screens sit in the app', () => {
  it('hide the bottom navigation, like every other screen inside Workouts', () => {
    expect(showsBottomNavigation('/workout/stretch')).toBe(false);
    expect(showsBottomNavigation('/workout/stretch/after-a-run')).toBe(false);
    expect(showsBottomNavigation('/workouts')).toBe(true);
  });
});
