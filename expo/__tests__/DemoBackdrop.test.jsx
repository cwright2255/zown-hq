// components/DemoBackdrop.jsx: the ground under the exercise clip in the video box: studio grey, and over it the clip's own picture, blurred.
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import DemoBackdrop from '../components/DemoBackdrop';
import { DEMO_BACKDROP_COLOR, DEMO_POSTER_BLUR } from '../lib/demoBackdrop';

const PICTURE = 'https://img.example.com/press.jpg';

describe('the backdrop of the video box', () => {
  it('is studio grey, fills the whole box, and lets every touch through', () => {
    render(<DemoBackdrop />);
    const ground = screen.getByTestId('demo-backdrop');
    expect(ground.props.pointerEvents).toBe('none');
    const s = StyleSheet.flatten(ground.props.style);
    expect(s).toMatchObject({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: DEMO_BACKDROP_COLOR });
  });

  it('is only the grey when the exercise has no picture', () => {
    render(<DemoBackdrop imageUrl={null} />);
    expect(screen.queryByTestId('demo-backdrop-picture')).toBeNull();
  });

  it('puts the picture over the grey, stretched to the whole box and blurred so only the studio\'s colour shows', () => {
    render(<DemoBackdrop imageUrl={PICTURE} />);
    const picture = screen.getByTestId('demo-backdrop-picture');
    expect(picture.props.source).toEqual({ uri: PICTURE });
    expect(picture.props.resizeMode).toBe('stretch');
    expect(picture.props.blurRadius).toBe(DEMO_POSTER_BLUR);
    expect(StyleSheet.flatten(picture.props.style)).toMatchObject({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 });
  });

  it('is not read out to a screen reader: it is only colour', () => {
    render(<DemoBackdrop imageUrl={PICTURE} />);
    expect(screen.getByTestId('demo-backdrop-picture').props.accessible).toBe(false);
  });

  it('drops a picture that cannot be loaded, and keeps the grey', () => {
    render(<DemoBackdrop imageUrl={PICTURE} />);
    act(() => { screen.getByTestId('demo-backdrop-picture').props.onError({ nativeEvent: { error: 'no' } }); });
    expect(screen.queryByTestId('demo-backdrop-picture')).toBeNull();
    expect(screen.getByTestId('demo-backdrop')).toBeTruthy();
  });

  it('follows the picture it is given when the picture changes', () => {
    const { rerender } = render(<DemoBackdrop imageUrl={PICTURE} />);
    rerender(<DemoBackdrop imageUrl="https://img.example.com/raise.jpg" />);
    expect(screen.getByTestId('demo-backdrop-picture').props.source).toEqual({ uri: 'https://img.example.com/raise.jpg' });
  });
});

describe('the backdrop colours', () => {
  it('are a light grey that is near the studio white of the clips, and the blur is a strong one', () => {
    expect(DEMO_BACKDROP_COLOR).toMatch(/^#[0-9A-F]{6}$/i);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(DEMO_BACKDROP_COLOR.slice(i, i + 2), 16));
    // Measured on the clips: 205 to 255 in each channel.
    [r, g, b].forEach((c) => { expect(c).toBeGreaterThanOrEqual(205); expect(c).toBeLessThanOrEqual(255); });
    expect(DEMO_POSTER_BLUR).toBeGreaterThanOrEqual(20);
  });
});
