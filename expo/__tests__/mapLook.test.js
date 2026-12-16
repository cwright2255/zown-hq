// Every map in the app is black, white and grey, and they all get that from one place.
const fs = require('fs');
const path = require('path');
const { MAP_LOOK, MAP_STYLE, MAP_BG, ROUTE_COLOR, ROUTE_GLOW, MARKER_HALO, PATH_COLOR, OTHER_PATH_COLOR } = require('../constants/runMap');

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

  it('uses only black, white and grey for the Android map style (every colour has equal red, green and blue)', () => {
    const colorsUsed = MAP_STYLE.flatMap((rule) => rule.stylers.map((s) => s.color).filter(Boolean));
    expect(colorsUsed.length).toBeGreaterThan(5);
    colorsUsed.forEach((c) => expect(`${c} ${isGrey(c)}`).toBe(`${c} true`));
  });

  it('uses only black, white and grey for the route, the markers and the paths', () => {
    [ROUTE_COLOR, ROUTE_GLOW, MARKER_HALO, PATH_COLOR, OTHER_PATH_COLOR].forEach((c) => {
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
    withMap.forEach((f) => {
      const src = fs.readFileSync(f, 'utf8');
      expect(`${path.relative(ROOT, f)} ${src.includes('{...MAP_LOOK}')}`).toBe(`${path.relative(ROOT, f)} true`);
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
