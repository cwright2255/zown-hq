import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

// The pieces that carry a picture's studio on beyond its edge (lib/demoBackdrop.js, edgeExtensions), drawn: each is a frame that clips what it holds, and in
// it a copy of the picture, stretched along one axis so the thin sliver of it along the edge fills the frame. `idPrefix` names the pieces for tests
// (`<idPrefix>-left` for a frame, `<idPrefix>-picture-left` for its picture); `blur` is the small blur on each picture; `onError` is told when a picture fails.
export default function EdgePieces({ pieces, uri, blur, idPrefix, onError }) {
  return pieces.map(({ side, frame, image, scale }) => (
    <View key={side} testID={idPrefix ? `${idPrefix}-${side}` : undefined} style={[styles.piece, frame]}>
      <Image
        testID={idPrefix ? `${idPrefix}-picture-${side}` : undefined}
        source={{ uri }}
        style={[styles.picture, image, { transform: [scale] }]}
        resizeMode="stretch"
        blurRadius={blur}
        accessible={false}
        onError={onError}
      />
    </View>
  ));
}

const styles = StyleSheet.create({
  piece: { position: 'absolute', overflow: 'hidden' },
  picture: { position: 'absolute' },
});
