// The Zown logo at the top of Home. The square logo picture is mostly empty space, so in a 36-point box the word came out about 34 points
// wide. Home draws the cropped wordmark instead, in a box with the picture's own shape, so the word fills the width.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const hq = fs.readFileSync(path.join(root, 'app', 'hq.jsx'), 'utf8');
const block = hq.slice(hq.indexOf('{/* Zown logo */}'), hq.indexOf('{/* Header row */}'));

describe('the logo on Home', () => {
  it('draws the cropped wordmark, not the square logo picture', () => {
    expect(block).toContain("require('@/assets/branding/zown-wordmark.png')");
    expect(block).not.toContain('zown-logo-512');
  });

  it('is at least 120 points wide, in a box shaped like the picture', () => {
    const style = block.match(/style=\{\{ width: (\d+), height: (\d+) \}\}/);
    expect(style).not.toBeNull();
    const width = Number(style[1]);
    const height = Number(style[2]);
    const png = fs.readFileSync(path.join(root, 'assets', 'branding', 'zown-wordmark.png'));
    const pictureRatio = png.readUInt32BE(16) / png.readUInt32BE(20);
    expect(width).toBeGreaterThanOrEqual(120);
    expect(Math.abs(width / height - pictureRatio)).toBeLessThan(0.15);
  });

  it('keeps the logo contained, so it is not stretched', () => {
    expect(block).toContain('resizeMode="contain"');
  });
});
