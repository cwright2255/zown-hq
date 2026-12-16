import React, { useState } from 'react';
import { Image } from 'react-native';

// Tells `onSize` a size that is real (both sides above 0); anything else is ignored, so a clip that cannot say how big it is leaves the backdrop grey.
function reportSize(onSize, size) {
  if (typeof onSize !== 'function' || !size) return;
  const { width, height } = size;
  if (typeof width === 'number' && typeof height === 'number' && width > 0 && height > 0) onSize({ width, height });
}

// The demonstration of an exercise on the workout screen: a video of the movement when there is one, playing over and over with the sound
// off, otherwise the animated GIF or the picture (a GIF plays over and over on its own, and has no sound). `fit` is 'cover' to fill the box
// and 'contain' to show the whole movement (full screen). `playing` is false to hold the video where it is (while the workout is paused, or in a rest) and
// true, the usual, to play it. A video that fails to load gives way to the picture, when there is one. `testID` tells two of them on one screen apart (the
// one on screen, and the next one held ready behind it). `onSize` is told the clip's own size, {width, height}, once it is ready (the video's, or the
// picture's): the video box uses it to extend the clip's studio into the space beside the clip (components/DemoBackdrop.jsx).
export default function ExerciseDemo({ videoUrl, imageUrl, style, fit = 'cover', playing = true, onError, onSize, testID }) {
  const [videoFailed, setVideoFailed] = useState(false);
  if (videoUrl && !videoFailed) {
    // Loaded here, when there is a video to play, so a screen with only pictures never loads the video module (and a test of one needs no stand-in for it).
    const { Video, ResizeMode } = require('expo-av');
    return (
      <Video
        testID={testID ?? 'exercise-demo-video'}
        source={{ uri: videoUrl }}
        style={style}
        resizeMode={fit === 'contain' ? ResizeMode.CONTAIN : ResizeMode.COVER}
        shouldPlay={playing}
        isLooping
        isMuted
        volume={0}
        useNativeControls={false}
        onReadyForDisplay={(e) => reportSize(onSize, e?.naturalSize)}
        onError={(e) => {
          if (imageUrl) setVideoFailed(true);
          onError?.(e);
        }}
      />
    );
  }
  if (imageUrl) {
    return (
      <Image
        testID={testID ? `${testID}-image` : 'exercise-demo-image'}
        source={{ uri: imageUrl }}
        style={style}
        resizeMode={fit}
        onLoad={(e) => reportSize(onSize, e?.nativeEvent?.source)}
        onError={(e) => onError?.(e?.nativeEvent)}
      />
    );
  }
  return null;
}
