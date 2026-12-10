// Asking the coach to put a training program on the calendar, seen from the Coach screen: it is told about the programs and recipes,
// its schedule_program action comes up as a Yes / No card, and one that cannot be done is explained in the chat instead.
// The time is fixed at Monday 7 December 2026, 6:00 AM, in America/New_York (jest.global-setup.js).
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
jest.mock('@/src/services/analytics', () => ({
  logAICoachUsed: jest.fn(), logCoachFeedback: jest.fn(), logCoachProposalOutcome: jest.fn(), logCoachActionProblem: jest.fn(),
}));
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
  buildCatalogFromStores: jest.fn(),
  buildCalendarChangeFromStores: jest.fn(),
  readPlanningContext: jest.fn(),
}));
jest.mock('@/services/coachMemoryService', () => ({
  refreshCoachMemory: jest.fn(async () => undefined),
  loadCoachMemory: jest.fn(async () => undefined),
  getCachedCoachMemory: jest.fn(() => ({ facts: [], paused: false, upTo: 0, updatedAt: 0 })),
}));
jest.mock('@/store/userStore', () => ({ useUserStore: () => ({ user: { uid: 'u1', name: 'Cj' } }) }));
jest.mock('@/store/settingsStore', () => ({
  useSettingsStore: { getState: () => ({ coachCanAddToCalendar: global.__calendarSwitch }) },
}));
jest.mock('@/store/workoutStore', () => ({
  useWorkoutStore: () => ({ completedWorkouts: [], loadWorkouts: async () => {}, getExerciseHistory: async () => [] }),
}));
jest.mock('@/store/runningStore', () => ({ useRunningStore: () => ({ runs: [], loadRuns: async () => {} }) }));
jest.mock('@/store/hikingStore', () => ({ useHikingStore: () => ({ completedHikes: [], loadCompletedHikes: async () => {} }) }));

import CoachScreen from '../app/coach';
import { chatAI } from '@/services/aiService';
import { executeCoachActions } from '@/services/coachActionService';
import { buildCatalogFromStores, readPlanningContext } from '@/services/coachSnapshotService';
import { CALENDAR_OFF_NOTE } from '../lib/coachActions';

const flush = () => act(async () => {});
const block = (actions) => `<zown_action>${JSON.stringify(actions)}</zown_action>`;
const PROGRAM = { type: 'schedule_program', programId: 'push-pull-legs', weekdays: ['Mon', 'Wed', 'Fri'] };

let utils;
let error;
beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 7, 6, 0), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  global.__calendarSwitch = true;
  jest.clearAllMocks();
  buildCatalogFromStores.mockReturnValue({ role: 'system', content: 'CATALOG' });
  readPlanningContext.mockReturnValue({ completedWorkouts: [], calendarEvents: [] });
  error = jest.spyOn(console, 'error').mockImplementation(() => {});
  utils = render(<CoachScreen />);
  await flush();
});
afterEach(() => { jest.useRealTimers(); error.mockRestore(); });

const say = async (text) => {
  fireEvent.changeText(utils.getByPlaceholderText('Ask your coach anything...'), text);
  fireEvent.press(utils.getByText('arrow-up'));
  await flush();
};

describe('what the coach is sent', () => {
  it('has the programs and recipes message after the snapshot, read with the calendar switch as it is now', async () => {
    chatAI.mockResolvedValue('Okay.');
    await say('What programs do I have?');
    const sent = chatAI.mock.calls[0][0].map((m) => m.content);
    expect(sent).toEqual(['SYSTEM PROMPT', 'SNAPSHOT', 'CATALOG', 'DATA CONTEXT', 'What programs do I have?']);
    expect(buildCatalogFromStores).toHaveBeenCalledWith({ calendar: true });
    global.__calendarSwitch = false;
    await say('And now?');
    expect(buildCatalogFromStores).toHaveBeenLastCalledWith({ calendar: false });
  });

  it('is sent without it when there is nothing to say', async () => {
    buildCatalogFromStores.mockReturnValue(null);
    chatAI.mockResolvedValue('Okay.');
    await say('Hi');
    expect(chatAI.mock.calls[0][0].map((m) => m.content)).toEqual(['SYSTEM PROMPT', 'SNAPSHOT', 'DATA CONTEXT', 'Hi']);
  });
});

