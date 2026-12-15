// services/workoutCueService.js
//
// What the workout screen (app/workout/active.jsx) says and feels: the last seconds of a set counted down out loud, "Set done" when it ends, and a buzz
// when the next set starts. The voice has an on/off choice that is kept between visits (the buzz has none: it makes no sound, so it never gets in the way
// of the music). Which seconds to count is lib/workoutCues.js. Every call is safe to make when the phone cannot speak or buzz.
//
// An iPhone with its silent switch on says nothing at all unless the app has asked for sound in silent mode (a workout is something the person
// listens to with the phone in a pocket or on the floor, so the voice has to be heard). The app asks once, as playback that mixes with the music: the
// music goes on playing at its own volume, as it does in the app's other screens that play sound (components/PostMedia.jsx).

import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const VOICE_CUES_KEY = 'zown:workout:voiceCues';

let voiceOn = true; // until the saved choice has been read
let soundReady = null; // the one request for sound in silent mode, made once (and made again if it failed)

/** Asks the phone to play the voice in silent mode and alongside music, once. It never throws and never waits for anything else. */
function allowSoundInSilentMode() {
  if (soundReady) return soundReady;
  const request = (async () => {
    try {
      // Loaded here, when it is first needed, as the demo video does (components/ExerciseDemo.jsx), so a screen that never speaks never loads it.
      const { Audio, InterruptionModeIOS } = require('expo-av');
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
        interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
      });
      return true;
    } catch (e) {
      // The phone would not change its sound mode: the voice is as loud as the phone's switch allows, and the next cue asks again.
      return false;
    }
  })();
  soundReady = request;
  request.then((ok) => {
    if (!ok && soundReady === request) soundReady = null;
  });
  return request;
}

/** Reads the saved choice (on when none was saved) and returns it. */
export async function loadVoiceCues() {
  allowSoundInSilentMode();
  try {
    const stored = await AsyncStorage.getItem(VOICE_CUES_KEY);
    voiceOn = stored === null ? true : stored === 'true';
  } catch (e) {
    voiceOn = true;
  }
  return voiceOn;
}

/** Turns the voice on or off, keeps the choice, and stops what is being said when it is turned off. */
export async function setVoiceCues(on) {
  voiceOn = on === true;
  if (!voiceOn) stopCues();
  try {
    await AsyncStorage.setItem(VOICE_CUES_KEY, String(voiceOn));
  } catch (e) {
    console.warn('[workoutCues] could not keep the voice choice:', e?.message);
  }
  return voiceOn;
}

export const voiceCuesOn = () => voiceOn;

const speak = (text) => {
  if (!voiceOn) return;
  allowSoundInSilentMode();
  try {
    Speech.stop();
    Speech.speak(text, { rate: 1.0 });
  } catch (e) {
    // The phone cannot speak right now: the screen still shows it.
  }
};

const buzz = (run) => {
  try {
    run();
  } catch (e) {
    // The phone cannot buzz: nothing is lost.
  }
};

/** Says one of the seconds counted down at the end of a set ("5" … "1"). */
export const cueCount = (n) => speak(String(n));

/** The end of a set: says so and buzzes. */
export function cueSetDone() {
  speak('Set done');
  buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}

/** The next set starts: a light buzz. */
export function cueSetStart() {
  buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

/** Stops what is being said. */
export function stopCues() {
  try {
    Speech.stop();
  } catch (e) {
    // Nothing was being said.
  }
}
