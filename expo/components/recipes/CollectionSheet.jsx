import React from 'react';
import { Modal, View, Text, TextInput, StyleSheet, TouchableOpacity, KeyboardAvoidingView, Platform, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_COLLECTION_NAME, nameProblemMessage } from '@/lib/recipeCollections';

/**
 * "Add to a collection": the person's collections as a list to tick for one saved recipe, and a box to start a new one.
 * `collections` is the list (lib/recipeCollections.js), `memberOf` the ids of those the recipe is already in. `onToggle(id, inside)` puts
 * it in or takes it out. `onCreate(name)` makes a collection and puts the recipe in it; it returns { ok: true } or { ok: false, reason }.
 * It is shown for as long as it is rendered, so the screen renders it only when open.
 */
export default function CollectionSheet({ recipeName, collections = [], memberOf = [], onToggle, onCreate, onClose }) {
  const insets = useSafeAreaInsets();
  const [text, setText] = React.useState('');
  const [problem, setProblem] = React.useState('');

  const create = () => {
    if (!text.trim()) return;
    const result = onCreate(text);
    if (result && result.ok) {
      setText('');
      setProblem('');
    } else {
      setProblem(nameProblemMessage(result && result.reason) || 'That collection could not be made.');
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable style={styles.dismiss} onPress={onClose} accessibilityLabel="Close" />
        <View testID="collection-sheet" style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.title}>Add to a collection</Text>
          {recipeName ? <Text testID="collection-recipe" numberOfLines={1} style={styles.sub}>{recipeName}</Text> : null}

          {collections.length === 0 ? (
            <Text testID="collection-empty" style={styles.empty}>You have no collections yet. Name your first one below, like Desserts or Weeknight.</Text>
          ) : (
            <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
              {collections.map((c) => {
                const inside = memberOf.includes(c.id);
                return (
                  <TouchableOpacity
                    key={c.id}
                    testID={`collection-row-${c.id}`}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: inside }}
                    accessibilityLabel={c.name}
                    style={styles.row}
                    onPress={() => onToggle(c.id, !inside)}>
                    <View style={[styles.box, inside && styles.boxOn]}>
                      {inside ? <Text style={styles.tick}>{'✓'}</Text> : null}
                    </View>
                    <Text style={styles.rowName} numberOfLines={1}>{c.name}</Text>
                    <Text style={styles.rowCount}>{c.recipeIds.length}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          <View style={styles.inputRow}>
            <TextInput
              testID="collection-input"
              style={styles.input}
              placeholder="New collection"
              placeholderTextColor="#999"
              value={text}
              maxLength={MAX_COLLECTION_NAME}
              onChangeText={(t) => { setText(t); setProblem(''); }}
              onSubmitEditing={create}
              returnKeyType="done"
            />
            <TouchableOpacity
              testID="collection-create"
              accessibilityRole="button"
              accessibilityState={{ disabled: !text.trim() }}
              style={[styles.createBtn, !text.trim() && styles.createBtnOff]}
              onPress={create}
              disabled={!text.trim()}>
              <Text style={styles.createText}>Create</Text>
            </TouchableOpacity>
          </View>
          {problem ? <Text testID="collection-problem" style={styles.problem}>{problem}</Text> : null}

          <TouchableOpacity testID="collection-done" accessibilityRole="button" style={styles.done} onPress={onClose}>
            <Text style={styles.doneText}>Done</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  dismiss: { flex: 1 },
  sheet: { backgroundColor: '#FFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  title: { fontSize: 18, fontWeight: '700', color: '#000' },
  sub: { fontSize: 13, color: '#666', marginTop: 4 },
  empty: { fontSize: 14, color: '#666', lineHeight: 20, marginTop: 14 },
  list: { maxHeight: 260, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: '#BBB', alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: '#000', borderColor: '#000' },
  tick: { fontSize: 14, lineHeight: 16, fontWeight: '800', color: '#FFF' },
  rowName: { flex: 1, fontSize: 16, fontWeight: '600', color: '#000' },
  rowCount: { fontSize: 13, color: '#999' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  input: { flex: 1, backgroundColor: '#F5F5F5', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: '#000' },
  createBtn: { backgroundColor: '#000', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 13 },
  createBtnOff: { backgroundColor: '#CCC' },
  createText: { fontSize: 14, fontWeight: '700', color: '#FFF' },
  problem: { fontSize: 12, color: '#B45309', marginTop: 8 },
  done: { marginTop: 18, paddingVertical: 14, borderRadius: 999, alignItems: 'center', backgroundColor: '#000' },
  doneText: { fontSize: 16, fontWeight: '700', color: '#FFF' },
});
