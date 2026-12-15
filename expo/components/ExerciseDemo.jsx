import React, { useState } from 'react';
import { Image } from 'react-native';

// The demonstration of an exercise on the workout screen: a video of the movement when there is one, playing over and over with the sound
// off, otherwise the animated GIF or the picture (a GIF plays over and over on its own, and has no sound). `fit` is 'cover' to fill the box
// and 'contain' to show the whole movement (full screen). `playing` is false to hold the video where it is (while the workout is paused, or in a rest) and
// true, the usual, to play it. A video that fails to load gives way to the picture, when there is one. `testID` tells two of them on one screen apart (the
// one on screen, and the next one held ready behind it).
export default function ExerciseDemo({ videoUrl, imageUrl, style, fit = 'cover', playing = true, onError, testID }) {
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
        onError={(e) => onError?.(e?.nativeEvent)}
      />
    );
  }
  return null;
}
