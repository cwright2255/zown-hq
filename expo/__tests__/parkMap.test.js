import {
  PARK_MAX_SPAN_DEG, MAX_AREAS, MAX_ROADS, MAX_PLACES, MAX_BOUNDARIES, MAX_WATERWAYS,
  parkBox, boxContains, boxKey, buildParkQuery, joinRings, parseParkFeatures, slimPark, hasParkDetail, emptyPark,
} from '../lib/parkMap';

const BOX = { south: 39.99, west: -74.82, north: 40.02, east: -74.78 };
const g = (lat, lon) => ({ lat, lon });
const square = (lat, lon, d = 0.001) => [g(lat, lon), g(lat, lon + d), g(lat + d, lon + d), g(lat + d, lon), g(lat, lon)];
const way = (id, tags, geometry) => ({ type: 'way', id, tags, geometry });

describe('parkBox: the area to ask for', () => {
  const VIEW = { south: 40.0, west: -74.8, north: 40.01, east: -74.79 };

  it('is the ground in view with room round it, snapped outwards so two visits ask the same thing', () => {
    const box = parkBox(VIEW);
    expect(box).toEqual({ south: 39.995, west: -74.805, north: 40.015, east: -74.785 });
    expect(boxContains(box, VIEW)).toBe(true);
    expect(parkBox({ ...VIEW, south: 40.0004, west: -74.7996 })).toEqual(box);
  });

  it('is null when the ground is not usable', () => {
    expect(parkBox(null)).toBeNull();
    expect(parkBox({})).toBeNull();
    expect(parkBox({ south: 40, west: -74, north: 39, east: -73 })).toBeNull(); // upside down
    expect(parkBox({ south: 40, west: -74, north: 40.01, east: -74 })).toBeNull(); // no width
    expect(parkBox({ south: 'x', west: -74, north: 40.01, east: -73.9 })).toBeNull();
  });

  it('drops the room when that is what makes it too wide, and asks for nothing when the ground itself is too wide', () => {
    const wide = (span) => ({ south: 40, west: -74.8, north: 40 + span, east: -74.8 + span });
    const justFits = parkBox(wide(0.1)); // 0.1 with room is 0.14: too wide, so the plain ground (0.1) is asked for
    expect(justFits).not.toBeNull();
    expect(justFits.north - justFits.south).toBeLessThanOrEqual(PARK_MAX_SPAN_DEG + 1e-9);
    expect(boxContains(justFits, wide(0.1))).toBe(true);
    expect(parkBox(wide(0.2))).toBeNull();
  });
});

describe('boxContains and boxKey', () => {
  it('says whether one area holds another', () => {
    expect(boxContains(BOX, { south: 39.995, west: -74.81, north: 40.01, east: -74.79 })).toBe(true);
    expect(boxContains(BOX, BOX)).toBe(true);
    expect(boxContains(BOX, { ...BOX, north: 40.03 })).toBe(false);
    expect(boxContains(BOX, { ...BOX, west: -74.83 })).toBe(false);
    expect(boxContains(null, BOX)).toBe(false);
    expect(boxContains(BOX, undefined)).toBe(false);
  });

  it('names an area in a few characters, and nothing for a bad one', () => {
    expect(boxKey(BOX)).toBe('39.990,-74.820,40.020,-74.780');
    expect(boxKey({})).toBe('');
    expect(boxKey(null)).toBe('');
  });
});

