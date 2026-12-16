// components/ThumbImage.jsx: an exercise's picture in a box that was grey. The whole picture shows, fitted and centered, and the picture's own studio is
// carried on to the edge of the box; the grey box (its own icon) stays when there is no address or the picture cannot load.
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, render, fireEvent } from '@testing-library/react-native';
import ThumbImage from '../components/ThumbImage';
import { THUMB_EDGE_BLUR } from '../lib/demoBackdrop';

const URL_A = 'https://img.example.com/a.jpg';
const URL_B = 'https://img.example.com/b.jpg';
const fallback = <Text testID="grey-icon">icon</Text>;

// The box is laid out at a size, and the picture says how big it is.
const laidOut = (utils, box) => act(() => { fireEvent(utils.getByTestId('thumb-box'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, ...box } } }); });
const loaded = (utils, size, url = URL_A) => act(() => { utils.getByTestId('thumb').props.onLoad({ nativeEvent: { source: { ...size, uri: url } } }); });
const renderThumb = (props = {}) => render(<ThumbImage url={URL_A} style={{ width: 120, height: 112 }} fallback={fallback} testID="thumb" {...props} />);

describe('ThumbImage', () => {
  it('shows the whole picture, fitted and centered, in a box of the size it is given that clips what is outside it', () => {
    const { getByTestId, queryByTestId } = renderThumb({ style: { height: 100 } });
    const image = getByTestId('thumb');
    expect(image.props.source).toEqual({ uri: URL_A });
    expect(image.props.resizeMode).toBe('contain');
    expect(StyleSheet.flatten(image.props.style)).toMatchObject({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 });
    expect(StyleSheet.flatten(getByTestId('thumb-box').props.style)).toMatchObject({ height: 100, overflow: 'hidden' });
    expect(queryByTestId('grey-icon')).toBeNull();
  });

  it('shows the grey box\'s icon when there is no address', () => {
    const { getByTestId, queryByTestId } = render(<ThumbImage url={null} fallback={fallback} testID="thumb" />);
    expect(queryByTestId('thumb')).toBeNull();
    expect(getByTestId('grey-icon')).toBeTruthy();
  });

  it('shows nothing at all when there is no address and no fallback', () => {
    const { toJSON } = render(<ThumbImage url={undefined} testID="thumb" />);
    expect(toJSON()).toBeNull();
  });

  it('goes back to the icon when the picture cannot be loaded', () => {
    const { getByTestId, queryByTestId } = render(<ThumbImage url={URL_A} fallback={fallback} testID="thumb" />);
    fireEvent(getByTestId('thumb'), 'error');
    expect(queryByTestId('thumb')).toBeNull();
    expect(getByTestId('grey-icon')).toBeTruthy();
  });

  it('tries again with a new address after one failed', () => {
    const { getByTestId, queryByTestId, rerender } = render(<ThumbImage url={URL_A} fallback={fallback} testID="thumb" />);
    fireEvent(getByTestId('thumb'), 'error');
    expect(queryByTestId('thumb')).toBeNull();
    rerender(<ThumbImage url={URL_B} fallback={fallback} testID="thumb" />);
    expect(getByTestId('thumb').props.source).toEqual({ uri: URL_B });
    expect(queryByTestId('grey-icon')).toBeNull();
  });
});

describe('the studio carried on beside the picture', () => {
  it('is nothing until the box is laid out and the picture has said how big it is', () => {
    const utils = renderThumb();
    expect(utils.queryByTestId('thumb-extend-left')).toBeNull();
    laidOut(utils, { width: 120, height: 112 });
    expect(utils.queryByTestId('thumb-extend-left')).toBeNull();
  });

  it('is a left and a right piece for a tall picture in a wide box, made of the picture itself, a little blurred', () => {
    const utils = renderThumb();
    laidOut(utils, { width: 120, height: 112 });
    loaded(utils, { width: 720, height: 1280 });
    ['left', 'right'].forEach((side) => {
      const piece = utils.getByTestId(`thumb-extend-picture-${side}`);
      expect(piece.props.source).toEqual({ uri: URL_A });
      expect(piece.props.resizeMode).toBe('stretch');
      expect(piece.props.blurRadius).toBe(THUMB_EDGE_BLUR);
      expect(StyleSheet.flatten(piece.props.style).transform).toEqual([{ scaleX: expect.any(Number) }]);
    });
    const fitWidth = 112 * (720 / 1280);
    expect(StyleSheet.flatten(utils.getByTestId('thumb-extend-left').props.style).width).toBeCloseTo((120 - fitWidth) / 2, 6);
    expect(utils.queryByTestId('thumb-extend-top')).toBeNull();
  });

  it('is a top and a bottom piece for a wide picture in a tall box', () => {
    const utils = renderThumb({ style: { width: 100, height: 200 } });
    laidOut(utils, { width: 100, height: 200 });
    loaded(utils, { width: 1600, height: 900 });
    expect(utils.getByTestId('thumb-extend-top')).toBeTruthy();
    expect(utils.getByTestId('thumb-extend-bottom')).toBeTruthy();
    expect(utils.queryByTestId('thumb-extend-left')).toBeNull();
  });

  it('is nothing when the picture fills the box', () => {
    const utils = renderThumb();
    laidOut(utils, { width: 120, height: 120 });
    loaded(utils, { width: 800, height: 800 });
    expect(utils.queryByTestId('thumb-extend-left')).toBeNull();
    expect(utils.queryByTestId('thumb-extend-top')).toBeNull();
  });

  it('is nothing for a picture that gives no real size', () => {
    const utils = renderThumb();
    laidOut(utils, { width: 120, height: 112 });
    loaded(utils, { width: 0, height: 0 });
    expect(utils.queryByTestId('thumb-extend-left')).toBeNull();
  });

  it('does not use the size of the last picture for the next one', () => {
    const utils = renderThumb();
    laidOut(utils, { width: 120, height: 112 });
    loaded(utils, { width: 720, height: 1280 });
    expect(utils.getByTestId('thumb-extend-left')).toBeTruthy();
    utils.rerender(<ThumbImage url={URL_B} style={{ width: 120, height: 112 }} fallback={fallback} testID="thumb" />);
    expect(utils.queryByTestId('thumb-extend-left')).toBeNull();
    act(() => { utils.getByTestId('thumb').props.onLoad({ nativeEvent: { source: { width: 540, height: 960, uri: URL_B } } }); });
    expect(utils.getByTestId('thumb-extend-picture-left').props.source).toEqual({ uri: URL_B });
  });

  it('goes with the picture when it cannot be loaded: back to the icon, with no pieces left', () => {
    const utils = renderThumb();
    laidOut(utils, { width: 120, height: 112 });
    loaded(utils, { width: 720, height: 1280 });
    act(() => { utils.getByTestId('thumb-extend-picture-left').props.onError(); });
    expect(utils.queryByTestId('thumb')).toBeNull();
    expect(utils.queryByTestId('thumb-extend-left')).toBeNull();
    expect(utils.getByTestId('grey-icon')).toBeTruthy();
  });

  it('is drawn under the picture, so the picture is on top', () => {
    const utils = renderThumb();
    laidOut(utils, { width: 120, height: 112 });
    loaded(utils, { width: 720, height: 1280 });
    const drawn = JSON.stringify(utils.toJSON());
    expect(drawn.indexOf('"testID":"thumb-extend-left"')).toBeGreaterThanOrEqual(0);
    expect(drawn.indexOf('"testID":"thumb-extend-left"')).toBeLessThan(drawn.indexOf('"testID":"thumb"'));
  });
});
