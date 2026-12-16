import { buildParkScene, parkFrame, niceScale, PARK_LOOK, PLACE_MARKS } from '../lib/parkScene';
import { emptyPark } from '../lib/parkMap';

// Ground near 40 N: a degree of latitude is 111.32 km, so 0.001 is about 111 m.
const LAT = 40;
const LON = -74.8;
const kx = Math.cos((LAT * Math.PI) / 180);
// metres east and north of a corner -> a point
const at = (x, y) => ({ latitude: LAT + y / 111320, longitude: LON + x / (111320 * kx) });
const pair = (x, y) => { const p = at(x, y); return [p.latitude, p.longitude]; };
const trail = (id, name, pts, extra = {}) => ({ id, name, coordinates: pts.map(([x, y]) => at(x, y)), distanceKm: 1.2, ...extra });

// A loop 600 m across, the chosen trail, and two trails near it.
const LOOP = trail('loop', 'Loop Trail', [[0, 0], [300, 20], [600, 0], [620, 300], [600, 600], [300, 620], [0, 600], [-20, 300], [0, 0]], { selected: true, distanceKm: 2.4 });
const SPUR = trail('spur', 'Spur Trail', [[300, 20], [320, -200], [330, -400]], { distanceKm: 0.4 });
const LINK = trail('link', 'Link Trail', [[0, 300], [-300, 300], [-500, 280]], { distanceKm: 0.5 });
const FAR = trail('far', 'Far Trail', [[9000, 9000], [9100, 9100]]);
const W = 340;
const H = 300;

const scene = (extra = {}) => buildParkScene({ trails: [LOOP, SPUR, LINK], width: W, height: H, units: 'imperial', ...extra });
const ofType = (s, type) => s.layers.filter((l) => l.type === type);
const keys = (s) => s.layers.map((l) => l.key);
const index = (s, prefix) => s.layers.findIndex((l) => l.key.startsWith(prefix));
const texts = (s) => ofType(s, 'text').map((l) => l.text);

describe('niceScale', () => {
  it('picks the longest round distance that fits, in miles for imperial', () => {
    expect(niceScale(5, 130, 'imperial')).toEqual({ px: 80.5, label: '0.25 mi' }); // 402 m at 5 m a pixel
    expect(niceScale(5, 70, 'imperial').label).toBe('1000 ft'); // 305 m is 61 px
  });

  it('and in metres and kilometres otherwise', () => {
    expect(niceScale(5, 130, 'metric')).toEqual({ px: 100, label: '500 m' });
    expect(niceScale(5, 130, undefined).label).toBe('500 m');
    expect(niceScale(20, 130, 'metric').label).toBe('2 km');
    expect(niceScale(2, 130, 'metric').label).toBe('250 m');
  });

  it('is never wider than it is allowed, unless nothing is small enough', () => {
    [1, 3, 7, 12, 40, 100].forEach((mpp) => ['imperial', 'metric'].forEach((u) => expect(niceScale(mpp, 130, u).px).toBeLessThanOrEqual(130)));
    expect(niceScale(0.01, 130, 'metric').label).toBe('10 m'); // the smallest, though it is wider than that
    expect(niceScale(0.01, 130, 'metric').px).toBeGreaterThan(130);
  });

  it('is null when it cannot be worked out', () => {
    expect(niceScale(0, 130, 'metric')).toBeNull();
    expect(niceScale(NaN, 130, 'metric')).toBeNull();
    expect(niceScale(5, 0, 'metric')).toBeNull();
    expect(niceScale(-1, 130, 'metric')).toBeNull();
  });
});

