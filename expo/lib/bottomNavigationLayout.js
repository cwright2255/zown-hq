// lib/bottomNavigationLayout.js
//
// Where the floating bottom navigation (components/BottomNavigation.jsx) sits and how much room it takes, so that a screen with its own bar at the
// bottom (the recipe page's meal choice and Log This Meal) can stand above it instead of under it.
//
// The bar floats: it is lifted off the bottom edge, its middle button sticks out above it, and it covers whatever is under it. A screen that
// shows the navigation (lib/bottomNavigationRoutes.js says which do) and has something pinned to the bottom has to keep that something at
// least navClearance() from the bottom edge, and keep the end of its scrolling content above whatever it pins.
//
// Pure functions and constants: no screen, no store.

/** How far the bar floats above the bottom edge, in pt: iPhone (the home indicator is under it) and everywhere else. */
export const NAV_BOTTOM_OFFSET = { ios: 28, other: 16 };

/** The height of the bar itself (an icon, a label and 8 above and below), at the least. */
export const NAV_BAR_HEIGHT = 60;

/** How far the middle (Home) button sticks out above the top of the bar. */
export const NAV_BADGE_RISE = 16;

/** The gap left between the top of the navigation and what stands above it. */
export const NAV_GAP = 8;

/** The floating bar's distance from the bottom edge on this platform ('ios', 'android', 'web'). */
export function navBottomOffset(os) {
  return os === 'ios' ? NAV_BOTTOM_OFFSET.ios : NAV_BOTTOM_OFFSET.other;
}

/** How far from the bottom edge the top of the navigation reaches, with the middle button: the lowest a bar pinned above it can start. */
export function navTop(os) {
  return navBottomOffset(os) + NAV_BAR_HEIGHT + NAV_BADGE_RISE;
}

/** The distance from the bottom edge for a bar that stands on top of the navigation, with a gap. */
export function navClearance(os) {
  return navTop(os) + NAV_GAP;
}
