// constants/runMap.js
//
// How every run map is drawn: the live map during a run, the route on a saved
// run, and the small route on a shared run in the feed. The look is Zown's
// black and white: a white route with a soft glow on the dark map, a ring where
// the run started and a solid white dot where it finished.

export const MAP_BG = '#0D1117';
export const ROUTE_COLOR = '#FFFFFF';
export const ROUTE_GLOW = 'rgba(255, 255, 255, 0.28)';
export const ROUTE_WIDTH = 5;
export const ROUTE_GLOW_WIDTH = 11;
export const MARKER_HALO = 'rgba(255, 255, 255, 0.2)';

// The base map under every map in the app (the live run, a saved run or hike, the
// trail preview and the live hike), so they all look the same: black, white and
// grey, with no coloured parks, no shop pins and no coloured route. Each map
// spreads this in, so a change here changes all of them.
//   mapType / userInterfaceStyle: the muted dark map on iPhone (Apple Maps)
//   customMapStyle: the same greys on Android (Google Maps); iPhone ignores it
export const MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#1c1c1c' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8e8e8e' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1c1c1c' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#3a3a3a' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#2a2a2a' }] },
  { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#212121' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#383838' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#1c1c1c' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#484848' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0d0d0d' }] },
];
export const MAP_LOOK = {
  mapType: 'mutedStandard',
  userInterfaceStyle: 'dark',
  customMapStyle: MAP_STYLE,
  showsPointsOfInterest: false,
  showsBuildings: false,
  showsCompass: false,
};

// The satellite picture, for the hiking maps (a button on the map switches to it): the same map with real imagery and place names
// under the line. Google's map styles (the greys above) are not applied to imagery, so the two looks differ only in mapType.
export const SATELLITE_LOOK = { ...MAP_LOOK, mapType: 'hybrid' };
/** The map's look for the layer chosen: 'satellite' for the picture, anything else for the grey map. */
export const mapLook = (layer) => (layer === 'satellite' ? SATELLITE_LOOK : MAP_LOOK);

// A path to choose on a map: the one picked is a bright dashed line (or, in the
// trail preview, a white line with a glow like a run's route), the others are
// faint grey-white lines under it.
export const PATH_COLOR = 'rgba(255, 255, 255, 0.9)';
export const OTHER_PATH_COLOR = 'rgba(255, 255, 255, 0.4)';
// On the satellite picture the other paths need to be a little brighter to be seen against trees and ground.
export const OTHER_PATH_COLOR_SATELLITE = 'rgba(255, 255, 255, 0.75)';
