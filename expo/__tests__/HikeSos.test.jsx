import React from 'react';
import { Linking, Platform, Share } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockStorage = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (k in mockStorage ? mockStorage[k] : null)),
    setItem: jest.fn(async (k, v) => { mockStorage[k] = String(v); }),
    removeItem: jest.fn(async (k) => { delete mockStorage[k]; }),
  },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }), { virtual: true });

import HikeSos from '../components/HikeSos';
import { EMERGENCY_CONTACT_KEY } from '../services/emergencyContact';

const NOW = Date.UTC(2026, 11, 16, 20, 42, 0); // 3:42 PM in New York
const HERE = { latitude: 40.123456, longitude: -75.654321, accuracyM: 6.6, at: NOW - 12000 };

const settle = async () => { for (let i = 0; i < 4; i += 1) await act(async () => {}); };
const show = async (props = {}) => {
  const utils = render(<HikeSos position={HERE} now={NOW} trailName="Old Rag" pathName="Ridge Trail" {...props} />);
  fireEvent.press(utils.getByTestId('hike-sos-button'));
  await settle();
  return utils;
};
const text = (utils, id) => String(utils.getByTestId(id).props.children).replace(/\s/g, ' ');
const flat = (utils, id) => [].concat(utils.getByTestId(id).props.children).join('');

let open;
let share;
beforeEach(() => {
  Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
  open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  Platform.OS = 'ios';
});
afterEach(() => { open.mockRestore(); share.mockRestore(); });

describe('the SOS button', () => {
  it('is on the screen, named for what it is, and does nothing but open the panel', async () => {
    const utils = render(<HikeSos position={HERE} now={NOW} />);
    expect(utils.getByTestId('hike-sos-button').props.accessibilityLabel).toBe('Emergency');
    expect(utils.queryByTestId('hike-sos-panel')).toBeNull();
    fireEvent.press(utils.getByTestId('hike-sos-button'));
    await settle();
    expect(utils.getByTestId('hike-sos-panel')).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();
  });

  it('closes again without doing anything', async () => {
    const utils = await show();
    fireEvent.press(utils.getByTestId('hike-sos-close'));
    expect(utils.queryByTestId('hike-sos-panel')).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });
});

describe('where you are', () => {
  it('gives the coordinates to read out, how accurate they are, and how old', async () => {
    const utils = await show();
    expect(text(utils, 'hike-sos-position')).toBe('40.12346, -75.65432');
    expect(flat(utils, 'hike-sos-age')).toBe('within about 7 m · GPS reading 12 s ago');
    expect(utils.queryByTestId('hike-sos-stale')).toBeNull();
  });

  it('says so when the reading is more than two minutes old', async () => {
    const utils = await show({ position: { ...HERE, at: NOW - 3 * 60 * 1000 } });
    expect(flat(utils, 'hike-sos-age')).toContain('GPS reading 3 min ago');
    expect(utils.getByTestId('hike-sos-stale')).toBeTruthy();
  });

  it('says there is no position yet, and still offers the call', async () => {
    const utils = await show({ position: null });
    expect(utils.getByTestId('hike-sos-no-position')).toBeTruthy();
    expect(utils.queryByTestId('hike-sos-position')).toBeNull();
    expect(utils.getByTestId('hike-sos-call')).toBeTruthy();
  });
});

describe('calling', () => {
  it('opens the call screen for 911 in the US, and only when the button is pressed', async () => {
    const utils = await show();
    expect(open).not.toHaveBeenCalled();
    expect(utils.getByText('Call 911')).toBeTruthy();
    fireEvent.press(utils.getByTestId('hike-sos-call'));
    await settle();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('tel:911');
  });

  it('offers 112 away from the US and Canada', async () => {
    const utils = await show({ position: { latitude: 51.5, longitude: -0.13, accuracyM: 5, at: NOW } });
    expect(utils.getByText('Call 112')).toBeTruthy();
    fireEvent.press(utils.getByTestId('hike-sos-call'));
    await settle();
    expect(open).toHaveBeenCalledWith('tel:112');
  });

  it('offers both numbers, 911 first, when there is no position to tell where the hiker is', async () => {
    const utils = await show({ position: null });
    expect(utils.getByText('Call 911')).toBeTruthy();
    expect(utils.getByText('Call 112')).toBeTruthy();
    expect(text(utils, 'hike-sos-which')).toBe('Call 911 in the US and Canada. Call 112 in most other places.');
    fireEvent.press(utils.getByTestId('hike-sos-call-112'));
    await settle();
    expect(open).toHaveBeenCalledWith('tel:112');
    fireEvent.press(utils.getByTestId('hike-sos-call'));
    await settle();
    expect(open).toHaveBeenLastCalledWith('tel:911');
  });

  it('offers only the one that fits when the place is known', async () => {
    const utils = await show();
    expect(utils.queryByTestId('hike-sos-call-112')).toBeNull();
    expect(utils.queryByTestId('hike-sos-which')).toBeNull();
  });

  it('says to dial it by hand when the phone cannot open its call screen', async () => {
    open.mockRejectedValue(new Error('no'));
    const utils = await show();
    fireEvent.press(utils.getByTestId('hike-sos-call'));
    await settle();
    expect(text(utils, 'hike-sos-problem')).toBe('This phone could not open its call screen. Dial 911 yourself.');
  });
});

