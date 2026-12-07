// Where the floating bottom navigation sits and how much room it takes (lib/bottomNavigationLayout.js), and that the bar itself is built from it.
import {
  NAV_BOTTOM_OFFSET, NAV_BAR_HEIGHT, NAV_BADGE_RISE, NAV_GAP, navBottomOffset, navTop, navClearance,
} from '../lib/bottomNavigationLayout';
import { showsBottomNavigation } from '../lib/bottomNavigationRoutes';

describe('navBottomOffset', () => {
  it('is 28 on an iPhone and 16 anywhere else', () => {
    expect(navBottomOffset('ios')).toBe(28);
    expect(navBottomOffset('android')).toBe(16);
    expect(navBottomOffset('web')).toBe(16);
    expect(navBottomOffset(undefined)).toBe(16);
    expect(NAV_BOTTOM_OFFSET).toEqual({ ios: 28, other: 16 });
  });
});

describe('navTop and navClearance', () => {
  it('the top of the navigation is its offset, its bar and the middle button that sticks out', () => {
    expect(navTop('ios')).toBe(28 + NAV_BAR_HEIGHT + NAV_BADGE_RISE);
    expect(navTop('android')).toBe(16 + NAV_BAR_HEIGHT + NAV_BADGE_RISE);
  });

  it('a bar that stands on it starts above that, with a gap', () => {
    expect(navClearance('ios')).toBe(navTop('ios') + NAV_GAP);
    expect(navClearance('android')).toBe(navTop('android') + NAV_GAP);
    expect(navClearance('ios')).toBe(112);
    expect(navClearance('android')).toBe(100);
    ['ios', 'android', 'web'].forEach((os) => expect(navClearance(os)).toBeGreaterThan(navTop(os)));
  });
});

describe('the recipe page shows the navigation, so its bar has to stand above it', () => {
  it('is on for a recipe and for the recipes list', () => {
    expect(showsBottomNavigation('/recipe/r5')).toBe(true);
    expect(showsBottomNavigation('/recipes')).toBe(true);
  });
});
