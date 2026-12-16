// components/HikeSos.jsx
//
// The emergency button on a hike, and the panel it opens. The button sits in the top bar of the hike screen. Opening
// the panel does nothing by itself: it shows where the phone is (to read out to a dispatcher), and gives three ways to
// ask for help, each of which opens the phone's own screen and waits for the person to confirm:
//
//   Call 911 (or 112 outside the US and Canada)   the phone's call screen
//   Text my location                              the phone's message screen, with a contact's number and the position filled in
//   Send my location another way                  the phone's share sheet (any messaging app)
//
// The contact is typed in once and kept on this phone only (services/emergencyContact.js). Nothing here can connect a
// call or send a text without signal, and the panel says so. The hike keeps recording behind it.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal, View, Text, StyleSheet, ScrollView, Pressable, TextInput, KeyboardAvoidingView, Linking, Platform, Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, typography, spacing, radius } from '@/constants/theme';
import {
  emergencyNumbers, telUrl, smsUrl, sosMessage, coordinatesText, ageText, validPosition,
} from '@/lib/hikeSos';
import { formatClock } from '@/lib/hikeTime';
import { loadEmergencyContact, saveEmergencyContact, clearEmergencyContact } from '@/services/emergencyContact';

const SOS_RED = '#B91C1C';
// A reading older than this (ms) is called out, so nobody reads out a position that is minutes behind them.
const STALE_MS = 2 * 60 * 1000;

/**
 * @param {{ latitude: number, longitude: number, accuracyM?: number|null, at?: number|null } | null} props.position the last GPS reading
 * @param {number} props.now the time now (ms), from the screen's own clock
 */
