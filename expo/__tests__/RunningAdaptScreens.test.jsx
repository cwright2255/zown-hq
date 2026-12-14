// Running plans that adapt, on the screens: the session screen shows the plan made easier (and says why), the program page offers a
// change of week, and the finished screen asks how the session felt. The decisions themselves are in runningAdapt.test.js; the saving
// is in runningStoreAdapt.test.js.
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('../src/config/firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn((...args) => ({ path: args.slice(1).join('/') })),
  getDoc: jest.fn(async () => ({ exists: () => false })),
  setDoc: jest.fn(async () => undefined),
  collection: jest.fn(),
  getDocs: jest.fn(async () => ({ empty: true, docs: [] })),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('expo-router', () => {
  const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
  return { useRouter: () => mockRouter, router: mockRouter, useLocalSearchParams: () => global.__params };
}, { virtual: true });
jest.mock('@/components/ScreenHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/PreviewMuscleHeat', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/PrimaryButton', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return {
    __esModule: true,
    default: ({ title, onPress }) => mockReact.createElement(mockRn.Pressable, { onPress, testID: 'start-session' },
      mockReact.createElement(mockRn.Text, null, title)),
  };
});
jest.mock('@/store/userStore', () => ({ useUserStore: () => ({ user: { uid: 'u1' } }) }));

import { router } from 'expo-router';
import { setDoc } from 'firebase/firestore';
import { useRunningStore } from '../store/runningStore';
import SessionScreen from '../app/running/session/[id]';
import ProgramScreen from '../app/running/[id]';
import ProgramFeelCard from '../components/ProgramFeelCard';
import { RUNNING_PROGRAMS } from '../data/runningPrograms';

const DAY = 24 * 60 * 60 * 1000;
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
const effort = (n, msAgo, extra = {}) => ({
  runId: `r${n}`, week: 1, sessionIndex: 0, at: iso(msAgo), fraction: 1, counted: true, felt: null, ...extra,
});
const setProgress = (progressMap) => act(() => { useRunningStore.setState({ programProgress: progressMap, programs: RUNNING_PROGRAMS }); });
const progressOf = (id = 'c25k') => useRunningStore.getState().programProgress[id];

beforeEach(() => {
  jest.clearAllMocks();
  // The program page asks the cloud for the runs and the programs when it opens; what these tests set up in the store is what it shows.
  useRunningStore.setState({
    programProgress: {}, programs: RUNNING_PROGRAMS, runs: [], favoriteProgramIds: [],
    loadRuns: jest.fn(), loadRunningPrograms: jest.fn(),
  });
});