describe('buildParkQuery', () => {
  const q = buildParkQuery(BOX);

  it('asks for JSON, with the same modest limits as the question for the trails', () => {
    expect(q.startsWith('[out:json][timeout:20][maxsize:16777216];')).toBe(true);
  });

  it('asks about the area given, in every part', () => {
    const at = '(39.99000,-74.82000,40.02000,-74.78000)';
    expect(q.split(at).length - 1).toBeGreaterThanOrEqual(15);
    expect(q).not.toContain('NaN');
    expect(q).not.toContain('undefined');
  });

  it('asks for the land, the water, the streams, the roads, the places and the boundary, each with its own limit', () => {
    expect(q).toContain('way["natural"~"^(wood|scrub|heath|grassland|wetland)$"]');
    expect(q).toContain('relation["type"="multipolygon"]["natural"="water"]');
    expect(q).toContain('way["waterway"~"^(river|stream|canal)$"]');
    expect(q).toContain('way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)$"]');
    expect(q).toContain('nwr["amenity"~"^(parking|toilets)$"]');
    expect(q).toContain('nwr["tourism"~"^(viewpoint|picnic_site|museum)$"]');
    expect(q).toContain('["boundary"~"^(protected_area|national_park)$"]');
    expect(q).toContain('["leisure"="nature_reserve"]');
    const outs = q.match(/out tags (geom|center) \d+;/g);
    expect(outs).toEqual([
      `out tags geom ${MAX_AREAS - 40};`, 'out tags geom 80;', `out tags geom ${MAX_WATERWAYS - 20};`,
      `out tags geom ${MAX_ROADS - 40};`, `out tags center ${MAX_PLACES - 20};`, `out tags geom ${MAX_BOUNDARIES};`,
    ]);
  });

  it('leaves out private roads, parking aisles and driveways, and private parking', () => {
    expect(q).toContain('["service"!~"^(parking_aisle|driveway|drive-through|emergency_access)$"]');
    expect(q).toContain('["access"!~"^(private|no)$"]');
    expect(q).toContain('["access"!~"^(private|no|customers)$"]');
  });

  it('is well formed: brackets, parentheses and quotes balance, and every statement ends', () => {
    const count = (ch) => q.split(ch).length - 1;
    expect(count('(')).toBe(count(')'));
    expect(count('[')).toBe(count(']'));
    expect(count('"') % 2).toBe(0);
    expect(q.endsWith(';')).toBe(true);
    expect(q).not.toMatch(/;;/);
  });

  it('is sent as a form post without trouble: nothing in it needs more than encodeURIComponent', () => {
    expect(decodeURIComponent(encodeURIComponent(q))).toBe(q);
  });
});

describe('joinRings', () => {
  const p = (...pairs) => pairs.map(([a, b]) => [a, b]);

  it('joins pieces that meet end to end into one ring, turning a piece round when it meets the wrong way', () => {
    const rings = joinRings([
      p([0, 0], [0, 1], [1, 1]),
      p([0, 0], [1, 0], [1, 1]), // meets the first at both ends, written the other way round
    ]);
    expect(rings).toHaveLength(1);
    expect(rings[0]).toEqual(p([0, 0], [0, 1], [1, 1], [1, 0], [0, 0]));
  });

  it('keeps separate rings apart (a lake and an island)', () => {
    const outer = p([0, 0], [0, 4], [4, 4], [4, 0], [0, 0]);
    const inner = p([1, 1], [1, 2], [2, 2], [1, 1]);
    expect(joinRings([outer, inner])).toEqual([outer, inner]);
  });

  it('joins three pieces, in any order', () => {
    const a = p([0, 0], [0, 1]);
    const b = p([0, 1], [1, 1]);
    const c = p([1, 1], [0, 0]);
    [[a, b, c], [c, a, b], [b, c, a]].forEach((order) => {
      const rings = joinRings(order);
      expect(rings).toHaveLength(1);
      expect(rings[0]).toHaveLength(4);
      expect(rings[0][0]).toEqual(rings[0][3]);
    });
  });

  it('keeps a piece that never closes, rather than losing it', () => {
    expect(joinRings([p([0, 0], [0, 1], [1, 1])])).toEqual([p([0, 0], [0, 1], [1, 1])]);
  });

  it('ignores pieces that are not lines', () => {
    expect(joinRings(null)).toEqual([]);
    expect(joinRings([null, [], p([0, 0])])).toEqual([]);
  });
});

