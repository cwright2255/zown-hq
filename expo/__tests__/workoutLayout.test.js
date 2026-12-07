// The sizes and spacing rules of the active workout screen (lib/workoutLayout.js): an 8-pt grid, 44-pt targets, the safe areas, and a demo box
// that leaves the set to log in view. __tests__/activeWorkoutLayout.test.jsx checks the screen against them.
import {
  SPACE, SCREEN_MARGIN, MIN_TAP, ROW_HEIGHT, PILL, DEMO, demoHeight, headerTop, pillBottom, scrollBottomPadding,
} from '../lib/workoutLayout';

describe('the spacing steps', () => {
  it('are on the grid: 4, 8, 16, 24, 32', () => {
    expect(SPACE).toEqual({ xs: 4, sm: 8, md: 16, lg: 24, xl: 32 });
    Object.values(SPACE).forEach((n) => expect(n % 4).toBe(0));
  });

  it('give one 16 margin from the edge of the screen', () => {
    expect(SCREEN_MARGIN).toBe(16);
  });
});

describe('the targets', () => {
  it('are at least 44 pt, and the rows to type in and rate with are 48', () => {
    expect(MIN_TAP).toBe(44);
    expect(ROW_HEIGHT).toBe(48);
    expect(ROW_HEIGHT).toBeGreaterThanOrEqual(MIN_TAP);
  });

  it('on the floating pill are 44 for the skip buttons and 56 for the big one, with at least 8 between them', () => {
    expect(PILL.sideSize).toBeGreaterThanOrEqual(MIN_TAP);
    expect(PILL.centerSize).toBeGreaterThanOrEqual(MIN_TAP);
    expect(PILL.gap).toBeGreaterThanOrEqual(SPACE.sm);
    expect(PILL.height).toBe(PILL.centerSize + PILL.padding * 2);
  });
});

describe('demoHeight', () => {
  it('is about a third of the window, in whole 8s', () => {
    expect(demoHeight(852)).toBe(256); // iPhone 15
    expect(demoHeight(932)).toBe(280); // iPhone 15 Pro Max
    [740, 800, 852, 900, 932].forEach((h) => expect(demoHeight(h) % 8).toBe(0));
  });

  it('is never under 200 (a small phone) or over 320 (a tablet)', () => {
    expect(demoHeight(667)).toBe(200); // iPhone SE
    expect(demoHeight(480)).toBe(DEMO.min);
    expect(demoHeight(1334)).toBe(DEMO.max);
    expect(demoHeight(2000)).toBe(DEMO.max);
  });

  it('does not shrink as the window gets taller', () => {
    let last = 0;
    for (let h = 400; h <= 1400; h += 20) {
      const now = demoHeight(h);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
  });

  it('gives the smallest box when the window has no usable height', () => {
    [undefined, null, 0, -5, NaN, Infinity, '800'].forEach((h) => expect(demoHeight(h)).toBe(DEMO.min));
  });
});

describe('the safe areas', () => {
  it('the header starts below the notch, plus 8', () => {
    expect(headerTop(47)).toBe(55);
    expect(headerTop(0)).toBe(8);
    expect(headerTop(undefined)).toBe(8);
    expect(headerTop(-3)).toBe(8);
  });

  it('the pill sits above the home indicator, and never closer than 16 + 8 to the edge', () => {
    expect(pillBottom(34)).toBe(42);
    expect(pillBottom(0)).toBe(24);
    expect(pillBottom(8)).toBe(24);
    expect(pillBottom(undefined)).toBe(24);
    [0, 8, 16, 21, 34, 48].forEach((b) => expect(pillBottom(b)).toBeGreaterThan(b));
  });

  it('the scroll area ends above the pill, with 16 to spare', () => {
    expect(scrollBottomPadding(34)).toBe(pillBottom(34) + PILL.height + 16);
    expect(scrollBottomPadding(0)).toBe(24 + 72 + 16);
    [0, 21, 34].forEach((b) => expect(scrollBottomPadding(b)).toBeGreaterThanOrEqual(pillBottom(b) + PILL.height + SPACE.md));
  });
});
