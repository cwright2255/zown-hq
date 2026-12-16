import React, { useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { DEMO_BACKDROP_COLOR, DEMO_EDGE_BLUR, edgeExtensions } from '@/lib/demoBackdrop';

// The ground under the exercise clip in the video box of the workout screen. The clip is drawn over this, whole and centered (never zoomed), and
// what is beside it carries on the clip's own studio: the sliver of the clip's picture along its edge is stretched out to the edge of the box, so
// the colour and the shading run straight on from the clip with no join (lib/demoBackdrop.js says how). `clipSize` is the clip's own size
// ({width, height}, which the clip reports once it is ready); until it is known, or when the exercise has no picture, the ground is flat light grey.
// It takes no touches. A picture that cannot be loaded is dropped and the grey stays; give it a `key` of the exercise so the next exercise's picture
// gets its own go.
export default function DemoBackdrop({ imageUrl, clipSize }) {
  const [failed, setFailed] = useState(false);
  const [box, setBox] = useState(null);
  const pieces = useMemo(
    () => (imageUrl && !failed ? edgeExtensions(box, clipSize) : []),
    [imageUrl, failed, box, clipSize?.width, clipSize?.height],
  );
  return (
    <View
      testID="demo-backdrop"
      pointerEvents="none"
      style={styles.ground}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((was) => (was && was.width === width && was.height === height ? was : { width, height }));
      }}
    >
      {pieces.map(({ side, frame, image, scale }) => (
        <View key={side} testID={`demo-backdrop-${side}`} style={[styles.piece, frame]}>
          <Image
            testID={`demo-backdrop-picture-${side}`}
            source={{ uri: imageUrl }}
            style={[styles.picture, image, { transform: [scale] }]}
            resizeMode="stretch"
            blurRadius={DEMO_EDGE_BLUR}
            accessible={false}
            onError={() => setFailed(true)}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { ...StyleSheet.absoluteFillObject, backgroundColor: DEMO_BACKDROP_COLOR },
  piece: { position: 'absolute', overflow: 'hidden' },
  picture: { position: 'absolute' },
});
