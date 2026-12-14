import React from 'react';
import { View, Image, StyleSheet } from 'react-native';

// The Zown wordmark at the top of the main screens, drawn the same size on every one of them. It is the cropped wordmark, not the square
// logo picture: that picture is mostly empty space, so in a 36-point box the word came out about 34 points wide.
export const LOGO_WIDTH = 140;
export const LOGO_HEIGHT = 35;

export default function ZownLogo({ style }) {
  return (
    <View style={[styles.row, style]}>
      <Image source={require('@/assets/branding/zown-wordmark.png')} style={styles.logo} resizeMode="contain" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', marginTop: 8, marginBottom: 12 },
  logo: { width: LOGO_WIDTH, height: LOGO_HEIGHT },
});