describe('a program for Monday, Wednesday and Friday', () => {
  it('comes up as a card that says what it will do, and asks', async () => {
    chatAI.mockResolvedValue(`Here's Push Pull Powerhouse on Monday, Wednesday and Friday, 7 AM.\n${block([PROGRAM])}`);
    await say('Put my push pull program on Monday, Wednesday and Friday');
    expect(utils.getByText('• Put Push Pull Powerhouse on your calendar: 27 sessions, Mon/Wed/Fri at 7:00 AM, Dec 7 to Feb 5')).toBeTruthy();
    expect(utils.getByText(/Want me to put this program on your calendar\?/)).toBeTruthy();
    expect(utils.getByText('Yes, do it')).toBeTruthy();
    expect(utils.queryByText(/zown_action/)).toBeNull();
  });

  it('is put on the calendar when the person says yes, as the 27 sessions that were on the card', async () => {
    executeCoachActions.mockResolvedValue({ message: 'Done - I put Push Pull Powerhouse on your calendar (27 sessions).', links: [{ label: 'Open Calendar', route: '/calendar' }], failures: [] });
    chatAI.mockResolvedValue(`Here it is. Want me to add it?\n${block([PROGRAM])}`);
    await say('Put my push pull program on Monday, Wednesday and Friday');
    await act(async () => { fireEvent.press(utils.getByText('Yes, do it')); });
    expect(executeCoachActions).toHaveBeenCalledTimes(1);
    const [actions] = executeCoachActions.mock.calls[0];
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ type: 'schedule_program', programId: 'push-pull-legs', sessions: 27, weekdays: [1, 3, 5] });
    expect(actions[0].events).toHaveLength(27);
    expect(utils.getByText('Done - I put Push Pull Powerhouse on your calendar (27 sessions).')).toBeTruthy();
  });

  it('carries on from the week the person is in, and says which week', async () => {
    const done = [0, 1, 2].map((d) => ({ programId: 'push-pull-legs', programWeek: 1, programDay: d }));
    readPlanningContext.mockReturnValue({ completedWorkouts: done, calendarEvents: [] });
    chatAI.mockResolvedValue(`Carrying on. Want me to add it?\n${block([PROGRAM])}`);
    await say('Put the rest of my program on my calendar');
    expect(utils.getByText(/24 sessions, Mon\/Wed\/Fri at 7:00 AM, Dec 7 to Jan 29, from week 2/)).toBeTruthy();
  });

  it('says it replaces the sessions already on the calendar', async () => {
    const before = require('../lib/programSchedule').buildProgramSchedule({
      program: require('../data/workoutPrograms').getProgram('push-pull-legs'), weekdays: [2, 4, 6], now: new Date(2026, 11, 7, 6, 0),
    }).events.map((e) => ({ ...e, doneDates: [] }));
    readPlanningContext.mockReturnValue({ completedWorkouts: [], calendarEvents: before });
    chatAI.mockResolvedValue(`Moving it. Want me to?\n${block([PROGRAM])}`);
    await say('Move my program to Monday, Wednesday and Friday');
    expect(utils.getByText('• Replaces the 27 sessions of it already on your calendar')).toBeTruthy();
  });
});

describe('a program that cannot be put on the calendar', () => {
  it('is explained under the coach\'s answer, with no card, when the days are not as many as it trains', async () => {
    chatAI.mockResolvedValue(`Monday and Friday it is.\n${block([{ ...PROGRAM, weekdays: ['Mon', 'Fri'] }])}`);
    await say('Put my push pull program on Monday and Friday');
    expect(utils.getByText(/Monday and Friday it is\./)).toBeTruthy();
    expect(utils.getByText(/Push Pull Powerhouse trains 3 days a week, so I need exactly 3 days.*Which 3 days do you want\?/)).toBeTruthy();
    expect(utils.queryByText('Yes, do it')).toBeNull();
  });

  it('is explained on its own when the coach sent the action with no words', async () => {
    chatAI.mockResolvedValue(block([{ ...PROGRAM, weekdays: [] }]));
    await say('Put my push pull program on my calendar');
    expect(utils.getByText('Which days of the week do you want Push Pull Powerhouse on? It trains 3 days a week.')).toBeTruthy();
    expect(utils.queryByText(/couldn't put that together/)).toBeNull();
    expect(utils.queryByText('Yes, do it')).toBeNull();
  });

  it('is left off with the calendar switch off, and the chat says why', async () => {
    global.__calendarSwitch = false;
    chatAI.mockResolvedValue(`Done for you.\n${block([PROGRAM])}`);
    await say('Put my push pull program on Monday, Wednesday and Friday');
    expect(utils.queryByText('Yes, do it')).toBeNull();
    expect(utils.getByText(new RegExp(CALENDAR_OFF_NOTE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeTruthy();
  });
});
