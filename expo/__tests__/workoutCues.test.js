// lib/workoutCues.js: which seconds at the end of a set are counted down out loud on the workout screen.
import { countdownCue, COUNTDOWN_FROM, SET_DONE_SECONDS } from '../lib/workoutCues';

describe('countdownCue: the number to say at the end of a set', () => {
  it('counts from 5 down to 1, one number a second, over the last 5 seconds of a set', () => {
    expect(COUNTDOWN_FROM).toBe(5);
    expect([30, 29, 7, 6, 5, 4, 3, 2, 1, 0].map((left) => countdownCue(left, 30))).toEqual([null, null, null, null, 5, 4, 3, 2, 1, null]);
  });

  it('says nothing for a set no longer than the count, which would be counting from its first second', () => {
    [5, 4, 3, 1, 0].forEach((total) => {
      for (let left = total; left >= 0; left -= 1) expect(countdownCue(left, total)).toBeNull();
    });
    expect(countdownCue(5, 6)).toBe(5);
  });

  it('says nothing for a time that is not a whole second left, or a set with no time', () => {
    expect(countdownCue(0, 30)).toBeNull();
    expect(countdownCue(-1, 30)).toBeNull();
    expect(countdownCue(5, undefined)).toBeNull();
    expect(countdownCue(5, NaN)).toBeNull();
  });

  it('keeps "Set done" over the video for 2 seconds', () => {
    expect(SET_DONE_SECONDS).toBe(2);
  });
});
