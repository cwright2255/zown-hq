// components/MapLayerButton.jsx
//
// The small button on a hiking map that switches it between the grey map and the satellite picture. It shows what a press will give:
// "Satellite" while the map is grey, "Map" while the satellite picture is on. The screen places it (absolute, over a corner of the map).
import React from 'react';
import { Pressable, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius } from '@/constants/theme';

export default function MapLayerButton({ layer, onChange, style, testID = 'map-layer-button' }) {
  const satellite = layer === 'satellite';
  return (
    <Pressable
      style={[styles.button, style]}
      onPress={() => onChange(satellite ? 'map' : 'satellite')}
      accessibilityRole="button"
      accessibilityLabel={satellite ? 'Show the map' : 'Show the satellite picture'}
      accessibilityState={{ selected: satellite }}
      hitSlop={6}
      testID={testID}
    >
      <Ionicons name={satellite ? 'map-outline' : 'earth-outline'} size={14} color="#FFFFFF" />
      <Text style={styles.text}>{satellite ? 'Map' : 'Satellite'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 10,
  },
  text: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
});
