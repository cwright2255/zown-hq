import React from 'react';
import { act, render, within } from '@testing-library/react-native';

jest.mock('@/services/weatherService', () => ({ getTimeZone: jest.fn() }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import TrailDaylight from '../components/TrailDaylight';
import { sunTimes } from '../lib/sunTimes';

const { getTimeZone } = require('@/services/weatherService');

// Palmyra NJ in mid December: sunrise 7:15 AM and sunset 4:35 PM on the New York clock.
const LAT = 40.0;
const LON = -75.0;
const at = (iso) => new Date(iso);
const norm = (s) => String(s).replace(/\s/g, ' ');
const text = (utils, id) => norm(utils.getByTestId(id).props.children);

// a path of `km` kilometres on the level (12 minutes a kilometre)
const level = (km) => ({ distanceKm: km, elevationGainM: 0, elevationProfile: null });

const show = async (props = {}, zone = 'America/New_York') => {
  getTimeZone.mockResolvedValue(zone);
  const utils = render(<TrailDaylight latitude={LAT} longitude={LON} route={level(10)} trailLengthKm={null} {...props} />);
  await act(async () => { await Promise.resolve(); });
  return utils;
};

beforeEach(() => {
  jest.useFakeTimers({ now: at('2026-12-16T18:00:00Z') }); // 1:00 PM in New York
  getTimeZone.mockReset();
});
afterEach(() => { jest.useRealTimers(); });

describe('TrailDaylight: how long the path takes', () => {
  it('says how long, and what it was worked out from (distance and climb)', async () => {
    const utils = await show({ route: { distanceKm: 4.2, elevationGainM: 120, elevationProfile: [] } });
    expect(text(utils, 'trail-daylight-time')).toBe('Walking time about 1 h');
    expect(text(utils, 'trail-daylight-basis')).toContain('from the distance and the total climb');
    expect(text(utils, 'trail-daylight-basis')).toContain('does not include rests');
  });

  it('works stretch by stretch from the height profile when the trail has one', async () => {
    const profile = Array.from({ length: 7 }, (_, i) => ({ distanceKm: i, elevationM: 100 + i * 100 }));
    const utils = await show({ route: { distanceKm: 6, elevationGainM: 600, elevationProfile: profile } });
    expect(text(utils, 'trail-daylight-time')).toBe('Walking time about 2 h 10 min'); // 72 + 60 = 132 minutes
    expect(text(utils, 'trail-daylight-basis')).toContain("height profile");
  });

  it('says the climb is not counted when all it has is a distance', async () => {
    const utils = await show({ route: { distanceKm: 5, elevationGainM: null, elevationProfile: null } });
    expect(text(utils, 'trail-daylight-time')).toBe('Walking time about 1 h');
    expect(text(utils, 'trail-daylight-basis')).toContain('with the climb not counted');
  });

  it('uses the length of the trail when no path has been chosen', async () => {
    const utils = await show({ route: null, trailLengthKm: 10 });
    expect(text(utils, 'trail-daylight-time')).toBe('Walking time about 2 h');
  });

  it('still shows the sun, but no walking time, when it has no length to go on', async () => {
    const utils = await show({ route: null, trailLengthKm: null });
    expect(utils.queryByTestId('trail-daylight-time')).toBeNull();
    expect(utils.queryByTestId('trail-daylight-plan')).toBeNull();
    expect(utils.getByTestId('trail-daylight-photo')).toBeTruthy();
  });
});

describe('TrailDaylight: does the daylight last', () => {
  it('says when you would finish and how long before sunset', async () => {
    const utils = await show({ route: level(10) }); // 2 h from 1:00 PM
    expect(text(utils, 'trail-daylight-plan')).toBe('Start now and you finish about 3:00 PM, 1 h 35 min before sunset (4:35 PM).');
  });

  it('warns, and says to take a light, when it finishes within half an hour of sunset', async () => {
    const utils = await show({ route: level(190 / 12) }); // 190 minutes: finishes 4:10 PM
    expect(text(utils, 'trail-daylight-plan')).toBe('Start now and you finish about 4:10 PM, only 25 min before sunset (4:35 PM). Take a light.');
  });

  it('says it is too late to start now when the hike is longer than the daylight left, and the start time that would have worked', async () => {
    const utils = await show({ route: level(30) }); // 6 h from 1:00 PM
    expect(text(utils, 'trail-daylight-plan')).toBe('Too late to start now. To finish 30 minutes before sunset (4:35 PM), start by 10:05 AM.');
  });

  it("says when a hike is longer than a whole day's light, and not a start time that is before sunrise", async () => {
    const utils = await show({ route: level(60) }); // 12 h
    expect(text(utils, 'trail-daylight-plan')).toBe("This is longer than a day's light (sunrise 7:15 AM, sunset 4:35 PM). Plan to take a light, or split it over two days.");
  });

  it('says when it is dark and when the sun comes up (before sunrise)', async () => {
    jest.setSystemTime(at('2026-12-16T09:00:00Z')); // 4:00 AM
    const utils = await show({ route: level(10) });
    expect(text(utils, 'trail-daylight-plan')).toBe('It is dark now. Sunrise is at 7:15 AM.');
  });

  it("gives tomorrow's sunrise after sunset", async () => {
    jest.setSystemTime(at('2026-12-17T03:00:00Z')); // 10:00 PM on the 16th
    const utils = await show({ route: level(10) });
    const tomorrow = sunTimes(at('2026-12-17T12:00:00Z'), LAT, LON).sunrise;
    const expected = norm(tomorrow.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }));
    expect(text(utils, 'trail-daylight-plan')).toBe(`The sun has set. Tomorrow's sunrise is at ${expected}.`);
  });

  it('says so in the polar summer, and leaves out the photo times', async () => {
    jest.setSystemTime(at('2026-06-21T12:00:00Z'));
    const utils = await show({ latitude: 69.65, longitude: 18.96 }, 'Europe/Oslo');
    expect(text(utils, 'trail-daylight-plan')).toBe('The sun does not set here today.');
    expect(utils.queryByTestId('trail-daylight-photo')).toBeNull();
  });

  it('moves on as the day does: the same hike goes from fine to tight an hour later', async () => {
    jest.setSystemTime(at('2026-12-16T17:00:00Z')); // noon
    const utils = await show({ route: level(190 / 12) });
    expect(text(utils, 'trail-daylight-plan')).toContain('before sunset (4:35 PM).');
    expect(text(utils, 'trail-daylight-plan')).not.toContain('only');
    await act(async () => { jest.advanceTimersByTime(60 * 60 * 1000); });
    expect(text(utils, 'trail-daylight-plan')).toContain('only 25 min before sunset');
  });
});

