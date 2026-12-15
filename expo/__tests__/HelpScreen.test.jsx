import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true } }), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const mockReact = require('react');
  const mockRn = require('react-native');
  return { SafeAreaView: (props) => mockReact.createElement(mockRn.View, null, props.children) };
}, { virtual: true });
jest.mock('../services/aiService', () => ({ chatAI: jest.fn() }));

import HelpScreen from '../app/profile/help';

const CATEGORIES = ['Getting Started', 'Workouts & Running', 'Nutrition & Health', 'Social & Gamification', 'Account & Settings', 'Troubleshooting'];
const search = (utils, text) => fireEvent.changeText(utils.getByPlaceholderText('Search frequently asked questions...'), text);

describe('Help & FAQ', () => {
  it('lists the questions by category', () => {
    const utils = render(<HelpScreen />);
    expect(utils.getByText('Getting Started')).toBeTruthy();
    expect(utils.getByText('Workouts & Running')).toBeTruthy();
    expect(utils.getByText('Nutrition & Health')).toBeTruthy();
  });

  it('answers "Can I create custom workouts?" with Quick Workout, not "coming soon"', () => {
    const utils = render(<HelpScreen />);
    fireEvent.press(utils.getByText('Can I create custom workouts?'));
    expect(utils.getByText(/tap 'Quick Workout'/)).toBeTruthy();
    expect(utils.queryByText(/coming soon/i)).toBeNull();
  });

  it('tells people to tap "Log Food" to log a meal, and does not name a food service the app does not use', () => {
    const utils = render(<HelpScreen />);
    fireEvent.press(utils.getByText('How do I log meals?'));
    expect(utils.getByText(/tap 'Log Food'/)).toBeTruthy();
    expect(utils.getByText(/search for foods, use the barcode scanner, or snap a photo/)).toBeTruthy();
  });

  it('points to the barcode icon on the screen that has it', () => {
    const utils = render(<HelpScreen />);
    fireEvent.press(utils.getByText('How does the barcode scanner work?'));
    expect(utils.getByText(/barcode icon on the Search Food screen/)).toBeTruthy();
  });

  it.each(['passio', 'coming soon', "'log meal'", 'log meal screen'])('has no question or answer that mentions %s', (word) => {
    const utils = render(<HelpScreen />);
    search(utils, word);
    CATEGORIES.forEach((name) => expect(utils.queryByText(name)).toBeNull());
  });

  it('finds the workout answer by searching for Quick Workout', () => {
    const utils = render(<HelpScreen />);
    search(utils, 'quick workout');
    expect(utils.getByText('Workouts & Running')).toBeTruthy();
    expect(utils.getByText('Can I create custom workouts?')).toBeTruthy();
  });
  it('does not promise an in-app data export that does not exist, and says how to get a copy', () => {
    const utils = render(<HelpScreen />);
    expect(utils.queryByText('How do I export my data?')).toBeNull();
    fireEvent.press(utils.getByText('How do I get a copy of my data?'));
    expect(utils.getByText(/no in-app export yet/)).toBeTruthy();
    expect(utils.getByText(/Before you delete your account/)).toBeTruthy();
    expect(utils.getByText(/privacy@zownhq\.com/)).toBeTruthy();
    expect(utils.queryByText(/CSV ZIP/)).toBeNull();
  });

  it('says what deleting an account really does: everything is erased and the sign-in removed', () => {
    const utils = render(<HelpScreen />);
    fireEvent.press(utils.getByText('How do I delete my account?'));
    expect(utils.getByText(/permanently erases your email, profile, workouts/)).toBeTruthy();
    expect(utils.getByText(/removes your sign-in/)).toBeTruthy();
    expect(utils.getByText(/log out and back in/)).toBeTruthy();
    expect(utils.queryByText(/not erased automatically/)).toBeNull();
  });
});

describe('Help & FAQ, AI Assistant tab', () => {
  // The banner at the top of this tab used a style object called `s`, which the file never defined, so opening the tab
  // threw "s is not defined" and took the screen down. ESLint's no-undef found it; this keeps it from coming back.
  it('opens, and its banner leads to the Coach Z screen', () => {
    const { router } = require('expo-router');
    const utils = render(<HelpScreen />);
    fireEvent.press(utils.getByText('AI Assistant'));
    expect(utils.getByText('Talk to Coach Z')).toBeTruthy();
    expect(utils.getByText(/remembers your goals and history/)).toBeTruthy();
    fireEvent.press(utils.getByText('Talk to Coach Z'));
    expect(router.push).toHaveBeenCalledWith('/coach');
  });

  it('goes back to the questions when FAQ is tapped again', () => {
    const utils = render(<HelpScreen />);
    fireEvent.press(utils.getByText('AI Assistant'));
    fireEvent.press(utils.getByText('FAQ'));
    expect(utils.getByText('Getting Started')).toBeTruthy();
    expect(utils.queryByText('Talk to Coach Z')).toBeNull();
  });
});

