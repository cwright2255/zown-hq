// components/DemoBackdrop.jsx and lib/demoBackdrop.js: the ground under the exercise clip in the video box: studio grey, and over it the clip's own
// studio carried on outward from the clip's edge.
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import DemoBackdrop from '../components/DemoBackdrop';
import { DEMO_BACKDROP_COLOR, DEMO_EDGE_BLUR, DEMO_EDGE_SLICE, edgeExtensions, fitClip } from '../lib/demoBackdrop';

const PICTURE = 'https://img.example.com/press.jpg';
const BOX = { width: 358, height: 280 };

// Where a point of a picture lands, in its frame, when the picture is laid at `image` and stretched about its centre by `k` along one axis
// (what React Native does with `transform: [{ scaleX: k }]`): position of the picture's start + half its size + k * (point - half its size).
const landsAt = (start, size, k, point) => start + size / 2 + k * (point - size / 2);

const laidOut = (box = BOX) => {
  fireEvent(screen.getByTestId('demo-backdrop'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, ...box } } });
};
const piece = (side) => screen.queryByTestId(`demo-backdrop-${side}`);

describe('where the clip sits', () => {
  it('is centered, whole, and as big as fits: a square clip in a wide box has space at the sides only', () => {
    const fit = fitClip(BOX, { width: 720, height: 720 });
    expect(fit.x).toBeCloseTo(39, 6);
    expect(fit.y).toBeCloseTo(0, 6);
    expect(fit.width).toBeCloseTo(280, 6);
    expect(fit.height).toBeCloseTo(280, 6);
  });

  it('has space above and below for a clip wider than the box', () => {
    const fit = fitClip(BOX, { width: 1920, height: 1080 });
    expect(fit.x).toBeCloseTo(0);
    expect(fit.width).toBeCloseTo(358);
    expect(fit.height).toBeCloseTo(201.4, 1);
    expect(fit.y).toBeCloseTo((280 - 201.375) / 2, 3);
  });

  it('is nothing until both sizes are real', () => {
    expect(fitClip(null, { width: 1, height: 1 })).toBeNull();
    expect(fitClip(BOX, null)).toBeNull();
    expect(fitClip(BOX, { width: 0, height: 720 })).toBeNull();
    expect(fitClip(BOX, { width: 720, height: NaN })).toBeNull();
    expect(fitClip({ width: 358, height: 0 }, { width: 720, height: 720 })).toBeNull();
  });
});

