// The timed stretch player (components/StretchPlayer.jsx): the countdown and the order of the steps, pause and resume, going back and
// forward, the spoken cues, the pause when the app goes to the background, and the end of the routine. Time is faked; the voice, the
// buzz and the screen lock are stood in for.
import React from 'react';
import { AppState, Modal } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }), { virtual: true });
jest.mock('expo-haptics', () => ({
  notificationAsync: (...a) => global.__haptic('notify', ...a),
  impactAsync: (...a) => global.__haptic('impact', ...a),
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
}), { virtual: true });
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 10, bottom: 5, left: 0, right: 0 }),
}), { virtual: true });
jest.mock('@/services/keepAwake', () => ({ keepScreenOn: (...a) => global.__keep(...a) }));

import * as Speech from 'expo-speech';
import StretchPlayer from '../components/StretchPlayer';
import { PREP_SECONDS, SWITCH_SECONDS, buildTimeline, timelineSeconds } from '../lib/stretchRoutines';

// Three stretches: a hold done once, one done on both sides, and a movement.
const ROUTINE = { id: 'test', title: 'Test Routine', description: 'x.', stretches: ['childs-pose', 'calf-wall', 'cat-cow'] };
const STEPS = buildTimeline(ROUTINE);
const TOTAL = timelineSeconds(STEPS);

const open = (props = {}) => render(<StretchPlayer routine={ROUTINE} onClose={global.__close} {...props} />);
const tick = (ms) => act(() => { jest.advanceTimersByTime(ms); });
const press = (utils, id) => fireEvent.press(utils.getByTestId(id));
const text = (utils, id) => utils.getByTestId(id).props.children;
const clock = (utils) => text(utils, 'stretch-clock');
const lastSpoken = () => Speech.speak.mock.calls[Speech.speak.mock.calls.length - 1][0];
const spoken = () => Speech.speak.mock.calls.map((c) => c[0]);
// Plays on to the start of step n.
const toStep = (utils, n) => { press(utils, 'stretch-pause'); for (let i = 0; i < n; i += 1) press(utils, 'stretch-next'); press(utils, 'stretch-pause'); };

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.setSystemTime(new Date('2026-10-08T12:00:00Z'));
  global.__close = jest.fn();
  global.__release = jest.fn();
  global.__keep = jest.fn(() => global.__release);
  global.__haptic = jest.fn(async () => undefined);
  Speech.speak.mockClear();
  Speech.stop.mockClear();
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('the start', () => {
  it('opens on the first stretch with a few seconds to get ready, and counts down', () => {
    const utils = open();
    expect(text(utils, 'stretch-count')).toBe('Stretch 1 of 3');
    expect(text(utils, 'stretch-phase')).toBe('Get ready');
    expect(text(utils, 'stretch-name')).toBe('Child’s Pose');
    expect(clock(utils)).toBe('0:06');
    tick(1000);
    expect(clock(utils)).toBe('0:05');
    tick(2000);
    expect(clock(utils)).toBe('0:03');
  });

  it('shows the instructions while there is time to read them', () => {
    const utils = open();
    const how = utils.getByTestId('stretch-how');
    expect(how.children).toHaveLength(3);
    expect(text(utils, 'stretch-clock')).toBe('0:06');
  });

  it('names the title in the bar and keeps the screen awake while it is open, then lets go', () => {
    const utils = open();
    expect(utils.getByText('Test Routine')).toBeTruthy();
    expect(global.__keep).toHaveBeenCalledWith('stretch');
    utils.unmount();
    expect(global.__release).toHaveBeenCalledTimes(1);
  });

  it('says the first stretch aloud, and stops the voice when it closes', () => {
    const utils = open();
    expect(lastSpoken()).toBe('Get ready. Child’s Pose. Sit back toward your heels and rest.');
    utils.unmount();
    expect(Speech.stop).toHaveBeenCalled();
  });
});