describe('Help & FAQ: how a workout is done', () => {
  // The notes that used to sit on the workout screen (what Today's target means, what Easy / OK / Hard mean) live here now.
  // Each question is asked on a fresh screen: the list is keyed by position, so a question left open would carry over to the next one found.
  const open = (query, question) => {
    const utils = render(<HelpScreen />);
    search(utils, query);
    fireEvent.press(utils.getByText(question));
    return utils;
  };

  it('explains how rounds work', () => {
    const utils = open('round', 'How do rounds work in a workout?');
    expect(utils.getByText(/Round 1 is set 1 of every exercise in order/)).toBeTruthy();
    expect(utils.getByText(/log only the set you are on/)).toBeTruthy();
  });

  it('explains what Today\'s target means', () => {
    const utils = open('target', 'What does "Today\'s target" mean?');
    expect(utils.getByText(/stop with about 1 to 3 reps left/)).toBeTruthy();
    expect(utils.getByText(/estimated 1-rep max/)).toBeTruthy();
    expect(utils.getByText(/Heavy day/)).toBeTruthy();
  });

  it('explains Easy, OK and Hard by the reps left, as the buttons mean them', () => {
    const utils = open('easy', 'What do Easy, OK and Hard mean?');
    expect(utils.getByText(/Easy means you had 3 or more reps left/)).toBeTruthy();
    expect(utils.getByText(/OK means you had 1 or 2 left/)).toBeTruthy();
    expect(utils.getByText(/Hard means you had 0 or 1 left/)).toBeTruthy();
  });

  it('explains that inside a workout the next set only stays or comes down: the weight first, then the reps', () => {
    const utils = open('adjust', 'How does the workout adjust to how a set went?');
    expect(utils.getByText(/can only stay the same or come down, never go up/)).toBeTruthy();
    expect(utils.getByText(/The weight comes down first, in whole plate steps \(5 lb or 2.5 kg\)/)).toBeTruthy();
    expect(utils.getByText(/If the next set is Hard again, the weight is no longer the problem, tiredness is, so the reps come down instead/)).toBeTruthy();
    expect(utils.queryByText(/Easy raises/)).toBeNull();
  });

  it('says in the Easy, OK and Hard answer that only Hard brings the next set down', () => {
    const utils = open('easy', 'What do Easy, OK and Hard mean?');
    expect(utils.getByText(/Easy and OK keep the plan as it is; Hard brings the next set down/)).toBeTruthy();
  });

  it('explains the timer and the looping video in the video box', () => {
    const utils = open('timer', 'What is the timer in the video box?');
    expect(utils.getByText(/looping, silent video/)).toBeTruthy();
    expect(utils.getByText(/Rep 4 of 12/)).toBeTruthy();
    expect(utils.getByText(/about 3 seconds a rep/)).toBeTruthy();
  });

  it('says in the same answer how long the rest is, and that the middle button skips it', () => {
    const utils = open('timer', 'What is the timer in the video box?');
    expect(utils.getByText(/about 3 minutes after a heavy set of 5 reps or fewer, 75 seconds after 6 to 12 reps and 45 seconds after more/)).toBeTruthy();
    expect(utils.getByText(/The middle button skips the rest/)).toBeTruthy();
  });

  it('says in the same answer that a set goes into its rest by itself, that the buttons nudge it, and that the voice can be turned off', () => {
    const utils = open('timer', 'What is the timer in the video box?');
    expect(utils.getByText(/the voice counts down its last 5 seconds and says Set done, and the Rest countdown starts on its own/)).toBeTruthy();
    expect(utils.getByText(/you can still rate a set during its rest/)).toBeTruthy();
    expect(utils.getByText(/the back and forward buttons make it 10 seconds shorter or longer/)).toBeTruthy();
    expect(utils.getByText(/When the rest ends, the next set starts by itself/)).toBeTruthy();
    expect(utils.getByText(/Voice Cues in the menu turns the voice off/)).toBeTruthy();
  });
});
