// lib/parkScene.js
//
// The Trail Route picture on the trail page, drawn like the printed park maps at
// a trailhead, in black, white and grey: the land as greys, water darker, roads
// white with a grey edge, the park boundary dashed, each trail a numbered line
// (the number is in a key under the map, since colour cannot tell trails apart),
// parking and other places as small letters in a box, a scale bar and a north arrow.
//
// This turns what is known (the trails, and the park details of lib/parkMap.js
// when they have arrived) into a flat list of shapes at pixel positions, and
// the key. It draws nothing itself: components/TrailParkMap.jsx draws the shapes
// on the phone. Plain functions, so the layout is easy to test.
//
// A shape is { type, key, props }; type is one of
//   rect, path, polyline, circle, text   (props are the SVG attributes of the same name; a text also has its words in `text`)
//   hit                                  (an invisible wide line over a trail that can be tapped: { id, points })

import { sketchFrame } from './trailSketch';
import { thin } from './offlineTrails';
import { distanceM } from './gpsFilter';
import { usesMiles } from './distanceUnits';

// The greys. One place, so the look is changed here.
export const PARK_LOOK = {
  paper: '#FFFFFF',
  ink: '#000000',
  text: '#262626',
  land: {
    open: { fill: '#F2F2F2', label: 'Open land' },
    scrub: { fill: '#E6E6E6', label: 'Brush' },
    built: { fill: '#E0E0E0', stroke: '#A0A0A0', label: 'Built-up' },
    wood: { fill: '#CCCCCC', label: 'Woods' },
    wet: { fill: '#E9E9E9', stroke: '#6E6E6E', dash: '3,2.5', label: 'Wetland' },
    water: { fill: '#A6A6A6', stroke: '#858585', label: 'Water' },
  },
  waterway: '#8C8C8C',
  roadEdge: '#7A7A7A',
  roadFill: '#FFFFFF',
  trail: '#333333',
  trailEdge: '#FFFFFF',
  boundary: '#000000',
};

// Ground is drawn in this order (the lightest first, so the rest lies on it).
const LAND_ORDER = ['open', 'scrub', 'built', 'wood', 'wet', 'water'];
const ROAD_ORDER = ['service', 'minor', 'major'];
const ROAD_WIDTH = { service: 2, minor: 3, major: 4.5 };
// How a trail is drawn when the colour is not there to tell it apart: a line style for each, with the number.
const TRAIL_DASH = [null, '8,4', '2.5,4', '10,3,2.5,3'];
const MAX_NUMBERED = 12;
const MAX_ROAD_LABELS = 8;
const MAX_PLACE_MARKS = 14;

// What a place is shown as: a letter or two in a box, and what the key says.
export const PLACE_MARKS = {
  parking: { text: 'P', label: 'Parking', square: true },
  info: { text: 'i', label: 'Information' },
  toilets: { text: 'WC', label: 'Restrooms' },
  viewpoint: { text: 'V', label: 'Scenic view' },
  picnic: { text: 'T', label: 'Picnic area' },
};
const PLACE_ORDER = ['parking', 'info', 'toilets', 'viewpoint', 'picnic'];

// Other trails are only part of the picture (and of what has to fit in it) when this close to the chosen one.
const NEAR_OTHERS_M = 800;
const MARGIN = 30;
const MIN_SPAN_DEG = 0.006;
const FRACTIONS = [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9];

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const validPoint = (p) => !!p && isNum(p.latitude) && isNum(p.longitude);
const tenth = (n) => Math.round(n * 10) / 10;
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/**
 * A scale bar for the picture: how long to draw it (px) and what it says. `units` is the Settings value
 * (miles for 'imperial', anything else is metres and kilometres).
 */
export function niceScale(metresPerPx, maxPx, units) {
  if (!isNum(metresPerPx) || metresPerPx <= 0 || !isNum(maxPx) || maxPx <= 0) return null;
  const options = usesMiles(units)
    ? [50, 100, 200, 500, 1000].map((ft) => ({ metres: ft * 0.3048, label: `${ft} ft` }))
      .concat([0.25, 0.5, 1, 2, 5, 10].map((mi) => ({ metres: mi * 1609.344, label: `${mi} mi` })))
    : [10, 20, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].map((m) => ({ metres: m, label: m >= 1000 ? `${m / 1000} km` : `${m} m` }));
  const fitting = options.filter((o) => o.metres / metresPerPx <= maxPx);
  const pick = fitting.length > 0 ? fitting[fitting.length - 1] : options[0];
  return { px: tenth(pick.metres / metresPerPx), label: pick.label };
}