describe('parkFrame', () => {
  it('is null when there is nothing to draw', () => {
    expect(parkFrame([])).toBeNull();
    expect(parkFrame(null)).toBeNull();
    expect(parkFrame([{ id: 1, coordinates: [at(0, 0)] }])).toBeNull(); // one point is not a trail
  });

  it('shows ground that holds the chosen trail', () => {
    const { bounds } = parkFrame([LOOP], { width: W, height: H });
    LOOP.coordinates.forEach((p) => {
      expect(p.latitude).toBeGreaterThan(bounds.south);
      expect(p.latitude).toBeLessThan(bounds.north);
      expect(p.longitude).toBeGreaterThan(bounds.west);
      expect(p.longitude).toBeLessThan(bounds.east);
    });
  });

  it('takes in a trail that comes near the chosen one, and leaves one that is far off to run off the edge', () => {
    const alone = parkFrame([LOOP], { width: W, height: H }).bounds;
    const withLink = parkFrame([LOOP, LINK], { width: W, height: H }).bounds;
    expect(withLink.west).toBeLessThan(alone.west);
    const withFar = parkFrame([LOOP, FAR], { width: W, height: H }).bounds;
    expect(withFar).toEqual(alone);
  });

  it('does not depend on the park details, so they can be asked for knowing what the picture covers', () => {
    const a = parkFrame([LOOP, SPUR], { width: W, height: H }).bounds;
    const b = scene({ park: emptyPark() }).frame.bounds;
    expect(buildParkScene({ trails: [LOOP, SPUR], width: W, height: H }).frame.bounds).toEqual(a);
    expect(b).toBeDefined();
  });

  it('says how much ground a pixel covers', () => {
    const f = parkFrame([LOOP], { width: W, height: H });
    expect(f.metresPerPx).toBeGreaterThan(1);
    expect(f.metresPerPx).toBeLessThan(5);
  });

  it('follows the chosen trail, whichever one that is', () => {
    const onLoop = parkFrame([LOOP, FAR], { width: W, height: H }).bounds;
    const onFar = parkFrame([{ ...LOOP, selected: false }, { ...FAR, selected: true }], { width: W, height: H }).bounds;
    expect(onFar.south).toBeGreaterThan(onLoop.north); // framed on the far trail, not the loop
  });
});

describe('buildParkScene: the trails', () => {
  it('is null when there is no trail', () => {
    expect(buildParkScene({})).toBeNull();
    expect(buildParkScene({ trails: [] })).toBeNull();
    expect(buildParkScene({ trails: [{ id: 1, coordinates: [] }, null] })).toBeNull();
  });

  it('starts with white paper the size of the picture', () => {
    const s = scene();
    expect(s.layers[0]).toMatchObject({ type: 'rect', key: 'paper', props: { x: 0, y: 0, width: W, height: H, fill: PARK_LOOK.paper } });
  });

  it('draws the chosen trail last of the trails, black and heavy with a white edge, and the others thin and dark', () => {
    const s = scene();
    const lines = ofType(s, 'polyline').filter((l) => l.key.startsWith('trail'));
    expect(lines.map((l) => l.key)).toEqual(['trail-edge-1', 'trail-1', 'trail-edge-2', 'trail-2', 'trail-edge-0', 'trail-0']);
    const chosen = lines[lines.length - 1].props;
    expect(chosen.stroke).toBe('#000000');
    expect(chosen.strokeWidth).toBe(4.5);
    expect(lines[lines.length - 2].props.stroke).toBe('#FFFFFF');
    expect(lines[lines.length - 2].props.strokeWidth).toBeGreaterThan(chosen.strokeWidth);
    const other = lines[1].props;
    expect(other.stroke).toBe(PARK_LOOK.trail);
    expect(other.strokeWidth).toBeLessThan(chosen.strokeWidth);
  });

  it('tells the other trails apart by their line, since there is no colour: solid, dashed, dotted, dash and dot', () => {
    const more = ['a', 'b', 'c', 'd'].map((id, i) => trail(id, id, [[100 * i, 100], [100 * i + 80, 160], [100 * i + 160, 100]]));
    const s = buildParkScene({ trails: [{ ...LOOP, selected: false }, ...more].map((t, i) => (i === 0 ? { ...t, selected: true } : t)), width: W, height: H });
    const dashes = [1, 2, 3, 4].map((i) => s.layers.find((l) => l.key === `trail-${i}`).props.strokeDasharray);
    expect(dashes).toEqual(['8,4', '2.5,4', '10,3,2.5,3', undefined]);
    expect(s.legend.trails.map((t) => t.dash)).toEqual([null, '8,4', '2.5,4', '10,3,2.5,3', null]);
  });

  it('marks where the chosen trail starts (a ring) and ends (a dot)', () => {
    const s = scene();
    const start = s.layers.find((l) => l.key === 'trail-start').props;
    const end = s.layers.find((l) => l.key === 'trail-end').props;
    const points = s.layers.find((l) => l.key === 'trail-0').props.points.split(' ');
    expect(`${start.cx},${start.cy}`).toBe(points[0]);
    expect(`${end.cx},${end.cy}`).toBe(points[points.length - 1]);
    expect(start.fill).toBe(PARK_LOOK.paper);
    expect(end.fill).toBe(PARK_LOOK.ink);
  });

  it('draws the chosen trail where it belongs in the picture', () => {
    const s = scene();
    const points = s.layers.find((l) => l.key === 'trail-0').props.points.split(' ').map((p) => p.split(',').map(Number));
    points.forEach(([x, y]) => {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(W);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(H);
    });
    expect(points[0]).toEqual(points[points.length - 1]); // a loop
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(640 / s.frame.metresPerPx, -1); // about 640 m wide
    expect(Math.min(...ys)).toBeLessThan(Math.max(...ys)); // north is up: the south end is lower down
  });

  it('chooses the first trail when none is marked', () => {
    const s = buildParkScene({ trails: [{ ...LOOP, selected: false }, SPUR], width: W, height: H });
    expect(s.layers.find((l) => l.key === 'trail-0').props.stroke).toBe('#000000');
    expect(s.legend.trails[0].selected).toBe(true);
  });

  it('leaves out a trail that has no line to draw', () => {
    const s = buildParkScene({ trails: [LOOP, { id: 'x', name: 'Nothing', coordinates: [] }, { id: 'y', name: 'One', coordinates: [at(1, 1)] }], width: W, height: H });
    expect(s.legend.trails.map((t) => t.id)).toEqual(['loop']);
  });

  it('does not draw a trail that is wholly outside the picture, though it is in the key', () => {
    const s = buildParkScene({ trails: [LOOP, FAR], width: W, height: H });
    expect(s.layers.some((l) => l.key === 'trail-1')).toBe(false);
    expect(s.legend.trails.map((t) => t.id)).toEqual(['loop', 'far']);
    expect(s.layers.some((l) => l.type === 'hit')).toBe(false);
  });
});

