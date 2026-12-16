import {
  estimateHikeMinutes, formatDuration, daylightPlan, daylightLeft, daylightAlert, formatClock,
} from '../lib/hikeTime';

// a straight profile: `km` long, rising `rise` metres in total, a point every `step` km
const ramp = (km, rise, step = 0.5) => {
  const n = Math.round(km / step);
  return Array.from({ length: n + 1 }, (_, i) => ({ distanceKm: i * step, elevationM: 100 + (rise * i) / n }));
};

describe('estimateHikeMinutes', () => {
  it('takes 12 minutes a kilometre on the level (Naismith: 5 km an hour)', () => {
    expect(estimateHikeMinutes({ distanceKm: 10 })).toEqual({ minutes: 120, basis: 'distance' });
  });

  it('adds an hour for every 600 m climbed when it knows the total climb', () => {
    expect(estimateHikeMinutes({ distanceKm: 10, elevationGainM: 600 })).toEqual({ minutes: 180, basis: 'climb' });
    expect(estimateHikeMinutes({ distanceKm: 10, elevationGainM: 0 })).toEqual({ minutes: 120, basis: 'climb' });
  });

  it('goes stretch by stretch with a height profile: the same as the totals for a steady climb', () => {
    const r = estimateHikeMinutes({ distanceKm: 6, elevationGainM: 600, profile: ramp(6, 600, 1) });
    expect(r.basis).toBe('profile');
    expect(r.minutes).toBeCloseTo(6 * 12 + 60, 5);
  });

  it('counts the level the same with a profile', () => {
    expect(estimateHikeMinutes({ profile: ramp(10, 0) }).minutes).toBeCloseTo(120, 5);
  });

  it('takes 10 minutes off per 300 m of a gentle descent (5 to 12 degrees)', () => {
    // 3 km losing 300 m is a slope of 0.1, about 5.7 degrees
    expect(estimateHikeMinutes({ profile: ramp(3, -300, 0.5) }).minutes).toBeCloseTo(36 - 10, 5);
  });

  it('puts 10 minutes on per 300 m of a steep descent (over 12 degrees)', () => {
    // 1 km losing 300 m is a slope of 0.3, about 16.7 degrees
    expect(estimateHikeMinutes({ profile: ramp(1, -300, 0.25) }).minutes).toBeCloseTo(12 + 10, 5);
  });

  it('changes nothing for a descent under 5 degrees', () => {
    expect(estimateHikeMinutes({ profile: ramp(3, -100, 0.5) }).minutes).toBeCloseTo(36, 5);
  });

  it('does not count the small ups and downs of a phone\'s height readings as climbing', () => {
    const noisy = Array.from({ length: 101 }, (_, i) => ({ distanceKm: i * 0.02, elevationM: 100 + (i % 2 === 0 ? 0 : 3) }));
    const r = estimateHikeMinutes({ profile: noisy });
    // 2 km on the level is 24 minutes; counting every 3 m bump as a climb would add 15 more
    expect(r.minutes).toBeGreaterThan(23.9);
    expect(r.minutes).toBeLessThan(28);
  });

  it('counts a last stretch shorter than the usual stretch', () => {
    const r = estimateHikeMinutes({ profile: [{ distanceKm: 0, elevationM: 10 }, { distanceKm: 0.05, elevationM: 10 }] });
    expect(r.minutes).toBeCloseTo(0.6, 5);
  });

  it('falls back to the distance when the profile is not usable', () => {
    expect(estimateHikeMinutes({ distanceKm: 5, profile: [{ distanceKm: 0, elevationM: 1 }] })).toEqual({ minutes: 60, basis: 'distance' });
    expect(estimateHikeMinutes({ distanceKm: 5, elevationGainM: 120, profile: [] })).toEqual({ minutes: 72, basis: 'climb' });
    expect(estimateHikeMinutes({ distanceKm: 5, profile: [{ distanceKm: 'x' }, { distanceKm: 1 }] }).basis).toBe('distance');
  });

  it('gives nothing when there is nothing to go on', () => {
    expect(estimateHikeMinutes()).toBeNull();
    expect(estimateHikeMinutes({})).toBeNull();
    expect(estimateHikeMinutes({ distanceKm: 0 })).toBeNull();
    expect(estimateHikeMinutes({ distanceKm: -2 })).toBeNull();
    expect(estimateHikeMinutes({ distanceKm: NaN })).toBeNull();
  });

  it('ignores a climb that is not a number', () => {
    expect(estimateHikeMinutes({ distanceKm: 5, elevationGainM: null })).toEqual({ minutes: 60, basis: 'distance' });
    expect(estimateHikeMinutes({ distanceKm: 5, elevationGainM: -4 })).toEqual({ minutes: 60, basis: 'distance' });
  });
});