describe('TrailDaylight: photo light', () => {
  it('gives sunrise and sunset with the direction of the sun, the golden hours and the twilight', async () => {
    const utils = await show();
    const lines = within(utils.getByTestId('trail-daylight-photo')).getAllByText(/./).map((n) => norm(n.props.children));
    const photo = lines.join(' | ');
    expect(photo).toContain('7:15 AM, toward the ESE');
    expect(photo).toMatch(/4:35 PM, toward the (SW|WSW)/);
    expect(photo).toContain('7:15 AM to ');
    expect(photo).toContain(' to 4:35 PM');
    expect(photo).toContain('Twilight');
  });
});

describe('TrailDaylight: whose clock', () => {
  it("shows the trail's clock, and says so, when the trail's time zone is known", async () => {
    const utils = await show({ route: level(10) }, 'America/Denver');
    expect(text(utils, 'trail-daylight-plan')).toContain('sunset (2:35 PM)');
    expect(text(utils, 'trail-daylight-zone')).toBe("Times are on the trail's clock.");
  });

  it("shows the phone's clock, and says so, when it is not", async () => {
    const utils = await show({ route: level(10) }, null);
    const sunset = sunTimes(at('2026-12-16T18:00:00Z'), LAT, LON).sunset;
    const expected = norm(sunset.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    expect(text(utils, 'trail-daylight-plan')).toContain(`sunset (${expected})`);
    expect(text(utils, 'trail-daylight-zone')).toBe("Times are on your phone's clock.");
  });

  it("falls back to the phone's clock for a time zone name it does not know", async () => {
    const utils = await show({ route: level(10) }, 'Not/AZone');
    const sunset = sunTimes(at('2026-12-16T18:00:00Z'), LAT, LON).sunset;
    const expected = norm(sunset.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    expect(text(utils, 'trail-daylight-plan')).toContain(`sunset (${expected})`);
  });
});

describe('TrailDaylight: nothing to show', () => {
  it('shows nothing for a trail with no position', async () => {
    const utils = await show({ latitude: null, longitude: null });
    expect(utils.queryByTestId('trail-daylight')).toBeNull();
    expect(getTimeZone).not.toHaveBeenCalled();
  });
});
