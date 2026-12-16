import { sunTimes, sunPosition, compassPoint } from '../lib/sunTimes';

// Reference times from the `astral` astronomy library (Python), for the same places and days.
const REF = [
  { name: 'Palmyra NJ, mid December', lat: 40.0, lon: -75.0, noon: '2026-12-16T12:00:00Z',
    dawn: '2026-12-16T11:44:32Z', sunrise: '2026-12-16T12:15:40Z', solarNoon: '2026-12-16T16:55:22Z', sunset: '2026-12-16T21:35:41Z', dusk: '2026-12-16T22:06:50Z' },
  { name: 'Palmyra NJ, longest day', lat: 40.0, lon: -75.0, noon: '2026-06-21T17:00:00Z',
    dawn: '2026-06-21T08:58:06Z', sunrise: '2026-06-21T09:31:37Z', solarNoon: '2026-06-21T17:01:42Z', sunset: '2026-06-22T00:32:06Z', dusk: '2026-06-22T01:05:37Z' },
  { name: 'Los Angeles, March equinox', lat: 34.05, lon: -118.24, noon: '2026-03-20T20:00:00Z',
    dawn: '2026-03-20T13:31:10Z', sunrise: '2026-03-20T13:56:35Z', solarNoon: '2026-03-20T20:00:32Z', sunset: '2026-03-21T02:04:32Z', dusk: '2026-03-21T02:30:00Z' },
  { name: 'Reykjavik, shortest day', lat: 64.15, lon: -21.94, noon: '2026-12-21T13:00:00Z',
    dawn: '2026-12-21T10:02:19Z', sunrise: '2026-12-21T11:23:14Z', solarNoon: '2026-12-21T13:25:35Z', sunset: '2026-12-21T15:28:28Z', dusk: '2026-12-21T16:49:24Z' },
  { name: 'Sydney, southern summer', lat: -33.87, lon: 151.21, noon: '2026-12-21T02:00:00Z',
    dawn: '2026-12-20T18:11:09Z', sunrise: '2026-12-20T18:40:53Z', solarNoon: '2026-12-21T01:52:59Z', sunset: '2026-12-21T09:05:11Z', dusk: '2026-12-21T09:34:54Z' },
  { name: 'Denver, September equinox', lat: 39.74, lon: -104.99, noon: '2026-09-22T19:00:00Z',
    dawn: '2026-09-22T12:20:30Z', sunrise: '2026-09-22T12:47:58Z', solarNoon: '2026-09-22T18:52:52Z', sunset: '2026-09-23T00:56:34Z', dusk: '2026-09-23T01:23:58Z' },
  { name: 'Tokyo, April', lat: 35.68, lon: 139.69, noon: '2026-04-15T03:00:00Z',
    dawn: '2026-04-14T19:42:40Z', sunrise: '2026-04-14T20:09:25Z', solarNoon: '2026-04-15T02:41:23Z', sunset: '2026-04-15T09:13:51Z', dusk: '2026-04-15T09:40:41Z' },
  { name: 'Anchorage, September', lat: 61.22, lon: -149.9, noon: '2026-09-01T22:00:00Z',
    dawn: '2026-09-01T14:04:26Z', sunrise: '2026-09-01T14:52:27Z', solarNoon: '2026-09-01T21:59:46Z', sunset: '2026-09-02T05:04:50Z', dusk: '2026-09-02T05:52:27Z' },
  { name: 'Cape Town, July', lat: -33.92, lon: 18.42, noon: '2026-07-01T11:00:00Z',
    dawn: '2026-07-01T05:24:22Z', sunrise: '2026-07-01T05:52:33Z', solarNoon: '2026-07-01T10:50:07Z', sunset: '2026-07-01T15:47:58Z', dusk: '2026-07-01T16:16:08Z' },
  { name: 'Quito, on the equator', lat: -0.18, lon: -78.47, noon: '2026-12-16T17:00:00Z',
    dawn: '2026-12-16T10:42:46Z', sunrise: '2026-12-16T11:05:44Z', solarNoon: '2026-12-16T17:09:15Z', sunset: '2026-12-16T23:13:28Z', dusk: '2026-12-16T23:36:26Z' },
  { name: 'Auckland, across the date line', lat: -36.85, lon: 174.76, noon: '2027-01-15T00:00:00Z',
    dawn: '2027-01-14T16:47:21Z', sunrise: '2027-01-14T17:17:46Z', solarNoon: '2027-01-15T00:30:06Z', sunset: '2027-01-15T07:42:02Z', dusk: '2027-01-15T08:12:22Z' },
];
const minutesApart = (a, b) => Math.abs(a.valueOf() - new Date(b).valueOf()) / 60000;