describe('formatDuration', () => {
  it('says minutes under an hour, rounded to 5 from 20 minutes up', () => {
    expect([1, 12, 19.6, 20, 22, 47, 58].map(formatDuration)).toEqual(['1 min', '12 min', '20 min', '20 min', '20 min', '45 min', '1 h']);
  });

  it('says hours and minutes', () => {
    expect([65, 98, 118, 120, 150, 605].map(formatDuration)).toEqual(['1 h 5 min', '1 h 40 min', '2 h', '2 h', '2 h 30 min', '10 h 5 min']);
  });

  it('says nothing for a value that is not a time', () => {
    expect([0, -5, NaN, null, undefined, '30'].map(formatDuration)).toEqual(['', '', '', '', '', '']);
  });
});

describe('daylightPlan', () => {
  const sunrise = new Date('2026-12-16T12:15:00Z');
  const sunset = new Date('2026-12-16T21:35:00Z');
  const at = (hhmm) => new Date(`2026-12-16T${hhmm}:00Z`);
  const plan = (now, minutes, extra = {}) => daylightPlan({ now: at(now), minutes, sunrise, sunset, ...extra });

  it('is fine when there is plenty of daylight left after the hike', () => {
    const p = plan('15:00', 120);
    expect(p.status).toBe('ok');
    expect(p.finishAt).toEqual(at('17:00'));
    expect(p.spareMin).toBe(275);
  });

  it('is fine at exactly the buffer (30 minutes)', () => {
    expect(plan('15:00', 335).status).toBe('ok'); // finishes 20:35, 60 min spare
    expect(plan('15:00', 365).spareMin).toBe(30);
    expect(plan('15:00', 365).status).toBe('ok');
  });

  it('is tight when it finishes before sunset with less than the buffer to spare', () => {
    const p = plan('15:00', 380); // finishes 21:20, 15 minutes spare
    expect(p.status).toBe('tight');
    expect(p.spareMin).toBe(15);
  });

  it('is short when it would finish after sunset, and says the latest start that leaves the buffer', () => {
    const p = plan('15:00', 400); // finishes 21:40
    expect(p.status).toBe('short');
    expect(p.spareMin).toBe(-5);
    expect(p.startBy).toEqual(at('14:25')); // 21:35 minus 400 minutes minus 30
  });

  it('can use a different buffer', () => {
    expect(plan('15:00', 365, { bufferMin: 60 }).status).toBe('tight');
    expect(plan('15:00', 365, { bufferMin: 0 }).status).toBe('ok');
  });

  it('says it is dark after sunset and before sunrise, with the sunrise to wait for in the morning', () => {
    const night = plan('22:30', 60);
    expect(night.status).toBe('dark');
    expect(night.nextStart).toBeNull();
    const early = plan('11:00', 60);
    expect(early.status).toBe('dark');
    expect(early.nextStart).toEqual(sunrise);
  });

  it('says so when the sun does not rise or set today', () => {
    expect(daylightPlan({ now: at('15:00'), minutes: 60, sunrise: null, sunset: null })).toEqual({ status: 'polar' });
  });

  it('gives nothing without a time now or a length to plan for', () => {
    expect(daylightPlan({ now: new Date('x'), minutes: 60, sunrise, sunset })).toBeNull();
    expect(daylightPlan({ now: at('15:00'), minutes: 0, sunrise, sunset })).toBeNull();
    expect(daylightPlan({ now: at('15:00'), minutes: NaN, sunrise, sunset })).toBeNull();
    expect(daylightPlan()).toBeNull();
  });
});

