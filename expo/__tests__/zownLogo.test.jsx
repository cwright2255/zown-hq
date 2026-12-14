// The Zown logo at the top of the main screens. The square logo picture is mostly empty space, so drawn in a 36-point box the word came out
// about 34 points wide. Every main screen now draws the cropped wordmark through one component, at one size.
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
  it('draws the cropped wordmark, at least 120 points wide, in a box shaped like the picture', () => {
    const { UNSAFE_getByType } = render(<ZownLogo />);
    const style = StyleSheet.flatten(UNSAFE_getByType(Image).props.style);
    expect(style.width).toBe(LOGO_WIDTH);
    expect(style.height).toBe(LOGO_HEIGHT);
    const png = fs.readFileSync(path.join(root, 'assets', 'branding', 'zown-wordmark.png'));
    const pictureRatio = png.readUInt32BE(16) / png.readUInt32BE(20);
    expect(LOGO_WIDTH).toBeGreaterThanOrEqual(120);
    expect(Math.abs(LOGO_WIDTH / LOGO_HEIGHT - pictureRatio)).toBeLessThan(0.15);
    expect(UNSAFE_getByType(Image).props.resizeMode).toBe('contain');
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