describe('parseParkFeatures: the land', () => {
  const kindOf = (tags) => {
    const out = parseParkFeatures({ elements: [way(1, tags, square(40, -74.8))] }, BOX);
    return out.areas.length ? out.areas[0].k : null;
  };

  it('sorts ground into woods, open land, brush, wetland, water and built-up ground', () => {
    expect(kindOf({ natural: 'wood' })).toBe('wood');
    expect(kindOf({ landuse: 'forest' })).toBe('wood');
    expect(kindOf({ natural: 'grassland' })).toBe('open');
    expect(kindOf({ landuse: 'meadow' })).toBe('open');
    expect(kindOf({ landuse: 'farmland' })).toBe('open');
    expect(kindOf({ landuse: 'recreation_ground' })).toBe('open');
    expect(kindOf({ natural: 'scrub' })).toBe('scrub');
    expect(kindOf({ natural: 'heath' })).toBe('scrub');
    expect(kindOf({ natural: 'wetland' })).toBe('wet');
    expect(kindOf({ natural: 'water' })).toBe('water');
    expect(kindOf({ landuse: 'reservoir' })).toBe('water');
    expect(kindOf({ landuse: 'residential' })).toBe('built');
    expect(kindOf({ landuse: 'industrial' })).toBe('built');
  });

  it('draws the more specific tag when a way has both (a wood that is also a forest)', () => {
    expect(kindOf({ natural: 'water', landuse: 'forest' })).toBe('water');
  });

  it('leaves out ground it does not draw', () => {
    expect(kindOf({ natural: 'bare_rock' })).toBeNull();
    expect(kindOf({ landuse: 'quarry' })).toBeNull();
    expect(kindOf({})).toBeNull();
  });

  it('keeps each outline as pairs of numbers, rounded to a metre', () => {
    const out = parseParkFeatures({ elements: [way(1, { natural: 'wood' }, [g(40.123456789, -74.987654321), g(40.2, -74.9), g(40.2, -74.8), g(40.123456789, -74.987654321)])] }, BOX);
    expect(out.areas[0].rings[0][0]).toEqual([40.12346, -74.98765]);
  });

  it('needs at least three points for an area', () => {
    expect(parseParkFeatures({ elements: [way(1, { natural: 'wood' }, [g(40, -74), g(40.1, -74.1)])] }, BOX).areas).toEqual([]);
  });

  it('thins a long outline', () => {
    const many = Array.from({ length: 500 }, (_, i) => g(40 + Math.sin(i / 10) * 0.01, -74.8 + i * 0.0001));
    const out = parseParkFeatures({ elements: [way(1, { natural: 'wood' }, many)] }, BOX);
    expect(out.areas[0].rings[0].length).toBeLessThanOrEqual(90);
    expect(out.areas[0].rings[0].length).toBeGreaterThan(30);
  });

  it('makes a lake with an island from a relation, joining the pieces of its shore', () => {
    const relation = {
      type: 'relation', id: 9, tags: { natural: 'water', type: 'multipolygon' },
      members: [
        { type: 'way', role: 'outer', geometry: [g(40, -74.8), g(40, -74.79), g(40.01, -74.79)] },
        { type: 'way', role: 'outer', geometry: [g(40.01, -74.79), g(40.01, -74.8), g(40, -74.8)] },
        { type: 'way', role: 'inner', geometry: [g(40.004, -74.797), g(40.004, -74.795), g(40.006, -74.795), g(40.004, -74.797)] },
      ],
    };
    const out = parseParkFeatures({ elements: [relation] }, BOX);
    expect(out.areas).toHaveLength(1);
    expect(out.areas[0].k).toBe('water');
    expect(out.areas[0].rings).toHaveLength(2);
    expect(out.areas[0].rings[0]).toHaveLength(5);
  });

  it('counts a way once, though the answer holds it for each part of the question it matched', () => {
    const w = way(1, { natural: 'wood' }, square(40, -74.8));
    expect(parseParkFeatures({ elements: [w, w, { ...w }] }, BOX).areas).toHaveLength(1);
  });

  it('keeps no more than it is asked for', () => {
    const many = Array.from({ length: MAX_AREAS + 30 }, (_, i) => way(i + 1, { natural: 'wood' }, square(40, -74.8 + i * 0.0001)));
    expect(parseParkFeatures({ elements: many }, BOX).areas).toHaveLength(MAX_AREAS);
  });
});

