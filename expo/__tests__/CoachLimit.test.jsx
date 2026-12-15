// When the Coach has no messages left for the day (functions/src/aiQuota.js refuses the request, lib/upgradePrompt.js words it): the
// chat says so in the coach's own bubble, and offers the plans when there is a higher one. Any other failure keeps the old apology.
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
jest.mock('@/store/settingsStore', () => ({ useSettingsStore: { getState: () => ({ coachCanAddToCalendar: true }) } }));
jest.mock('@/store/workoutStore', () => ({
  useWorkoutStore: () => ({ completedWorkouts: [], loadWorkouts: async () => {}, getExerciseHistory: async () => [] }),
}));
jest.mock('@/store/runningStore', () => ({ useRunningStore: () => ({ runs: [], loadRuns: async () => {} }) }));
jest.mock('@/store/hikingStore', () => ({ useHikingStore: () => ({ completedHikes: [], loadCompletedHikes: async () => {} }) }));
jest.mock('@/src/services/analytics', () => ({
  logAICoachUsed: jest.fn(), logCoachFeedback: jest.fn(), logCoachProposalOutcome: jest.fn(), logCoachActionProblem: jest.fn(),
}));

import CoachScreen from '../app/coach';
import { router } from 'expo-router';
import { chatAI } from '@/services/aiService';
import { saveCoachMessage } from '@/services/coachService';

const flush = () => act(async () => {});
const GOAL = '<zown_action>{"type":"goal","goals":[{"title":"Run 5k","target":5,"unit":"km"}]}</zown_action>';

let utils;
let error;
beforeEach(async () => {
  jest.clearAllMocks();
  error = jest.spyOn(console, 'error').mockImplementation(() => {});
  utils = render(<CoachScreen />);
  await flush();
});
afterEach(() => error.mockRestore());

const say = async (text) => {
  fireEvent.changeText(utils.getByPlaceholderText('Ask your coach anything...'), text);
  fireEvent.press(utils.getByText('arrow-up'));
  await flush();
};


const limit = (tier, n) => Object.assign(new Error('limit'), {
  code: 'functions/resource-exhausted', details: { reason: 'ai_limit', bucket: 'coach', limit: n, tier },
});

describe('the Coach when the AI messages are used up', () => {
  it('asks chatAI with the messages and a timeout only, so the request is a Coach message (chatAI\'s default allowance)', async () => {
    chatAI.mockResolvedValue('Eat more protein.');
    await say('What should I eat?');
    expect(chatAI).toHaveBeenCalledTimes(1);
    expect(chatAI.mock.calls[0]).toHaveLength(2);
  });

  it('tells a free person they have none left, and offers a pack or what Pro gives, instead of the apology', async () => {
    chatAI.mockRejectedValue(limit('free', 0));
    await say('One more question');
    expect(utils.getByText('You have no AI messages left. Add a message pack, or upgrade to Pro for 300 a month.')).toBeTruthy();
    expect(utils.queryByText(/couldn't respond just now/)).toBeNull();
  });

  it('offers the plans, and opens them', async () => {
    chatAI.mockRejectedValue(limit('free', 0));
    await say('One more question');
    expect(utils.getByText('See plans')).toBeTruthy();
    fireEvent.press(utils.getByTestId('coach-see-plans'));
    expect(router.push).toHaveBeenCalledWith('/paywall');
  });

  it('offers Legend to a Pro person', async () => {
    chatAI.mockRejectedValue(limit('pro', 300));
    await say('One more question');
    expect(utils.getByText(/Upgrade to Legend for 750 a month/)).toBeTruthy();
    expect(utils.getByTestId('coach-see-plans')).toBeTruthy();
  });

  it('offers no plans to a Legend person, who has none higher to go to', async () => {
    chatAI.mockRejectedValue(limit('legend', 750));
    await say('One more question');
    expect(utils.getByText("You have used all 750 of this month's AI messages. Add a message pack, or they come back on the 1st.")).toBeTruthy();
    expect(utils.queryByTestId('coach-see-plans')).toBeNull();
  });

  it.each([['free', 0], ['pro', 300], ['legend', 750]])('offers more messages to a %s person, and opens the packs first', async (tier, n) => {
    chatAI.mockRejectedValue(limit(tier, n));
    await say('One more question');
    expect(utils.getByText('Get more messages')).toBeTruthy();
    fireEvent.press(utils.getByTestId('coach-more-messages'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/paywall', params: { section: 'messages' } });
  });

  it('offers more messages beside the plans for a person who has a higher plan to go to, and on its own for Legend', async () => {
    chatAI.mockRejectedValue(limit('free', 0));
    await say('One more question');
    expect(utils.getByTestId('coach-see-plans')).toBeTruthy();
    expect(utils.getByTestId('coach-more-messages')).toBeTruthy();
    utils.unmount();
    utils = render(<CoachScreen />);
    await flush();
    chatAI.mockRejectedValue(limit('legend', 750));
    await say('One more question');
    expect(utils.queryByTestId('coach-see-plans')).toBeNull();
    expect(utils.getByTestId('coach-more-messages')).toBeTruthy();
  });

  it('offers no more messages for any other failure, or for an answer', async () => {
    chatAI.mockRejectedValue(new Error('network'));
    await say('Are you there?');
    expect(utils.queryByTestId('coach-more-messages')).toBeNull();
    // A feature that is on a higher plan is not a used-up day: more messages would not open it.
    chatAI.mockRejectedValue(Object.assign(new Error('plan'), {
      code: 'functions/permission-denied', details: { reason: 'plan_required', feature: 'analytics', needs: 'pro', tier: 'free' },
    }));
    await say('Analyse my training');
    expect(utils.queryByTestId('coach-more-messages')).toBeNull();
    chatAI.mockReset();
    chatAI.mockResolvedValue('Eat more protein.');
    await say('What should I eat?');
    expect(utils.queryByTestId('coach-more-messages')).toBeNull();
  });

  it('does not save the limit message as something the coach said', async () => {
    chatAI.mockRejectedValue(limit('free', 0));
    await say('One more question');
    expect(saveCoachMessage.mock.calls.filter(([, role]) => role === 'assistant')).toEqual([]);
  });

  it('keeps the old apology, and no button, for any other failure', async () => {
    chatAI.mockRejectedValue(new Error('network'));
    await say('Are you there?');
    expect(utils.getByText(/couldn't respond just now/)).toBeTruthy();
    expect(utils.queryByTestId('coach-see-plans')).toBeNull();
  });

  it('answers normally again once there are messages', async () => {
    chatAI.mockRejectedValueOnce(limit('free', 0)).mockResolvedValueOnce('Here is your answer.');
    await say('First');
    await say('Second');
    expect(utils.getByText('Here is your answer.')).toBeTruthy();
  });
});