export default function HikeSos({ position, now, trailName = '', pathName = '' }) {
  const [open, setOpen] = useState(false);
  const [contact, setContact] = useState(null);
  const [editing, setEditing] = useState(false);
  const [nameText, setNameText] = useState('');
  const [phoneText, setPhoneText] = useState('');
  const [problem, setProblem] = useState('');

  const lat = position ? position.latitude : null;
  const lon = position ? position.longitude : null;
  const located = validPosition(lat, lon);
  const numbers = emergencyNumbers(lat, lon);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setProblem('');
    loadEmergencyContact().then((saved) => {
      if (cancelled) return;
      setContact(saved);
      setEditing(!saved);
    });
    return () => { cancelled = true; };
  }, [open]);

  const message = useCallback(() => sosMessage({
    latitude: lat,
    longitude: lon,
    accuracyM: position ? position.accuracyM : null,
    trailName,
    pathName,
    clock: position && typeof position.at === 'number' ? formatClock(new Date(position.at)) : '',
  }), [lat, lon, position, trailName, pathName]);

  const call = async (number) => {
    setProblem('');
    try {
      await Linking.openURL(telUrl(number));
    } catch (e) {
      setProblem(`This phone could not open its call screen. Dial ${number} yourself.`);
    }
  };

  const text = async () => {
    setProblem('');
    const url = contact ? smsUrl(contact.phone, message(), Platform.OS) : null;
    if (!url) return;
    try {
      await Linking.openURL(url);
    } catch (e) {
      setProblem('This phone could not open its message screen. Use "Send my location another way".');
    }
  };

  const share = async () => {
    setProblem('');
    try {
      await Share.share({ message: message() });
    } catch (e) {
      setProblem('This phone could not open its share screen.');
    }
  };

  const edit = () => {
    setNameText(contact ? contact.name : '');
    setPhoneText(contact ? contact.phone : '');
    setProblem('');
    setEditing(true);
  };

  const save = async () => {
    const result = await saveEmergencyContact({ name: nameText, phone: phoneText });
    if (!result.ok) {
      setProblem(result.reason === 'phone' ? 'Enter a phone number with 7 to 15 digits.' : 'Could not save the contact on this phone.');
      return;
    }
    setProblem('');
    setContact(result.contact);
    setEditing(false);
  };

  const remove = async () => {
    await clearEmergencyContact();
    setContact(null);
    setNameText('');
    setPhoneText('');
    setProblem('');
    setEditing(true);
  };

  const age = position && typeof position.at === 'number' ? ageText(position.at, now) : '';
  const stale = position && typeof position.at === 'number' && now - position.at > STALE_MS;
  const accuracy = position && typeof position.accuracyM === 'number' && position.accuracyM > 0 ? `within about ${Math.round(position.accuracyM)} m` : '';

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={8}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel="Emergency"
        testID="hike-sos-button"
      >
        <Text style={styles.buttonText}>SOS</Text>
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.sheet} testID="hike-sos-panel">
              <View style={styles.titleRow}>
                <Text style={styles.title}>Emergency</Text>
                <Pressable onPress={() => setOpen(false)} hitSlop={8} accessibilityRole="button" testID="hike-sos-close">
                  <Text style={styles.close}>Close</Text>
                </Pressable>
              </View>

              <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 560 }}>
                <Text style={styles.label}>Where you are</Text>
                {located ? (
                  <>
                    <Text style={styles.coords} testID="hike-sos-position" selectable>{coordinatesText(lat, lon)}</Text>
                    <Text style={styles.sub} testID="hike-sos-age">
                      {[accuracy, age ? `GPS reading ${age}` : ''].filter(Boolean).join(' · ') || 'Latitude, longitude'}
                    </Text>
                    {stale && (
                      <Text style={styles.stale} testID="hike-sos-stale">
                        This reading is old. If you can, move to open sky for a fresh one.
                      </Text>
                    )}
                  </>
                ) : (
                  <Text style={styles.sub} testID="hike-sos-no-position">
                    No GPS position yet. Tell them the name of the trail and what you can see around you.
                  </Text>
                )}

                {numbers.map((number, i) => (
                  <Pressable
                    key={number}
                    style={[styles.callBtn, i > 0 && styles.callBtnSecond]}
                    onPress={() => call(number)}
                    accessibilityRole="button"
                    testID={i === 0 ? 'hike-sos-call' : `hike-sos-call-${number}`}
                  >
                    <Ionicons name="call" size={20} color={i === 0 ? '#FFFFFF' : SOS_RED} />
                    <Text style={[styles.callText, i > 0 && styles.callTextSecond]}>{`Call ${number}`}</Text>
                  </Pressable>
                ))}
                {numbers.length > 1 && (
                  <Text style={styles.sub} testID="hike-sos-which">Call 911 in the US and Canada. Call 112 in most other places.</Text>
                )}

                <Text style={styles.label}>Someone to tell</Text>
                {editing ? (
                  <View testID="hike-sos-form">
                    <TextInput
                      style={styles.input}
                      value={nameText}
                      onChangeText={setNameText}
                      placeholder="Name (optional)"
                      placeholderTextColor={colors.textTertiary}
                      autoCapitalize="words"
                      maxLength={40}
                      testID="hike-sos-name"
                    />
                    <TextInput
                      style={styles.input}
                      value={phoneText}
                      onChangeText={setPhoneText}
                      placeholder="Phone number"
                      placeholderTextColor={colors.textTertiary}
                      keyboardType="phone-pad"
                      maxLength={24}
                      testID="hike-sos-phone"
                    />
                    <View style={styles.row}>
                      <Pressable style={[styles.smallBtn, styles.smallBtnOn]} onPress={save} accessibilityRole="button" testID="hike-sos-save">
                        <Text style={styles.smallBtnOnText}>Save contact</Text>
                      </Pressable>
                      {contact && (
                        <Pressable style={styles.smallBtn} onPress={() => setEditing(false)} accessibilityRole="button" testID="hike-sos-cancel-edit">
                          <Text style={styles.smallBtnText}>Cancel</Text>
                        </Pressable>
                      )}
                    </View>
                    <Text style={styles.sub}>Kept on this phone only. It is not sent to Zown or anyone else.</Text>
                  </View>
                ) : (
                  <View>
                    <Pressable style={styles.textBtn} onPress={text} accessibilityRole="button" testID="hike-sos-text">
                      <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.text} />
                      <Text style={styles.textBtnText}>{`Text my location to ${contact && contact.name ? contact.name : contact ? contact.phone : ''}`}</Text>
                    </Pressable>
                    <View style={styles.row}>
                      <Pressable onPress={edit} hitSlop={8} accessibilityRole="button" testID="hike-sos-change">
                        <Text style={styles.link}>Change</Text>
                      </Pressable>
                      <Pressable onPress={remove} hitSlop={8} accessibilityRole="button" testID="hike-sos-remove">
                        <Text style={styles.link}>Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                <Pressable style={styles.textBtn} onPress={share} accessibilityRole="button" testID="hike-sos-share">
                  <Ionicons name="share-outline" size={18} color={colors.text} />
                  <Text style={styles.textBtnText}>Send my location another way</Text>
                </Pressable>

                {!!problem && <Text style={styles.problem} testID="hike-sos-problem" accessibilityRole="alert">{problem}</Text>}

                <Text style={styles.note} testID="hike-sos-notes">
                  {'These buttons open your phone\'s call, message and share screens, and you confirm there. They cannot connect without signal. '
                    + 'A text can sometimes get through where a call cannot. Your phone\'s own Emergency SOS works without this app, and on some newer phones by satellite. '
                    + 'Your hike keeps recording while this is open.'}
                </Text>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: 4, paddingHorizontal: 10, borderRadius: radius.pill, borderWidth: 1.5, borderColor: SOS_RED, marginRight: spacing.md,
  },
  buttonText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: SOS_RED },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: spacing.lg, paddingBottom: spacing.xxl,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...typography.h2, color: colors.text },
  close: { ...typography.buttonSmall, color: colors.textSecondary },
  label: { ...typography.label, color: colors.textTertiary, marginTop: spacing.lg, marginBottom: spacing.xs },
  coords: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  sub: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  stale: { ...typography.bodySmall, color: SOS_RED, fontWeight: '700', marginTop: spacing.xs },
  callBtn: {
    marginTop: spacing.md, minHeight: 56, borderRadius: radius.pill, backgroundColor: SOS_RED,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
  },
  callBtnSecond: { backgroundColor: colors.bg, borderWidth: 1.5, borderColor: SOS_RED, minHeight: 48 },
  callText: { ...typography.button, color: '#FFFFFF', fontSize: 18 },
  callTextSecond: { color: SOS_RED, fontSize: 16 },
  textBtn: {
    marginTop: spacing.sm, minHeight: 48, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.text,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.base,
  },
  textBtnText: { ...typography.buttonSmall, color: colors.text, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.sm },
  link: { ...typography.buttonSmall, color: colors.textSecondary, textDecorationLine: 'underline' },
  input: {
    minHeight: 46, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
    paddingHorizontal: spacing.md, marginBottom: spacing.sm, color: colors.text, fontSize: 16,
  },
  smallBtn: {
    paddingVertical: 10, paddingHorizontal: spacing.lg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.text,
  },
  smallBtnOn: { backgroundColor: colors.text },
  smallBtnText: { ...typography.buttonSmall, color: colors.text },
  smallBtnOnText: { ...typography.buttonSmall, color: '#FFFFFF' },
  problem: { ...typography.bodySmall, color: SOS_RED, fontWeight: '700', marginTop: spacing.md },
  note: { ...typography.bodySmall, color: colors.textSecondary, marginTop: spacing.lg },
});
