// What the Coach screen shows the model of the chat so far (lib/coachActions.js chatForModel): a reply that came with buttons is shown with the block it
// started with, the form the Coach is told to write, and is saved with it so it is shown that way after the Coach is closed and opened again. The screen itself
// never shows a block.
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
import { getCoachHistory, saveCoachMessage } from '@/services/coachService';

const flush = () => act(async () => {});
const WATER = [{ type: 'log_water', glasses: 3 }];
const WATER_JSON = JSON.stringify(WATER);
const block = (actions) => `<zown_action>${JSON.stringify(actions)}</zown_action>`;
const WATER_WORDS = "Nice work staying hydrated. I'll log 3 glasses of water for today. Want me to do that?";
const WATER_REPLY = `${block(WATER)}\n${WATER_WORDS}`;

let utils;
let error;
beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 7, 6, 0), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  global.__calendarSwitch = true;
  jest.clearAllMocks();
  getCoachHistory.mockResolvedValue([]);
  error = jest.spyOn(console, 'error').mockImplementation(() => {});
  utils = render(<CoachScreen />);
  await flush();
});
afterEach(() => { jest.useRealTimers(); error.mockRestore(); });

const tick = () => jest.setSystemTime(Date.now() + 10);
const say = async (text) => {
  tick();
  fireEvent.changeText(utils.getByPlaceholderText('Ask your coach anything...'), text);
  fireEvent.press(utils.getByText('arrow-up'));
  await flush();
};
// What the model was sent on the nth call (from 0), without the system messages the screen puts in front.
const sentOnCall = (n) => chatAI.mock.calls[n][0].filter((m) => !['SYSTEM PROMPT', 'SNAPSHOT', 'DATA CONTEXT'].includes(m.content));

describe('the chat the model is shown', () => {
  it('shows a reply that came with buttons starting with its block, on the next message', async () => {
    chatAI.mockResolvedValue(WATER_REPLY);
    await say('I just drank 3 glasses of water');
    expect(utils.getByText('Yes, do it')).toBeTruthy();

    chatAI.mockResolvedValue('Sure, protein helps.');
    await say('What about protein?');
    expect(sentOnCall(1)).toEqual([
      { role: 'user', content: 'I just drank 3 glasses of water' },
      { role: 'assistant', content: `<zown_action>${WATER_JSON}</zown_action>\n${WATER_WORDS}` },
      { role: 'user', content: 'What about protein?' },
    ]);
  });

  it('never shows the block on the screen: the words are there, the block is not', async () => {
    chatAI.mockResolvedValue(WATER_REPLY);
    await say('I just drank 3 glasses of water');
    chatAI.mockResolvedValue('Sure, protein helps.');
    await say('What about protein?');
    expect(utils.getByText(WATER_WORDS)).toBeTruthy();
    expect(utils.queryByText(/zown_action/)).toBeNull();
    expect(utils.queryByText(/log_water/)).toBeNull();
  });

  it('saves the actions with that reply, and nothing but the words and the question as its text', async () => {
    chatAI.mockResolvedValue(WATER_REPLY);
    await say('I just drank 3 glasses of water');
    const saved = saveCoachMessage.mock.calls.find(([, role]) => role === 'assistant');
    expect(saved).toEqual(['u1', 'assistant', WATER_WORDS, { block: WATER_JSON }]);
  });

  it('saves a plain reply the way it always was, and shows it without a block', async () => {
    chatAI.mockResolvedValue('Eat more protein.');
    await say('What should I eat?');
    const saved = saveCoachMessage.mock.calls.find(([, role]) => role === 'assistant');
    expect(saved).toEqual(['u1', 'assistant', 'Eat more protein.', undefined]);
    chatAI.mockResolvedValue('Ok.');
    await say('Thanks');
    expect(sentOnCall(1).map((m) => m.content)).toEqual(['What should I eat?', 'Eat more protein.', 'Thanks']);
  });

  it('keeps the block of a reply that opened a screen, since that reply was written in the same form', async () => {
    const OPEN = [{ type: 'open_screen', screen: 'calendar' }];
    chatAI.mockResolvedValue(`${block(OPEN)}\nTap below to open your calendar.`);
    await say('Open my calendar');
    chatAI.mockResolvedValue('Ok.');
    await say('Thanks');
    expect(sentOnCall(1)[1]).toEqual({
      role: 'assistant', content: `<zown_action>${JSON.stringify(OPEN)}</zown_action>\nTap below to open your calendar.`,
    });
  });

  it('does not keep a block the app turned down or could not read: the model is never shown one as an example', async () => {
    chatAI.mockResolvedValue(`${block([{ type: 'log_water', glasses: 0 }])}\nOk, I will log it. Want me to do that?`);
    await say('I drank some water');
    // Cut off in the middle of a value: not a block the app mends (lib/coachActions.js closeMissingBrackets), so there are no buttons.
    chatAI.mockResolvedValue(`<zown_action>[{"type":"log_water","glasses":</zown_action>\nI will log it. Want me to do that?`);
    await say('3 glasses');
    chatAI.mockResolvedValue('Ok.');
    await say('Thanks');
    const shown = sentOnCall(2).map((m) => m.content).join('\n');
    expect(shown).not.toMatch(/zown_action/);
    expect(saveCoachMessage.mock.calls.filter(([, role]) => role === 'assistant').every((c) => c[3] === undefined)).toBe(true);
  });

  it('shows the model the replies that were saved with a block after the Coach is closed and opened again', async () => {
    utils.unmount();
    getCoachHistory.mockResolvedValue([
      { id: 'm1', role: 'user', content: 'I drank 3 glasses', createdAt: new Date(2026, 11, 6, 9, 1) },
      { id: 'm2', role: 'assistant', content: WATER_WORDS, block: WATER_JSON, createdAt: new Date(2026, 11, 6, 9, 2) },
      { id: 'm3', role: 'user', content: 'yes', createdAt: new Date(2026, 11, 6, 9, 3) },
      { id: 'm4', role: 'assistant', content: 'Done - logged 3 glasses.', createdAt: new Date(2026, 11, 6, 9, 4) },
      { id: 'm5', role: 'assistant', content: 'An older reply with no block.', createdAt: new Date(2026, 11, 6, 9, 5) },
    ]);
    utils = render(<CoachScreen />);
    await flush();
    expect(utils.getByText(WATER_WORDS)).toBeTruthy();
    expect(utils.queryByText(/log_water/)).toBeNull();

    chatAI.mockResolvedValue('Sure.');
    await say('What about protein?');
    expect(sentOnCall(0).map((m) => m.content)).toEqual([
      'I drank 3 glasses',
      `<zown_action>${WATER_JSON}</zown_action>\n${WATER_WORDS}`,
      'yes',
      'Done - logged 3 glasses.',
      'An older reply with no block.',
      'What about protein?',
    ]);
  });

  it('shows the welcome to no one: it was never part of what the model is sent', async () => {
    chatAI.mockResolvedValue('Hi.');
    await say('Hello');
    expect(sentOnCall(0)).toEqual([{ role: 'user', content: 'Hello' }]);
  });
});