/** Where a point is along a line of pixel points, `fraction` of the way by length. */
function along(points, fraction) {
  let total = 0;
  const lengths = [0];
  for (let i = 1; i < points.length; i += 1) {
    total += Math.sqrt(dist2(points[i - 1], points[i]));
    lengths.push(total);
  }
  if (total === 0) return points[0];
  const target = total * fraction;
  let i = 1;
  while (i < points.length - 1 && lengths[i] < target) i += 1;
  const span = lengths[i] - lengths[i - 1] || 1;
  const t = (target - lengths[i - 1]) / span;
  return { x: points[i - 1].x + (points[i].x - points[i - 1].x) * t, y: points[i - 1].y + (points[i].y - points[i - 1].y) * t };
}

const bounds = (points) => points.reduce((b, p) => ({
  minX: Math.min(b.minX, p.x), maxX: Math.max(b.maxX, p.x), minY: Math.min(b.minY, p.y), maxY: Math.max(b.maxY, p.y),
}), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });

const outside = (b, width, height, pad = 8) => b.maxX < -pad || b.minX > width + pad || b.maxY < -pad || b.minY > height + pad;

/** The part of the segment a-b inside the rectangle (Liang-Barsky), or null when none of it is. */
function clipSegment(a, b, rect) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const edges = [[-dx, a.x - rect.left], [dx, rect.right - a.x], [-dy, a.y - rect.top], [dy, rect.bottom - a.y]];
  for (let i = 0; i < edges.length; i += 1) {
    const [p, q] = edges[i];
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  return { a: { x: a.x + dx * t0, y: a.y + dy * t0 }, b: { x: a.x + dx * t1, y: a.y + dy * t1 } };
}

const pathOf = (rings) => rings
  .map((ring) => `M${ring.map((p) => `${p.x},${p.y}`).join('L')}${ring.length > 2 ? 'Z' : ''}`)
  .join('');

/** The ground that has to be in the picture: the chosen trail, and the other trails that come near it. */
function frameTrails(trails, selected) {
  const mine = thin(selected.coordinates.filter(validPoint), 60);
  const others = trails.filter((t) => t !== selected).map((t) => ({
    t,
    near: thin((t.coordinates || []).filter(validPoint), 80).filter((p) => mine.some((m) => distanceM(m, p) <= NEAR_OTHERS_M)),
  }));
  return [...selected.coordinates.filter(validPoint), ...others.flatMap((o) => o.near)];
}

// The trails that can be drawn (two points or more), and the chosen one: the one marked `selected`, else the first.
function usable(trails) {
  const list = (Array.isArray(trails) ? trails : []).filter((t) => t && Array.isArray(t.coordinates) && t.coordinates.filter(validPoint).length >= 2);
  return { list, selected: list.find((t) => t.selected) || list[0] || null };
}

/**
 * The ground the picture shows for these trails ({ south, west, north, east } in `bounds`, and how much ground a pixel
 * covers), or null when there is no trail to draw. It does not depend on the park details, so the page can ask for those
 * knowing what the picture will cover.
 */
export function parkFrame(trails, { width = 300, height = 300 } = {}) {
  const { list, selected } = usable(trails);
  if (!selected) return null;
  return sketchFrame(frameTrails(list, selected), { width, height, margin: MARGIN, minSpanDeg: MIN_SPAN_DEG });
}

/**
 * The picture.
 *   park:   park details (lib/parkMap.js), or null when there are none (yet): the trails are drawn on plain paper.
 *   trails: every trail to show, in the order of the key: [{ id, name, coordinates, distanceKm, selected? }];
 *           the one marked `selected` (else the first) is the chosen trail, drawn heavy and black.
 *   width, height: the size of the picture in pixels; units: the Settings value, for the scale bar.
 * Returns { layers, legend, frame }, or null when there is no trail to draw.
 */
