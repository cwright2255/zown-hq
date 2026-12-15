// components/RestOverlay.jsx: what the video box of the workout screen shows while the person rests.
import React from 'react';
import { render, screen } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => <Text>{name}</Text> };
}, { virtual: true });

import RestOverlay from '../components/RestOverlay';

describe('the rest over the video', () => {
  it('shows the seconds left as one big number, and what is next', () => {
    render(<RestOverlay seconds={41} setDone={false} nextLabel="Knee Push-Up" />);
    expect([].concat(screen.getByTestId('rest-seconds').props.children).join('')).toBe('41');
    expect(screen.getByTestId('rest-seconds').props.accessibilityLabel).toBe('41 seconds of rest left');
    expect(screen.getByTestId('rest-next').props.children).toBe('Up next: Knee Push-Up');
    expect(screen.queryByTestId('rest-check')).toBeNull();
  });

  it('shows a check in place of the number while the set has only just ended', () => {
    render(<RestOverlay seconds={45} setDone nextLabel="Knee Push-Up" />);
    expect(screen.getByTestId('rest-check')).toBeTruthy();
    expect(screen.getByText('checkmark')).toBeTruthy();
    expect(screen.queryByTestId('rest-seconds')).toBeNull();
    expect(screen.getByTestId('rest-next')).toBeTruthy();
  });

  it('says nothing about what is next when it does not know', () => {
    render(<RestOverlay seconds={10} setDone={false} nextLabel={null} />);
    expect(screen.queryByTestId('rest-next')).toBeNull();
  });

  it('lets every touch through to what is under it', () => {
    render(<RestOverlay seconds={10} setDone={false} nextLabel="Plank" />);
    expect(screen.getByTestId('rest-overlay').props.pointerEvents).toBe('none');
  });
});
