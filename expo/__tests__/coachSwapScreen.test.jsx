// Asking the coach to swap an exercise in a training program, or to open a screen, seen from the Coach screen: a swap comes up as a Yes / No card
// that says what will change and that it holds for every week, and nothing is saved until the person says yes; opening a screen is a button under
// the answer that takes the person there when tapped, and asks nothing. What cannot be done is explained in the chat.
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
import { buildCalendarChangeFromStores, buildCatalogFromStores, readPlanningContext } from '@/services/coachSnapshotService';
import { router } from 'expo-router';
import { logCoachActionProblem, logCoachProposalOutcome } from '@/src/services/analytics';
import { emptyChanges, setSwap } from '../lib/programChanges';
import { feedbackKey } from '../lib/trainingFeedback';
import { findExercise } from '../lib/exerciseLibrary';

const flush = () => act(async () => {});
const block = (actions) => `<zown_action>${JSON.stringify(actions)}</zown_action>`;
const swapBlock = (...swaps) => block([{ type: 'swap_exercise', swaps }]);
const openBlock = (...screens) => block(screens.map((o) => ({ type: 'open_screen', ...o })));
const swap = (o = {}) => ({ programId: 'push-pull-legs', day: 'Pull', replace: 'Pull-Up', with: 'Lat Pulldown', ...o });
const planning = (o = {}) => ({ completedWorkouts: [], calendarEvents: [], lastWeightKg: 83.9, programChanges: emptyChanges(), excluded: [], ...o });

let utils;
let error;
beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 7, 6, 0), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  global.__calendarSwitch = true;
  jest.clearAllMocks();
  buildCalendarChangeFromStores.mockReturnValue(null);
  readPlanningContext.mockReturnValue(planning());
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

