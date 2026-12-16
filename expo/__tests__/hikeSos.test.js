import {
  emergencyNumbers, normalizePhone, cleanName, coordinatesText, mapsLink, ageText, sosMessage, smsUrl, telUrl, validPosition,
} from '../lib/hikeSos';

describe('emergencyNumbers', () => {
  it.each([
    ['Palmyra, NJ', 40.0, -75.02],
    ['Yosemite', 37.74, -119.58],
    ['Anchorage', 61.22, -149.9],
    ['Honolulu', 21.31, -157.86],
    ['San Juan, Puerto Rico', 18.47, -66.1],
    ['St Thomas, US Virgin Islands', 18.34, -64.93],
    ['Banff, Canada', 51.18, -115.57],
    ['Key West', 24.56, -81.78],
  ])('is 911 at %s', (_, lat, lon) => {
    expect(emergencyNumbers(lat, lon)).toEqual(['911']);
  });

  it.each([
    ['London', 51.51, -0.13],
    ['Paris', 48.86, 2.35],
    ['Sydney', -33.87, 151.21],
    ['Tokyo', 35.68, 139.69],
    ['Cape Town', -33.92, 18.42],
    ['Reykjavik', 64.15, -21.94],
    ['Quito', -0.18, -78.47],
  ])('is 112 at %s', (_, lat, lon) => {
    expect(emergencyNumbers(lat, lon)).toEqual(['112']);
  });

  it('offers both, 911 first, when the place is not known or not a place', () => {
    expect(emergencyNumbers(null, null)).toEqual(['911', '112']);
    expect(emergencyNumbers(undefined, 10)).toEqual(['911', '112']);
    expect(emergencyNumbers(NaN, 10)).toEqual(['911', '112']);
    expect(emergencyNumbers(91, 10)).toEqual(['911', '112']);
    expect(emergencyNumbers(10, 181)).toEqual(['911', '112']);
  });
});

describe('normalizePhone', () => {
  it('keeps the digits, and a leading +, and drops the rest', () => {
    expect(normalizePhone('+1 (856) 555-0100')).toBe('+18565550100');
    expect(normalizePhone('856.555.0100')).toBe('8565550100');
    expect(normalizePhone('  856 555 0100 ')).toBe('8565550100');
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
  });

  it('accepts seven to fifteen digits and nothing else', () => {
    expect(normalizePhone('1234567')).toBe('1234567');
    expect(normalizePhone('123456')).toBeNull();
    expect(normalizePhone('+123456789012345')).toBe('+123456789012345');
    expect(normalizePhone('+1234567890123456')).toBeNull();
  });

  it('is null for anything that is not a phone number, so nothing odd goes into a link', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone('call mom')).toBeNull();
    expect(normalizePhone('856-555-0100 ext 4')).toBeNull();
    expect(normalizePhone('8565550100&body=hi')).toBeNull();
    expect(normalizePhone('8565550100?x=1')).toBeNull();
    expect(normalizePhone('+1+8565550100')).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone(8565550100)).toBeNull();
  });
});

describe('cleanName', () => {
  it('trims, joins runs of spaces and stops at 40 characters', () => {
    expect(cleanName('  Joy   Smith ')).toBe('Joy Smith');
    expect(cleanName('x'.repeat(60))).toHaveLength(40);
    expect(cleanName(null)).toBe('');
    expect(cleanName(5)).toBe('');
  });
});

describe('writing out a position', () => {
  it('gives five decimals, and a link that opens it in any maps app', () => {
    expect(coordinatesText(40.123456789, -75.987654321)).toBe('40.12346, -75.98765');
    expect(mapsLink(40.123456789, -75.987654321)).toBe('https://maps.google.com/?q=40.12346,-75.98765');
  });

  it('gives nothing for a position that is not one', () => {
    expect(coordinatesText(null, 1)).toBe('');
    expect(mapsLink(NaN, 1)).toBe('');
    expect(validPosition(0, 0)).toBe(true); // the equator and the prime meridian are a place
    expect(validPosition('1', '2')).toBe(false);
  });
});

describe('ageText', () => {
  it('says how old a reading is', () => {
    expect(ageText(1000, 1000 + 3000)).toBe('just now');
    expect(ageText(1000, 1000 + 12000)).toBe('12 s ago');
    expect(ageText(1000, 1000 + 180000)).toBe('3 min ago');
    expect(ageText(1000, 1000 + 2 * 3600 * 1000)).toBe('2 h ago');
  });

  it('does not go negative or guess', () => {
    expect(ageText(5000, 1000)).toBe('just now');
    expect(ageText(null, 1000)).toBe('');
    expect(ageText(1000, undefined)).toBe('');
  });
});

describe('sosMessage', () => {
  const base = { latitude: 40.1, longitude: -75.2, accuracyM: 7.4, trailName: 'Old Rag', pathName: 'Ridge Trail', clock: '3:42 PM' };

  it('says where the hiker is, how sure that is, when, and gives a map link', () => {
    expect(sosMessage(base)).toBe(
      'I need help. I am hiking at Old Rag, Ridge Trail. My position at 3:42 PM is 40.10000, -75.20000, within about 7 m. https://maps.google.com/?q=40.10000,-75.20000',
    );
  });

  it('leaves out what it does not have', () => {
    expect(sosMessage({ latitude: 40.1, longitude: -75.2 })).toBe(
      'I need help. I am on a hike. My position is 40.10000, -75.20000. https://maps.google.com/?q=40.10000,-75.20000',
    );
  });

  it('still asks for help, and says there is no position, when there is none', () => {
    expect(sosMessage({ latitude: null, longitude: null, trailName: 'Old Rag' })).toBe('I need help. I am hiking at Old Rag. My phone has no GPS position yet.');
  });
});

describe('the links', () => {
  it('opens the message screen with the contact and the text, iPhone and Android style', () => {
    expect(smsUrl('+1 (856) 555-0100', 'Help me & find me', 'ios')).toBe('sms:+18565550100&body=Help%20me%20%26%20find%20me');
    expect(smsUrl('856-555-0100', 'Help', 'android')).toBe('sms:8565550100?body=Help');
  });

  it('makes no link for a number that is not one, or with nothing to say', () => {
    expect(smsUrl('abc', 'Help', 'ios')).toBeNull();
    expect(smsUrl('8565550100', '', 'ios')).toBeNull();
    expect(smsUrl('8565550100', null, 'android')).toBeNull();
  });

  it('opens the call screen', () => {
    expect(telUrl('911')).toBe('tel:911');
  });
});
