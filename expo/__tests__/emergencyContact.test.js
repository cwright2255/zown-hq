const mockStorage = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (k in mockStorage ? mockStorage[k] : null)),
    setItem: jest.fn(async (k, v) => { mockStorage[k] = String(v); }),
    removeItem: jest.fn(async (k) => { delete mockStorage[k]; }),
  },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  EMERGENCY_CONTACT_KEY, loadEmergencyContact, saveEmergencyContact, clearEmergencyContact,
} from '../services/emergencyContact';

beforeEach(() => {
  Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
  AsyncStorage.getItem.mockClear();
  AsyncStorage.setItem.mockClear();
  AsyncStorage.removeItem.mockClear();
});

describe('the emergency contact', () => {
  it('is none until one is saved', async () => {
    await expect(loadEmergencyContact()).resolves.toBeNull();
  });

  it('is saved as a name and a clean phone number, and comes back the same', async () => {
    const saved = await saveEmergencyContact({ name: '  Joy  ', phone: '+1 (856) 555-0100' });
    expect(saved).toEqual({ ok: true, contact: { name: 'Joy', phone: '+18565550100' } });
    expect(JSON.parse(mockStorage[EMERGENCY_CONTACT_KEY])).toEqual({ name: 'Joy', phone: '+18565550100' });
    await expect(loadEmergencyContact()).resolves.toEqual({ name: 'Joy', phone: '+18565550100' });
  });

  it('needs no name, but needs a phone number, and saves nothing without one', async () => {
    await expect(saveEmergencyContact({ name: '', phone: '856 555 0100' })).resolves.toEqual({ ok: true, contact: { name: '', phone: '8565550100' } });
    AsyncStorage.setItem.mockClear();
    await expect(saveEmergencyContact({ name: 'Joy', phone: 'not a number' })).resolves.toEqual({ ok: false, reason: 'phone' });
    await expect(saveEmergencyContact({ name: 'Joy', phone: '' })).resolves.toEqual({ ok: false, reason: 'phone' });
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it('says so when the phone will not keep it', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('full'));
    await expect(saveEmergencyContact({ name: 'Joy', phone: '8565550100' })).resolves.toEqual({ ok: false, reason: 'storage' });
  });

  it('is none when what is kept is damaged or has no usable number', async () => {
    mockStorage[EMERGENCY_CONTACT_KEY] = '{not json';
    await expect(loadEmergencyContact()).resolves.toBeNull();
    mockStorage[EMERGENCY_CONTACT_KEY] = JSON.stringify({ name: 'Joy', phone: 'x; drop table' });
    await expect(loadEmergencyContact()).resolves.toBeNull();
    mockStorage[EMERGENCY_CONTACT_KEY] = 'null';
    await expect(loadEmergencyContact()).resolves.toBeNull();
  });

  it('is none after it is removed', async () => {
    await saveEmergencyContact({ name: 'Joy', phone: '8565550100' });
    await expect(clearEmergencyContact()).resolves.toBe(true);
    await expect(loadEmergencyContact()).resolves.toBeNull();
    expect(EMERGENCY_CONTACT_KEY in mockStorage).toBe(false);
  });

  it('is kept on the phone and nowhere else', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../services/emergencyContact.js'), 'utf8');
    expect(src).not.toMatch(/firebase|firestore|fetch\(|axios|callProxy/i);
  });
});
