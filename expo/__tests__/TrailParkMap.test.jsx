import React from 'react';
import { fireEvent, render, within } from '@testing-library/react-native';
import Svg, { Rect, Path, Polyline, Circle, Text as SvgText } from 'react-native-svg';

import TrailParkMap from '../components/TrailParkMap';
import TrailParkKey from '../components/TrailParkKey';
import { buildParkScene, PARK_LOOK } from '../lib/parkScene';
import { emptyPark } from '../lib/parkMap';

const LAT = 40;
const LON = -74.8;
const kx = Math.cos((LAT * Math.PI) / 180);
const at = (x, y) => ({ latitude: LAT + y / 111320, longitude: LON + x / (111320 * kx) });
const pair = (x, y) => { const p = at(x, y); return [p.latitude, p.longitude]; };
const trail = (id, name, pts, extra = {}) => ({ id, name, coordinates: pts.map(([x, y]) => at(x, y)), distanceKm: 1.6, ...extra });
const LOOP = trail('loop', 'Loop Trail', [[0, 0], [300, 20], [600, 0], [620, 300], [600, 600], [0, 600], [0, 0]], { selected: true, distanceKm: 2.4 });
const SPUR = trail('spur', 'Spur Trail', [[300, 20], [320, -200], [330, -400]], { distanceKm: 0.4 });
const W = 340;
const H = 300;
const park = {
  ...emptyPark({ south: 39.99, west: -74.82, north: 40.02, east: -74.78 }),
  areas: [{ k: 'wood', rings: [[pair(0, 0), pair(300, 0), pair(300, 300)]] }, { k: 'water', rings: [[pair(400, 400), pair(500, 400), pair(500, 500)]] }],
  roads: [{ k: 'major', name: 'Main Road', line: [pair(-300, 300), pair(900, 300)] }],
  places: [{ k: 'parking', lat: pair(-100, 100)[0], lon: pair(-100, 100)[1], name: '' }],
  boundaries: [{ rings: [[pair(-200, -200), pair(800, -200), pair(800, 800)]] }],
};
const sceneOf = (extra = {}) => buildParkScene({ park, trails: [LOOP, SPUR], width: W, height: H, units: 'imperial', ...extra });

describe('TrailParkMap', () => {
  it('draws nothing but the box when there is no scene', () => {
    const utils = render(<TrailParkMap scene={null} width={W} height={H} />);
    expect(utils.getByTestId('trail-park-map')).toBeTruthy();
    expect(utils.UNSAFE_queryAllByType(Svg)).toHaveLength(0);
  });

  it('draws the scene in one picture the size it was made for, on white paper', () => {
    const scene = sceneOf();
    const utils = render(<TrailParkMap scene={scene} width={W} height={H} />);
    const [svg] = utils.UNSAFE_getAllByType(Svg);
    expect(svg.props.width).toBe(W);
    expect(svg.props.height).toBe(H);
    expect(svg.props.viewBox).toBe(`0 0 ${W} ${H}`);
    expect(utils.getByTestId('trail-park-map').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ backgroundColor: PARK_LOOK.paper })]));
  });

  it('draws every shape of the scene, each as the shape it is', () => {
    const scene = sceneOf();
    const utils = render(<TrailParkMap scene={scene} width={W} height={H} />);
    const count = (type) => scene.layers.filter((l) => l.type === type).length;
    expect(utils.UNSAFE_getAllByType(Rect)).toHaveLength(count('rect'));
    // (a line is drawn by the library as a path too, so the paths are told by what they say)
    const drawn = utils.UNSAFE_getAllByType(Path).map((p) => p.props.d);
    scene.layers.filter((l) => l.type === 'path').forEach((l) => expect(drawn).toContain(l.props.d));
    expect(utils.UNSAFE_getAllByType(Circle)).toHaveLength(count('circle'));
    expect(utils.UNSAFE_getAllByType(SvgText)).toHaveLength(count('text'));
    // lines of the scene, and an invisible one over each trail that can be tapped
    expect(utils.UNSAFE_getAllByType(Polyline)).toHaveLength(count('polyline') + count('hit'));
  });

  it('draws the land as grey areas with holes where there are islands', () => {
    const utils = render(<TrailParkMap scene={sceneOf()} width={W} height={H} />);
    const filled = utils.UNSAFE_getAllByType(Path).filter((p) => p.props.fillRule === 'evenodd');
    expect(filled.map((p) => p.props.fill).sort()).toEqual([PARK_LOOK.land.water.fill, PARK_LOOK.land.wood.fill].sort());
  });

  it('writes the words of each text, in the place the scene gives', () => {
    const scene = sceneOf();
    const utils = render(<TrailParkMap scene={scene} width={W} height={H} />);
    const words = utils.UNSAFE_getAllByType(SvgText).map((t) => t.props.children);
    scene.layers.filter((l) => l.type === 'text').forEach((l) => expect(words).toContain(l.text));
    expect(words).toEqual(expect.arrayContaining(['N', 'P', '1', '2']));
  });

  it('chooses a trail when its tappable line is pressed, with that trail\'s id', () => {
    const onChoose = jest.fn();
    const utils = render(<TrailParkMap scene={sceneOf()} width={W} height={H} onChoose={onChoose} />);
    const tappable = utils.UNSAFE_getAllByType(Polyline).filter((p) => typeof p.props.onPress === 'function');
    expect(tappable).toHaveLength(1); // the spur: the chosen trail has none
    expect(tappable[0].props.stroke).toBe('transparent');
    expect(tappable[0].props.strokeWidth).toBeGreaterThanOrEqual(16); // wide enough for a finger
    tappable[0].props.onPress();
    expect(onChoose).toHaveBeenCalledWith('spur');
  });

  it('does not fall over when a line is pressed and nobody is listening', () => {
    const utils = render(<TrailParkMap scene={sceneOf()} width={W} height={H} />);
    const tappable = utils.UNSAFE_getAllByType(Polyline).find((p) => typeof p.props.onPress === 'function');
    expect(() => tappable.props.onPress()).not.toThrow();
  });
});

