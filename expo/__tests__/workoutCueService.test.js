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

jest.mock('expo-av', () => ({
  Audio: { setAudioModeAsync: jest.fn(async () => undefined) },
  InterruptionModeIOS: { MixWithOthers: 0, DoNotMix: 1, DuckOthers: 2 },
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

// The module keeps whether it has asked the phone for sound in silent mode, so each of these starts from a fresh one.
function freshService() {
  let service;
  let Audio;
  let SpeechNow;
  jest.isolateModules(() => {
    service = require('../services/workoutCueService');
    Audio = require('expo-av').Audio;
    SpeechNow = require('expo-speech');
  });
  return { service, Audio, Speech: SpeechNow };
}
const flush = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };

describe('sound in silent mode', () => {
  it('is asked for when the voice choice is read (the screen does that when it opens): playback that mixes with the music, in silent mode', async () => {
    const { service, Audio } = freshService();
    await service.loadVoiceCues();
    expect(Audio.setAudioModeAsync).toHaveBeenCalledTimes(1);
    expect(Audio.setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({
      playsInSilentModeIOS: true,
      interruptionModeIOS: 0, // mixes with the music: it never stops or quiets what the person is playing
      staysActiveInBackground: false,
    }));
  });

  it('is asked for once, however many cues are said', async () => {
    const { service, Audio } = freshService();
    await service.loadVoiceCues();
    service.cueCount(3);
    service.cueCount(2);
    service.cueSetDone();
    await flush();
    expect(Audio.setAudioModeAsync).toHaveBeenCalledTimes(1);
  });

  it('is asked for by the first cue when the choice was never read, and the cue is still said at once', async () => {
    const { service, Audio, Speech: Voice } = freshService();
    service.cueCount(5);
    expect(Voice.speak).toHaveBeenCalledWith('5', expect.any(Object)); // not held up for the request
    await flush();
    expect(Audio.setAudioModeAsync).toHaveBeenCalledTimes(1);
  });

  it('is asked for again by the next cue when the phone would not do it, and the voice is said all the same', async () => {
    const { service, Audio, Speech: Voice } = freshService();
    Audio.setAudioModeAsync.mockRejectedValueOnce(new Error('no'));
    await service.loadVoiceCues();
    await flush();
    service.cueCount(4);
    await flush();
    expect(Voice.speak).toHaveBeenCalledWith('4', expect.any(Object));
    expect(Audio.setAudioModeAsync).toHaveBeenCalledTimes(2);
  });

  it('is not asked for while the voice is off (nothing is said, so nothing needs the sound)', async () => {
    const { service, Audio } = freshService();
    await service.setVoiceCues(false);
    service.cueCount(3);
    await flush();
    expect(Audio.setAudioModeAsync).not.toHaveBeenCalled();
  });
});