describe('the session screen', () => {
  const open = (params) => {
    global.__params = params;
    return render(<SessionScreen />);
  };
  const week1 = { programId: 'c25k', week: '1', sessionIndex: '1' };
  // Week 1, one session done, and the last one felt hard: session 2 (index 1) is the one the person is up to.
  const afterHard = (extra = {}) => ({
    c25k: { currentWeek: 1, completedSessionIndexes: [0], history: [effort(1, DAY, { felt: 'hard' })], ...extra },
  });

  it('shows the plan as written when nothing has gone wrong', () => {
    setProgress({ c25k: { currentWeek: 1, completedSessionIndexes: [0], history: [effort(1, DAY, { felt: 'right' })] } });
    const utils = open(week1);
    expect(utils.queryByTestId('adapt-card')).toBeNull();
    expect(utils.getByText(/20 min total, 8 min running/)).toBeTruthy();
    expect(utils.getAllByText('1 min').length).toBeGreaterThan(0);
  });

  it('shows the plan as written for a program that has not been started', () => {
    const utils = open(week1);
    expect(utils.queryByTestId('adapt-card')).toBeNull();
    expect(utils.getByText(/20 min total/)).toBeTruthy();
  });

  it('starts the written plan with no ease', () => {
    const utils = open(week1);
    fireEvent.press(utils.getByTestId('start-session'));
    const params = router.push.mock.calls[0][0].params;
    expect(router.push.mock.calls[0][0].pathname).toBe('/running/active');
    expect(params).toEqual({ programId: 'c25k', week: '1', sessionIndex: '1', audioCues: 'true' });
  });

  describe('after a session that felt hard', () => {
    beforeEach(() => setProgress(afterHard()));

    it('says the plan was adjusted, and why', () => {
      const utils = open(week1);
      expect(utils.getByText('Adjusted for you')).toBeTruthy();
      expect(utils.getByTestId('adapt-reason').props.children).toMatch(/felt hard/);
    });

    it('shows the shorter runs and longer walks, and the new total', () => {
      const utils = open(week1);
      expect(utils.getAllByText('0:50').length).toBe(8); // runs: 60 s became 50 s
      expect(utils.getAllByText('1:50').length).toBe(8); // walks: 90 s became 110 s
      expect(utils.queryByText('1 min')).toBeNull();
      expect(utils.getByText(/21:20 total, 6:40 running/)).toBeTruthy();
    });

    it('starts the easier plan', () => {
      const utils = open(week1);
      fireEvent.press(utils.getByTestId('start-session'));
      expect(router.push.mock.calls[0][0].params).toMatchObject({ programId: 'c25k', week: '1', sessionIndex: '1', ease: '1' });
    });

    it('runs it as written when the person says so, and can go back', () => {
      const utils = open(week1);
      fireEvent.press(utils.getByTestId('adapt-toggle'));
      expect(utils.getByText('Plan as written')).toBeTruthy();
      expect(utils.getByText('Use the adjusted plan')).toBeTruthy();
      expect(utils.getByText(/20 min total, 8 min running/)).toBeTruthy();
      expect(utils.queryByText('0:50')).toBeNull();
      fireEvent.press(utils.getByTestId('start-session'));
      expect(router.push.mock.calls[0][0].params.ease).toBeUndefined();

      fireEvent.press(utils.getByTestId('adapt-toggle'));
      expect(utils.getByText('Adjusted for you')).toBeTruthy();
      expect(utils.getByText(/21:20 total/)).toBeTruthy();
      fireEvent.press(utils.getByTestId('start-session'));
      expect(router.push.mock.calls[1][0].params.ease).toBe('1');
    });

    it('leaves the sessions that are not up next as written', () => {
      expect(open({ ...week1, sessionIndex: '0' }).queryByTestId('adapt-card')).toBeNull();
      expect(open({ ...week1, sessionIndex: '2' }).queryByTestId('adapt-card')).toBeNull();
      expect(open({ ...week1, week: '2', sessionIndex: '0' }).queryByTestId('adapt-card')).toBeNull();
    });
  });

  it('says so when the last session was ended early', () => {
    setProgress(afterHard({ history: [effort(1, DAY, { counted: false, fraction: 0.4 })] }));
    const utils = open(week1);
    expect(utils.getByTestId('adapt-reason').props.children).toMatch(/ended your last session early/);
  });

  it('eases two steps after two hard sessions in a row', () => {
    setProgress(afterHard({ history: [effort(1, 2 * DAY, { felt: 'hard' }), effort(2, DAY, { counted: false, fraction: 0.5 })] }));
    const utils = open(week1);
    expect(utils.getByTestId('adapt-reason').props.children).toMatch(/last two sessions were hard/);
    expect(utils.getAllByText('0:40').length).toBe(8); // 60 s became 40 s
    fireEvent.press(utils.getByTestId('start-session'));
    expect(router.push.mock.calls[0][0].params.ease).toBe('2');
  });

  it('is back to the written plan after a session that went well', () => {
    setProgress(afterHard({ history: [effort(1, 2 * DAY, { felt: 'hard' }), effort(2, DAY, { felt: 'right' })] }));
    expect(open(week1).queryByTestId('adapt-card')).toBeNull();
  });

  it('shows nothing eased for a plan that is a distance, not intervals', () => {
    setProgress({ '10k-training': { currentWeek: 1, completedSessionIndexes: [], history: [effort(1, DAY, { felt: 'hard' })] } });
    const utils = open({ programId: '10k-training', week: '1', sessionIndex: '0' });
    expect(utils.queryByTestId('adapt-card')).toBeNull();
    expect(utils.getByText(/km continuous run/)).toBeTruthy();
  });

  it('still says the session is not found', () => {
    setProgress(afterHard());
    expect(open({ programId: 'nope', week: '1', sessionIndex: '0' }).getByText('Session not found.')).toBeTruthy();
  });
});