describe('parseParkFeatures: streams, roads, places and the boundary', () => {
  const line = (lat = 40) => [g(lat, -74.8), g(lat, -74.79), g(lat, -74.78)];

  it('keeps rivers and streams as lines, and canals as rivers', () => {
    const out = parseParkFeatures({
      elements: [
        way(1, { waterway: 'river' }, line()), way(2, { waterway: 'stream' }, line(40.001)), way(3, { waterway: 'canal' }, line(40.002)),
        way(4, { waterway: 'ditch' }, line(40.003)), way(5, { waterway: 'stream' }, [g(40, -74)]),
      ],
    }, BOX);
    expect(out.waterways.map((w) => w.k)).toEqual(['river', 'stream', 'river']);
  });

  it('sorts roads into major, minor and service, with a name (or its number when it has none)', () => {
    const out = parseParkFeatures({
      elements: [
        way(1, { highway: 'primary', name: 'Rancocas Road', ref: 'CR 530' }, line()),
        way(2, { highway: 'secondary', ref: 'NJ 38;US 206' }, line(40.001)),
        way(3, { highway: 'residential', name: 'Elm Street' }, line(40.002)),
        way(4, { highway: 'tertiary' }, line(40.003)),
        way(5, { highway: 'service', name: 'Park Drive' }, line(40.004)),
        way(6, { highway: 'footway', name: 'A path' }, line(40.005)),
        way(7, { highway: 'path', name: 'Another' }, line(40.006)),
      ],
    }, BOX);
    expect(out.roads.map((r) => [r.k, r.name])).toEqual([
      ['major', 'Rancocas Road'], ['major', 'NJ 38'], ['minor', 'Elm Street'], ['minor', ''], ['service', 'Park Drive'],
    ]);
  });

  it('cuts a very long name', () => {
    const out = parseParkFeatures({ elements: [way(1, { highway: 'primary', name: 'x'.repeat(200) }, line())] }, BOX);
    expect(out.roads[0].name).toHaveLength(40);
  });

  it('keeps parking, restrooms, a visitor centre, picnic areas and a scenic view, with where each is', () => {
    const out = parseParkFeatures({
      elements: [
        { type: 'node', id: 1, lat: 40.001, lon: -74.8, tags: { amenity: 'parking' } },
        { type: 'way', id: 2, center: { lat: 40.002, lon: -74.81 }, tags: { amenity: 'parking', name: 'Main Lot' } },
        { type: 'node', id: 3, lat: 40.003, lon: -74.8, tags: { amenity: 'toilets' } },
        { type: 'node', id: 4, lat: 40.004, lon: -74.8, tags: { tourism: 'viewpoint' } },
        { type: 'node', id: 5, lat: 40.005, lon: -74.8, tags: { tourism: 'picnic_site' } },
        { type: 'node', id: 6, lat: 40.006, lon: -74.8, tags: { leisure: 'picnic_table' } },
        { type: 'node', id: 7, lat: 40.007, lon: -74.8, tags: { tourism: 'information', information: 'visitor_centre' } },
        { type: 'node', id: 8, lat: 40.008, lon: -74.8, tags: { tourism: 'information', information: 'office' } },
        { type: 'node', id: 9, lat: 40.009, lon: -74.8, tags: { tourism: 'museum' } },
      ],
    }, BOX);
    expect(out.places.map((p) => p.k)).toEqual(['parking', 'parking', 'toilets', 'viewpoint', 'picnic', 'picnic', 'info', 'info', 'info']);
    expect(out.places[1]).toEqual({ k: 'parking', lat: 40.002, lon: -74.81, name: 'Main Lot' });
    expect(out.places[0]).toEqual({ k: 'parking', lat: 40.001, lon: -74.8, name: '' });
  });

  it('leaves out private and customers-only parking, trail signs and places with no position', () => {
    const out = parseParkFeatures({
      elements: [
        { type: 'node', id: 1, lat: 40, lon: -74, tags: { amenity: 'parking', access: 'private' } },
        { type: 'node', id: 2, lat: 40, lon: -74, tags: { amenity: 'parking', access: 'customers' } },
        { type: 'node', id: 3, lat: 40, lon: -74, tags: { amenity: 'parking', access: 'no' } },
        { type: 'node', id: 4, lat: 40, lon: -74, tags: { tourism: 'information', information: 'board' } },
        { type: 'way', id: 5, tags: { amenity: 'toilets' } },
        { type: 'node', id: 6, lat: 40, lon: -74, tags: { amenity: 'parking', access: 'yes' } },
      ],
    }, BOX);
    expect(out.places.map((p) => p.k)).toEqual(['parking']);
  });

  it('keeps the boundary of a protected area, a reserve, and a park that is a state, national, county or regional park', () => {
    const ring = square(40, -74.8, 0.01);
    const out = parseParkFeatures({
      elements: [
        way(1, { boundary: 'protected_area' }, ring), way(2, { boundary: 'national_park' }, ring), way(3, { leisure: 'nature_reserve' }, ring),
        way(4, { leisure: 'park', name: 'Rancocas State Park' }, ring), way(5, { leisure: 'park', name: 'Elm Street Park' }, ring),
        way(6, { leisure: 'park', name: 'Burlington County Park' }, ring), way(7, { leisure: 'park' }, ring),
      ],
    }, BOX);
    expect(out.boundaries).toHaveLength(5);
  });

  it('keeps no more boundaries than it is asked for', () => {
    const many = Array.from({ length: MAX_BOUNDARIES + 5 }, (_, i) => way(i + 1, { leisure: 'nature_reserve' }, square(40, -74.8 + i * 0.01)));
    expect(parseParkFeatures({ elements: many }, BOX).boundaries).toHaveLength(MAX_BOUNDARIES);
  });

  it('keeps no more roads or places than it is asked for', () => {
    const roads = Array.from({ length: MAX_ROADS + 10 }, (_, i) => way(i + 1, { highway: 'residential' }, line(40 + i * 0.0001)));
    const places = Array.from({ length: MAX_PLACES + 10 }, (_, i) => ({ type: 'node', id: i + 1, lat: 40, lon: -74 + i * 0.0001, tags: { amenity: 'toilets' } }));
    const out = parseParkFeatures({ elements: [...roads, ...places] }, BOX);
    expect(out.roads).toHaveLength(MAX_ROADS);
    expect(out.places).toHaveLength(MAX_PLACES);
  });

  it('counts a thing in one part of the answer even when the same element is also in another', () => {
    const lot = { type: 'way', id: 1, tags: { amenity: 'parking' }, center: { lat: 40, lon: -74 }, geometry: square(40, -74.8) };
    const wood = { type: 'way', id: 1, tags: { natural: 'wood', amenity: 'parking' }, geometry: square(40, -74.8), center: { lat: 40, lon: -74 } };
    const out = parseParkFeatures({ elements: [lot, wood] }, BOX);
    expect(out.places).toHaveLength(1);
    expect(out.areas).toHaveLength(1);
  });
});