describe('moving through the routine', () => {
  it('goes from getting ready to the hold when the time is up, and says so', () => {
    const utils = open();
    tick(PREP_SECONDS * 1000);
    expect(text(utils, 'stretch-phase')).toBe('Hold');
    expect(clock(utils)).toBe('0:40');
    expect(lastSpoken()).toBe('Hold.');
  });

  it('goes on to the next stretch, with Up next and the new name', () => {
    const utils = open();
    tick((PREP_SECONDS + 40) * 1000);
    expect(text(utils, 'stretch-count')).toBe('Stretch 2 of 3');
    expect(text(utils, 'stretch-phase')).toBe('Up next');
    expect(text(utils, 'stretch-name')).toBe('Calf Stretch at a Wall');
    expect(text(utils, 'stretch-side')).toBe('Both sides, starting with the left');
    expect(lastSpoken()).toBe('Up next. Calf Stretch at a Wall. Left side first. Back heel down, press your hips toward the wall.');
  });

  it('does the left side, a pause to switch, then the right side', () => {
    const utils = open();
    toStep(utils, 3);
    expect(text(utils, 'stretch-phase')).toBe('Hold');
    expect(text(utils, 'stretch-side')).toBe('Left side');
    expect(lastSpoken()).toBe('Left side. Hold.');
    tick(30 * 1000);
    expect(text(utils, 'stretch-phase')).toBe('Switch sides');
    expect(text(utils, 'stretch-side')).toBe('Right side');
    expect(clock(utils)).toBe(`0:0${SWITCH_SECONDS}`);
    expect(lastSpoken()).toBe('Switch sides.');
    tick(SWITCH_SECONDS * 1000);
    expect(text(utils, 'stretch-phase')).toBe('Hold');
    expect(text(utils, 'stretch-side')).toBe('Right side');
    expect(lastSpoken()).toBe('Right side. Hold.');
  });

  it('says Move for a movement', () => {
    const utils = open();
    toStep(utils, 6);
    expect(text(utils, 'stretch-phase')).toBe('Up next');
    expect(text(utils, 'stretch-name')).toBe('Cat–Cow');
    tick(PREP_SECONDS * 1000);
    expect(text(utils, 'stretch-phase')).toBe('Move');
    expect(lastSpoken()).toBe('Move slowly.');
  });

  it('hints at the next stretch while one runs, and not while getting ready', () => {
    const utils = open();
    expect(utils.queryByTestId('stretch-next-up')).toBeNull();
    tick(PREP_SECONDS * 1000);
    expect(text(utils, 'stretch-next-up')).toBe('Next: Calf Stretch at a Wall');
  });

  it('has no hint on the last stretch', () => {
    const utils = open();
    toStep(utils, STEPS.length - 1);
    expect(utils.queryByTestId('stretch-next-up')).toBeNull();
  });

  it('fills the progress bar as the routine goes by', () => {
    const utils = open();
    const width = () => utils.getByTestId('stretch-progress').props.style.find((s) => s && s.width).width;
    expect(width()).toBe('0%');
    tick((TOTAL / 2) * 1000);
    expect(parseFloat(width())).toBeCloseTo(50, 1);
  });

  it('shows the time left at the right second even when a tick comes late', () => {
    const utils = open();
    act(() => { jest.setSystemTime(Date.now() + 3000); jest.advanceTimersByTime(250); });
    expect(clock(utils)).toBe('0:03');
    expect(utils.getByTestId('stretch-clock').props.accessibilityLabel).toBe('3 seconds left');
  });
});