describe('the pieces that extend the studio', () => {
  it('are a left and a right piece for space at the sides, as wide as the space, each as tall as the box', () => {
    const pieces = edgeExtensions(BOX, { width: 720, height: 720 });
    expect(pieces.map((p) => p.side)).toEqual(['left', 'right']);
    expect(pieces[0].frame).toMatchObject({ left: 0, top: 0, height: 280 });
    expect(pieces[0].frame.width).toBeCloseTo(39, 6);
    expect(pieces[1].frame).toMatchObject({ top: 0, height: 280 });
    expect(pieces[1].frame.left).toBeCloseTo(319, 6);
    expect(pieces[1].frame.width).toBeCloseTo(39, 6);
  });

  it('are a top and a bottom piece for space above and below, as tall as the space, each as wide as the box', () => {
    const pieces = edgeExtensions(BOX, { width: 1920, height: 1080 });
    expect(pieces.map((p) => p.side)).toEqual(['top', 'bottom']);
    const gap = (280 - 358 * (1080 / 1920)) / 2;
    expect(pieces[0].frame.height).toBeCloseTo(gap, 6);
    expect(pieces[0].frame).toMatchObject({ left: 0, top: 0, width: 358 });
    expect(pieces[1].frame.top).toBeCloseTo(280 - gap, 6);
    expect(pieces[1].frame).toMatchObject({ left: 0, width: 358 });
  });

  it('are none when the clip fills the box, or when the size is not known', () => {
    expect(edgeExtensions(BOX, { width: 358, height: 280 })).toEqual([]);
    expect(edgeExtensions(BOX, null)).toEqual([]);
    expect(edgeExtensions(null, { width: 720, height: 720 })).toEqual([]);
  });

  it('stretch only a thin sliver of the picture along the clip\'s edge over the whole space, and join the clip with no step', () => {
    const [left, right] = edgeExtensions(BOX, { width: 720, height: 720 });
    const w = 280;
    const sliver = DEMO_EDGE_SLICE * w;
    const k = left.scale.scaleX;
    expect(k).toBeCloseTo(39 / sliver, 6);
    expect(right.scale.scaleX).toBeCloseTo(k, 6);
    // Left piece: the picture's own left edge is at the outer edge of the box, and the sliver ends where the clip begins (the piece's right side).
    expect(landsAt(left.image.left, w, k, 0)).toBeCloseTo(0, 6);
    expect(landsAt(left.image.left, w, k, sliver)).toBeCloseTo(39, 6);
    // Right piece: the sliver begins where the clip ends, and the picture's own right edge is at the outer edge of the box.
    expect(landsAt(right.image.left, w, k, w - sliver)).toBeCloseTo(0, 6);
    expect(landsAt(right.image.left, w, k, w)).toBeCloseTo(39, 6);
    // Laid over the clip's own place, at the clip's own size.
    expect(left.image.top).toBeCloseTo(0, 6);
    expect(left.image.width).toBeCloseTo(280, 6);
    expect(left.image.height).toBeCloseTo(280, 6);
  });

  it('do the same, turned the other way, above and below', () => {
    const [top, bottom] = edgeExtensions(BOX, { width: 1920, height: 1080 });
    const h = 358 * (1080 / 1920);
    const gap = (280 - h) / 2;
    const sliver = DEMO_EDGE_SLICE * h;
    const k = top.scale.scaleY;
    expect(k).toBeCloseTo(gap / sliver, 6);
    expect(bottom.scale).toEqual({ scaleY: k });
    expect(top.scale).toEqual({ scaleY: k });
    expect(landsAt(top.image.top, h, k, 0)).toBeCloseTo(0, 6);
    expect(landsAt(top.image.top, h, k, sliver)).toBeCloseTo(gap, 6);
    expect(landsAt(bottom.image.top, h, k, h - sliver)).toBeCloseTo(0, 6);
    expect(landsAt(bottom.image.top, h, k, h)).toBeCloseTo(gap, 6);
    expect(top.image).toMatchObject({ left: 0, width: 358 });
  });

  it('never take a sliver under 2 points, nor more than half the clip', () => {
    const tiny = edgeExtensions({ width: 200, height: 100 }, { width: 40, height: 100 });
    // The clip is 40 wide: 2% would be 0.8, so the sliver is 2.
    expect(tiny[0].scale.scaleX).toBeCloseTo(80 / 2, 6);
    const narrow = edgeExtensions({ width: 200, height: 100 }, { width: 3, height: 100 });
    // Half of 3 is 1.5, which is under 2, so the sliver is the 1.5.
    expect(narrow[0].scale.scaleX).toBeCloseTo((200 - 3) / 2 / 1.5, 6);
  });

  it('are not drawn for space less than half a point', () => {
    expect(edgeExtensions({ width: 100.4, height: 100 }, { width: 1, height: 1 })).toEqual([]);
  });
});