describe('parseParkFeatures: what it is given', () => {
  it('gives an empty set, with the area, for an empty answer', () => {
    expect(parseParkFeatures({ elements: [] }, BOX)).toEqual({ ...emptyPark(BOX), box: BOX });
    expect(hasParkDetail(parseParkFeatures({ elements: [] }, BOX))).toBe(false);
  });

  it('copes with an answer that is not one', () => {
    [null, undefined, {}, { elements: null }, { elements: [null, 3, 'x', {}] }, 'text'].forEach((answer) => {
      expect(hasParkDetail(parseParkFeatures(answer, BOX))).toBe(false);
    });
  });

  it('copes with an element with no tags, no geometry or broken points', () => {
    const out = parseParkFeatures({
      elements: [
        { type: 'way', id: 1 }, { type: 'way', id: 2, tags: { natural: 'wood' } }, { type: 'way', id: 3, tags: { natural: 'wood' }, geometry: [null, { lat: 'x', lon: 1 }, {}] },
        { type: 'relation', id: 4, tags: { natural: 'water' } }, { type: 'relation', id: 5, tags: { natural: 'water' }, members: [null, { type: 'node' }] },
      ],
    }, BOX);
    expect(hasParkDetail(out)).toBe(false);
  });

  it('has no area when the one given is not usable', () => {
    expect(parseParkFeatures({ elements: [] }, null).box).toBeNull();
    expect(parseParkFeatures({ elements: [] }, { south: 1 }).box).toBeNull();
  });
});

