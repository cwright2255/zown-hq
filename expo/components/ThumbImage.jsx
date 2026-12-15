import React, { useState, useEffect } from 'react';
import { Image } from 'react-native';

// An exercise's picture in a box that has been grey: it fills `style` and shows `fallback` (the grey box's own icon, or nothing) until there is an address,
// and again if the picture cannot be loaded. `url` is an address from lib/thumbnailPick.js, or null.
export default function ThumbImage({ url, style, fallback = null, testID }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [url]);
  if (!url || failed) return fallback;
  return (
    <Image
      testID={testID}
      source={{ uri: url }}
      style={style}
      resizeMode="cover"
      onError={() => setFailed(true)}
      accessibilityIgnoresInvertColors
    />
  );
}
