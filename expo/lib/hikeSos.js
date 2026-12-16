// lib/hikeSos.js
//
// The pieces of the emergency panel on a hike that do not depend on the screen: which number to call, a phone
// number made safe to put in a link, the position written out for a person to read aloud, and the message that
// carries it. Nothing here touches the network or the phone's storage.
//
//   emergencyNumbers(lat, lon)       ['911'] in the US and Canada, ['112'] everywhere else, both when the place is not known
//   normalizePhone(text)             '+1 (856) 555-0100' -> '+18565550100', or null when it is not a phone number
//   cleanName(text)                  a contact's name, trimmed and cut to a sensible length
//   coordinatesText(lat, lon)        '40.12345, -75.12345'
//   mapsLink(lat, lon)               a link that opens the place in any maps app
//   ageText(at, now)                 'just now', '12 s ago', '3 min ago'
//   sosMessage({...})                the text to send to a contact
//   smsUrl(phone, body, platform)    the link that opens the phone's message screen with that text

const num = (n) => typeof n === 'number' && Number.isFinite(n);
export const validPosition = (lat, lon) => num(lat) && num(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

// Where 911 is the number: the US and Canada (Alaska and Hawaii included) and the US territories in the Caribbean.
// A rough outline, not a border: the phone's own emergency features know better, and 112 works on nearly every phone.
const NINE_ONE_ONE = [
  [24, -170, 84, -52], // Canada, Alaska and the lower 48 (south, west, north, east)
  [18.5, -161, 22.5, -154], // Hawaii
  [17.6, -68, 18.7, -64.4], // Puerto Rico and the US Virgin Islands
];

export function emergencyNumbers(latitude, longitude) {
  if (!validPosition(latitude, longitude)) return ['911', '112']; // not known: offer both, 911 first
  const inside = NINE_ONE_ONE.some(([s, w, n, e]) => latitude >= s && latitude <= n && longitude >= w && longitude <= e);
  return [inside ? '911' : '112'];
}

/**
 * A phone number as it can safely go in a link: digits, with a leading + kept. Spaces, dashes, dots and brackets are
 * dropped. Seven to fifteen digits (the most a phone number can have); anything else is not a number.
 */
export function normalizePhone(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!/^\+?[\d\s().-]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return trimmed.startsWith('+') ? `+${digits}` : digits;
}

const MAX_NAME = 40;
export function cleanName(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
}

/** The position to read out to a dispatcher: five decimals is about a metre. */
export function coordinatesText(latitude, longitude) {
  if (!validPosition(latitude, longitude)) return '';
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

export function mapsLink(latitude, longitude) {
  if (!validPosition(latitude, longitude)) return '';
  return `https://maps.google.com/?q=${latitude.toFixed(5)},${longitude.toFixed(5)}`;
}

export function ageText(at, now) {
  if (!num(at) || !num(now)) return '';
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s} s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.floor(m / 60)} h ago`;
}

/**
 * The text sent to the emergency contact. `clock` is the time as the phone shows it, worked out by the caller so the
 * words here do not depend on the phone's settings.
 */
export function sosMessage({
  latitude, longitude, accuracyM = null, trailName = '', pathName = '', clock = '',
}) {
  const where = [trailName, pathName].map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean).join(', ');
  const parts = [where ? `I need help. I am hiking at ${where}.` : 'I need help. I am on a hike.'];
  if (!validPosition(latitude, longitude)) {
    parts.push('My phone has no GPS position yet.');
    return parts.join(' ');
  }
  const accuracy = num(accuracyM) && accuracyM > 0 ? `, within about ${Math.round(accuracyM)} m` : '';
  parts.push(`My position${clock ? ` at ${clock}` : ''} is ${coordinatesText(latitude, longitude)}${accuracy}.`);
  parts.push(mapsLink(latitude, longitude));
  return parts.join(' ');
}

/**
 * The link that opens the phone's message screen with the contact and the text filled in. The person still has to press
 * send. iPhone wants & before the body and Android wants ?.
 */
export function smsUrl(phone, body, platform) {
  const to = normalizePhone(phone);
  if (!to || typeof body !== 'string' || !body) return null;
  return `sms:${to}${platform === 'ios' ? '&' : '?'}body=${encodeURIComponent(body)}`;
}

/** The link that opens the phone's call screen. It does not call by itself: the phone asks first. */
export const telUrl = (number) => `tel:${number}`;
