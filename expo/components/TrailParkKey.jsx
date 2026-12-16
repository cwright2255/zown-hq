// components/TrailParkKey.jsx
//
// The key under the park map (components/TrailParkMap.jsx): each trail by the number on the map, its line style and its
// length, then the kinds of land and the places that are on the map. A trail row can be tapped to choose that trail.
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { spacing, radius } from '../constants/theme';
import { formatDistance } from '../lib/distanceUnits';
import { PARK_LOOK } from '../lib/parkScene';

function LineSample({ dash, heavy }) {
  return (
    <Svg width={38} height={10}>
      {heavy && <Line x1={2} y1={5} x2={36} y2={5} stroke={PARK_LOOK.trailEdge} strokeWidth={8} strokeLinecap="round" />}
      <Line
        x1={2} y1={5} x2={36} y2={5}
        stroke={heavy ? PARK_LOOK.ink : PARK_LOOK.trail}
        strokeWidth={heavy ? 4.5 : 2.2}
        strokeLinecap="round"
        {...(dash ? { strokeDasharray: dash } : {})}
      />
    </Svg>
  );
}

function Swatch({ fill, stroke, dash }) {
  return (
    <Svg width={22} height={14}>
      <Rect x={0.5} y={0.5} width={21} height={13} rx={2} fill={fill} stroke={stroke || '#B5B5B5'} strokeWidth={1} {...(dash ? { strokeDasharray: dash } : {})} />
    </Svg>
  );
}

function PlaceMark({ text, square }) {
  return (
    <View style={[styles.placeMark, square ? styles.placeSquare : styles.placeRound]}>
      <Text style={[styles.placeText, text.length > 1 && styles.placeTextSmall]}>{text}</Text>
    </View>
  );
}

/**
 * @param legend    what buildParkScene made ({ trails, land, places, boundary })
 * @param units     the Settings value, for the lengths
 * @param onChoose  called with a trail's id when its row is pressed
 */
export default function TrailParkKey({ legend, units, onChoose, style, testID = 'trail-park-key' }) {
  if (!legend) return null;
  return (
    <View style={[styles.card, style]} testID={testID}>
      <Text style={styles.heading}>Trails</Text>
      {legend.trails.map((t) => (
        <Pressable
          key={String(t.id)}
          style={styles.row}
          onPress={() => { if (typeof onChoose === 'function') onChoose(t.id); }}
          accessibilityRole="button"
          accessibilityLabel={`${t.n}. ${t.name}${t.distanceKm !== null ? `, ${formatDistance(t.distanceKm, units, 1)}` : ''}${t.selected ? ', chosen' : ''}`}
          accessibilityState={{ selected: t.selected }}
          testID={`trail-park-key-${t.n}`}
        >
          <View style={styles.badge}><Text style={styles.badgeText}>{t.n}</Text></View>
          <LineSample dash={t.dash} heavy={t.selected} />
          <Text style={[styles.name, t.selected && styles.nameChosen]} numberOfLines={1}>{t.name}</Text>
          {t.distanceKm !== null && <Text style={styles.length}>{formatDistance(t.distanceKm, units, 1)}</Text>}
        </Pressable>
      ))}
      {(legend.land.length > 0 || legend.places.length > 0 || legend.boundary) && (
        <View style={styles.things} testID="trail-park-key-things">
          {legend.land.map((l) => (
            <View key={l.k} style={styles.thing}>
              <Swatch fill={l.fill} stroke={l.stroke} dash={l.dash} />
              <Text style={styles.thingText}>{l.label}</Text>
            </View>
          ))}
          {legend.places.map((p) => (
            <View key={p.k} style={styles.thing}>
              <PlaceMark text={p.text} square={p.square} />
              <Text style={styles.thingText}>{p.label}</Text>
            </View>
          ))}
          {legend.boundary && (
            <View style={styles.thing}>
              <Svg width={22} height={14}>
                <Line x1={1} y1={7} x2={21} y2={7} stroke={PARK_LOOK.boundary} strokeWidth={1.5} strokeDasharray="5,3" />
              </Svg>
              <Text style={styles.thingText}>Park boundary</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: PARK_LOOK.paper, borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs },
  heading: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: PARK_LOOK.ink, textTransform: 'uppercase', marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 5 },
  badge: { width: 20, height: 20, borderRadius: 10, backgroundColor: PARK_LOOK.ink, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 11, fontWeight: '700', color: PARK_LOOK.paper },
  name: { flex: 1, fontSize: 14, color: PARK_LOOK.text },
  nameChosen: { fontWeight: '800', color: PARK_LOOK.ink },
  length: { fontSize: 13, color: '#595959' },
  things: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.base, rowGap: spacing.xs, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#B5B5B5' },
  thing: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  thingText: { fontSize: 12, color: PARK_LOOK.text },
  placeMark: { width: 16, height: 16, backgroundColor: PARK_LOOK.ink, alignItems: 'center', justifyContent: 'center' },
  placeSquare: { borderRadius: 3 },
  placeRound: { borderRadius: 8 },
  placeText: { fontSize: 10, fontWeight: '700', color: PARK_LOOK.paper },
  placeTextSmall: { fontSize: 7 },
});
