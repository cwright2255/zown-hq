// components/ExerciseDemo.jsx: the movement shown in the video box of the workout screen: a video playing over and over with no sound, or the picture.
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

jest.mock('expo-av', () => {
  const { View } = require('react-native');
  return { Video: (props) => <View {...props} />, ResizeMode: { CONTAIN: 'contain', COVER: 'cover', STRETCH: 'stretch' } };
});

import ExerciseDemo from '../components/ExerciseDemo';

const VIDEO = 'https://cdn.example.com/overhead-press.mp4';
const IMAGE = 'https://cdn.example.com/overhead-press.gif';

describe('the exercise demo', () => {
  it('plays a video over and over, with the sound off and no controls', () => {
    render(<ExerciseDemo videoUrl={VIDEO} imageUrl={IMAGE} />);
    const video = screen.getByTestId('exercise-demo-video');
    expect(video.props.source).toEqual({ uri: VIDEO });
    expect(video.props.isLooping).toBe(true);
    expect(video.props.isMuted).toBe(true);
    expect(video.props.volume).toBe(0);
    expect(video.props.shouldPlay).toBe(true);
    expect(video.props.useNativeControls).toBe(false);
    expect(screen.queryByTestId('exercise-demo-image')).toBeNull();
  });

  it('holds the video where it is while it is told not to play, and plays it again when told to', () => {
    const { rerender } = render(<ExerciseDemo videoUrl={VIDEO} playing={false} />);
    expect(screen.getByTestId('exercise-demo-video').props.shouldPlay).toBe(false);
    rerender(<ExerciseDemo videoUrl={VIDEO} playing />);
    expect(screen.getByTestId('exercise-demo-video').props.shouldPlay).toBe(true);
  });

  it('fills the box, or shows the whole movement when asked to (full screen)', () => {
    const { rerender } = render(<ExerciseDemo videoUrl={VIDEO} />);
    expect(screen.getByTestId('exercise-demo-video').props.resizeMode).toBe('cover');
    rerender(<ExerciseDemo videoUrl={VIDEO} fit="contain" />);
    expect(screen.getByTestId('exercise-demo-video').props.resizeMode).toBe('contain');
  });

  it('shows the picture (an animated GIF plays over and over by itself) when there is no video', () => {
    render(<ExerciseDemo imageUrl={IMAGE} />);
    expect(screen.getByTestId('exercise-demo-image').props.source).toEqual({ uri: IMAGE });
    expect(screen.queryByTestId('exercise-demo-video')).toBeNull();
  });

  it('falls back to the picture when the video cannot be loaded', () => {
    const onError = jest.fn();
    render(<ExerciseDemo videoUrl={VIDEO} imageUrl={IMAGE} onError={onError} />);
    act(() => { screen.getByTestId('exercise-demo-video').props.onError({ error: 'could not load' }); });
    expect(screen.queryByTestId('exercise-demo-video')).toBeNull();
    expect(screen.getByTestId('exercise-demo-image').props.source).toEqual({ uri: IMAGE });
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('takes its own test id, so that the one held ready behind the one on screen can be told apart', () => {
    const { rerender } = render(<ExerciseDemo videoUrl={VIDEO} testID="exercise-demo-preload" />);
    expect(screen.getByTestId('exercise-demo-preload').props.source).toEqual({ uri: VIDEO });
    expect(screen.queryByTestId('exercise-demo-video')).toBeNull();
    rerender(<ExerciseDemo imageUrl={IMAGE} testID="exercise-demo-preload" />);
    expect(screen.getByTestId('exercise-demo-preload-image').props.source).toEqual({ uri: IMAGE });
  });

  it('draws nothing when it has neither', () => {
    render(<ExerciseDemo />);
    expect(screen.queryByTestId('exercise-demo-video')).toBeNull();
    expect(screen.queryByTestId('exercise-demo-image')).toBeNull();
  });
});