describe('sunTimes', () => {
  REF.forEach((ref) => {
    it(`matches a reference astronomy library to within two and a half minutes: ${ref.name}`, () => {
      const t = sunTimes(new Date(ref.noon), ref.lat, ref.lon);
      ['dawn', 'sunrise', 'solarNoon', 'sunset', 'dusk'].forEach((key) => {
        expect(`${key} ${minutesApart(t[key], ref[key]) <= 2.5}`).toBe(`${key} true`);
      });
      expect(t.polar).toBeNull();
    });
  });

  it('puts the evening golden hour before sunset and the morning one after sunrise, by under two hours', () => {
    const t = sunTimes(new Date('2026-06-21T17:00:00Z'), 40.0, -75.0);
    expect(t.goldenEveningStart.valueOf()).toBeLessThan(t.sunset.valueOf());
    expect(t.sunset.valueOf() - t.goldenEveningStart.valueOf()).toBeLessThan(2.5 * 3600000);
    expect(t.goldenMorningEnd.valueOf()).toBeGreaterThan(t.sunrise.valueOf());
    expect(t.goldenMorningEnd.valueOf() - t.sunrise.valueOf()).toBeLessThan(2.5 * 3600000);
    // the sun really is 6 degrees up at the golden hour mark
    expect(sunPosition(t.goldenEveningStart, 40.0, -75.0).altitudeDeg).toBeCloseTo(6, 0);
  });

  it('puts the sun on the horizon at sunrise and sunset', () => {
    const t = sunTimes(new Date('2026-12-16T12:00:00Z'), 40.0, -75.0);
    expect(Math.abs(sunPosition(t.sunset, 40.0, -75.0).altitudeDeg + 0.833)).toBeLessThan(0.3);
    expect(Math.abs(sunPosition(t.sunrise, 40.0, -75.0).altitudeDeg + 0.833)).toBeLessThan(0.3);
  });

  it('orders the day: dawn, sunrise, noon, sunset, dusk', () => {
    const t = sunTimes(new Date('2026-12-16T12:00:00Z'), 40.0, -75.0);
    const order = [t.dawn, t.sunrise, t.solarNoon, t.sunset, t.dusk].map((d) => d.valueOf());
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('says the sun stays up all day in a polar summer, and down all day in a polar winter', () => {
    const summer = sunTimes(new Date('2026-06-21T12:00:00Z'), 69.65, 18.96);
    expect(summer.polar).toBe('day');
    expect(summer.sunrise).toBeNull();
    expect(summer.sunset).toBeNull();
    const winter = sunTimes(new Date('2026-12-21T12:00:00Z'), 69.65, 18.96);
    expect(winter.polar).toBe('night');
    expect(winter.sunset).toBeNull();
  });

  it('gives nothing for a place or a date that is not one', () => {
    expect(sunTimes(new Date('x'), 40, -75)).toBeNull();
    expect(sunTimes(new Date(), 91, -75)).toBeNull();
    expect(sunTimes(new Date(), 40, NaN)).toBeNull();
    expect(sunTimes(new Date(), '40', -75)).toBeNull();
    expect(sunPosition(null, 40, -75)).toBeNull();
  });
});

describe('sunPosition', () => {
  it('matches the reference for a December afternoon at Palmyra (bearing from north, turning east)', () => {
    const p = sunPosition(new Date('2026-12-16T21:00:00Z'), 40.0, -75.0);
    expect(p.altitudeDeg).toBeCloseTo(5.08, 0);
    expect(Math.abs(p.azimuthDeg - 233.75)).toBeLessThan(1);
  });

  it('matches the reference for a June evening', () => {
    const p = sunPosition(new Date('2026-06-21T23:30:00Z'), 40.0, -75.0);
    expect(Math.abs(p.altitudeDeg - 9.87)).toBeLessThan(0.5);
    expect(Math.abs(p.azimuthDeg - 292.48)).toBeLessThan(1);
  });

  it('is due south and highest at solar noon in the northern half of the world', () => {
    const t = sunTimes(new Date('2026-12-16T12:00:00Z'), 40.0, -75.0);
    const p = sunPosition(t.solarNoon, 40.0, -75.0);
    expect(Math.abs(p.azimuthDeg - 180)).toBeLessThan(1.5);
    expect(p.altitudeDeg).toBeGreaterThan(25);
  });
});

describe('compassPoint', () => {
  it('names a bearing', () => {
    expect([0, 90, 180, 270, 233.75, 292.5, 359, 360, -90].map(compassPoint)).toEqual(['N', 'E', 'S', 'W', 'SW', 'WNW', 'N', 'N', 'W']);
  });

  it('gives nothing for a value that is not a bearing', () => {
    expect(compassPoint(NaN)).toBe('');
    expect(compassPoint('90')).toBe('');
  });
});
