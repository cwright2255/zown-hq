// app/workout/stretch/[id].jsx
//
// One stretch routine: what it is for, how long it takes, the stretches in order, and Start, which opens the timed player
// (components/StretchPlayer.jsx).
import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import ScreenHeader from '@/components/ScreenHeader';
import StretchPlayer from '@/components/StretchPlayer';
import { areasLabel, holdLabel, routineById, routineMinutes, routineStretches } from '@/lib/stretchRoutines';

export default function StretchRoutineScreen() {
  const { id } = useLocalSearchParams();
  const routine = routineById(typeof id === 'string' ? id : '');
  const [playing, setPlaying] = React.useState(false);

  if (!routine) {
    return (
      <View style={styles.container}>
        <ScreenHeader showBack />
        <View style={styles.center}>
          <Text testID="stretch-missing" style={styles.empty}>Routine not found</Text>
        </View>
      </View>
    );
  }

  const stretches = routineStretches(routine);

  return (
    <View style={styles.container}>
      <ScreenHeader title={routine.title} showBack />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text testID="stretch-meta" style={styles.meta}>
          {`${routineMinutes(routine)} min · ${stretches.length} stretches · ${areasLabel(routine)}`}
        </Text>
        <Text style={styles.description}>{routine.description}</Text>
        <Text testID="stretch-note" style={styles.note}>
          Stretch gently. You should feel mild tension, never sharp pain. Stop if something hurts, and ask a clinician about an injury or pain that lingers.
        </Text>

        <Text style={styles.sectionLabel}>The stretches</Text>
        {stretches.map((s, i) => (
          <View key={s.id} testID={`stretch-item-${s.id}`} style={styles.row}>
            <Text style={styles.rowNumber}>{i + 1}</Text>
            <View style={styles.rowText}>
              <Text style={styles.rowName}>{s.name}</Text>
              <Text style={styles.rowMeta}>{`${s.kind === 'move' ? 'Move' : 'Hold'} · ${holdLabel(s)}`}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity testID="stretch-start" accessibilityRole="button" style={styles.startButton} onPress={() => setPlaying(true)}>
          <Text style={styles.startText}>Start</Text>
        </TouchableOpacity>
      </View>

      {playing && <StretchPlayer routine={routine} onClose={() => setPlaying(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { fontSize: 16, color: '#666' },
  content: { paddingHorizontal: 20, paddingBottom: 130 },
  meta: { fontSize: 13, fontWeight: '600', color: '#666', marginTop: 4 },
  description: { fontSize: 16, lineHeight: 24, color: '#222', marginTop: 10 },
  note: { fontSize: 13, lineHeight: 19, color: '#666', backgroundColor: '#F5F5F5', borderRadius: 12, padding: 12, marginTop: 14 },
  sectionLabel: { fontSize: 18, fontWeight: '700', color: '#000', marginTop: 24, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#EEE' },
  rowNumber: { width: 24, fontSize: 15, fontWeight: '700', color: '#999', textAlign: 'center' },
  rowText: { flex: 1 },
  rowName: { fontSize: 16, fontWeight: '600', color: '#000' },
  rowMeta: { fontSize: 13, color: '#666', marginTop: 2 },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: 32, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#EEE' },
  startButton: { backgroundColor: '#000', borderRadius: 999, paddingVertical: 17, alignItems: 'center' },
  startText: { color: '#FFF', fontSize: 17, fontWeight: '700' },
});
