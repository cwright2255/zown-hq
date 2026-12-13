import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { foodIconFor } from '@/lib/foodIcons';

// The small picture beside an ingredient. `name` is the ingredient's name, a line of text or an ingredient object (lib/foodIcons.js picks
// the picture). It only decorates: the ingredient's own text says the same, so a screen reader skips it, and it keeps its size when the
// person has set a larger text size, so the rows stay the same height.
export default function FoodIcon({ name, size = 32, testID, style }) {
  const icon = foodIconFor(name);
  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { width: size, height: size, borderRadius: Math.round(size * 0.3) }, style]}>
      <Text allowFontScaling={false} style={{ fontSize: Math.round(size * 0.56), lineHeight: Math.round(size * 0.72) }}>{icon}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#F4F4F4' },
});
