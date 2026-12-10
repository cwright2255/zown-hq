// Asking the coach to move or delete something on the calendar, or to log water, weight or food, seen from the Coach screen: it is told which
// events it may change, what it proposes comes up as a Yes / No card with the real numbers and times, and what cannot be done is explained in
// the chat. The time is fixed at Monday 7 December 2026, 6:00 AM, in America/New_York (jest.global-setup.js).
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
  buildCatalogFromStores: jest.fn(() => null),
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
import { buildCalendarChangeFromStores, readPlanningContext } from '@/services/coachSnapshotService';
import { logCoachActionProblem, logCoachProposalOutcome } from '@/src/services/analytics';
import { CALENDAR_OFF_NOTE } from '../lib/coachActions';

const flush = () => act(async () => {});
const block = (actions) => `<zown_action>${JSON.stringify(actions)}</zown_action>`;
const at = (day, hour = 7, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
const DENTIST = { id: 'dentist', title: 'Dentist', kind: 'other', start: at(10, 14, 30), repeat: null, doneDates: [], skipDates: [], source: 'user' };
const PULL = { id: 'prog-push-pull-legs-w1-d1', title: 'Push Pull Powerhouse: Pull, Week 1', kind: 'workout', start: at(3), repeat: null, doneDates: [], skipDates: [], source: 'coach' };
const change = (...changes) => block([{ type: 'calendar_change', changes }]);

let utils;
let error;
beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 7, 6, 0), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  global.__calendarSwitch = true;
  jest.clearAllMocks();
  buildCalendarChangeFromStores.mockReturnValue({ role: 'system', content: 'CALENDAR CHANGES' });
  readPlanningContext.mockReturnValue({ completedWorkouts: [], calendarEvents: [DENTIST, PULL], lastWeightKg: 83.9 });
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
  it('has the events it may change after the programs message, read with the calendar switch as it is now', async () => {
    chatAI.mockResolvedValue('Okay.');
    await say('What is on my calendar?');
    expect(chatAI.mock.calls[0][0].map((m) => m.content)).toEqual(['SYSTEM PROMPT', 'SNAPSHOT', 'CALENDAR CHANGES', 'DATA CONTEXT', 'What is on my calendar?']);
    expect(buildCalendarChangeFromStores).toHaveBeenCalledWith({ calendar: true });
    global.__calendarSwitch = false;
    await say('And now?');
    expect(buildCalendarChangeFromStores).toHaveBeenLastCalledWith({ calendar: false });
  });

  it('is sent without it when there is nothing to list', async () => {
    buildCalendarChangeFromStores.mockReturnValue(null);
    chatAI.mockResolvedValue('Okay.');
    await say('Hi');
    expect(chatAI.mock.calls[0][0].map((m) => m.content)).toEqual(['SYSTEM PROMPT', 'SNAPSHOT', 'DATA CONTEXT', 'Hi']);
  });
});

