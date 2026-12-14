// app/workout/stretch/index.jsx
//
// Stretch & Mobility: the guided routines in data/stretchRoutines.js, chosen by where it is tight (focus) and how long there is.
// A routine opens its own page (app/workout/stretch/[id].jsx), which starts the timed player.
import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '@/components/ScreenHeader';
import {
  FOCUS_CHOICES, TIME_CHOICES, areasLabel, routineMinutes, routineStretches, routinesFor,
} from '@/lib/stretchRoutines';

function Chip({ label, active, onPress, testID }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export default function StretchScreen() {
  const [focus, setFocus] = React.useState('all');
  const [time, setTime] = React.useState('any');
  const routines = routinesFor({ focus, time });

  return (
    <View style={styles.container}>
      <ScreenHeader title="Stretch & Mobility" showBack />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>
          Guided stretches with a timer and a voice that tells you what is next. Pick where you feel tight and how long you have.
        </Text>

        <Text style={styles.label}>Focus</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {FOCUS_CHOICES.map((f) => (
            <Chip key={f.id} testID={`stretch-focus-${f.id}`} label={f.label} active={focus === f.id} onPress={() => setFocus(f.id)} />
          ))}
        </ScrollView>

        <Text style={styles.label}>Length</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {TIME_CHOICES.map((t) => (
            <Chip key={t.id} testID={`stretch-time-${t.id}`} label={t.label} active={time === t.id} onPress={() => setTime(t.id)} />
          ))}
        </ScrollView>

        <Text testID="stretch-count" style={styles.count}>
          {routines.length === 1 ? '1 routine' : `${routines.length} routines`}
        </Text>

        {routines.length === 0 ? (
          <Text testID="stretch-none" style={styles.none}>No routine matches both. Try another focus or length.</Text>
        ) : routines.map((routine) => (
          <Pressable
            key={routine.id}
            testID={`stretch-routine-${routine.id}`}
            accessibilityRole="button"
            style={styles.card}
            onPress={() => router.push(`/workout/stretch/${routine.id}`)}>
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{routine.title}</Text>
              <Text style={styles.cardMeta}>{`${routineMinutes(routine)} min · ${routineStretches(routine).length} stretches · ${areasLabel(routine)}`}</Text>
              <Text style={styles.cardBody} numberOfLines={2}>{routine.description}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#999" />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { paddingHorizontal: 20, paddingBottom: 60 },
  intro: { fontSize: 14, lineHeight: 20, color: '#666', marginTop: 4, marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '700', color: '#000', marginBottom: 8 },
  chipRow: { gap: 8, paddingBottom: 14 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#F0F0F0' },
  chipActive: { backgroundColor: '#000' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#333' },
  chipTextActive: { color: '#FFF' },
  count: { fontSize: 13, color: '#999', marginTop: 2, marginBottom: 10 },
  none: { fontSize: 15, color: '#666', lineHeight: 22, paddingVertical: 24, textAlign: 'center' },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F5F5F5',
    borderRadius: 16, padding: 16, marginBottom: 12,
  },
  cardText: { flex: 1 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: '#000' },
  cardMeta: { fontSize: 12, color: '#666', marginTop: 2 },
  cardBody: { fontSize: 13, lineHeight: 18, color: '#444', marginTop: 6 },
});
