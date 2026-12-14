// The Zown logo at the top of the main screens. The square logo picture is mostly empty space, so drawn in a 36-point box the word came out
// about 34 points wide. Every main screen now draws the cropped wordmark through one component, at one size: 88 points wide, since 140 was too big next
// to the logos at the top of other apps (about 75 wide and 24 high).
import React from 'react';
import { Image, StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import ZownLogo, { LOGO_WIDTH, LOGO_HEIGHT } from '../components/ZownLogo';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// The tab screens of the four bottom bars (Workouts, Nutrition, Health, Profile sets) and Home that show the logo above their title.
const SCREENS = [
  'app/hq.jsx', 'app/workouts.jsx', 'app/shop.jsx', 'app/profile.jsx', 'app/health.jsx', 'app/progress.jsx', 'app/analytics.jsx',
  'app/battlepass.jsx', 'app/running/program/index.jsx', 'app/recipes.jsx', 'app/challenges.jsx', 'app/social.jsx',
];

function sourceFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...sourceFiles(rel));
    else if (/\.(jsx?|tsx?)$/.test(entry.name)) out.push(rel);
  }
  return out;
}

describe('the logo component', () => {
  it('draws the cropped wordmark, between 64 and 100 points wide, in a box shaped like the picture', () => {
    const { UNSAFE_getByType } = render(<ZownLogo />);
    const style = StyleSheet.flatten(UNSAFE_getByType(Image).props.style);
    expect(style.width).toBe(LOGO_WIDTH);
    expect(style.height).toBe(LOGO_HEIGHT);
    const png = fs.readFileSync(path.join(root, 'assets', 'branding', 'zown-wordmark.png'));
    const pictureRatio = png.readUInt32BE(16) / png.readUInt32BE(20);
    // More than the 34 points the square picture gave, and less than the 140 that was too big.
    expect(LOGO_WIDTH).toBeGreaterThanOrEqual(64);
    expect(LOGO_WIDTH).toBeLessThanOrEqual(100);
    expect(LOGO_WIDTH).toBe(88);
    expect(LOGO_HEIGHT).toBe(22);
    expect(Math.abs(LOGO_WIDTH / LOGO_HEIGHT - pictureRatio)).toBeLessThan(0.15);
    expect(UNSAFE_getByType(Image).props.resizeMode).toBe('contain');
  });

  it('can be drawn at another width without changing its shape', () => {
    const { UNSAFE_getByType } = render(<ZownLogo width={112} />);
    const style = StyleSheet.flatten(UNSAFE_getByType(Image).props.style);
    expect(style).toEqual({ width: 112, height: 28 });
  });

  it('is read out only when it is given a label, since the title under it says where you are on the main screens', () => {
    const plain = render(<ZownLogo />).UNSAFE_getByType(Image).props;
    expect(plain.accessible).toBeUndefined();
    expect(plain.accessibilityLabel).toBeUndefined();
    const labelled = render(<ZownLogo label="Zown HQ" />).UNSAFE_getByType(Image).props;
    expect(labelled.accessible).toBe(true);
    expect(labelled.accessibilityRole).toBe('image');
    expect(labelled.accessibilityLabel).toBe('Zown HQ');
  });

  it('uses the wordmark picture and not the square logo', () => {
    const source = read('components/ZownLogo.jsx');
    expect(source).toContain("require('@/assets/branding/zown-wordmark.png')");
    expect(source).not.toContain('zown-logo-512');
  });
});

describe('the logo across the app', () => {
  it('is not drawn from the square logo picture anywhere', () => {
    const drawing = [...sourceFiles('app'), ...sourceFiles('components')].filter((file) => read(file).includes('zown-logo-512'));
    expect(drawing).toEqual([]);
  });

  it.each(SCREENS)('%s shows the logo through the component, with no logo of its own', (file) => {
    const source = read(file);
    expect(source).toContain("import ZownLogo from '@/components/ZownLogo';");
    expect(source).toMatch(/<ZownLogo\b/);
    expect(source).not.toMatch(/branding\/zown-/);
    expect(source).not.toMatch(/\blogoRow\b/);
  });
});

// Where the app's name used to be typed as text. A logo standing in for the name is read out as the name, as the text was.
const NAME_AS_LOGO = [
  ['app/auth/register.jsx', 'Zown HQ'],
  ['app/auth/forgot-password.jsx', 'Zown HQ'],
  ['app/onboarding.jsx', 'Zown'],
];

describe('the logo where the name was text', () => {
  it.each(NAME_AS_LOGO)('%s draws the logo, labelled "%s", and no longer types the name', (file, label) => {
    const source = read(file);
    expect(source).toContain("import ZownLogo from '@/components/ZownLogo';");
    expect(source).toContain(`label="${label}"`);
    expect(source).not.toMatch(/<Text[^>]*>\s*ZOWN( HQ)?\s*<\/Text>/);
  });
});
