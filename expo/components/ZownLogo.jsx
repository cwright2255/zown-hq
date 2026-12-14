import React from 'react';
import { View, Image, StyleSheet } from 'react-native';

// The Zown wordmark, drawn the same way everywhere: at the top of the main screens, in the header of Create account and Reset password, and on
// the first step of setup. It is the cropped wordmark, not the square logo picture: that picture is mostly empty space, so in a 36-point box
// the word came out about 34 points wide.
// 88 by 22 points, the shape of the picture. It was 140 by 35, which was too big next to the logos at the top of other apps (about 75 wide and 24 high
// in the one it was compared with): the Zown word is wider than that one, so it is 88 wide and 22 high, which looks the same size.
export const LOGO_WIDTH = 88;
export const LOGO_HEIGHT = 22;

// `width` makes it bigger or smaller and keeps its shape. `label` is what a screen reader says: where the logo stands in place of the app's
// name as text it should be given, and on the main screens, where the title under it says where you are, it is left off.
export default function ZownLogo({ width = LOGO_WIDTH, label, style }) {
  const height = (width * LOGO_HEIGHT) / LOGO_WIDTH;
  return (
    <View style={[styles.row, style]}>
      <Image
        source={require('@/assets/branding/zown-wordmark.png')}
        style={{ width, height }}
        resizeMode="contain"
        {...(label ? { accessible: true, accessibilityRole: 'image', accessibilityLabel: label } : null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', marginTop: 8, marginBottom: 12 },
});
