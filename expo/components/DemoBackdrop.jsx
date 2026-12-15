import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { DEMO_BACKDROP_COLOR, DEMO_POSTER_BLUR } from '@/lib/demoBackdrop';

// The ground under the exercise clip in the video box of the workout screen: light grey, and over it, when the exercise has a picture, that
// picture blurred and stretched to the whole box. The clip is drawn over this, fitted and centered, so what is beside it looks like more of the
// same studio and the clip seems to fill the box (lib/demoBackdrop.js says why it is made this way). It takes no touches. A picture that cannot
// be loaded is dropped and the grey stays; give it a `key` of the exercise so the next exercise's picture gets its own go.
export default function DemoBackdrop({ imageUrl }) {
  const [failed, setFailed] = useState(false);
  return (
    <View testID="demo-backdrop" pointerEvents="none" style={styles.ground}>
      {imageUrl && !failed ? (
        <Image
          testID="demo-backdrop-picture"
          source={{ uri: imageUrl }}
          style={styles.picture}
          resizeMode="stretch"
          blurRadius={DEMO_POSTER_BLUR}
          accessible={false}
          onError={() => setFailed(true)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { ...StyleSheet.absoluteFillObject, backgroundColor: DEMO_BACKDROP_COLOR },
  picture: StyleSheet.absoluteFillObject,
});
