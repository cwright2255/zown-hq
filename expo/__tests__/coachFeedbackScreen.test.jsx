// What the Coach screen counts to learn when the coach got something wrong (lib/coachFeedback.js): a thumb on an answer, what becomes of a
// proposal, and what the app had to fix or turn down in a reply. The events carry names and short codes only, never what was typed or said.
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { Ionicons: ({ name }) => mockReact.createElement(mockRn.Text, null, name) };
}, { virtual: true });
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return {
    SafeAreaView: (props) => mockReact.createElement(mockRn.View, null, props.children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
}, { virtual: true });
jest.mock('@/services/aiService', () => ({ chatAI: jest.fn() }));
jest.mock('@/services/coachActionService', () => ({ executeCoachActions: jest.fn() }));
jest.mock('@/services/coachService', () => ({
  buildCoachSystemPrompt: jest.fn(() => ({ role: 'system', content: 'SYSTEM PROMPT' })),
  buildUserDataContext: jest.fn(() => ({ role: 'system', content: 'DATA CONTEXT' })),
  getCoachHistory: jest.fn(async () => []),
  saveCoachMessage: jest.fn(async () => undefined),
  summarizeLiftPRs: jest.fn(() => []),
  summarizeCardioVolume: jest.fn(() => null),
}));
jest.mock('@/services/coachSnapshotService', () => ({
  loadSnapshotSources: jest.fn(async () => []),
  loadHabitSources: jest.fn(async () => undefined),
  buildSnapshotFromStores: jest.fn(() => ({ role: 'system', content: 'SNAPSHOT' })),
  buildCatalogFromStores: jest.fn(() => null),
  buildCalendarChangeFromStores: jest.fn(() => null),
  readPlanningContext: jest.fn(() => ({ completedWorkouts: [], calendarEvents: [] })),
}));
jest.mock('@/services/coachMemoryService', () => ({
  refreshCoachMemory: jest.fn(async () => undefined),
  loadCoachMemory: jest.fn(async () => undefined),
  getCachedCoachMemory: jest.fn(() => ({ facts: [], paused: false, upTo: 0, updatedAt: 0 })),
}));
jest.mock('@/store/userStore', () => ({ useUserStore: () => ({ user: { uid: 'u1', name: 'Cj' } }) }));
jest.mock('@/store/settingsStore', () => ({ useSettingsStore: { getState: () => ({ coachCanAddToCalendar: global.__calendarSwitch }) } }));
jest.mock('@/store/workoutStore', () => ({
  useWorkoutStore: () => ({ completedWorkouts: [], loadWorkouts: async () => {}, getExerciseHistory: async () => [] }),
}));
jest.mock('@/store/runningStore', () => ({ useRunningStore: () => ({ runs: [], loadRuns: async () => {} }) }));
jest.mock('@/store/hikingStore', () => ({ useHikingStore: () => ({ completedHikes: [], loadCompletedHikes: async () => {} }) }));
jest.mock('@/src/services/analytics', () => ({
  logAICoachUsed: jest.fn(), logCoachFeedback: jest.fn(), logCoachProposalOutcome: jest.fn(), logCoachActionProblem: jest.fn(),
}));

import CoachScreen from '../app/coach';
import { chatAI } from '@/services/aiService';
import { executeCoachActions } from '@/services/coachActionService';
import { logCoachFeedback, logCoachProposalOutcome, logCoachActionProblem } from '@/src/services/analytics';

const flush = () => act(async () => {});
const block = (actions) => `<zown_action>${JSON.stringify(actions)}</zown_action>`;
const GOAL = block([{ type: 'goal', goals: [{ title: 'Run 5k', target: 5, unit: 'km' }] }]);
const PROGRAM = { type: 'schedule_program', programId: 'push-pull-legs', weekdays: ['Mon', 'Wed', 'Fri'] };

let utils;
let error;
beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 7, 6, 0), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  global.__calendarSwitch = true;
  jest.clearAllMocks();
  error = jest.spyOn(console, 'error').mockImplementation(() => {});
  utils = render(<CoachScreen />);
  await flush();
});
afterEach(() => { jest.useRealTimers(); error.mockRestore(); });

