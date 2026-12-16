import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import MapLayerButton from '../components/MapLayerButton';

describe('the button that switches a hiking map between grey and satellite', () => {
  it('offers the satellite picture while the map is grey', () => {
    const utils = render(<MapLayerButton layer="map" onChange={() => {}} />);
    expect(utils.getByText('Satellite')).toBeTruthy();
    expect(utils.queryByText('Map')).toBeNull();
    const button = utils.getByTestId('map-layer-button');
    expect(button.props.accessibilityLabel).toBe('Show the satellite picture');
    expect(button.props.accessibilityState).toEqual({ selected: false });
    expect(button.props.accessibilityRole).toBe('button');
  });

  it('offers the map while the satellite picture is on', () => {
    const utils = render(<MapLayerButton layer="satellite" onChange={() => {}} />);
    expect(utils.getByText('Map')).toBeTruthy();
    expect(utils.queryByText('Satellite')).toBeNull();
    const button = utils.getByTestId('map-layer-button');
    expect(button.props.accessibilityLabel).toBe('Show the map');
    expect(button.props.accessibilityState).toEqual({ selected: true });
  });

  it('asks for the other picture when pressed', () => {
    const onChange = jest.fn();
    const utils = render(<MapLayerButton layer="map" onChange={onChange} />);
    fireEvent.press(utils.getByTestId('map-layer-button'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('satellite');
    utils.rerender(<MapLayerButton layer="satellite" onChange={onChange} />);
    fireEvent.press(utils.getByTestId('map-layer-button'));
    expect(onChange).toHaveBeenLastCalledWith('map');
  });

  it('takes anything but "satellite" to be the grey map', () => {
    const onChange = jest.fn();
    const utils = render(<MapLayerButton layer={undefined} onChange={onChange} />);
    expect(utils.getByText('Satellite')).toBeTruthy();
    fireEvent.press(utils.getByTestId('map-layer-button'));
    expect(onChange).toHaveBeenCalledWith('satellite');
  });

  it('is placed by the screen, and can be told apart on a screen that has two', () => {
    const utils = render(<MapLayerButton layer="map" onChange={() => {}} style={{ position: 'absolute', top: 8, left: 8 }} testID="hike-map-layer" />);
    const button = utils.getByTestId('hike-map-layer');
    expect(JSON.stringify(button.props.style)).toContain('"position":"absolute"');
    expect(JSON.stringify(button.props.style)).toContain('"left":8');
    expect(utils.queryByTestId('map-layer-button')).toBeNull();
  });
});
