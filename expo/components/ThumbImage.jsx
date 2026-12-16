import React, { useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import EdgePieces from '@/components/EdgePieces';
import { THUMB_EDGE_BLUR, edgeExtensions } from '@/lib/demoBackdrop';

// An exercise's picture in a box that has been grey: it fills `style` and shows `fallback` (the grey box's own icon, or nothing) until there is an address,
// and again if the picture cannot be loaded. `url` is an address from lib/thumbnailPick.js, or null. The whole picture shows, fitted and centered (it is
// never zoomed in or cropped), and where the box is bigger than the picture the picture's own studio is carried on to the edge of the box, the way a
// background is extended in a photo editor (lib/demoBackdrop.js): a tall picture in a wide card, or a wide one in a tall card, has no bars.
export default function ThumbImage({ url, style, fallback = null, testID }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const [box, setBox] = useState(null);
  const [loaded, setLoaded] = useState(null);
  const failed = failedUrl === url;
  // The picture's own size, once it has loaded; one that belongs to an earlier address is not used.
  const size = loaded && loaded.url === url ? loaded : null;
  const pieces = useMemo(
    () => (url && !failed ? edgeExtensions(box, size) : []),
    [url, failed, box, size?.width, size?.height],
  );
  if (!url || failed) return fallback;
  return (
    <View
      testID={testID ? `${testID}-box` : undefined}
      style={[style, styles.clip]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((was) => (was && was.width === width && was.height === height ? was : { width, height }));
      }}
    >
      <EdgePieces
        pieces={pieces}
        uri={url}
        blur={THUMB_EDGE_BLUR}
        idPrefix={testID ? `${testID}-extend` : undefined}
        onError={() => setFailedUrl(url)}
      />
      <Image
        testID={testID}
        source={{ uri: url }}
        style={StyleSheet.absoluteFillObject}
        resizeMode="contain"
        onLoad={(e) => {
          const source = e?.nativeEvent?.source;
          if (source && source.width > 0 && source.height > 0) setLoaded({ url, width: source.width, height: source.height });
        }}
        onError={() => setFailedUrl(url)}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