describe('the backdrop of the video box', () => {
  it('is studio grey, fills the whole box, and lets every touch through', () => {
    render(<DemoBackdrop />);
    const ground = screen.getByTestId('demo-backdrop');
    expect(ground.props.pointerEvents).toBe('none');
    expect(StyleSheet.flatten(ground.props.style)).toMatchObject({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: DEMO_BACKDROP_COLOR });
  });

  it('is only the grey until it is laid out and the clip has said how big it is', () => {
    render(<DemoBackdrop imageUrl={PICTURE} />);
    expect(piece('left')).toBeNull();
    laidOut();
    expect(piece('left')).toBeNull();
  });

  it('is only the grey when the exercise has no picture', () => {
    render(<DemoBackdrop imageUrl={null} clipSize={{ width: 720, height: 720 }} />);
    laidOut();
    expect(piece('left')).toBeNull();
    expect(piece('right')).toBeNull();
  });

  it('extends the clip\'s picture to both sides once it is laid out and the clip\'s size is known, a little blurred and stretched', () => {
    render(<DemoBackdrop imageUrl={PICTURE} clipSize={{ width: 720, height: 720 }} />);
    laidOut();
    ['left', 'right'].forEach((side) => {
      const pic = screen.getByTestId(`demo-backdrop-picture-${side}`);
      expect(pic.props.source).toEqual({ uri: PICTURE });
      expect(pic.props.resizeMode).toBe('stretch');
      expect(pic.props.blurRadius).toBe(DEMO_EDGE_BLUR);
      expect(pic.props.accessible).toBe(false);
      const s = StyleSheet.flatten(pic.props.style);
      expect(s.position).toBe('absolute');
      expect(s.transform).toEqual([{ scaleX: expect.any(Number) }]);
      const frame = StyleSheet.flatten(piece(side).props.style);
      expect(frame).toMatchObject({ position: 'absolute', overflow: 'hidden', height: 280 });
      expect(frame.width).toBeCloseTo(39, 6);
    });
    expect(piece('top')).toBeNull();
    expect(piece('bottom')).toBeNull();
  });

  it('puts the pieces above and below for a wide clip', () => {
    render(<DemoBackdrop imageUrl={PICTURE} clipSize={{ width: 1920, height: 1080 }} />);
    laidOut();
    expect(piece('top')).toBeTruthy();
    expect(piece('bottom')).toBeTruthy();
    expect(piece('left')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('demo-backdrop-picture-top').props.style).transform).toEqual([{ scaleY: expect.any(Number) }]);
  });

  it('draws nothing but the grey when the clip fills the box', () => {
    render(<DemoBackdrop imageUrl={PICTURE} clipSize={{ width: 358, height: 280 }} />);
    laidOut();
    expect(piece('left')).toBeNull();
    expect(piece('top')).toBeNull();
  });

  it('follows the box when it changes size (a turn of the phone)', () => {
    render(<DemoBackdrop imageUrl={PICTURE} clipSize={{ width: 720, height: 720 }} />);
    laidOut();
    expect(StyleSheet.flatten(piece('left').props.style).width).toBeCloseTo(39, 6);
    laidOut({ width: 600, height: 280 });
    expect(StyleSheet.flatten(piece('left').props.style).width).toBeCloseTo(160, 6);
  });

  it('follows the clip\'s size when it is given a new one', () => {
    const { rerender } = render(<DemoBackdrop imageUrl={PICTURE} clipSize={{ width: 720, height: 720 }} />);
    laidOut();
    rerender(<DemoBackdrop imageUrl={PICTURE} clipSize={{ width: 540, height: 720 }} />);
    expect(StyleSheet.flatten(piece('left').props.style).width).toBeCloseTo((358 - 210) / 2, 6);
  });

  it('drops a picture that cannot be loaded, and keeps the grey', () => {
    render(<DemoBackdrop imageUrl={PICTURE} clipSize={{ width: 720, height: 720 }} />);
    laidOut();
    act(() => { screen.getByTestId('demo-backdrop-picture-left').props.onError({ nativeEvent: { error: 'no' } }); });
    expect(piece('left')).toBeNull();
    expect(piece('right')).toBeNull();
    expect(screen.getByTestId('demo-backdrop')).toBeTruthy();
  });

  it('follows the picture it is given when the picture changes', () => {
    const { rerender } = render(<DemoBackdrop imageUrl={PICTURE} clipSize={{ width: 720, height: 720 }} />);
    laidOut();
    rerender(<DemoBackdrop imageUrl="https://img.example.com/raise.jpg" clipSize={{ width: 720, height: 720 }} />);
    expect(screen.getByTestId('demo-backdrop-picture-left').props.source).toEqual({ uri: 'https://img.example.com/raise.jpg' });
  });
});

describe('the backdrop constants', () => {
  it('are a light grey that is near the studio white of the clips, a thin sliver and a small blur', () => {
    expect(DEMO_BACKDROP_COLOR).toMatch(/^#[0-9A-F]{6}$/i);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(DEMO_BACKDROP_COLOR.slice(i, i + 2), 16));
    // Measured on the clips: 205 to 255 in each channel.
    [r, g, b].forEach((c) => { expect(c).toBeGreaterThanOrEqual(205); expect(c).toBeLessThanOrEqual(255); });
    expect(DEMO_EDGE_SLICE).toBeGreaterThan(0);
    expect(DEMO_EDGE_SLICE).toBeLessThanOrEqual(0.05);
    expect(DEMO_EDGE_BLUR).toBeGreaterThan(0);
    expect(DEMO_EDGE_BLUR).toBeLessThanOrEqual(16);
  });
});