describe('swapping an exercise in a program', () => {
  it('comes up as a card that says what changes and that it holds for every week, and asks', async () => {
    chatAI.mockResolvedValue(`Lat Pulldown works the same muscles as Pull-Up.\n${swapBlock(swap())}`);
    await say('Swap the pull-ups on my pull day for lat pulldowns');
    expect(utils.getByText('• Swap Pull-Up for Lat Pulldown on Pull of Push Pull Powerhouse, every week (sets and reps stay)')).toBeTruthy();
    expect(utils.getByText(/Want me to make this swap in your program\?/)).toBeTruthy();
    expect(utils.getByText('Yes, do it')).toBeTruthy();
    expect(utils.queryByText(/zown_action/)).toBeNull();
    expect(executeCoachActions).not.toHaveBeenCalled();
  });

  it('is saved only when the person says yes, with what was on the card, and what was done is said', async () => {
    executeCoachActions.mockResolvedValue({
      message: 'Done - I swapped 1 exercise in your training program.', links: [{ label: 'Open Push Pull Powerhouse', route: '/workout/program/push-pull-legs' }], failures: [],
    });
    chatAI.mockResolvedValue(`Want me to make that swap?\n${swapBlock(swap())}`);
    await say('Swap pull-ups for lat pulldowns on pull day');
    expect(executeCoachActions).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(utils.getByText('Yes, do it')); });
    expect(executeCoachActions).toHaveBeenCalledTimes(1);
    expect(executeCoachActions.mock.calls[0][0]).toEqual([
      expect.objectContaining({ type: 'swap_exercise', swaps: [expect.objectContaining({ programId: 'push-pull-legs', dayIndex: 1, original: 'Pull-Up', from: 'Pull-Up', to: 'Lat Pulldown', restores: false })] }),
    ]);
    expect(utils.getByText('Done - I swapped 1 exercise in your training program.')).toBeTruthy();
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('accepted', 'swap_exercise');
  });

  it('is not saved when the person says no', async () => {
    chatAI.mockResolvedValue(`Want me to make that swap?\n${swapBlock(swap())}`);
    await say('Swap pull-ups for lat pulldowns on pull day');
    await act(async () => { fireEvent.press(utils.getByText('No thanks')); });
    expect(executeCoachActions).not.toHaveBeenCalled();
    expect(logCoachProposalOutcome).toHaveBeenCalledWith('declined', 'swap_exercise');
  });

  it('puts an exercise back, when the person has already swapped it, and says so on the card', async () => {
    readPlanningContext.mockReturnValue(planning({ programChanges: setSwap(emptyChanges(), 'push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown') }));
    chatAI.mockResolvedValue(`I can put the Pull-Up back. Want me to?\n${swapBlock(swap({ replace: 'Lat Pulldown', with: 'Pull-Up' }))}`);
    await say('Put the pull-ups back on pull day');
    expect(utils.getByText('• Put Pull-Up back on Pull of Push Pull Powerhouse, in place of Lat Pulldown, every week')).toBeTruthy();
  });

  it('is checked against the swaps already made, which the screen hands over', async () => {
    readPlanningContext.mockReturnValue(planning({ programChanges: setSwap(emptyChanges(), 'push-pull-legs', 1, 'Pull-Up', 'Lat Pulldown') }));
    chatAI.mockResolvedValue(swapBlock(swap()));
    await say('Swap pull-ups for lat pulldowns on pull day');
    expect(utils.queryByText('Yes, do it')).toBeNull();
    expect(utils.getByText(/Pull-Up isn't on Pull of Push Pull Powerhouse\. That day has Deadlift, Lat Pulldown, Bent-Over Row/)).toBeTruthy();
    expect(logCoachActionProblem).toHaveBeenCalledWith('swap_from', 'swap_exercise');
  });

  it('is checked against what the person cannot do: the exercises they said they do not want', async () => {
    readPlanningContext.mockReturnValue(planning({ excluded: [feedbackKey(findExercise('Chin-Up'))] }));
    chatAI.mockResolvedValue(`Done.\n${swapBlock(swap({ with: 'Chin-Up' }))}`);
    await say('Swap pull-ups for chin-ups on pull day');
    expect(utils.queryByText('Yes, do it')).toBeNull();
    expect(utils.getByText(/Done\./)).toBeTruthy();
    expect(utils.getByText(/You've excluded Chin-Up from your workouts, so I haven't swapped it in\./)).toBeTruthy();
    expect(logCoachActionProblem).toHaveBeenCalledWith('swap_excluded', 'swap_exercise');
  });

  it('an exercise that does not train the same muscle gets no card, and the chat says why and what to do', async () => {
    chatAI.mockResolvedValue(`Swapped it for you.\n${swapBlock(swap({ with: 'Barbell Back Squat' }))}`);
    await say('Swap pull-ups for squats on pull day');
    expect(utils.queryByText('Yes, do it')).toBeNull();
    expect(utils.getByText(/Swapped it for you\./)).toBeTruthy();
    expect(utils.getByText(/Barbell Back Squat doesn't train the same muscle as Pull-Up/)).toBeTruthy();
    expect(logCoachActionProblem).toHaveBeenCalledWith('swap_muscle', 'swap_exercise');
  });

  it('an exercise that is not in the library gets no card, and the chat says which can be used', async () => {
    chatAI.mockResolvedValue(swapBlock(swap({ with: 'Zottman Curl Of Doom' })));
    await say('Swap pull-ups for zottman curls on pull day');
    expect(utils.queryByText('Yes, do it')).toBeNull();
    expect(utils.getByText(/I can only swap in exercises from the ZOWN exercise list/)).toBeTruthy();
    expect(logCoachActionProblem).toHaveBeenCalledWith('swap_to', 'swap_exercise');
  });

  it('works with the calendar switch off, which is about the calendar', async () => {
    global.__calendarSwitch = false;
    chatAI.mockResolvedValue(`Want me to make that swap?\n${swapBlock(swap())}`);
    await say('Swap pull-ups for lat pulldowns on pull day');
    expect(utils.getByText('Yes, do it')).toBeTruthy();
    expect(buildCalendarChangeFromStores).toHaveBeenCalledWith({ calendar: false });
  });

  it('comes with a note when something is turned down and the rest is kept', async () => {
    chatAI.mockResolvedValue(`Two swaps.\n${swapBlock(swap(), swap({ replace: 'Barbell Curl', with: 'Zottman Curl Of Doom' }))}`);
    await say('Swap pull-ups and barbell curls');
    expect(utils.getByText('• Swap Pull-Up for Lat Pulldown on Pull of Push Pull Powerhouse, every week (sets and reps stay)')).toBeTruthy();
    expect(utils.getByText(/I can only swap in exercises from the ZOWN exercise list/)).toBeTruthy();
    expect(utils.getByText('Yes, do it')).toBeTruthy();
  });
});

describe('opening a screen', () => {
  it('is a button under the answer, with no card and no question, and nothing opens until it is tapped', async () => {
    chatAI.mockResolvedValue(`Your food diary is where you can see what you have eaten today.\n${openBlock({ screen: 'nutrition' })}`);
    await say('Show me my food diary');
    expect(utils.getByText(/Your food diary is where you can see/)).toBeTruthy();
    expect(utils.getByText('Open Nutrition ›')).toBeTruthy();
    expect(utils.queryByText('Yes, do it')).toBeNull();
    expect(utils.queryByText(/Want me to/)).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
    expect(executeCoachActions).not.toHaveBeenCalled();
  });

  it('takes the person to the screen when tapped', async () => {
    chatAI.mockResolvedValue(`Here you go.\n${openBlock({ screen: 'nutrition' })}`);
    await say('Show me my food diary');
    fireEvent.press(utils.getByTestId('coach-open-link'));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/nutrition');
  });

  it('is only the button when the coach wrote nothing else', async () => {
    chatAI.mockResolvedValue(openBlock({ screen: 'todays_session' }));
    await say('Take me to today\'s workout');
    expect(utils.getByText('Tap below to open it.')).toBeTruthy();
    expect(utils.queryByText(/I couldn't put that together/)).toBeNull();
    fireEvent.press(utils.getByText("Open Today's Session ›"));
    expect(router.push).toHaveBeenCalledWith('/workout/session');
    expect(logCoachActionProblem).not.toHaveBeenCalled();
  });

  it('is one button for each screen, up to three', async () => {
    chatAI.mockResolvedValue(`Both.\n${openBlock({ screen: 'calendar' }, { screen: 'progress' }, { screen: 'calendar' })}`);
    await say('Show me my calendar and my progress');
    expect(utils.getAllByTestId('coach-open-link')).toHaveLength(2);
    fireEvent.press(utils.getByText('Open Progress ›'));
    expect(router.push).toHaveBeenCalledWith('/progress');
  });

  it('takes the person to the next day of the program the coach was asked about', async () => {
    readPlanningContext.mockReturnValue(planning({ completedWorkouts: [{ programId: 'push-pull-legs', programWeek: 1, programDay: 0 }] }));
    chatAI.mockResolvedValue(`That is your Pull day.\n${openBlock({ screen: 'program_session', programId: 'push-pull-legs' })}`);
    await say('Open my next program session');
    fireEvent.press(utils.getByText('Open Push Pull Powerhouse: Pull, Week 1 ›'));
    expect(router.push).toHaveBeenCalledWith('/workout/program/session/push-pull-legs-w1-d1');
  });

  it('is never a workout started: the screen it opens is where the person taps Start', async () => {
    chatAI.mockResolvedValue(`Ready when you are.\n${openBlock({ screen: 'todays_session' })}`);
    await say('Start my workout');
    expect(executeCoachActions).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
    expect(utils.queryByText('Yes, do it')).toBeNull();
  });

  it('a screen that is not on the list gets no button, and the chat says so', async () => {
    chatAI.mockResolvedValue(`Opening it.\n${openBlock({ screen: 'admin' })}`);
    await say('Open the admin screen');
    expect(utils.queryByTestId('coach-open-link')).toBeNull();
    expect(utils.getByText(/I can't open that screen from here, but you can find it in the app\./)).toBeTruthy();
    expect(logCoachActionProblem).toHaveBeenCalledWith('open_unknown', 'open_screen');
  });

  it('a day the program does not have gets no button, and the chat asks which', async () => {
    chatAI.mockResolvedValue(openBlock({ screen: 'program_session', programId: 'push-pull-legs', week: 2, day: 'Chest' }));
    await say('Open chest day in week 2');
    expect(utils.queryByTestId('coach-open-link')).toBeNull();
    expect(utils.getByText(/I couldn't tell which day of Push Pull Powerhouse you meant\. Its days are Push, Pull and Legs\./)).toBeTruthy();
  });

  it('comes with a card when the coach also asked for something that needs a yes, and each is its own', async () => {
    chatAI.mockResolvedValue(`Logged, and here is the diary.\n${block([{ type: 'log_water', glasses: 2 }, { type: 'open_screen', screen: 'nutrition' }])}`);
    await say('Add two glasses of water and show me my diary');
    expect(utils.getByText('• Add 2 glasses of water to today')).toBeTruthy();
    expect(utils.getByText('Open Nutrition ›')).toBeTruthy();
    expect(utils.getByText('Yes, do it')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('what the coach is sent', () => {
  it('has the programs and the swaps the person made read fresh for every message, and the planning context read only when the coach answers with an action', async () => {
    chatAI.mockResolvedValue('Okay.');
    await say('Hi');
    await say('And again');
    expect(buildCatalogFromStores).toHaveBeenCalledTimes(2);
    expect(buildCatalogFromStores).toHaveBeenCalledWith({ calendar: true });
    expect(readPlanningContext).not.toHaveBeenCalled();
    chatAI.mockResolvedValue(openBlock({ screen: 'calendar' }));
    await say('Open my calendar');
    expect(readPlanningContext).toHaveBeenCalledTimes(1);
  });
});
