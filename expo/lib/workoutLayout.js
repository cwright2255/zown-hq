// lib/workoutLayout.js
//
// The sizes and spacing of the active workout screen (app/workout/active.jsx), in one place so they can be checked.
//
// What the layout holds to:
//   - An 8-pt spacing grid (Apple's Human Interface Guidelines, Material Design): gaps between blocks are 8, 16, 24 or 32; the 4-pt half step is
//     only for tight spots inside a control. One screen margin, 16, for every block, so the left edges line up.
//   - Controls at least 44 x 44 pt (HIG; Material asks for 48 dp), with at least 8 pt between two of them, so a thumb does not hit the neighbour.
//   - Safe areas: nothing sits under the status bar or the notch, and the floating controls stay out of the home-indicator strip (about 34 pt on
//     an iPhone with no home button).
//   - The thing a person does between sets, logging weight, reps and how it felt, is on screen without scrolling, so the demo does not get a
//     fixed slab of the screen: it takes about a third of the height, within limits.
//   - Nothing the person needs is under the floating control pill: the scroll area ends above it.
//
// Pure functions and constants: no screen, no store.

/** The spacing steps, in pt. */
export const SPACE = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

/** The margin from the edge of the screen to every block. */
export const SCREEN_MARGIN = SPACE.md;

/** The smallest a tappable control is, in pt, in both directions (Apple's 44; Material's 48 dp is the size of the Easy / OK / Hard row and the inputs). */
export const MIN_TAP = 44;

/** The height of a row the person types in or taps to rate a set: 48, which is also what Material asks for. */
export const ROW_HEIGHT = 48;

/** The floating control pill: the padding round it, the big middle button, the two skip buttons, and so its height. */
export const PILL = {
  padding: SPACE.sm,
  gap: SPACE.md,
  centerSize: 56,
  sideSize: MIN_TAP,
  height: SPACE.sm * 2 + 56,
};

/** What the demo takes of the window's height, and the least and most it is given (all multiples of 8). */
export const DEMO = { share: 0.3, min: 200, max: 320 };

/** The height of the demo box for a window this tall: a third of it, in whole 8s, never under 200 or over 320. */
export function demoHeight(windowHeight) {
  const h = typeof windowHeight === 'number' && Number.isFinite(windowHeight) && windowHeight > 0 ? windowHeight : 0;
  const stepped = Math.round((h * DEMO.share) / SPACE.sm) * SPACE.sm;
  return Math.min(DEMO.max, Math.max(DEMO.min, stepped));
}

const inset = (n) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);

/** The space above the top of the header's row: the status bar or notch, then 8 (what components/ScreenHeader.jsx does). */
export function headerTop(insetTop) {
  return inset(insetTop) + SPACE.sm;
}

/** How far the floating pill sits from the bottom of the screen: above the home indicator, and never closer than 16, plus 8. */
export function pillBottom(insetBottom) {
  return Math.max(inset(insetBottom), SPACE.md) + SPACE.sm;
}

/** The space left at the end of the scroll area, so that the last block can be scrolled up above the pill with a 16 gap. */
export function scrollBottomPadding(insetBottom) {
  return pillBottom(insetBottom) + PILL.height + SPACE.md;
}