export function buildParkScene({
  park = null, trails = [], width = 300, height = 300, units,
} = {}) {
  const { list, selected } = usable(trails);
  const frame = selected ? parkFrame(trails, { width, height }) : null;
  if (!frame) return null;
  const px = (lat, lon) => {
    const p = frame.project({ latitude: lat, longitude: lon });
    return { x: p.x, y: p.y };
  };
  const pxPoint = (p) => px(p.latitude, p.longitude);
  const pxPair = (p) => px(p[0], p[1]);

  const layers = [];
  const add = (type, key, props, text) => layers.push({ type, key, props, ...(text === undefined ? {} : { text }) });
  add('rect', 'paper', { x: 0, y: 0, width, height, fill: PARK_LOOK.paper });

  // ---- the land ----
  const drawnLand = new Set();
  if (park) {
    LAND_ORDER.forEach((kind) => {
      const look = PARK_LOOK.land[kind];
      (park.areas || []).map((a, index) => ({ a, index })).filter(({ a }) => a.k === kind).map(({ a, index }) => {
        const rings = a.rings.map((r) => r.map(pxPair));
        const b = bounds(rings.flat());
        return { index, rings, b, size: (b.maxX - b.minX) * (b.maxY - b.minY) };
      })
        .filter((x) => !outside(x.b, width, height) && (x.b.maxX - x.b.minX >= 3 || x.b.maxY - x.b.minY >= 3))
        .sort((p, q) => q.size - p.size)
        .forEach((x) => {
          drawnLand.add(kind);
          add('path', `area-${kind}-${x.index}`, {
            d: pathOf(x.rings), fill: look.fill, fillRule: 'evenodd',
            ...(look.stroke ? { stroke: look.stroke, strokeWidth: 1, ...(look.dash ? { strokeDasharray: look.dash } : {}) } : {}),
            strokeLinejoin: 'round',
          });
        });
    });
    (park.waterways || []).forEach((w, i) => {
      const line = w.line.map(pxPair);
      if (outside(bounds(line), width, height)) return;
      add('polyline', `waterway-${i}`, {
        points: line.map((p) => `${p.x},${p.y}`).join(' '), fill: 'none', stroke: PARK_LOOK.waterway,
        strokeWidth: w.k === 'river' ? 3 : 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
      });
    });
  }
  let hasBoundary = false;
  if (park) {
    (park.boundaries || []).forEach((b, i) => {
      const rings = b.rings.map((r) => r.map(pxPair));
      if (outside(bounds(rings.flat()), width, height, 40)) return;
      hasBoundary = true;
      add('path', `boundary-${i}`, {
        d: pathOf(rings), fill: 'none', stroke: PARK_LOOK.boundary, strokeWidth: 1.5, strokeDasharray: '7,4', strokeLinejoin: 'round',
      });
    });
  }

  // ---- roads: the edges of a class first, then its fills, so a crossing of two roads is one crossing ----
  const roadLabels = [];
  if (park) {
    const roads = (park.roads || []).map((r, index) => ({ r, index, line: r.line.map(pxPair) }))
      .filter((x) => !outside(bounds(x.line), width, height));
    ROAD_ORDER.forEach((kind) => {
      const ofKind = roads.filter((x) => x.r.k === kind);
      const points = (x) => x.line.map((p) => `${p.x},${p.y}`).join(' ');
      ofKind.forEach((x) => add('polyline', `road-edge-${x.index}`, {
        points: points(x), fill: 'none', stroke: PARK_LOOK.roadEdge, strokeWidth: ROAD_WIDTH[kind] + 2, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
      ofKind.forEach((x) => add('polyline', `road-${x.index}`, {
        points: points(x), fill: 'none', stroke: PARK_LOOK.roadFill, strokeWidth: ROAD_WIDTH[kind], strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    });
    // A name on the longest straight piece of each road that is in the picture and has room for it, a few apart.
    const room = { left: 8, top: 8, right: width - 8, bottom: height - 8 };
    roads.filter((x) => x.r.name).map((x) => {
      let best = null;
      for (let i = 1; i < x.line.length; i += 1) {
        const piece = clipSegment(x.line[i - 1], x.line[i], room);
        const length = piece ? Math.sqrt(dist2(piece.a, piece.b)) : 0;
        if (piece && (!best || length > best.length)) best = { ...piece, length };
      }
      return { x, best };
    }).filter(({ x, best }) => best && best.length >= x.r.name.length * 5.2 + 10)
      .sort((p, q) => q.best.length - p.best.length)
      .forEach(({ x, best }) => {
        const mid = { x: (best.a.x + best.b.x) / 2, y: (best.a.y + best.b.y) / 2 };
        if (roadLabels.length >= MAX_ROAD_LABELS || roadLabels.some((l) => dist2(l, mid) < 50 * 50)) return;
        let angle = (Math.atan2(best.b.y - best.a.y, best.b.x - best.a.x) * 180) / Math.PI;
        if (angle > 90) angle -= 180;
        if (angle < -90) angle += 180;
        roadLabels.push({ ...mid, angle: tenth(angle), text: x.r.name, index: x.index });
      });
  }

  // ---- the trails ----
  const numbered = list.slice(0, MAX_NUMBERED);
  const drawn = list.map((t, i) => {
    const points = thin(t.coordinates.filter(validPoint), 400).map(pxPoint);
    return { t, i, n: i < MAX_NUMBERED ? i + 1 : null, points, isSelected: t === selected };
  });
  const lineOf = (points) => points.map((p) => `${p.x},${p.y}`).join(' ');
  // others first, the chosen one on top
  [...drawn.filter((d) => !d.isSelected), ...drawn.filter((d) => d.isSelected)].forEach((d) => {
    if (outside(bounds(d.points), width, height, 4)) return;
    const base = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' };
    if (d.isSelected) {
      add('polyline', `trail-edge-${d.i}`, { ...base, points: lineOf(d.points), stroke: PARK_LOOK.trailEdge, strokeWidth: 8.5 });
      add('polyline', `trail-${d.i}`, { ...base, points: lineOf(d.points), stroke: PARK_LOOK.ink, strokeWidth: 4.5 });
    } else {
      const dash = d.n ? TRAIL_DASH[(d.n - 1) % TRAIL_DASH.length] : null;
      add('polyline', `trail-edge-${d.i}`, { ...base, points: lineOf(d.points), stroke: PARK_LOOK.trailEdge, strokeWidth: 5 });
      add('polyline', `trail-${d.i}`, {
        ...base, points: lineOf(d.points), stroke: d.n ? PARK_LOOK.trail : '#8A8A8A', strokeWidth: 2.2, ...(dash ? { strokeDasharray: dash } : {}),
      });
    }
  });
  const chosen = drawn.find((d) => d.isSelected);
  const first = chosen.points[0];
  const last = chosen.points[chosen.points.length - 1];
  add('circle', 'trail-start', { cx: first.x, cy: first.y, r: 6, fill: PARK_LOOK.paper, stroke: PARK_LOOK.ink, strokeWidth: 2.5 });
  add('circle', 'trail-end', { cx: last.x, cy: last.y, r: 5, fill: PARK_LOOK.ink, stroke: PARK_LOOK.paper, strokeWidth: 2 });

  // ---- a number on each trail, where it does not crowd another ----
  const badges = [];
  drawn.filter((d) => d.n).sort((p, q) => (q.isSelected ? 1 : 0) - (p.isSelected ? 1 : 0) || p.i - q.i).forEach((d) => {
    for (let f = 0; f < FRACTIONS.length; f += 1) {
      const spot = along(d.points, FRACTIONS[f]);
      const inside = spot.x >= 14 && spot.x <= width - 14 && spot.y >= 14 && spot.y <= height - 14;
      if (inside && badges.every((b) => dist2(b, spot) >= 22 * 22)) {
        badges.push({ x: tenth(spot.x), y: tenth(spot.y), n: d.n, i: d.i });
        return;
      }
    }
  });

  // ---- places: a letter in a box, a few of each, not on top of each other or of a number ----
  const marks = [];
  if (park) {
    PLACE_ORDER.forEach((kind) => {
      (park.places || []).filter((p) => p.k === kind).forEach((p) => {
        if (marks.length >= MAX_PLACE_MARKS) return;
        const spot = px(p.lat, p.lon);
        const inside = spot.x >= 10 && spot.x <= width - 10 && spot.y >= 10 && spot.y <= height - 10;
        if (!inside || [...marks, ...badges].some((m) => dist2(m, spot) < 20 * 20)) return;
        marks.push({ ...spot, k: kind });
      });
    });
  }
  marks.forEach((m, i) => {
    const look = PLACE_MARKS[m.k];
    const half = 7.5;
    if (look.square) {
      add('rect', `place-box-${i}`, { x: tenth(m.x - half), y: tenth(m.y - half), width: half * 2, height: half * 2, rx: 3, fill: PARK_LOOK.ink, stroke: PARK_LOOK.paper, strokeWidth: 1.5 });
    } else {
      add('circle', `place-box-${i}`, { cx: m.x, cy: m.y, r: half + 0.5, fill: PARK_LOOK.ink, stroke: PARK_LOOK.paper, strokeWidth: 1.5 });
    }
    add('text', `place-text-${i}`, {
      x: m.x, y: tenth(m.y + (look.text.length > 1 ? 2.7 : 3.4)), fontSize: look.text.length > 1 ? 7.5 : 10, fontWeight: '700', fill: PARK_LOOK.paper, textAnchor: 'middle',
    }, look.text);
  });

  // ---- road names, with a white edge so they read over land ----
  roadLabels.forEach((l, i) => {
    const props = { x: tenth(l.x), y: tenth(l.y + 3), fontSize: 9, fontWeight: '600', textAnchor: 'middle', transform: `rotate(${l.angle} ${tenth(l.x)} ${tenth(l.y)})` };
    add('text', `road-name-halo-${i}`, { ...props, fill: PARK_LOOK.paper, stroke: PARK_LOOK.paper, strokeWidth: 3.5, strokeLinejoin: 'round' }, l.text);
    add('text', `road-name-${i}`, { ...props, fill: PARK_LOOK.text }, l.text);
  });

  // ---- trail numbers ----
  badges.forEach((b) => {
    add('circle', `badge-${b.n}`, { cx: b.x, cy: b.y, r: 8.5, fill: PARK_LOOK.ink, stroke: PARK_LOOK.paper, strokeWidth: 1.5 });
    add('text', `badge-text-${b.n}`, {
      x: b.x, y: tenth(b.y + 3.6), fontSize: b.n > 9 ? 9 : 10.5, fontWeight: '700', fill: PARK_LOOK.paper, textAnchor: 'middle',
    }, String(b.n));
  });

  // ---- north arrow (top left: the layer button is top right) and scale bar (bottom left) ----
  const nx = 26;
  const ny = 30;
  add('rect', 'north-box', { x: nx - 15, y: ny - 20, width: 30, height: 40, rx: 6, fill: PARK_LOOK.paper, opacity: 0.88 });
  add('text', 'north-text', { x: nx, y: ny - 7, fontSize: 10, fontWeight: '700', fill: PARK_LOOK.ink, textAnchor: 'middle' }, 'N');
  add('path', 'north-arrow', { d: `M${nx},${ny - 2}L${nx + 6},${ny + 14}L${nx},${ny + 9}L${nx - 6},${ny + 14}Z`, fill: PARK_LOOK.ink });
  const scale = niceScale(frame.metresPerPx, Math.min(width * 0.4, 130), units);
  if (scale) {
    const x0 = 14;
    const y = height - 14;
    const wide = Math.max(scale.px, scale.label.length * 5.4);
    add('rect', 'scale-box', { x: x0 - 8, y: y - 24, width: wide + 16, height: 32, rx: 5, fill: PARK_LOOK.paper, opacity: 0.88 });
    add('path', 'scale-bar', { d: `M${x0},${y - 5}V${y}H${tenth(x0 + scale.px)}V${y - 5}`, fill: 'none', stroke: PARK_LOOK.ink, strokeWidth: 2 });
    add('text', 'scale-text', { x: x0, y: y - 9, fontSize: 9.5, fontWeight: '600', fill: PARK_LOOK.ink, textAnchor: 'start' }, scale.label);
  }

  // ---- what can be tapped: the other trails ----
  drawn.filter((d) => !d.isSelected && !outside(bounds(d.points), width, height, 4)).forEach((d) => {
    add('hit', `hit-${d.i}`, { id: d.t.id, points: lineOf(d.points) });
  });

  const legend = {
    trails: numbered.map((t, i) => ({
      id: t.id,
      n: i + 1,
      name: typeof t.name === 'string' && t.name.trim() ? t.name.trim() : 'Trail',
      distanceKm: isNum(t.distanceKm) ? t.distanceKm : null,
      selected: t === selected,
      dash: t === selected ? null : TRAIL_DASH[i % TRAIL_DASH.length],
    })),
    land: LAND_ORDER.filter((k) => drawnLand.has(k)).map((k) => ({ k, ...PARK_LOOK.land[k] })),
    places: PLACE_ORDER.filter((k) => marks.some((m) => m.k === k)).map((k) => ({ k, text: PLACE_MARKS[k].text, label: PLACE_MARKS[k].label, square: !!PLACE_MARKS[k].square })),
    boundary: hasBoundary,
  };
  return { layers, legend, frame };
}