describe('buildParkScene: numbers and the key', () => {
  it('numbers the trails in the order given, the chosen one as well, and the key says the same', () => {
    const s = buildParkScene({ trails: [SPUR, { ...LOOP }, LINK], width: W, height: H });
    expect(s.legend.trails.map((t) => [t.n, t.id, t.name, t.selected])).toEqual([
      [1, 'spur', 'Spur Trail', false], [2, 'loop', 'Loop Trail', true], [3, 'link', 'Link Trail', false],
    ]);
  });

  it('puts each number on its trail, in a black circle, where it does not crowd another', () => {
    const s = scene();
    const badges = ofType(s, 'circle').filter((c) => c.key.startsWith('badge-'));
    expect(badges.map((b) => b.key).sort()).toEqual(['badge-1', 'badge-2', 'badge-3']);
    badges.forEach((b) => {
      expect(b.props.fill).toBe('#000000');
      expect(b.props.cx).toBeGreaterThanOrEqual(14);
      expect(b.props.cx).toBeLessThanOrEqual(W - 14);
      expect(b.props.cy).toBeGreaterThanOrEqual(14);
      expect(b.props.cy).toBeLessThanOrEqual(H - 14);
    });
    badges.forEach((a, i) => badges.slice(i + 1).forEach((b) => {
      expect(Math.hypot(a.props.cx - b.props.cx, a.props.cy - b.props.cy)).toBeGreaterThanOrEqual(22);
    }));
    expect(texts(s).filter((t) => /^[123]$/.test(t)).sort()).toEqual(['1', '2', '3']);
  });

  it('puts a number on the trail itself', () => {
    const s = scene();
    const badge = s.layers.find((l) => l.key === 'badge-1').props;
    const loop = s.layers.find((l) => l.key === 'trail-0').props.points.split(' ').map((p) => p.split(',').map(Number));
    const nearest = Math.min(...loop.map(([x, y]) => Math.hypot(x - badge.cx, y - badge.cy)));
    expect(nearest).toBeLessThan(40);
  });

  it('gives the chosen trail its number first, so a crowd never takes it', () => {
    const crowd = Array.from({ length: 6 }, (_, i) => trail(`c${i}`, `C${i}`, [[250 + i * 3, -100], [300 + i * 3, 20], [350 + i * 3, 150]]));
    const s = buildParkScene({ trails: [...crowd, LOOP], width: W, height: H });
    expect(s.layers.some((l) => l.key === 'badge-7')).toBe(true);
  });

  it('keeps the numbers of trails that run side by side apart, so each can be read', () => {
    const side = [
      trail('p1', 'P1', [[100, 100], [100, 500]], { selected: true }),
      trail('p2', 'P2', [[104, 100], [104, 500]]),
      trail('p3', 'P3', [[108, 100], [108, 500]]),
    ];
    const s = buildParkScene({ trails: side, width: W, height: H });
    const badges = ofType(s, 'circle').filter((c) => c.key.startsWith('badge-'));
    expect(badges.map((b) => b.key).sort()).toEqual(['badge-1', 'badge-2', 'badge-3']);
    badges.forEach((a, i) => badges.slice(i + 1).forEach((b) => {
      expect(Math.hypot(a.props.cx - b.props.cx, a.props.cy - b.props.cy)).toBeGreaterThanOrEqual(22);
    }));
  });

  it('puts the chosen trail\'s number in the middle of it, where two trails cross, and moves the other one\'s aside', () => {
    const across = trail('across', 'Across', [[300, 0], [300, 600]]);
    const chosen = trail('along', 'Along', [[0, 300], [600, 300]], { selected: true });
    const s = buildParkScene({ trails: [across, chosen], width: W, height: H });
    const line = s.layers.find((l) => l.key === 'trail-1').props.points.split(' ').map((p) => p.split(',').map(Number));
    const middle = { x: (line[0][0] + line[line.length - 1][0]) / 2, y: (line[0][1] + line[line.length - 1][1]) / 2 };
    const mine = s.layers.find((l) => l.key === 'badge-2').props;
    expect(Math.hypot(mine.cx - middle.x, mine.cy - middle.y)).toBeLessThan(1);
    const theirs = s.layers.find((l) => l.key === 'badge-1').props;
    expect(Math.hypot(mine.cx - theirs.cx, mine.cy - theirs.cy)).toBeGreaterThanOrEqual(22);
  });

  it('numbers twelve trails and no more, and draws the rest plainer, in grey', () => {
    const many = Array.from({ length: 15 }, (_, i) => trail(`t${i}`, `Trail ${i}`, [[40 * i, 100], [40 * i + 20, 300], [40 * i + 40, 500]], i === 0 ? { selected: true } : {}));
    const s = buildParkScene({ trails: many, width: 1000, height: 600 });
    expect(s.legend.trails).toHaveLength(12);
    expect(s.legend.trails[11].n).toBe(12);
    expect(s.layers.find((l) => l.key === 'trail-13').props.stroke).toBe('#8A8A8A');
    expect(s.layers.some((l) => l.key === 'badge-13')).toBe(false);
  });

  it('names an unnamed trail "Trail" and gives its length when it has one', () => {
    const s = buildParkScene({ trails: [{ ...LOOP, name: '  ' }, { ...SPUR, name: undefined, distanceKm: null }], width: W, height: H });
    expect(s.legend.trails.map((t) => [t.name, t.distanceKm])).toEqual([['Trail', 2.4], ['Trail', null]]);
  });

  it('can be tapped on every trail but the chosen one', () => {
    const s = scene();
    const hits = ofType(s, 'hit');
    expect(hits.map((h) => h.props.id).sort()).toEqual(['link', 'spur']);
    hits.forEach((h) => expect(h.props.points.split(' ').length).toBeGreaterThan(1));
    // on top of everything else, so a tap is not lost under a number or a road name
    expect(s.layers.slice(-2).every((l) => l.type === 'hit')).toBe(true);
  });
});