describe('the program page', () => {
  const open = (id = 'c25k') => {
    global.__params = { id };
    return render(<ProgramScreen />);
  };
  const easy = (n, msAgo) => effort(n, msAgo, { felt: 'easy' });

  it('offers nothing before the program is started', () => {
    expect(open().queryByTestId('program-suggestion')).toBeNull();
  });

  it('offers nothing when there is nothing to go on', () => {
    setProgress({ c25k: { currentWeek: 3, completedSessionIndexes: [] } });
    expect(open().queryByTestId('program-suggestion')).toBeNull();
  });

  describe('after two easy sessions', () => {
    beforeEach(() => setProgress({
      c25k: { currentWeek: 3, completedSessionIndexes: [0, 1], history: [easy(1, 2 * DAY), easy(2, DAY)] },
    }));

    it('offers the next week', () => {
      const utils = open();
      expect(utils.getByText('Ready for more?')).toBeTruthy();
      expect(utils.getByTestId('program-suggestion-text').props.children).toMatch(/move up to week 4/);
      expect(utils.getByText('Move up to week 4')).toBeTruthy();
      expect(utils.getByText('Keep my plan')).toBeTruthy();
    });

    it('moves up when the person says yes, then offers nothing more', () => {
      const utils = open();
      fireEvent.press(utils.getByTestId('program-suggestion-accept'));
      expect(progressOf()).toMatchObject({ currentWeek: 4, completedSessionIndexes: [] });
      expect(progressOf().history).toHaveLength(2);
      expect(utils.queryByTestId('program-suggestion')).toBeNull();
      const write = setDoc.mock.calls[setDoc.mock.calls.length - 1];
      expect(write[0].path).toBe('users/u1/data/running');
      expect(write[1].programProgress.c25k.currentWeek).toBe(4);
    });

    it('stays at the same week when the person says to keep the plan, and stays quiet', () => {
      const utils = open();
      fireEvent.press(utils.getByTestId('program-suggestion-dismiss'));
      expect(progressOf().currentWeek).toBe(3);
      expect(progressOf().completedSessionIndexes).toEqual([0, 1]);
      expect(typeof progressOf().dismissedSuggestion).toBe('string');
      expect(utils.queryByTestId('program-suggestion')).toBeNull();
      expect(open().queryByTestId('program-suggestion')).toBeNull(); // still quiet when opened again
    });

    it('is only for the program it belongs to', () => {
      expect(open('speed-builder').queryByTestId('program-suggestion')).toBeNull();
    });
  });

  it('offers going back a week after a long break', () => {
    setProgress({ c25k: { currentWeek: 5, completedSessionIndexes: [], history: [effort(1, 20 * DAY)] } });
    const utils = open();
    expect(utils.getByText('Ease back in?')).toBeTruthy();
    expect(utils.getByTestId('program-suggestion-text').props.children).toMatch(/20 days/);
    fireEvent.press(utils.getByTestId('program-suggestion-accept'));
    expect(progressOf().currentWeek).toBe(4);
    expect(open().queryByTestId('program-suggestion')).toBeNull();
  });

  it('offers going back a week after two hard sessions', () => {
    setProgress({
      c25k: { currentWeek: 5, completedSessionIndexes: [], history: [effort(1, 3 * DAY, { felt: 'hard' }), effort(2, 2 * DAY, { counted: false, fraction: 0.4 })] },
    });
    const utils = open();
    expect(utils.getByText('Go back to week 4')).toBeTruthy();
  });

  it('does not offer a week past the end of the program', () => {
    const last = RUNNING_PROGRAMS.find((p) => p.id === 'c25k').weeks.length;
    setProgress({ c25k: { currentWeek: last, completedSessionIndexes: [], history: [easy(1, 2 * DAY), easy(2, DAY)] } });
    expect(open().queryByTestId('program-suggestion')).toBeNull();
  });

  it('still shows the rest of the page', () => {
    setProgress({ c25k: { currentWeek: 3, completedSessionIndexes: [0, 1], history: [easy(1, 2 * DAY), easy(2, DAY)] } });
    const utils = open();
    expect(utils.getByText('Weekly Plan')).toBeTruthy();
    expect(utils.getByText('Continue Program')).toBeTruthy();
    expect(utils.getByText('Progress')).toBeTruthy();
  });
});

