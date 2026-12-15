import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// What the video box of the workout screen (app/workout/active.jsx) shows while the person rests between sets: the seconds left as one big number, which
// can be read from where the phone is put down, and what comes next. For the first moments after a set it is a check instead, so the set being over is
// seen. It lies over the movement that was playing (held where it is), under the box's own buttons, label and progress bar, and lets every touch through.
export default function RestOverlay({ seconds, setDone, nextLabel }) {
  return (
    <View style={styles.overlay} pointerEvents="none" testID="rest-overlay">
      {setDone ? (
        <View style={styles.check} testID="rest-check">
          <Ionicons name="checkmark" size={44} color="#22C55E" />
        </View>
      ) : (
        <Text style={styles.seconds} testID="rest-seconds" accessibilityLabel={`${seconds} seconds of rest left`}>
          {seconds}
        </Text>
      )}
      {nextLabel ? (
        <Text style={styles.next} numberOfLines={1} testID="rest-next">{`Up next: ${nextLabel}`}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 44,
  },
  seconds: {
    fontSize: 72,
    lineHeight: 80,
    fontWeight: '800',
    color: '#FFF',
    fontVariant: ['tabular-nums'],
  },
  check: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  next: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.85)',
  },
});