describe('buildParkScene: the land', () => {
  const ring = (cx, cy, r) => [pair(cx - r, cy - r), pair(cx + r, cy - r), pair(cx + r, cy + r), pair(cx - r, cy + r)];
  const park = (extra = {}) => ({ ...emptyPark({ south: 39.99, west: -74.82, north: 40.02, east: -74.78 }), ...extra });

  it('draws plain paper and the trails when there are no park details yet', () => {
    const s = scene({ park: null });
    expect(ofType(s, 'path').filter((l) => l.key.startsWith('area'))).toHaveLength(0);
    expect(s.legend.land).toEqual([]);
    expect(s.legend.places).toEqual([]);
    expect(s.legend.boundary).toBe(false);
  });

  it('draws the lightest ground first, so the rest lies on it, then woods, wetland and water last', () => {
    const s = scene({
      park: park({
        areas: [
          { k: 'water', rings: [ring(300, 300, 60)] }, { k: 'wood', rings: [ring(100, 100, 80)] }, { k: 'open', rings: [ring(300, 300, 400)] },
          { k: 'wet', rings: [ring(500, 100, 50)] }, { k: 'scrub', rings: [ring(100, 500, 50)] }, { k: 'built', rings: [ring(500, 500, 50)] },
        ],
      }),
    });
    const order = s.layers.filter((l) => l.key.startsWith('area-')).map((l) => l.key.split('-')[1]);
    expect(order).toEqual(['open', 'scrub', 'built', 'wood', 'wet', 'water']);
    expect(s.legend.land.map((l) => l.k)).toEqual(['open', 'scrub', 'built', 'wood', 'wet', 'water']);
  });

  it('draws bigger areas before smaller ones of the same kind, so a small one is not hidden', () => {
    const s = scene({ park: park({ areas: [{ k: 'wood', rings: [ring(300, 300, 40)] }, { k: 'wood', rings: [ring(300, 300, 200)] }] }) });
    const keysOfWood = s.layers.filter((l) => l.key.startsWith('area-wood')).map((l) => l.key);
    expect(keysOfWood).toEqual(['area-wood-1', 'area-wood-0']);
  });

  it('fills an area with its grey, evenodd so an island is a hole, and gives wetland and water an edge', () => {
    const s = scene({ park: park({ areas: [{ k: 'water', rings: [ring(300, 300, 100), ring(300, 300, 30)] }, { k: 'wet', rings: [ring(100, 100, 50)] }, { k: 'wood', rings: [ring(500, 500, 50)] }] }) });
    const water = s.layers.find((l) => l.key.startsWith('area-water')).props;
    expect(water.fill).toBe(PARK_LOOK.land.water.fill);
    expect(water.fillRule).toBe('evenodd');
    expect((water.d.match(/M/g) || []).length).toBe(2);
    expect((water.d.match(/Z/g) || []).length).toBe(2);
    expect(water.stroke).toBe(PARK_LOOK.land.water.stroke);
    expect(s.layers.find((l) => l.key.startsWith('area-wet')).props.strokeDasharray).toBeTruthy();
    expect(s.layers.find((l) => l.key.startsWith('area-wood')).props.stroke).toBeUndefined();
  });

  it('uses only greys, and tells every kind of ground apart from the others', () => {
    const fills = Object.values(PARK_LOOK.land).map((l) => l.fill);
    expect(new Set(fills).size).toBe(fills.length);
    const everyColour = [...fills, ...Object.values(PARK_LOOK.land).map((l) => l.stroke).filter(Boolean), PARK_LOOK.paper, PARK_LOOK.ink, PARK_LOOK.text,
      PARK_LOOK.waterway, PARK_LOOK.roadEdge, PARK_LOOK.roadFill, PARK_LOOK.trail, PARK_LOOK.trailEdge, PARK_LOOK.boundary];
    everyColour.forEach((c) => {
      const [r, g, b] = [1, 3, 5].map((i) => c.slice(i, i + 2));
      expect(`${c} ${r === g && g === b}`).toBe(`${c} true`);
    });
  });

  it('leaves out an area that is off the picture or too small to see, and names only the ground that is drawn', () => {
    const s = scene({ park: park({ areas: [{ k: 'wood', rings: [ring(20000, 20000, 100)] }, { k: 'water', rings: [ring(300, 300, 1)] }, { k: 'open', rings: [ring(300, 300, 100)] }] }) });
    expect(s.layers.filter((l) => l.key.startsWith('area-')).map((l) => l.key)).toEqual(['area-open-2']);
    expect(s.legend.land.map((l) => l.k)).toEqual(['open']);
  });

  it('draws streams as grey lines, rivers heavier, and not those that are off the picture', () => {
    const s = scene({
      park: park({ waterways: [{ k: 'river', line: [pair(0, 100), pair(600, 100)] }, { k: 'stream', line: [pair(0, 200), pair(600, 200)] }, { k: 'stream', line: [pair(30000, 0), pair(30100, 0)] }] }),
    });
    const lines = ofType(s, 'polyline').filter((l) => l.key.startsWith('waterway'));
    expect(lines.map((l) => l.props.strokeWidth)).toEqual([3, 1.5]);
    expect(lines[0].props.stroke).toBe(PARK_LOOK.waterway);
  });

  it('draws the park boundary dashed and black, and says so in the key', () => {
    const s = scene({ park: park({ boundaries: [{ rings: [ring(300, 300, 450)] }] }) });
    const b = s.layers.find((l) => l.key === 'boundary-0').props;
    expect(b.stroke).toBe('#000000');
    const [dash, gap] = String(b.strokeDasharray).split(',').map(Number); // a dash and a gap, so it reads as dashed
    expect(dash).toBeGreaterThan(2);
    expect(gap).toBeGreaterThan(2);
    expect(b.fill).toBe('none');
    expect(s.legend.boundary).toBe(true);
  });

  it('draws the boundary of a park that is far larger than the picture, whose edge is off it', () => {
    const s = scene({ park: park({ boundaries: [{ rings: [ring(300, 300, 5000)] }] }) });
    expect(s.legend.boundary).toBe(true);
  });
});