describe('pause and resume', () => {
  it('stops the clock on Pause and carries on from the same second on Resume', () => {
    const utils = open();
    tick(2000);
    expect(clock(utils)).toBe('0:04');
    press(utils, 'stretch-pause');
    expect(utils.getByText('Resume')).toBeTruthy();
    tick(60 * 1000);
    expect(clock(utils)).toBe('0:04');
    press(utils, 'stretch-pause');
    expect(utils.getByText('Pause')).toBeTruthy();
    tick(1000);
    expect(clock(utils)).toBe('0:03');
  });

  it('pauses when the app goes to the background, and stays paused when it comes back', () => {
    const listeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, fn) => { listeners.push(fn); return { remove: jest.fn() }; });
    const utils = open();
    tick(2000);
    act(() => { listeners.forEach((fn) => fn('background')); });
    tick(60 * 1000);
    expect(clock(utils)).toBe('0:04');
    act(() => { listeners.forEach((fn) => fn('active')); });
    tick(5000);
    expect(clock(utils)).toBe('0:04');
    expect(utils.getByText('Resume')).toBeTruthy();
  });

  it('does not pause for a brief interruption that is not the background', () => {
    const listeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, fn) => { listeners.push(fn); return { remove: jest.fn() }; });
    const utils = open();
    act(() => { listeners.forEach((fn) => fn('inactive')); });
    tick(2000);
    expect(clock(utils)).toBe('0:04');
  });

  it('stops listening for the app going to the background when it closes', () => {
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove }));
    open().unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

describe('Back and Next', () => {
  it('Next goes to the start of the next step, and is spoken', () => {
    const utils = open();
    press(utils, 'stretch-next');
    expect(text(utils, 'stretch-phase')).toBe('Hold');
    expect(clock(utils)).toBe('0:40');
    expect(lastSpoken()).toBe('Hold.');
  });

  it('Next keeps the clock running, or paused if it was paused', () => {
    const utils = open();
    press(utils, 'stretch-next');
    tick(1000);
    expect(clock(utils)).toBe('0:39');
    press(utils, 'stretch-pause');
    press(utils, 'stretch-next');
    tick(5000);
    expect(utils.getByText('Resume')).toBeTruthy();
    expect(text(utils, 'stretch-phase')).toBe('Up next');
    expect(clock(utils)).toBe('0:06');
  });

  it('Back restarts the step when it is well under way, and goes to the one before when it has only just begun', () => {
    const utils = open();
    toStep(utils, 1);
    tick(10 * 1000);
    expect(clock(utils)).toBe('0:30');
    press(utils, 'stretch-prev');
    expect(text(utils, 'stretch-phase')).toBe('Hold');
    expect(clock(utils)).toBe('0:40');
    press(utils, 'stretch-prev');
    expect(text(utils, 'stretch-phase')).toBe('Get ready');
    expect(clock(utils)).toBe('0:06');
  });

  it('Back on the very first step starts it again', () => {
    const utils = open();
    tick(4000);
    press(utils, 'stretch-prev');
    expect(clock(utils)).toBe('0:06');
    press(utils, 'stretch-prev');
    expect(clock(utils)).toBe('0:06');
    expect(text(utils, 'stretch-count')).toBe('Stretch 1 of 3');
  });

  it('says a step again when the person goes back to it', () => {
    const utils = open();
    press(utils, 'stretch-next');
    press(utils, 'stretch-prev');
    press(utils, 'stretch-prev');
    expect(spoken().filter((s) => s.startsWith('Get ready'))).toHaveLength(2);
  });
});