describe('slimPark: what is kept on the phone', () => {
  const full = () => parseParkFeatures({
    elements: [
      way(1, { natural: 'wood' }, square(40, -74.8)), way(2, { highway: 'primary', name: 'Main St' }, [g(40, -74.8), g(40, -74.79)]),
      way(3, { waterway: 'stream' }, [g(40, -74.8), g(40, -74.79)]), way(4, { leisure: 'nature_reserve' }, square(40, -74.8, 0.01)),
      { type: 'node', id: 5, lat: 40, lon: -74.8, tags: { amenity: 'toilets' } },
    ],
  }, BOX);

  it('is what it was given, when that is fine', () => {
    expect(slimPark(full())).toEqual(full());
  });

  it('survives being written to storage and read back', () => {
    expect(slimPark(JSON.parse(JSON.stringify(full())))).toEqual(full());
  });

  it('is null when there is no usable area, or the version is not known', () => {
    expect(slimPark(null)).toBeNull();
    expect(slimPark({})).toBeNull();
    expect(slimPark({ ...full(), box: null })).toBeNull();
    expect(slimPark({ ...full(), box: { south: 1 } })).toBeNull();
    expect(slimPark({ ...full(), version: 99 })).toBeNull();
    expect(slimPark('text')).toBeNull();
  });

  it('drops what is damaged and keeps the rest', () => {
    const slim = slimPark({
      ...full(),
      areas: [{ k: 'lava', rings: [[[1, 2], [3, 4], [5, 6]]] }, { k: 'wood', rings: [[[1, 2]]] }, { k: 'wood', rings: [[[1, 2], [3, 4], [5, 6]], 'x', [[1, 'a'], null]] }, null],
      roads: [{ k: 'tollway', line: [[1, 2], [3, 4]] }, { k: 'major', name: 'ok', line: [[1, 2]] }, { k: 'minor', name: 'Fine', line: [[1, 2], [3, 4], 'bad'] }],
      places: [{ k: 'castle', lat: 1, lon: 2 }, { k: 'parking', lat: 'x', lon: 2 }, { k: 'parking', lat: 1, lon: 2, name: 'P' }],
      waterways: [{ k: 'river', line: 'x' }, { k: 'river', line: [[1, 2], [3, 4]] }],
      boundaries: [{ rings: [[[1, 2], [3, 4]]] }, { rings: [[[1, 2], [3, 4], [5, 6]]] }],
    });
    expect(slim.areas).toEqual([{ k: 'wood', rings: [[[1, 2], [3, 4], [5, 6]]] }]);
    expect(slim.roads).toEqual([{ k: 'minor', name: 'Fine', line: [[1, 2], [3, 4]] }]);
    expect(slim.places).toEqual([{ k: 'parking', lat: 1, lon: 2, name: 'P' }]);
    expect(slim.waterways).toEqual([{ k: 'river', line: [[1, 2], [3, 4]] }]);
    expect(slim.boundaries).toHaveLength(1);
  });

  it('copes with parts that are missing', () => {
    const slim = slimPark({ version: 1, box: BOX });
    expect(slim).toEqual({ ...emptyPark(BOX), box: BOX });
  });

  it('keeps no more than the limits, so a record cannot grow without end', () => {
    const roads = Array.from({ length: MAX_ROADS + 50 }, () => ({ k: 'minor', name: '', line: [[1, 2], [3, 4]] }));
    expect(slimPark({ ...full(), roads }).roads).toHaveLength(MAX_ROADS);
  });
});

describe('hasParkDetail and emptyPark', () => {
  it('tells whether there is anything to draw', () => {
    expect(hasParkDetail(null)).toBe(false);
    expect(hasParkDetail(emptyPark(BOX))).toBe(false);
    expect(hasParkDetail({ ...emptyPark(BOX), places: [{ k: 'parking', lat: 1, lon: 2, name: '' }] })).toBe(true);
    expect(hasParkDetail({ ...emptyPark(BOX), boundaries: [{ rings: [] }] })).toBe(true);
  });
});