// The clock is fixed so the dates are, and the screen names each message by the time it was made: let a few milliseconds pass between turns.
const tick = () => jest.setSystemTime(Date.now() + 10);
const say = async (text) => {
  tick();
  fireEvent.changeText(utils.getByPlaceholderText('Ask your coach anything...'), text);
  fireEvent.press(utils.getByText('arrow-up'));
  await flush();
};
const thumbs = (label) => utils.queryAllByLabelText(label);
const yes = () => act(async () => { tick(); fireEvent.press(utils.getByText('Yes, do it')); });
const no = () => act(async () => { tick(); fireEvent.press(utils.getByText('No thanks')); });

describe('the thumbs', () => {
  it('are under each answer the coach gives, and not under the welcome, an error, or a result of saying yes or no', async () => {
    expect(thumbs('Good answer')).toHaveLength(0);
    chatAI.mockResolvedValue('Eat more protein.');
    await say('What should I eat?');
    expect(thumbs('Good answer')).toHaveLength(1);
    expect(thumbs('Not a good answer')).toHaveLength(1);

    chatAI.mockResolvedValue(`Here is a goal.\n${GOAL}`);
    await say('Set me a goal');
    expect(thumbs('Good answer')).toHaveLength(2);

    executeCoachActions.mockResolvedValue({ message: 'Done - saved.', links: [], failures: [] });
    await yes();
    expect(utils.getByText('Done - saved.')).toBeTruthy();
    expect(thumbs('Good answer')).toHaveLength(2);

    chatAI.mockRejectedValue(new Error('network'));
    await say('Are you there?');
    expect(utils.getByText(/couldn't respond just now/)).toBeTruthy();
    expect(thumbs('Good answer')).toHaveLength(2);
  });

  it('a tap rates the answer: it is counted once, as a chat answer with no action, and the thumb shows as chosen', async () => {
    chatAI.mockResolvedValue('Eat more protein.');
    await say('What should I eat?');
    expect(utils.getByLabelText('Good answer').props.accessibilityState.selected).toBe(false);
    fireEvent.press(utils.getByLabelText('Good answer'));
    expect(logCoachFeedback).toHaveBeenCalledTimes(1);
    expect(logCoachFeedback).toHaveBeenCalledWith('up', 'chat', 'none', false);
    expect(utils.getByLabelText('Good answer').props.accessibilityState.selected).toBe(true);
    expect(utils.getByLabelText('Not a good answer').props.accessibilityState.selected).toBe(false);
    expect(utils.getByText('thumbs-up')).toBeTruthy();
    expect(utils.getByText('thumbs-down-outline')).toBeTruthy();
  });

  it('have a touch area bigger than the icon', async () => {
    chatAI.mockResolvedValue('Eat more protein.');
    await say('What should I eat?');
    ['Good answer', 'Not a good answer'].forEach((label) => {
      const slop = utils.getByLabelText(label).props.hitSlop;
      expect(slop === undefined ? 0 : typeof slop === 'number' ? slop : slop.top).toBeGreaterThanOrEqual(6);
    });
  });

  it('a second tap on the same thumb takes it back, and counts nothing more', async () => {
    chatAI.mockResolvedValue('Eat more protein.');
    await say('What should I eat?');
    fireEvent.press(utils.getByLabelText('Not a good answer'));
    fireEvent.press(utils.getByLabelText('Not a good answer'));
    expect(logCoachFeedback).toHaveBeenCalledTimes(1);
    expect(utils.getByLabelText('Not a good answer').props.accessibilityState.selected).toBe(false);
    expect(utils.getByText('thumbs-down-outline')).toBeTruthy();
  });

  it('the other thumb changes the rating, and is counted as a changed mind', async () => {
    chatAI.mockResolvedValue('Eat more protein.');
    await say('What should I eat?');
    fireEvent.press(utils.getByLabelText('Good answer'));
    fireEvent.press(utils.getByLabelText('Not a good answer'));
    expect(logCoachFeedback).toHaveBeenCalledTimes(2);
    expect(logCoachFeedback).toHaveBeenLastCalledWith('down', 'chat', 'none', true);
    expect(utils.getByLabelText('Good answer').props.accessibilityState.selected).toBe(false);
    expect(utils.getByLabelText('Not a good answer').props.accessibilityState.selected).toBe(true);
  });

  it('are kept apart: rating one answer leaves the others as they were', async () => {
    chatAI.mockResolvedValueOnce('First answer.').mockResolvedValueOnce('Second answer.');
    await say('One');
    await say('Two');
    fireEvent.press(utils.getAllByLabelText('Good answer')[1]);
    expect(utils.getAllByLabelText('Good answer')[0].props.accessibilityState.selected).toBe(false);
    expect(utils.getAllByLabelText('Good answer')[1].props.accessibilityState.selected).toBe(true);
  });

  it('on an answer that comes with a proposal say so, and which kinds of action it had', async () => {
    chatAI.mockResolvedValue(`Here is a goal and a program.\n${block([{ type: 'goal', goals: [{ title: 'Run 5k', target: 5, unit: 'km' }] }, PROGRAM])}`);
    await say('Set me a goal and a program');
    fireEvent.press(utils.getByLabelText('Not a good answer'));
    expect(logCoachFeedback).toHaveBeenCalledWith('down', 'proposal', 'schedule_program,goal', false);
  });

  it('still work after the proposal has been answered', async () => {
    chatAI.mockResolvedValue(`Here is a goal.\n${GOAL}`);
    await say('Set me a goal');
    executeCoachActions.mockResolvedValue({ message: 'Done - saved.', links: [], failures: [] });
    await yes();
    fireEvent.press(utils.getByLabelText('Good answer'));
    expect(logCoachFeedback).toHaveBeenCalledWith('up', 'proposal', 'goal', false);
  });
});

describe('what becomes of a proposal', () => {
  const propose = async () => {
    chatAI.mockResolvedValue(`Here is a goal.\n${GOAL}`);
    await say('Set me a goal');
  };

  it('yes, and it was saved: accepted', async () => {
    executeCoachActions.mockResolvedValue({ message: 'Done.', links: [], failures: [] });
    await propose();
    await yes();
    expect(logCoachProposalOutcome).toHaveBeenCalledTimes(1);
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('accepted', 'goal');
  });

  it('a typed yes counts the same as the button', async () => {
    executeCoachActions.mockResolvedValue({ message: 'Done.', links: [], failures: [] });
    await propose();
    await say('yes');
    expect(logCoachProposalOutcome).toHaveBeenCalledTimes(1);
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('accepted', 'goal');
  });

  it('yes, and only some of it was saved: partly', async () => {
    executeCoachActions.mockResolvedValue({ message: 'Done, mostly.', links: [], failures: ['goal'] });
    chatAI.mockResolvedValue(`Here.\n${block([{ type: 'goal', goals: [{ title: 'Run 5k', target: 5, unit: 'km' }] }, PROGRAM])}`);
    await say('Set me both');
    await yes();
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('partly', 'schedule_program,goal');
  });

  it('yes, and none of it was saved: failed, and the card is still there to try again', async () => {
    executeCoachActions.mockResolvedValue({ message: 'It went wrong.', links: [], failures: ['goal'] });
    await propose();
    await yes();
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('failed', 'goal');
    expect(utils.getByText('Yes, do it')).toBeTruthy();
  });

  it('yes, and saving threw: failed', async () => {
    executeCoachActions.mockRejectedValue(new Error('offline'));
    await propose();
    await yes();
    expect(logCoachProposalOutcome).toHaveBeenCalledTimes(1);
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('failed', 'goal');
  });

  it('no thanks: declined', async () => {
    await propose();
    await no();
    expect(executeCoachActions).not.toHaveBeenCalled();
    expect(logCoachProposalOutcome).toHaveBeenCalledTimes(1);
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('declined', 'goal');
  });

  it('a typed no counts the same as the button', async () => {
    await propose();
    await say('no');
    expect(logCoachProposalOutcome).toHaveBeenCalledTimes(1);
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('declined', 'goal');
  });

  it('something else typed while it is open: changed, once', async () => {
    await propose();
    chatAI.mockResolvedValue('Sure, how about a 10k instead?');
    await say('Make it a 10k instead');
    expect(logCoachProposalOutcome).toHaveBeenCalledTimes(1);
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('changed', 'goal');
    await say('Thanks');
    expect(logCoachProposalOutcome).toHaveBeenCalledTimes(1);
  });

  it('is not counted when there was nothing to say yes or no to', async () => {
    chatAI.mockResolvedValue('Eat more protein.');
    await say('What should I eat?');
    await say('no');
    await say('Thanks');
    expect(logCoachProposalOutcome).not.toHaveBeenCalled();
  });

  it('is not counted again when the same card is tapped twice', async () => {
    let finish;
    executeCoachActions.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await propose();
    const press = () => act(async () => { fireEvent.press(utils.getByText('Yes, do it')); });
    await press();
    // While it is saving the card has no buttons left to tap; a stale press of the first one does nothing.
    const stale = utils.queryByText('Yes, do it');
    if (stale) fireEvent.press(stale);
    await act(async () => { finish({ message: 'Done.', links: [], failures: [] }); });
    expect(executeCoachActions).toHaveBeenCalledTimes(1);
    expect(logCoachProposalOutcome).toHaveBeenCalledTimes(1);
  });
});

describe('what the app had to fix or turn down in a reply', () => {
  it('nothing is counted for an answer that went through, or has no action', async () => {
    chatAI.mockResolvedValue(`Here is a goal.\n${GOAL}`);
    await say('Set me a goal');
    chatAI.mockResolvedValue('Eat more protein.');
    await say('What should I eat?');
    expect(logCoachActionProblem).not.toHaveBeenCalled();
  });

  it('a block it could not read', async () => {
    chatAI.mockResolvedValue('Sure.\n<zown_action>{not json</zown_action>');
    await say('Set me a goal');
    expect(logCoachActionProblem).toHaveBeenCalledTimes(1);
    expect(logCoachActionProblem).toHaveBeenCalledWith('block_unreadable', 'none');
  });

  it('a block with nothing in it the app can use', async () => {
    chatAI.mockResolvedValue(`Sure.\n${block([{ type: 'delete_everything' }])}`);
    await say('Set me a goal');
    expect(logCoachActionProblem).toHaveBeenCalledTimes(1);
    expect(logCoachActionProblem).toHaveBeenCalledWith('nothing_valid', 'other');
  });

  it('something it asked for that was not usable', async () => {
    chatAI.mockResolvedValue(`Sure.\n${block([{ type: 'goal', goals: [{ title: '', target: 0 }] }])}`);
    await say('Set me a goal');
    expect(logCoachActionProblem).toHaveBeenCalledWith('items_dropped', 'goal');
  });

  it('a program on the wrong number of days', async () => {
    chatAI.mockResolvedValue(`Okay.\n${block([{ ...PROGRAM, weekdays: ['Mon', 'Fri'] }])}`);
    await say('Put my push pull on Monday and Friday');
    expect(logCoachActionProblem).toHaveBeenCalledTimes(1);
    expect(logCoachActionProblem).toHaveBeenCalledWith('program_days_count', 'schedule_program');
  });

  it('the calendar asked for while the switch is off', async () => {
    global.__calendarSwitch = false;
    chatAI.mockResolvedValue(`Done.\n${block([PROGRAM])}`);
    await say('Put my push pull on Monday, Wednesday and Friday');
    expect(logCoachActionProblem).toHaveBeenCalledWith('calendar_off', 'schedule_program');
  });

  it('each problem once, with the kinds of action the coach asked for', async () => {
    chatAI.mockResolvedValue(`Okay.\n${block([{ type: 'goal', goals: [{ title: '', target: 0 }] }, { ...PROGRAM, weekdays: ['Mon'] }])}`);
    await say('Both please');
    const calls = logCoachActionProblem.mock.calls.map((c) => c.join('|')).sort();
    expect(calls).toEqual(['items_dropped|schedule_program,goal', 'program_days_count|schedule_program,goal']);
  });

  it('nothing when the coach could not answer', async () => {
    chatAI.mockRejectedValue(new Error('network'));
    await say('Hello');
    expect(logCoachActionProblem).not.toHaveBeenCalled();
  });
});

describe('what is sent', () => {
  it('is only rating, kinds and short codes: nothing the person typed, nothing the coach wrote', async () => {
    const secret = 'My knee hurts and I weigh 187 lbs';
    executeCoachActions.mockResolvedValue({ message: 'Done.', links: [], failures: [] });
    chatAI.mockResolvedValue(`${secret}, so here is a goal.\n${block([{ type: 'goal', goals: [{ title: secret, target: 5, unit: 'km' }] }, { type: 'Say hi to Cj', x: secret }])}`);
    await say(secret);
    fireEvent.press(utils.getByLabelText('Good answer'));
    await yes();
    chatAI.mockResolvedValue(`Hm.\n<zown_action>${secret} {oops</zown_action>`);
    await say(`${secret} again`);

    const sent = [logCoachFeedback, logCoachProposalOutcome, logCoachActionProblem].flatMap((fn) => fn.mock.calls.flat());
    expect(sent.length).toBeGreaterThan(3);
    sent.forEach((value) => {
      expect(typeof value === 'string' || typeof value === 'boolean').toBe(true);
      if (typeof value === 'string') expect(value).toMatch(/^[a-z_,]+$/);
    });
    expect(JSON.stringify(sent)).not.toMatch(/knee|187|Cj|goal title/i);
  });
});
