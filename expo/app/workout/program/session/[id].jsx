// app/workout/program/session/[id].jsx
//
// Preview + launch screen for one specific day within a workout program
// (e.g. "Sweat Symphony, Week 3, Day A"). Modeled directly on
// app/running/session/[id].jsx - same role, same bottom-bar "Start
// Session" pattern. Route id is a composite
// "${programId}-w${weekNumber}-d${dayIndex}" string, matching the same
// convention already used for running program routes.
//
// Start Session launches app/workout/active.jsx with programId/week/
// dayIndex params - see that file's own handling of these (added
// alongside this screen) for how it loads this day's real exercises
// instead of a saved workout template.

import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import ScreenHeader from '@/components/ScreenHeader';
import PrimaryButton from '@/components/PrimaryButton';
import PreviewMuscleHeat from '@/components/PreviewMuscleHeat';
import { getProgram } from '@/data/workoutPrograms';
import { personalWeek } from '@/lib/programChanges';
import { useProgramChangesStore } from '@/store/programChangesStore';

export default function WorkoutProgramSessionDetailScreen() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const rawId = typeof params.id === 'string' ? params.id : '';
  const match = rawId.match(/^(.+)-w(\d+)-d(\d+)$/);
  const programId = match?.[1] || '';
  const weekNumber = match?.[2] ? parseInt(match[2], 10) : null;
  const dayIndex = match?.[3] ? parseInt(match[3], 10) : null;

  const program = getProgram(programId);
  // The day as the person has it: an exercise they swapped (lib/programChanges.js) is shown in its place, with a way to put the program's own back.
  const changes = useProgramChangesStore((s) => s.changes);
  const week = weekNumber != null ? personalWeek(programId, weekNumber, changes) : null;
  const day = dayIndex != null ? week?.days[dayIndex] : null;

  const handleStart = () => {
    router.push({
      pathname: '/workout/active',
      params: {
        programId, week: String(weekNumber), dayIndex: String(dayIndex),
      },
    });
  };

  if (!program || !week || !day) {
    return (
      <View style={styles.container}>
        <ScreenHeader showBack title="Session" variant="light" />
        <View style={styles.center}>
          <Text style={styles.emptyText}>Session not found.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader showBack title={`${program.title} - Week ${weekNumber}`} variant="light" />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.dayTitle}>{day.day}</Text>
        <Text style={styles.sessionMeta}>
          {day.exercises.length} exercise{day.exercises.length === 1 ? '' : 's'}
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>Exercise Plan</Text>
          {day.exercises.map((ex, i) => (
            <View key={i} style={styles.exerciseRow}>
              <View style={styles.exerciseName}>
                <Text style={styles.exerciseText}>{ex.name}</Text>
                {ex.swappedFrom ? (
                  <View style={styles.swapRow}>
                    <Text style={styles.swapText}>{`Swapped from ${ex.swappedFrom}`}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Put ${ex.swappedFrom} back`}
                      hitSlop={8}
                      onPress={() => useProgramChangesStore.getState().restore(programId, dayIndex, ex.swappedFrom)}
                    >
                      <Text style={styles.swapBack}>Put back</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
              <Text style={styles.exerciseSets}>{ex.sets} x {ex.reps}</Text>
            </View>
          ))}
        </View>

        <PreviewMuscleHeat exercises={day.exercises} />
      </ScrollView>

      <View style={styles.bottomBar}>
        <PrimaryButton title="Start Session" onPress={handleStart} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#999', fontSize: 14 },
  scrollContent: { padding: 20, paddingBottom: 100 },
  dayTitle: { color: '#000', fontSize: 20, fontWeight: '700' },
  sessionMeta: { color: '#999', fontSize: 13, marginTop: 4, marginBottom: 16 },
  card: {
    backgroundColor: '#F5F5F5', borderRadius: 14, padding: 16,
  },
  cardLabel: {
    fontSize: 12, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase',
    color: '#999', marginBottom: 10,
  },
  exerciseRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 8,
  },
  exerciseName: { flex: 1 },
  exerciseText: { color: '#000', fontSize: 14, fontWeight: '600' },
  swapRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  swapText: { color: '#999', fontSize: 12 },
  swapBack: { color: '#000', fontSize: 12, fontWeight: '600', textDecorationLine: 'underline', marginLeft: 8 },
  exerciseSets: { color: '#999', fontSize: 13 },
  // Real, checked: app/_layout.jsx's nav-bar visibility check excludes
  // EVERY path under /workout/ (unlike /running/, which only excludes
  // single-segment paths) - so the bottom nav bar never shows on this
  // screen, and bottom: 24 (not 100) is the correct value here.
  // Verified this directly against the real regex rather than assuming
  // it matched the /running/session/[id].jsx situation, since that one
  // genuinely is different (nav bar visible there, not here).
  bottomBar: { position: 'absolute', left: 16, right: 16, bottom: 24 },
});
