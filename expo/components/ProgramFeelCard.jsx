// components/ProgramFeelCard.jsx
//
// "How did that feel?" on the finished screen of a run that was a session of a running program (data/runningPrograms.js). The answer
// is kept with the session and the next session follows it (lib/runningAdapt.js): hard makes the next one a little easier, and two
// easy ones in a row offer the next week. Shows nothing for a run that was not a program session, or one that ended early (that
// already tells the program it was too much).
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useRunningStore } from '@/store/runningStore';
import { findEffort } from '@/lib/runningAdapt';

const CHOICES = [
  { id: 'easy', label: 'Too easy' },
  { id: 'right', label: 'Just right' },
  { id: 'hard', label: 'Too hard' },
];

const ANSWERS = {
  easy: 'Noted. After two easy sessions in a row, the plan offers to move you up a week.',
  right: 'Noted. Your plan stays as it is.',
  hard: 'Noted. Your next session will have a little less running.',
};

export default function ProgramFeelCard({ runId, uid }) {
  const programProgress = useRunningStore((s) => s.programProgress);
  const found = findEffort(programProgress, runId);
  if (!found || found.entry.counted === false) return null;
  const { programId, entry } = found;

  return (
    <View style={styles.card} testID="program-feel">
      <Text style={styles.title}>How did that session feel?</Text>
      <View style={styles.row}>
        {CHOICES.map((c) => {
          const selected = entry.felt === c.id;
          return (
            <Pressable
              key={c.id}
              style={[styles.choice, selected && styles.choiceSelected]}
              onPress={() => useRunningStore.getState().rateProgramSession(programId, entry.runId, c.id, uid)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              testID={`program-feel-${c.id}`}
            >
              <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{c.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {!!entry.felt && <Text style={styles.answer} testID="program-feel-answer">{ANSWERS[entry.felt]}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#F5F5F5', borderRadius: 14, padding: 16, marginBottom: 12 },
  title: { fontSize: 14, fontWeight: '700', color: '#000', marginBottom: 10 },
  row: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingVertical: 10, borderRadius: 12, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E5E5E5',
  },
  choiceSelected: { backgroundColor: '#000', borderColor: '#000' },
  choiceText: { fontSize: 13, fontWeight: '600', color: '#000' },
  choiceTextSelected: { color: '#FFF' },
  answer: { fontSize: 12, lineHeight: 18, color: '#666', marginTop: 10 },
});