describe('the person to tell', () => {
  it('asks for a number the first time, and says it stays on the phone', async () => {
    const utils = await show();
    expect(utils.getByTestId('hike-sos-form')).toBeTruthy();
    expect(utils.queryByTestId('hike-sos-text')).toBeNull();
    expect(JSON.stringify(utils.toJSON())).toContain('Kept on this phone only');
  });

  it('saves a contact, then offers to text it, and remembers it the next time', async () => {
    const utils = await show();
    fireEvent.changeText(utils.getByTestId('hike-sos-name'), 'Joy');
    fireEvent.changeText(utils.getByTestId('hike-sos-phone'), '+1 (856) 555-0100');
    fireEvent.press(utils.getByTestId('hike-sos-save'));
    await settle();
    expect(JSON.parse(mockStorage[EMERGENCY_CONTACT_KEY])).toEqual({ name: 'Joy', phone: '+18565550100' });
    expect(utils.getByText('Text my location to Joy')).toBeTruthy();
    expect(utils.queryByTestId('hike-sos-form')).toBeNull();
    utils.unmount();

    const again = await show();
    expect(again.getByText('Text my location to Joy')).toBeTruthy();
  });

  it('says what is wrong with a number that is not one, and keeps nothing', async () => {
    const utils = await show();
    fireEvent.changeText(utils.getByTestId('hike-sos-phone'), 'call me');
    fireEvent.press(utils.getByTestId('hike-sos-save'));
    await settle();
    expect(text(utils, 'hike-sos-problem')).toBe('Enter a phone number with 7 to 15 digits.');
    expect(EMERGENCY_CONTACT_KEY in mockStorage).toBe(false);
    expect(utils.getByTestId('hike-sos-form')).toBeTruthy();
  });

  it('names the contact by phone number when there is no name', async () => {
    mockStorage[EMERGENCY_CONTACT_KEY] = JSON.stringify({ name: '', phone: '8565550100' });
    const utils = await show();
    expect(utils.getByText('Text my location to 8565550100')).toBeTruthy();
  });

  it('opens the message screen with the number and the position, and does not send it', async () => {
    mockStorage[EMERGENCY_CONTACT_KEY] = JSON.stringify({ name: 'Joy', phone: '+18565550100' });
    const utils = await show();
    expect(open).not.toHaveBeenCalled();
    fireEvent.press(utils.getByTestId('hike-sos-text'));
    await settle();
    expect(open).toHaveBeenCalledTimes(1);
    const url = open.mock.calls[0][0];
    expect(url.startsWith('sms:+18565550100&body=')).toBe(true);
    const body = decodeURIComponent(url.split('&body=')[1]);
    expect(body).toContain('I need help. I am hiking at Old Rag, Ridge Trail.');
    expect(body).toContain('40.12346, -75.65432, within about 7 m');
    expect(body).toContain('https://maps.google.com/?q=40.12346,-75.65432');
    expect(body).toMatch(/My position at \d{1,2}:\d{2}\s[AP]M is/);
  });

  it('uses the Android form of the message link on Android', async () => {
    Platform.OS = 'android';
    mockStorage[EMERGENCY_CONTACT_KEY] = JSON.stringify({ name: 'Joy', phone: '+18565550100' });
    const utils = await show();
    fireEvent.press(utils.getByTestId('hike-sos-text'));
    await settle();
    expect(open.mock.calls[0][0].startsWith('sms:+18565550100?body=')).toBe(true);
  });

  it('can change the contact, and remove it', async () => {
    mockStorage[EMERGENCY_CONTACT_KEY] = JSON.stringify({ name: 'Joy', phone: '+18565550100' });
    const utils = await show();
    fireEvent.press(utils.getByTestId('hike-sos-change'));
    expect(utils.getByTestId('hike-sos-phone').props.value).toBe('+18565550100');
    fireEvent.changeText(utils.getByTestId('hike-sos-phone'), '856 555 0199');
    fireEvent.press(utils.getByTestId('hike-sos-save'));
    await settle();
    expect(JSON.parse(mockStorage[EMERGENCY_CONTACT_KEY]).phone).toBe('8565550199');

    fireEvent.press(utils.getByTestId('hike-sos-remove'));
    await settle();
    expect(EMERGENCY_CONTACT_KEY in mockStorage).toBe(false);
    expect(utils.getByTestId('hike-sos-form')).toBeTruthy();
  });

  it('says it could not open the message screen, and points to the share button', async () => {
    mockStorage[EMERGENCY_CONTACT_KEY] = JSON.stringify({ name: 'Joy', phone: '+18565550100' });
    open.mockRejectedValue(new Error('no'));
    const utils = await show();
    fireEvent.press(utils.getByTestId('hike-sos-text'));
    await settle();
    expect(text(utils, 'hike-sos-problem')).toContain('Use "Send my location another way"');
  });
});

describe('sending the position another way', () => {
  it('opens the share sheet with the same text, with or without a contact', async () => {
    const utils = await show();
    fireEvent.press(utils.getByTestId('hike-sos-share'));
    await settle();
    expect(share).toHaveBeenCalledTimes(1);
    const { message } = share.mock.calls[0][0];
    expect(message).toContain('I need help. I am hiking at Old Rag, Ridge Trail.');
    expect(message).toContain('https://maps.google.com/?q=40.12346,-75.65432');
  });

  it('still asks for help when there is no GPS position', async () => {
    const utils = await show({ position: null });
    fireEvent.press(utils.getByTestId('hike-sos-share'));
    await settle();
    expect(share.mock.calls[0][0].message).toBe('I need help. I am hiking at Old Rag, Ridge Trail. My phone has no GPS position yet.');
  });
});

describe('what the panel promises', () => {
  it('says it cannot connect without signal, that the buttons open the phone\'s own screens, and that the hike keeps recording', async () => {
    const utils = await show();
    const notes = text(utils, 'hike-sos-notes');
    expect(notes).toContain('cannot connect without signal');
    expect(notes).toContain('you confirm there');
    expect(notes).toContain('Your hike keeps recording');
    expect(notes).not.toMatch(/guarantee|always|rescue/i);
  });
});