describe('daylightLeft', () => {
  const sunrise = new Date('2026-12-16T12:15:00Z');
  const sunset = new Date('2026-12-16T21:35:00Z');
  it('counts the minutes to sunset by day, at least one', () => {
    expect(daylightLeft(new Date('2026-12-16T20:35:00Z'), sunrise, sunset)).toEqual({ status: 'daylight', minutes: 60 });
    expect(daylightLeft(new Date('2026-12-16T21:34:40Z'), sunrise, sunset)).toEqual({ status: 'daylight', minutes: 1 });
  });
  it('says when it is before sunrise or after sunset', () => {
    expect(daylightLeft(new Date('2026-12-16T05:00:00Z'), sunrise, sunset).status).toBe('before-sunrise');
    expect(daylightLeft(new Date('2026-12-16T21:35:00Z'), sunrise, sunset).status).toBe('after-sunset');
  });
  it('does not know when it has no sun times', () => {
    expect(daylightLeft(new Date(), null, null)).toEqual({ status: 'unknown', minutes: null });
  });
});

describe('daylightAlert', () => {
  const left = (minutes) => ({ status: 'daylight', minutes });

  it('says nothing while there is more than an hour', () => {
    expect(daylightAlert(left(61), [])).toBeNull();
  });

  it('speaks once for each of 60, 30 and 15 minutes', () => {
    const a = daylightAlert(left(58), []);
    expect(a.message).toBe('About 58 minutes of daylight left.');
    expect(a.spoken).toEqual([60]);
    expect(daylightAlert(left(50), a.spoken)).toBeNull();
    const b = daylightAlert(left(29), a.spoken);
    expect(b.spoken).toEqual([60, 30]);
    expect(daylightAlert(left(20), b.spoken)).toBeNull();
    const c = daylightAlert(left(14), b.spoken);
    expect(c.message).toBe('About 14 minutes of daylight left.');
    expect(c.spoken).toEqual([60, 30, 15]);
    expect(daylightAlert(left(3), c.spoken)).toBeNull();
  });

  it('says "1 minute", not "1 minutes"', () => {
    expect(daylightAlert(left(1), []).message).toBe('About 1 minute of daylight left.');
  });

  it('gives one warning, not three, to a hike that starts late', () => {
    const a = daylightAlert(left(12), []);
    expect(a.message).toBe('About 12 minutes of daylight left.');
    expect(a.spoken).toEqual([60, 30, 15]);
    expect(daylightAlert(left(11), a.spoken)).toBeNull();
  });

  it('says once when the sun has set', () => {
    const a = daylightAlert({ status: 'after-sunset', minutes: null }, [60, 30, 15]);
    expect(a.message).toBe('The sun has set. Use your light and take your time.');
    expect(daylightAlert({ status: 'after-sunset', minutes: null }, a.spoken)).toBeNull();
  });

  it('says nothing before sunrise, or when it does not know', () => {
    expect(daylightAlert({ status: 'before-sunrise', minutes: null }, [])).toBeNull();
    expect(daylightAlert({ status: 'unknown', minutes: null }, [])).toBeNull();
    expect(daylightAlert(null, [])).toBeNull();
  });
});

describe('formatClock', () => {
  const tidy = (s) => s.replace(/\s/g, ' ');
  const when = new Date('2026-12-16T21:35:00Z'); // 4:35 PM in New York, 2:35 PM in Denver, 1:35 PM in Los Angeles

  it("writes the time on the clock of the time zone it is given", () => {
    expect(tidy(formatClock(when, 'America/New_York'))).toBe('4:35 PM');
    expect(tidy(formatClock(when, 'America/Denver'))).toBe('2:35 PM');
    expect(tidy(formatClock(when, 'America/Los_Angeles'))).toBe('1:35 PM');
  });

  it("writes it on the phone's own clock with no time zone, or one it does not know", () => {
    const own = tidy(formatClock(when));
    expect(own).toMatch(/^\d{1,2}:35 [AP]M$/);
    expect(tidy(formatClock(when, 'Not/AZone'))).toBe(own);
    expect(tidy(formatClock(when, ''))).toBe(own);
    expect(tidy(formatClock(when, 42))).toBe(own);
  });

  it('gives nothing for something that is not a date', () => {
    expect(formatClock(null, 'America/New_York')).toBe('');
    expect(formatClock(undefined)).toBe('');
    expect(formatClock('4:35 PM')).toBe('');
    expect(formatClock(new Date('nope'))).toBe('');
  });
});
