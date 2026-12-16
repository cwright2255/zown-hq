// components/TrailParkMap.jsx
//
// The Trail Route picture on the trail page: a park map in black, white and grey (see lib/parkScene.js for what is
// drawn and how it is laid out). It is a flat picture with no map tiles behind it, so it also shows with no signal.
// A trail that is not the chosen one can be tapped to choose it.
import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Rect, Path, Polyline, Circle, Text as SvgText } from 'react-native-svg';
import { PARK_LOOK } from '../lib/parkScene';

const SHAPES = { rect: Rect, path: Path, polyline: Polyline, circle: Circle };
// The width of the invisible line over a trail that can be tapped: wider than the trail, so a finger finds it.
const HIT_WIDTH = 22;

/**
 * @param scene     what buildParkScene made ({ layers, ... }); nothing is drawn without one
 * @param width     the size the scene was made for, in pixels
 * @param height
 * @param onChoose  called with a trail's id when it is tapped
 */
export default function TrailParkMap({ scene, width, height, onChoose, style, testID = 'trail-park-map' }) {
  return (
    <View style={[styles.box, style]} testID={testID}>
      {scene && (
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          {scene.layers.map((layer) => {
            if (layer.type === 'text') return <SvgText key={layer.key} {...layer.props}>{layer.text}</SvgText>;
            if (layer.type === 'hit') {
              return (
                <Polyline
                  key={layer.key}
                  points={layer.props.points}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={HIT_WIDTH}
                  onPress={() => { if (typeof onChoose === 'function') onChoose(layer.props.id); }}
                />
              );
            }
            const Shape = SHAPES[layer.type];
            return Shape ? <Shape key={layer.key} {...layer.props} /> : null;
          })}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: PARK_LOOK.paper, overflow: 'hidden' },
});