describe('buildParkScene: roads', () => {
  const park = (roads) => ({ ...emptyPark({ south: 39.99, west: -74.82, north: 40.02, east: -74.78 }), roads });
  const road = (k, name, pts) => ({ k, name, line: pts.map(([x, y]) => pair(x, y)) });

  it('draws each road white with a grey edge, the edges of a class first, then its fills, small roads under big ones', () => {
    const s = scene({ park: park([road('major', 'Big Rd', [[-300, 100], [900, 100]]), road('service', '', [[-300, 200], [900, 200]]), road('minor', '', [[-300, 300], [900, 300]])]) });
    const order = s.layers.filter((l) => l.key.startsWith('road-') && !l.key.startsWith('road-name')).map((l) => l.key);
    expect(order).toEqual(['road-edge-1', 'road-1', 'road-edge-2', 'road-2', 'road-edge-0', 'road-0']);
    const widths = (key) => s.layers.find((l) => l.key === key).props.strokeWidth;
    expect(widths('road-0')).toBeGreaterThan(widths('road-2'));
    expect(widths('road-2')).toBeGreaterThan(widths('road-1'));
    expect(widths('road-edge-0')).toBeGreaterThan(widths('road-0'));
    expect(s.layers.find((l) => l.key === 'road-0').props.stroke).toBe(PARK_LOOK.roadFill);
    expect(s.layers.find((l) => l.key === 'road-edge-0').props.stroke).toBe(PARK_LOOK.roadEdge);
  });

  it('draws roads under the trails, so a trail is never lost under a road', () => {
    const s = scene({ park: park([road('major', 'Big Rd', [[-300, 100], [900, 100]])]) });
    expect(index(s, 'road-0')).toBeLessThan(index(s, 'trail-edge-0'));
  });

  it('leaves out a road that is off the picture', () => {
    const s = scene({ park: park([road('minor', 'Far Rd', [[30000, 0], [31000, 0]])]) });
    expect(s.layers.some((l) => l.key.startsWith('road'))).toBe(false);
  });

  it('writes a road\'s name along it, upright whichever way the road runs, with a white edge round the letters', () => {
    const s = scene({
      park: park([
        road('major', 'East Road', [[-300, 580], [900, 580]]),
        road('major', 'Up Hill Road', [[-250, -300], [-200, 900]]),
        road('major', 'Down Road', [[700, 800], [-300, -200]]),
      ]),
    });
    const names = ofType(s, 'text').filter((l) => l.key.startsWith('road-name-') && !l.key.includes('halo'));
    expect(names.map((n) => n.text).sort()).toEqual(['Down Road', 'East Road', 'Up Hill Road'].sort());
    names.forEach((n) => {
      const angle = Number(/rotate\((-?[\d.]+) /.exec(n.props.transform)[1]);
      expect(Math.abs(angle)).toBeLessThanOrEqual(90);
    });
    const halos = ofType(s, 'text').filter((l) => l.key.startsWith('road-name-halo'));
    expect(halos).toHaveLength(names.length);
    expect(halos[0].props.stroke).toBe(PARK_LOOK.paper);
    expect(index(s, 'road-name-halo-0')).toBeLessThan(index(s, 'road-name-0')); // the edge is under the letters
    expect(names.find((n) => n.text === 'East Road').props.transform).toMatch(/^rotate\(0 /);
  });

  it('writes the name inside the picture for a road that runs far beyond it', () => {
    const s = scene({ park: park([road('major', 'Long Road', [[-300, 580], [6000, 580]])]) });
    const name = ofType(s, 'text').find((l) => l.key === 'road-name-0');
    expect(name.text).toBe('Long Road');
    expect(name.props.x).toBeGreaterThanOrEqual(8);
    expect(name.props.x).toBeLessThanOrEqual(W - 8);
    expect(name.props.y).toBeGreaterThanOrEqual(8);
    expect(name.props.y).toBeLessThanOrEqual(H - 8);
  });

  it('writes no name where there is no room for it, nor for a road with none', () => {
    const s = scene({ park: park([road('major', 'A Very Long Road Name Indeed', [[100, 100], [140, 100]]), road('major', '', [[-300, 200], [900, 200]])]) });
    expect(ofType(s, 'text').some((l) => l.key.startsWith('road-name'))).toBe(false);
  });

  it('writes a few names, not two on top of each other, and no more than eight', () => {
    const roads = Array.from({ length: 12 }, (_, i) => road('minor', `Road ${i}`, [[-300, -250 + i * 120], [900, -250 + i * 120]]));
    const s = scene({ park: park(roads) });
    const names = ofType(s, 'text').filter((l) => l.key.startsWith('road-name-') && !l.key.includes('halo'));
    expect(names.length).toBeLessThanOrEqual(8);
    expect(names.length).toBeGreaterThan(1);
    names.forEach((a, i) => names.slice(i + 1).forEach((b) => {
      expect(Math.hypot(a.props.x - b.props.x, a.props.y - b.props.y)).toBeGreaterThanOrEqual(50);
    }));
  });
});

describe('buildParkScene: places', () => {
  const park = (places) => ({ ...emptyPark({ south: 39.99, west: -74.82, north: 40.02, east: -74.78 }), places });
  const place = (k, x, y) => { const [lat, lon] = pair(x, y); return { k, lat, lon, name: '' }; };

  it('marks parking with a P in a black square, and the others with a letter in a black circle', () => {
    const s = scene({ park: park([place('parking', -200, 100), place('toilets', 300, 450), place('info', -200, 400), place('viewpoint', -200, 550), place('picnic', 700, 100)]) });
    expect(ofType(s, 'rect').filter((r) => r.key.startsWith('place-box'))).toHaveLength(1);
    expect(ofType(s, 'circle').filter((c) => c.key.startsWith('place-box'))).toHaveLength(4);
    expect(texts(s)).toEqual(expect.arrayContaining(['P', 'WC', 'i', 'V', 'T']));
    expect(s.legend.places.map((p) => [p.k, p.text, p.label])).toEqual([
      ['parking', 'P', 'Parking'], ['info', 'i', 'Information'], ['toilets', 'WC', 'Restrooms'], ['viewpoint', 'V', 'Scenic view'], ['picnic', 'T', 'Picnic area'],
    ]);
    expect(Object.keys(PLACE_MARKS).sort()).toEqual(['info', 'parking', 'picnic', 'toilets', 'viewpoint']);
  });

  it('puts a mark where the place is', () => {
    const s = scene({ park: park([place('parking', 300, 300)]) });
    const box = s.layers.find((l) => l.key === 'place-box-0').props;
    const loop = s.layers.find((l) => l.key === 'trail-0').props.points.split(' ').map((p) => p.split(',').map(Number));
    const xs = loop.map((p) => p[0]);
    const ys = loop.map((p) => p[1]);
    expect(box.x + box.width / 2).toBeCloseTo((Math.min(...xs) + Math.max(...xs)) / 2, -1);
    expect(box.y + box.height / 2).toBeCloseTo((Math.min(...ys) + Math.max(...ys)) / 2, -1);
  });

  it('does not put two marks on top of each other, and keeps the more useful one (parking before a picnic table)', () => {
    const s = scene({ park: park([place('picnic', 300, 300), place('parking', 303, 303), place('picnic', 304, 300)]) });
    expect(texts(s).filter((t) => ['P', 'T'].includes(t))).toEqual(['P']);
  });

  it('leaves out a place off the picture or too near its edge, and does not name a kind that is not drawn', () => {
    const s = scene({ park: park([place('toilets', 40000, 0), place('parking', -5000, 0)]) });
    expect(s.legend.places).toEqual([]);
    expect(ofType(s, 'rect').some((r) => r.key.startsWith('place'))).toBe(false);
  });

  it('draws no more than fourteen marks', () => {
    const grid = [];
    for (let i = 0; i < 8; i += 1) for (let j = 0; j < 6; j += 1) grid.push(place('toilets', -200 + i * 120, -100 + j * 120));
    const s = scene({ park: park(grid) });
    expect(ofType(s, 'circle').filter((c) => c.key.startsWith('place-box'))).toHaveLength(14);
  });

  it('keeps a mark off a trail\'s number', () => {
    const base = scene({ park: null });
    const badge = base.layers.find((l) => l.key === 'badge-1').props;
    const s = buildParkScene({
      trails: [LOOP, SPUR, LINK],
      park: park([{ k: 'parking', lat: base.frame.bounds.north - (badge.cy / H) * (base.frame.bounds.north - base.frame.bounds.south), lon: base.frame.bounds.west + (badge.cx / W) * (base.frame.bounds.east - base.frame.bounds.west), name: '' }]),
      width: W,
      height: H,
    });
    expect(ofType(s, 'rect').some((r) => r.key.startsWith('place'))).toBe(false);
  });
});

describe('buildParkScene: scale and north', () => {
  it('has a north arrow at the top left, away from the layer button at the top right', () => {
    const s = scene();
    expect(texts(s)).toContain('N');
    const box = s.layers.find((l) => l.key === 'north-box').props;
    expect(box.x + box.width).toBeLessThan(W / 3);
    expect(box.y).toBeLessThan(H / 3);
    expect(s.layers.find((l) => l.key === 'north-arrow').props.fill).toBe('#000000');
  });

  it('has a scale bar at the bottom left, as long as the ground it says', () => {
    const s = scene({ units: 'imperial' });
    const label = s.layers.find((l) => l.key === 'scale-text');
    expect(label.text).toMatch(/^(\d+ ft|[\d.]+ mi)$/);
    const miles = label.text.endsWith('mi');
    const metres = miles ? parseFloat(label.text) * 1609.344 : parseFloat(label.text) * 0.3048;
    const bar = s.layers.find((l) => l.key === 'scale-bar').props.d; // M14,y-5 V y H x V y-5
    const x1 = Number(/H([\d.]+)/.exec(bar)[1]);
    expect((x1 - 14) * s.frame.metresPerPx).toBeCloseTo(metres, -1);
    expect(label.props.y).toBeGreaterThan(H / 2);
    expect(label.props.x).toBeLessThan(W / 3);
  });

  it('says it in kilometres and metres when Settings say so', () => {
    expect(scene({ units: 'metric' }).layers.find((l) => l.key === 'scale-text').text).toMatch(/^[\d.]+ (m|km)$/);
    expect(scene({ units: 'imperial' }).layers.find((l) => l.key === 'scale-text').text).toMatch(/ (ft|mi)$/);
  });

  it('does not let the scale bar run wider than a share of the picture', () => {
    const s = scene({ units: 'metric' });
    const bar = s.layers.find((l) => l.key === 'scale-bar').props.d;
    expect(Number(/H([\d.]+)/.exec(bar)[1]) - 14).toBeLessThanOrEqual(130);
  });
});

describe('buildParkScene: every shape is sound', () => {
  it('has a unique key for each shape, and numbers where numbers belong', () => {
    const park = {
      ...emptyPark({ south: 39.99, west: -74.82, north: 40.02, east: -74.78 }),
      areas: [{ k: 'wood', rings: [[pair(0, 0), pair(300, 0), pair(300, 300)]] }],
      roads: [{ k: 'major', name: 'Main Road', line: [pair(-300, 100), pair(900, 100)] }],
      places: [{ k: 'parking', ...(() => { const [lat, lon] = pair(-100, 100); return { lat, lon }; })(), name: '' }],
      boundaries: [{ rings: [[pair(-200, -200), pair(800, -200), pair(800, 800)]] }],
    };
    const s = scene({ park });
    expect(new Set(keys(s)).size).toBe(keys(s).length);
    s.layers.forEach((l) => {
      expect(['rect', 'path', 'polyline', 'circle', 'text', 'hit']).toContain(l.type);
      JSON.stringify(l.props).match(/-?\d+\.?\d*/g);
      expect(JSON.stringify(l.props)).not.toMatch(/NaN|Infinity|undefined|null/);
    });
    ofType(s, 'text').forEach((t) => expect(typeof t.text).toBe('string'));
  });

  it('rounds positions to a tenth of a pixel, so the picture is light', () => {
    const s = scene();
    const points = s.layers.find((l) => l.key === 'trail-0').props.points.split(/[ ,]/);
    points.forEach((n) => expect(Math.abs(Number(n) * 10 - Math.round(Number(n) * 10))).toBeLessThan(1e-6));
  });

  it('is the same for the same input', () => {
    expect(JSON.stringify(scene())).toBe(JSON.stringify(scene()));
  });
});
