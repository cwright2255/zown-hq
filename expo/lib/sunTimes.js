// lib/sunTimes.js
//
// Where the sun is and when it rises and sets, worked out on the phone from
// the date and the place, so it needs no signal and no service. These are the
// standard astronomical formulas (the SunCalc library's, with the NOAA equation
// of time and the sun's changing declination worked in), checked in
// __tests__/sunTimes.test.js against a separate astronomy library at eleven
// places: within a minute at most of them, and within two and a half minutes at
// the farthest north (Anchorage).
//
//   sunTimes(date, latitude, longitude)  the times for the solar day nearest
//        `date` (pass a time around local noon for "today"): { sunrise, sunset,
//        solarNoon, dawn, dusk, goldenMorningEnd, goldenEveningStart,
//        blueMorningStart, blueEveningEnd, polar }. Each time is a Date, or null
//        when the sun does not do that on that day; polar is 'day' or 'night'
//        when the sun stays up or down all day, else null.
//   sunPosition(date, latitude, longitude)  { azimuthDeg, altitudeDeg }: the
//        compass bearing (0 north, 90 east) and height above the horizon.
//   compassPoint(degrees)  'N', 'NNE' ... for a bearing.
//
// Definitions: sunrise and sunset are the sun's top edge on the horizon (-0.833
// degrees). Dawn and dusk are civil twilight (the sun 6 degrees below). Golden
// hour is the sun between -4 and 6 degrees (soft, low, warm light); blue hour is
// between -6 and -4.

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const J0 = 0.0009;
const OBLIQUITY = RAD * 23.4397;

const toJulian = (date) => date.valueOf() / DAY_MS - 0.5 + J1970;
const fromJulian = (j) => new Date((j + 0.5 - J1970) * DAY_MS);
const toDays = (date) => toJulian(date) - J2000;

const rightAscension = (l, b) => Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l));
const declination = (l, b) => Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l));
const azimuth = (h, phi, dec) => Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
const altitude = (h, phi, dec) => Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(h));
const siderealTime = (d, lw) => RAD * (280.16 + 360.9856235 * d) - lw;

const solarMeanAnomaly = (d) => RAD * (357.5291 + 0.98560028 * d);
const eclipticLongitude = (m) => {
  const c = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
  const p = RAD * 102.9372;
  return m + c + p + Math.PI;
};
const sunCoords = (d) => {
  const m = solarMeanAnomaly(d);
  const l = eclipticLongitude(m);
  return { dec: declination(l, 0), ra: rightAscension(l, 0) };
};

// The equation of time, in minutes (how far the sun runs ahead of or behind a clock), by the NOAA fit. It is more
// accurate than the transit formula in the older SunCalc code, which ran a minute or two off.
const equationOfTimeMin = (date) => {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.valueOf() - start) / DAY_MS);
  const g = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (date.getUTCHours() - 12) / 24);
  return 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
};
// The moment of solar noon near `approx`, at a longitude (degrees east).
const solarNoonNear = (approx, longitude) => {
  const midnight = Date.UTC(approx.getUTCFullYear(), approx.getUTCMonth(), approx.getUTCDate());
  let t = midnight + (720 - 4 * longitude - equationOfTimeMin(approx)) * 60000;
  if (t - approx.valueOf() > DAY_MS / 2) t -= DAY_MS;
  else if (approx.valueOf() - t > DAY_MS / 2) t += DAY_MS;
  return new Date(t);
};

const julianCycle = (d, lw) => Math.round(d - J0 - lw / (2 * Math.PI));
const approxTransit = (ht, lw, n) => J0 + (ht + lw) / (2 * Math.PI) + n;
const solarTransitJ = (ds, m, l) => J2000 + ds + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * l);
const hourAngle = (h, phi, d) => Math.acos((Math.sin(h) - Math.sin(phi) * Math.sin(d)) / (Math.cos(phi) * Math.cos(d)));

const valid = (date, latitude, longitude) => date instanceof Date && !Number.isNaN(date.valueOf())
  && typeof latitude === 'number' && Number.isFinite(latitude) && Math.abs(latitude) <= 90
  && typeof longitude === 'number' && Number.isFinite(longitude) && Math.abs(longitude) <= 180;

export function sunPosition(date, latitude, longitude) {
  if (!valid(date, latitude, longitude)) return null;
  const lw = RAD * -longitude;
  const phi = RAD * latitude;
  const d = toDays(date);
  const c = sunCoords(d);
  const h = siderealTime(d, lw) - c.ra;
  // SunCalc measures the bearing from south, turning west; a compass turns clockwise from north.
  const fromNorth = (azimuth(h, phi, c.dec) / RAD + 180 + 360) % 360;
  return { azimuthDeg: fromNorth, altitudeDeg: altitude(h, phi, c.dec) / RAD };
}

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export function compassPoint(degrees) {
  if (typeof degrees !== 'number' || !Number.isFinite(degrees)) return '';
  return POINTS[Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16];
}

// [sun angle, name of the morning time, name of the evening time]
const ANGLES = [
  [-0.833, 'sunrise', 'sunset'],
  [-6, 'dawn', 'dusk'],
  [-4, 'blueMorningEnd', 'blueEveningStart'],
  [6, 'goldenMorningEnd', 'goldenEveningStart'],
];

export function sunTimes(date, latitude, longitude) {
  if (!valid(date, latitude, longitude)) return null;
  const lw = RAD * -longitude;
  const phi = RAD * latitude;
  const d = toDays(date);
  const n = julianCycle(d, lw);
  const ds = approxTransit(0, lw, n);
  const m = solarMeanAnomaly(ds);
  const l = eclipticLongitude(m);
  const dec = declination(l, 0);
  const noon = solarNoonNear(fromJulian(solarTransitJ(ds, m, l)), longitude);
  const jNoon = toJulian(noon);
  const result = { solarNoon: noon, polar: null };
  // The sun's declination changes through the day (up to 0.4 degrees a day near the equinoxes), so the time an event
  // happens is worked out from the declination at that moment, not at noon: a few rounds settle it.
  const eventJ = (angle, sign) => {
    const h0 = RAD * angle;
    let j = jNoon;
    for (let i = 0; i < 4; i += 1) {
      const dayCount = j - J2000;
      const decAt = declination(eclipticLongitude(solarMeanAnomaly(dayCount)), 0);
      const w = hourAngle(h0, phi, decAt);
      if (Number.isNaN(w)) return null;
      j = jNoon + (sign * w) / (2 * Math.PI);
    }
    return j;
  };
  ANGLES.forEach(([angle, rise, set]) => {
    const jRise = eventJ(angle, -1);
    const jSet = eventJ(angle, 1);
    result[rise] = jRise === null ? null : fromJulian(jRise);
    result[set] = jSet === null ? null : fromJulian(jSet);
  });
  if (result.sunrise === null) {
    // No sunrise or sunset today: the sun is up all day or down all day.
    result.polar = altitude(0, phi, dec) / RAD > -0.833 ? 'day' : 'night';
  }
  result.blueMorningStart = result.dawn;
  result.blueEveningEnd = result.dusk;
  return result;
}