describe('the "how did it feel" card', () => {
  const open = (runId = 'r1') => render(<ProgramFeelCard runId={runId} uid="u1" />);
  const started = (extra = {}) => ({
    c25k: { currentWeek: 1, completedSessionIndexes: [0], history: [effort(1, DAY, extra)] },
  });

  it('asks about a session of a program', () => {
    setProgress(started());
    const utils = open();
    expect(utils.getByText('How did that session feel?')).toBeTruthy();
    ['easy', 'right', 'hard'].forEach((id) => expect(utils.getByTestId(`program-feel-${id}`)).toBeTruthy());
    expect(utils.getByText('Too easy')).toBeTruthy();
    expect(utils.getByText('Just right')).toBeTruthy();
    expect(utils.getByText('Too hard')).toBeTruthy();
    expect(utils.queryByTestId('program-feel-answer')).toBeNull();
  });

  it('shows nothing for a run that was not a session of a program', () => {
    setProgress(started());
    expect(open('some-other-run').toJSON()).toBeNull();
    setProgress({});
    expect(open().toJSON()).toBeNull();
  });

  it('shows nothing for a session that was ended early, which already told the plan', () => {
    setProgress(started({ counted: false, fraction: 0.4 }));
    expect(open().toJSON()).toBeNull();
  });

  it.each([
    ['easy', /move you up a week/],
    ['right', /plan stays as it is/],
    ['hard', /a little less running/],
  ])('keeps "%s" with the session and says what it means', (felt, answer) => {
    setProgress(started());
    const utils = open();
    fireEvent.press(utils.getByTestId(`program-feel-${felt}`));
    expect(progressOf().history[0].felt).toBe(felt);
    expect(utils.getByTestId('program-feel-answer').props.children).toMatch(answer);
    expect(utils.getByTestId(`program-feel-${felt}`).props.accessibilityState.selected).toBe(true);
    const write = setDoc.mock.calls[setDoc.mock.calls.length - 1];
    expect(write[0].path).toBe('users/u1/data/running');
    expect(write[1].programProgress.c25k.history[0].felt).toBe(felt);
  });

  it('lets the person change the answer', () => {
    setProgress(started());
    const utils = open();
    fireEvent.press(utils.getByTestId('program-feel-hard'));
    fireEvent.press(utils.getByTestId('program-feel-right'));
    expect(progressOf().history[0].felt).toBe('right');
    expect(utils.getByTestId('program-feel-hard').props.accessibilityState.selected).toBe(false);
    expect(utils.getByTestId('program-feel-right').props.accessibilityState.selected).toBe(true);
  });

  it('shows the answer already given when it is opened again', () => {
    setProgress(started({ felt: 'hard' }));
    const utils = open();
    expect(utils.getByTestId('program-feel-hard').props.accessibilityState.selected).toBe(true);
    expect(utils.getByTestId('program-feel-answer')).toBeTruthy();
  });

  it('finds the session whichever program it belongs to', () => {
    setProgress({
      c25k: { currentWeek: 1, completedSessionIndexes: [], history: [effort(1, DAY)] },
      'speed-builder': { currentWeek: 2, completedSessionIndexes: [], history: [effort(7, DAY, { week: 1 })] },
    });
    const utils = open('r7');
    fireEvent.press(utils.getByTestId('program-feel-easy'));
    expect(progressOf('speed-builder').history[0].felt).toBe('easy');
    expect(progressOf('c25k').history[0].felt).toBeNull();
  });
});
