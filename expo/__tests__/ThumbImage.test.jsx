// components/ThumbImage.jsx: an exercise's picture in a box that was grey; the grey box (its own icon) stays when there is no address or the picture cannot load.
import React from 'react';
import { Text } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import ThumbImage from '../components/ThumbImage';

const URL_A = 'https://img.example.com/a.jpg';
const URL_B = 'https://img.example.com/b.jpg';
const fallback = <Text testID="grey-icon">icon</Text>;

describe('ThumbImage', () => {
  it('shows the picture, filling the box it is given', () => {
    const { getByTestId, queryByTestId } = render(<ThumbImage url={URL_A} style={{ height: 100 }} fallback={fallback} testID="thumb" />);
    const image = getByTestId('thumb');
    expect(image.props.source).toEqual({ uri: URL_A });
    expect(image.props.resizeMode).toBe('cover');
    expect(image.props.style).toEqual({ height: 100 });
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