describe('the voice', () => {
  it('can be turned off, which stops what is being said and keeps later steps quiet', () => {
    const utils = open();
    expect(utils.getByTestId('stretch-voice').props.accessibilityLabel).toBe('Turn voice cues off');
    Speech.speak.mockClear();
    Speech.stop.mockClear();
    press(utils, 'stretch-voice');
    expect(Speech.stop).toHaveBeenCalled();
    expect(utils.getByTestId('stretch-voice').props.accessibilityLabel).toBe('Turn voice cues on');
    tick(PREP_SECONDS * 1000);
    expect(text(utils, 'stretch-phase')).toBe('Hold');
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it('can be turned back on', () => {
    const utils = open();
    press(utils, 'stretch-voice');
    press(utils, 'stretch-voice');
    Speech.speak.mockClear();
    tick(PREP_SECONDS * 1000);
    expect(lastSpoken()).toBe('Hold.');
  });

  it('keeps going when the phone has no voice', () => {
    Speech.speak.mockImplementation(() => { throw new Error('no voice'); });
    const utils = open();
    tick(PREP_SECONDS * 1000);
    expect(text(utils, 'stretch-phase')).toBe('Hold');
    Speech.speak.mockReset();
  });

  it('speaks each step once, not at every tick', () => {
    open();
    tick(PREP_SECONDS * 1000 - 1000);
    expect(Speech.speak).toHaveBeenCalledTimes(1);
  });
});

describe('the buzz', () => {
  it('gives a light tap at the start of each step, and a strong one at the end', () => {
    const utils = open();
    expect(global.__haptic).toHaveBeenCalledWith('impact', 'light');
    const taps = () => global.__haptic.mock.calls.filter((c) => c[0] === 'impact').length;
    expect(taps()).toBe(1);
    tick(PREP_SECONDS * 1000);
    expect(taps()).toBe(2);
    tick(TOTAL * 1000);
    expect(global.__haptic).toHaveBeenCalledWith('notify', 'success');
    expect(utils.getByTestId('stretch-done')).toBeTruthy();
  });

  it('keeps going when the phone cannot buzz', () => {
    global.__haptic = jest.fn(() => { throw new Error('no haptics'); });
    const utils = open();
    tick(PREP_SECONDS * 1000);
    expect(text(utils, 'stretch-phase')).toBe('Hold');
  });
});

describe('the end', () => {
  it('shows Nice work with the length, says so aloud, and stops the clock', () => {
    const utils = open();
    tick(TOTAL * 1000);
    expect(text(utils, 'stretch-done')).toBe('Nice work');
    expect(text(utils, 'stretch-done-detail')).toMatch(/^\d+ min of stretching, done\./);
    expect(lastSpoken()).toBe('Nice work. That is the end of the routine.');
    expect(utils.queryByTestId('stretch-pause')).toBeNull();
    expect(utils.queryByTestId('stretch-clock')).toBeNull();
    const calls = Speech.speak.mock.calls.length;
    tick(60 * 1000);
    expect(Speech.speak.mock.calls.length).toBe(calls);
  });

  it('ends by Next on the last step', () => {
    const utils = open();
    toStep(utils, STEPS.length - 1);
    press(utils, 'stretch-next');
    expect(utils.getByTestId('stretch-done')).toBeTruthy();
  });

  it('closes from Done', () => {
    const utils = open();
    tick(TOTAL * 1000);
    press(utils, 'stretch-finish');
    expect(global.__close).toHaveBeenCalledTimes(1);
  });

  it('starts again from Do it again, from the first stretch, and says it', () => {
    const utils = open();
    tick(TOTAL * 1000);
    Speech.speak.mockClear();
    press(utils, 'stretch-again');
    expect(text(utils, 'stretch-count')).toBe('Stretch 1 of 3');
    expect(text(utils, 'stretch-phase')).toBe('Get ready');
    expect(clock(utils)).toBe('0:06');
    expect(lastSpoken()).toBe('Get ready. Child’s Pose. Sit back toward your heels and rest.');
    tick(1000);
    expect(clock(utils)).toBe('0:05');
  });
});

describe('closing and odd routines', () => {
  it('closes from Close and from the back button', () => {
    const utils = open();
    press(utils, 'stretch-close');
    expect(global.__close).toHaveBeenCalledTimes(1);
    utils.UNSAFE_getByType(Modal).props.onRequestClose();
    expect(global.__close).toHaveBeenCalledTimes(2);
  });

  it('says so for a routine with no stretches, and does not break', () => {
    const utils = open({ routine: { id: 'none', title: 'Empty', stretches: [] } });
    expect(utils.getByTestId('stretch-empty')).toBeTruthy();
    expect(utils.queryByTestId('stretch-clock')).toBeNull();
    tick(10 * 1000);
  });

  it('copes with no routine at all', () => {
    const utils = open({ routine: undefined });
    expect(utils.getByTestId('stretch-empty')).toBeTruthy();
  });
});
