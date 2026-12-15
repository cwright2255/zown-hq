// services/workoutCueService.js: what the workout screen says and feels. The voice and the buzz are stood in for; what is checked is when each is used, and
// that the choice of voice is kept and read back.
const mockStore = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key) => (key in mockStore ? mockStore[key] : null)),
    setItem: jest.fn(async (key, value) => { mockStore[key] = value; }),
  },
}));
// Both packages are installed, so they are mocked by what they really are (a virtual mock is looked up by the requiring file, and another test file in the same
// worker that loaded the real ones first can leave the service holding them).
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: 'success' },
  ImpactFeedbackStyle: { Light: 'light' },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import {
  VOICE_CUES_KEY, loadVoiceCues, setVoiceCues, voiceCuesOn, cueCount, cueSetDone, cueSetStart, stopCues,
} from '../services/workoutCueService';

beforeEach(async () => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  jest.clearAllMocks();
  await setVoiceCues(true);
  jest.clearAllMocks();
});

describe('the voice', () => {
  it('says a number counted down, and "Set done", one at a time (what was being said is cut off)', () => {
    cueCount(3);
    expect(Speech.stop).toHaveBeenCalledTimes(1);
    expect(Speech.speak).toHaveBeenLastCalledWith('3', expect.any(Object));
    cueSetDone();
    expect(Speech.speak).toHaveBeenLastCalledWith('Set done', expect.any(Object));
  });

  it('says nothing, and starts nothing, once it is turned off, and says things again when it is turned on', async () => {
    await setVoiceCues(false);
    expect(voiceCuesOn()).toBe(false);
    expect(Speech.stop).toHaveBeenCalled(); // what was being said is cut off
    Speech.speak.mockClear();
    cueCount(2);
    cueSetDone();
    expect(Speech.speak).not.toHaveBeenCalled();
    await setVoiceCues(true);
    cueCount(1);
    expect(Speech.speak).toHaveBeenLastCalledWith('1', expect.any(Object));
  });

  it('stops what is being said', () => {
    stopCues();
    expect(Speech.stop).toHaveBeenCalledTimes(1);
  });
});

describe('the buzz', () => {
  it('is a success buzz when the set is done, even with the voice off, and a light one when the next set starts', async () => {
    await setVoiceCues(false);
    cueSetDone();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    cueSetStart();
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
  });

  it('is left out, without a fuss, when the phone cannot buzz or speak', () => {
    Haptics.notificationAsync.mockImplementationOnce(() => { throw new Error('no haptics'); });
    Haptics.impactAsync.mockImplementationOnce(() => { throw new Error('no haptics'); });
    Speech.speak.mockImplementationOnce(() => { throw new Error('no speech'); });
    Speech.stop.mockImplementationOnce(() => { throw new Error('no speech'); });
    expect(() => { cueSetDone(); cueSetStart(); stopCues(); }).not.toThrow();
  });
});

describe('the choice of voice', () => {
  it('is kept, and read back the next time', async () => {
    await setVoiceCues(false);
    expect(AsyncStorage.setItem).toHaveBeenLastCalledWith(VOICE_CUES_KEY, 'false');
    expect(await loadVoiceCues()).toBe(false);
    await setVoiceCues(true);
    expect(await loadVoiceCues()).toBe(true);
  });

  it('is on when none was kept, or it could not be read', async () => {
    delete mockStore[VOICE_CUES_KEY];
    expect(await loadVoiceCues()).toBe(true);
    AsyncStorage.getItem.mockRejectedValueOnce(new Error('storage'));
    await setVoiceCues(false);
    expect(await loadVoiceCues()).toBe(true);
  });

  it('is still taken when it could not be kept', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('storage'));
    await setVoiceCues(false);
    expect(voiceCuesOn()).toBe(false);
    console.warn.mockRestore();
  });

  it('is only ever on or off: anything but true turns it off', async () => {
    await setVoiceCues('yes');
    expect(voiceCuesOn()).toBe(false);
  });
});