describe('moving or deleting something', () => {
  it('a move comes up as a card with both times, and asks', async () => {
    chatAI.mockResolvedValue(`I can move your missed Pull session to Thursday.\n${change({ eventId: PULL.id, do: 'move', date: '2026-12-10' })}`);
    await say('I missed Pull on Thursday, move it to this Thursday');
    expect(utils.getByText('• Move "Push Pull Powerhouse: Pull, Week 1" from Thu Dec 3, 7:00 AM to Thu Dec 10, 7:00 AM')).toBeTruthy();
    expect(utils.getByText(/Want me to make this change to your calendar\?/)).toBeTruthy();
    expect(utils.getByText('Yes, do it')).toBeTruthy();
    expect(utils.queryByText(/zown_action/)).toBeNull();
    expect(executeCoachActions).not.toHaveBeenCalled();
  });

  it('is done only when the person says yes, with what was on the card', async () => {
    executeCoachActions.mockResolvedValue({ message: 'Done - I removed 1 event on your calendar.', links: [{ label: 'Open Calendar', route: '/calendar' }], failures: [] });
    chatAI.mockResolvedValue(`I'll take the dentist off. Want me to?\n${change({ eventId: 'dentist', do: 'delete' })}`);
    await say('Delete my dentist appointment');
    expect(utils.getByText('• Delete "Dentist" (Thu Dec 10, 2:30 PM) from your calendar')).toBeTruthy();
    expect(executeCoachActions).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(utils.getByText('Yes, do it')); });
    expect(executeCoachActions).toHaveBeenCalledTimes(1);
    expect(executeCoachActions.mock.calls[0][0]).toEqual([
      expect.objectContaining({ type: 'calendar_change', changes: [expect.objectContaining({ eventId: 'dentist', op: 'delete', scope: 'one' })] }),
    ]);
    expect(utils.getByText('Done - I removed 1 event on your calendar.')).toBeTruthy();
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('accepted', 'calendar_change');
  });

  it('nothing is changed when the person says no', async () => {
    chatAI.mockResolvedValue(`Want me to delete it?\n${change({ eventId: 'dentist', do: 'delete' })}`);
    await say('Delete my dentist appointment');
    await act(async () => { fireEvent.press(utils.getByText('No thanks')); });
    expect(executeCoachActions).not.toHaveBeenCalled();
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('declined', 'calendar_change');
  });

  it('an event that is not on the calendar gets no card, and the chat says so', async () => {
    chatAI.mockResolvedValue(`Done, it is gone.\n${change({ eventId: 'evt-made-up', do: 'delete' })}`);
    await say('Delete my physio appointment');
    expect(utils.getByText(/Done, it is gone\./)).toBeTruthy();
    expect(utils.getByText(/I couldn't find that on your calendar, so I haven't changed anything/)).toBeTruthy();
    expect(utils.queryByText('Yes, do it')).toBeNull();
    expect(logCoachActionProblem).toHaveBeenCalledWith('change_event_unknown', 'calendar_change');
  });

  it('a move to a day in the past gets no card, and the chat asks for another', async () => {
    chatAI.mockResolvedValue(change({ eventId: 'dentist', do: 'move', date: '2026-12-01' }));
    await say('Move the dentist to last Tuesday');
    expect(utils.getByText(/can't move something to a time that has already passed/)).toBeTruthy();
    expect(utils.queryByText('Yes, do it')).toBeNull();
  });

  it('with the calendar switch off, nothing comes up and the chat says it cannot change the calendar', async () => {
    global.__calendarSwitch = false;
    chatAI.mockResolvedValue(`Done.\n${change({ eventId: 'dentist', do: 'delete' })}`);
    await say('Delete my dentist appointment');
    expect(utils.queryByText('Yes, do it')).toBeNull();
    expect(utils.getByText(new RegExp(CALENDAR_OFF_NOTE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeTruthy();
    expect(logCoachActionProblem).toHaveBeenCalledWith('calendar_off', 'calendar_change');
  });
});

describe('logging water, weight and food', () => {
  it('water comes up as a card with how much', async () => {
    chatAI.mockResolvedValue(`Nice. Want me to log it?\n${block([{ type: 'log_water', glasses: 3 }])}`);
    await say('I drank 3 glasses of water');
    expect(utils.getByText('• Add 3 glasses of water to today')).toBeTruthy();
    expect(utils.getByText('Yes, do it')).toBeTruthy();
  });

  it('a weight comes up as a card with how far it is from the last one, and is not logged until yes', async () => {
    chatAI.mockResolvedValue(`Want me to log that?\n${block([{ type: 'log_weight', weight: 180, unit: 'lb' }])}`);
    await say('I weigh 180 lb this morning');
    expect(utils.getByText('• Log your weight: 180 lb (5.1 lb less than your last entry)')).toBeTruthy();
    expect(executeCoachActions).not.toHaveBeenCalled();
  });

  it('a weight with no unit gets no card, and the chat asks which', async () => {
    chatAI.mockResolvedValue(block([{ type: 'log_weight', weight: 180 }]));
    await say('I weigh 180');
    expect(utils.getByText('Is that weight in pounds or kilograms?')).toBeTruthy();
    expect(utils.queryByText('Yes, do it')).toBeNull();
    expect(logCoachActionProblem).toHaveBeenCalledWith('weight_unit', 'log_weight');
  });

  it('food comes up as a card that says the numbers are an estimate', async () => {
    const foods = [{ name: 'Scrambled eggs', meal: 'breakfast', calories: 220, protein: 14, carbs: 2, fat: 17 }, { name: 'Toast', meal: 'breakfast', calories: 90, protein: 3, carbs: 15, fat: 1 }];
    chatAI.mockResolvedValue(`About 310 calories, an estimate. Want me to log it?\n${block([{ type: 'log_food', foods }])}`);
    await say('I had two eggs and a slice of toast for breakfast');
    expect(utils.getByText('• Log in your food diary, Breakfast today: Scrambled eggs, Toast (about 310 kcal, an estimate)')).toBeTruthy();
    expect(utils.getByText(/Want me to log it\?/)).toBeTruthy();
  });

  it('works with the calendar switch off', async () => {
    global.__calendarSwitch = false;
    chatAI.mockResolvedValue(`Want me to log it?\n${block([{ type: 'log_water', glasses: 2 }])}`);
    await say('I drank 2 glasses of water');
    expect(utils.getByText('• Add 2 glasses of water to today')).toBeTruthy();
  });

  it('a food it cannot use gets no card and counts as one thing turned down', async () => {
    chatAI.mockResolvedValue(block([{ type: 'log_food', foods: [{ name: 'Something', calories: 0 }] }]));
    await say('I ate something');
    expect(utils.queryByText('Yes, do it')).toBeNull();
    expect(logCoachActionProblem).toHaveBeenCalledWith('items_dropped', 'log_food');
  });
});
