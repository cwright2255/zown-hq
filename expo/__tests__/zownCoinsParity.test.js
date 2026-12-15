// The Zown Coins rules are used by the app (lib/zownCoins.js) and by the Cloud Functions that pay and spend them (functions/src/zownCoins.js).
// A deployed function cannot import from the app, so the function has a copy. They have to be the same file, or the phone would show a tier
// paying coins the server does not pay, or a pack at a price the server does not charge.
const fs = require('fs');
const path = require('path');

const read = (relative) => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');

describe('the Zown Coins rules in the app and in the functions', () => {
  it('are the same file', () => {
    expect(read('functions/src/zownCoins.js')).toBe(read('lib/zownCoins.js'));
  });

  it('use nothing from outside themselves, so the copy can run on its own', () => {
    expect(read('lib/zownCoins.js')).not.toMatch(/^\s*import\s/m);
    expect(read('lib/zownCoins.js')).not.toMatch(/\brequire\(/);
  });

  it('give the same answers when loaded from both places', () => {
    const app = require('../lib/zownCoins');
    const server = require('../functions/src/zownCoins');
    expect(Object.keys(server).sort()).toEqual(Object.keys(app).sort());
    expect(server.COIN_REWARDS).toEqual(app.COIN_REWARDS);
    expect(server.COIN_PACKS).toEqual(app.COIN_PACKS);
    for (let tier = 0; tier <= 101; tier += 1) expect(server.coinsForTier(tier)).toBe(app.coinsForTier(tier));
  });
});