describe('TrailParkKey', () => {
  const legend = () => sceneOf().legend;

  it('shows nothing without a legend', () => {
    expect(render(<TrailParkKey legend={null} />).toJSON()).toBeNull();
  });

  it('lists each trail by its number, name and length, in kilometres or miles as Settings say', () => {
    const km = render(<TrailParkKey legend={legend()} units="metric" />);
    const one = within(km.getByTestId('trail-park-key-1'));
    expect(one.getByText('1')).toBeTruthy();
    expect(one.getByText('Loop Trail')).toBeTruthy();
    expect(one.getByText('2.4 km')).toBeTruthy();
    expect(within(km.getByTestId('trail-park-key-2')).getByText('0.4 km')).toBeTruthy();
    const mi = render(<TrailParkKey legend={legend()} units="imperial" />);
    expect(within(mi.getByTestId('trail-park-key-1')).getByText('1.5 mi')).toBeTruthy();
  });

  it('shows no length for a trail that has none', () => {
    const l = buildParkScene({ trails: [LOOP, { ...SPUR, distanceKm: null }], width: W, height: H }).legend;
    const utils = render(<TrailParkKey legend={l} units="metric" />);
    expect(within(utils.getByTestId('trail-park-key-2')).queryByText(/km/)).toBeNull();
  });

  it('marks the chosen trail', () => {
    const utils = render(<TrailParkKey legend={legend()} units="metric" />);
    expect(utils.getByTestId('trail-park-key-1').props.accessibilityState).toEqual({ selected: true });
    expect(utils.getByTestId('trail-park-key-2').props.accessibilityState).toEqual({ selected: false });
    expect(utils.getByTestId('trail-park-key-1').props.accessibilityLabel).toBe('1. Loop Trail, 2.4 km, chosen');
    expect(utils.getByTestId('trail-park-key-2').props.accessibilityLabel).toBe('2. Spur Trail, 0.4 km');
  });

  it('chooses a trail when its row is pressed', () => {
    const onChoose = jest.fn();
    const utils = render(<TrailParkKey legend={legend()} units="metric" onChoose={onChoose} />);
    fireEvent.press(utils.getByTestId('trail-park-key-2'));
    expect(onChoose).toHaveBeenCalledWith('spur');
  });

  it('does not fall over when a row is pressed and nobody is listening', () => {
    const utils = render(<TrailParkKey legend={legend()} units="metric" />);
    expect(() => fireEvent.press(utils.getByTestId('trail-park-key-2'))).not.toThrow();
  });

  it('names the ground, the places and the boundary that are on the map, and only those', () => {
    const utils = render(<TrailParkKey legend={legend()} units="metric" />);
    const things = within(utils.getByTestId('trail-park-key-things'));
    ['Woods', 'Water', 'Parking', 'Park boundary'].forEach((name) => expect(things.getByText(name)).toBeTruthy());
    ['Open land', 'Wetland', 'Restrooms', 'Picnic area', 'Scenic view', 'Information', 'Built-up', 'Brush'].forEach((name) => expect(things.queryByText(name)).toBeNull());
  });

  it('has no list of things when the map has none (trails on plain paper)', () => {
    const utils = render(<TrailParkKey legend={sceneOf({ park: null }).legend} units="metric" />);
    expect(utils.queryByTestId('trail-park-key-things')).toBeNull();
  });
});
