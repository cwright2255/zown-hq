// services/emergencyContact.js
//
// The person to text if something goes wrong on a hike: a name and a phone number, kept on this phone only. It is
// never sent to the server, never part of the profile and never read by anyone but the person holding the phone.
// Logging out removes it (lib/logOut.js).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizePhone, cleanName } from '@/lib/hikeSos';

export const EMERGENCY_CONTACT_KEY = 'zown:emergencyContact:v1';

/** The saved contact as { name, phone }, or null when there is none or what was saved is not usable. */
export async function loadEmergencyContact() {
  try {
    const raw = await AsyncStorage.getItem(EMERGENCY_CONTACT_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    const phone = normalizePhone(saved && saved.phone);
    if (!phone) return null;
    return { name: cleanName(saved.name), phone };
  } catch (e) {
    return null;
  }
}

/**
 * Saves a contact. The name is optional; the phone number must be one.
 * @returns {Promise<{ ok: true, contact: { name: string, phone: string } } | { ok: false, reason: 'phone' | 'storage' }>}
 */
export async function saveEmergencyContact({ name, phone }) {
  const number = normalizePhone(phone);
  if (!number) return { ok: false, reason: 'phone' };
  const contact = { name: cleanName(name), phone: number };
  try {
    await AsyncStorage.setItem(EMERGENCY_CONTACT_KEY, JSON.stringify(contact));
  } catch (e) {
    return { ok: false, reason: 'storage' };
  }
  return { ok: true, contact };
}

export async function clearEmergencyContact() {
  try {
    await AsyncStorage.removeItem(EMERGENCY_CONTACT_KEY);
    return true;
  } catch (e) {
    return false;
  }
}
