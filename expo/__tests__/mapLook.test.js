// Every map in the app is black, white and grey, and they all get that from one place.
const fs = require('fs');
const path = require('path');
const {
  MAP_LOOK, SATELLITE_LOOK, mapLook, MAP_STYLE, MAP_BG, ROUTE_COLOR, ROUTE_GLOW, MARKER_HALO, PATH_COLOR, OTHER_PATH_COLOR, OTHER_PATH_COLOR_SATELLITE,
} = require('../constants/runMap');

const ROOT = path.join(__dirname, '..');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(full) : [full];
});

// '#RRGGBB' or 'rgba(r, g, b, a)' -> [r, g, b]
const channels = (color) => {
  if (color.startsWith('#')) return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return color.match(/[\d.]+/g).slice(0, 3).map(Number);
};
const isGrey = (color) => {
  const [r, g, b] = channels(color);
  return r === g && g === b;
};

describe('the look of the maps', () => {
  it('is the muted dark map, with no shop pins, buildings or compass', () => {
    expect(MAP_LOOK).toMatchObject({
      mapType: 'mutedStandard',
      userInterfaceStyle: 'dark',
      showsPointsOfInterest: false,
      showsBuildings: false,
      showsCompass: false,
    });
    expect(MAP_LOOK.customMapStyle).toBe(MAP_STYLE);
  });

  it('has a satellite picture that is the same look with imagery and place names under the line', () => {
    expect(SATELLITE_LOOK.mapType).toBe('hybrid');
    expect({ ...SATELLITE_LOOK, mapType: MAP_LOOK.mapType }).toEqual(MAP_LOOK);
    expect(SATELLITE_LOOK.showsPointsOfInterest).toBe(false);
    expect(SATELLITE_LOOK.showsBuildings).toBe(false);
    expect(SATELLITE_LOOK.showsCompass).toBe(false);
    expect(MAP_LOOK.mapType).toBe('mutedStandard'); // the grey map is not touched
  });

  it('gives the look for the layer chosen, and the grey map for anything it does not know', () => {
    expect(mapLook('satellite')).toBe(SATELLITE_LOOK);
    expect(mapLook('map')).toBe(MAP_LOOK);
    [undefined, null, '', 'terrain', 'hybrid', 1, {}].forEach((v) => expect(mapLook(v)).toBe(MAP_LOOK));
  });

  it('draws the other paths brighter on the satellite picture, in the same grey-white', () => {
    const alpha = (c) => Number(c.match(/[\d.]+/g)[3]);
    expect(alpha(OTHER_PATH_COLOR_SATELLITE)).toBeGreaterThan(alpha(OTHER_PATH_COLOR));
    expect(alpha(OTHER_PATH_COLOR_SATELLITE)).toBeLessThan(alpha(PATH_COLOR));
  });

  it('uses only black, white and grey for the Android map style (every colour has equal red, green and blue)', () => {
    const colorsUsed = MAP_STYLE.flatMap((rule) => rule.stylers.map((s) => s.color).filter(Boolean));
    expect(colorsUsed.length).toBeGreaterThan(5);
    colorsUsed.forEach((c) => expect(`${c} ${isGrey(c)}`).toBe(`${c} true`));
  });

  it('uses only black, white and grey for the route, the markers and the paths', () => {
    [ROUTE_COLOR, ROUTE_GLOW, MARKER_HALO, PATH_COLOR, OTHER_PATH_COLOR, OTHER_PATH_COLOR_SATELLITE].forEach((c) => {
      expect(`${c} ${isGrey(c)}`).toBe(`${c} true`);
    });
  });

  it('keeps the dark ground behind a map a black, with no more than a hint of blue in it', () => {
    const [r, g, b] = channels(MAP_BG);
    expect(Math.max(r, g, b)).toBeLessThan(32);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(12);
  });

  it('is used by every screen and component that draws a map', () => {
    const files = [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'components'))]
      .filter((f) => /\.(jsx?|tsx?)$/.test(f));
    const withMap = files.filter((f) => fs.readFileSync(f, 'utf8').includes('<MapView'));
    // the four: live run, saved run / hike / share, trail preview, live hike
    expect(withMap.map((f) => path.relative(ROOT, f)).sort()).toEqual([
      'app/running/hiking/[id].jsx',
      'app/running/hiking/monitor.jsx',
      'components/RunRouteMap.jsx',
      'components/RunningMap.jsx',
    ]);
    // the live hike can switch to the satellite picture, so it takes the look for the layer chosen; the trail page draws the
    // native map only as the satellite picture (its grey layer is the park-style picture, not this map); the run maps are always grey
    const spreadOf = (rel) => {
      if (rel === 'app/running/hiking/monitor.jsx') return '{...mapLook(mapLayer)}';
      if (rel === 'app/running/hiking/[id].jsx') return '{...SATELLITE_LOOK}';
      return '{...MAP_LOOK}';
    };
    withMap.forEach((f) => {
      const src = fs.readFileSync(f, 'utf8');
      const rel = path.relative(ROOT, f).split(path.sep).join('/');
      const spread = spreadOf(rel);
      expect(`${rel} ${src.includes(spread)}`).toBe(`${rel} true`);
    });
  });

  it('can show the satellite picture on the hiking maps only, the run maps staying grey', () => {
    const uses = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
    ['app/running/hiking/[id].jsx', 'app/running/hiking/monitor.jsx'].forEach((f) => {
      expect(`${f} ${/<MapLayerButton/.test(uses(f))}`).toBe(`${f} true`);
    });
    ['components/RunRouteMap.jsx', 'components/RunningMap.jsx'].forEach((f) => {
      expect(`${f} ${/MapLayerButton|mapLook\(/.test(uses(f))}`).toBe(`${f} false`);
    });
  });

  it('has no coloured pins or colour names on any map', () => {
    const files = [
      'app/running/hiking/[id].jsx', 'app/running/hiking/monitor.jsx',
      'components/RunRouteMap.jsx', 'components/RunningMap.jsx',
    ].map((f) => path.join(ROOT, f));
    files.forEach((f) => {
      const src = fs.readFileSync(f, 'utf8');
      expect(`${path.basename(f)} ${/pinColor/.test(src)}`).toBe(`${path.basename(f)} false`);
      expect(`${path.basename(f)} ${/mapType="terrain"|colors\.(green|blue|red)/.test(src.split(/\n/).filter((l) => /Polyline|Marker|MapView/.test(l)).join('\n'))}`).toBe(`${path.basename(f)} false`);
    });
  });
});
