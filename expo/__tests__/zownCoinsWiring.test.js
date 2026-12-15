// Zown Coins are held together by pieces in different places: the claim that pays them, the function that spends them, the rules that keep
// the balance out of the phone's reach, and the screens that show them. Each reads a source file, because these need more around them than a
// test can give. (The rules themselves are tried against the Firestore emulator by rules-tests/users.test.js, which runs in CI: coins live in
// the premiumRewards document, which is already server-write-only.)
const fs = require('fs');
const path = require('path');

const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');
const index = read('functions', 'src', 'index.js');
const rules = read('firestore.rules');
const between = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to));

describe('the redeemCoins function', () => {
  const fn = between(index, 'export const redeemCoins', '// The person\'s invite code');

  it('is exported, and signs the person in first', () => {
    expect(index).toMatch(/export const redeemCoins = onCall\(/);
    expect(fn).toMatch(/const uid = requireAuth\(req\.auth\);/);
  });

  it('takes the person from the sign-in and only the pack from the request, never a person or an amount', () => {
    expect(fn).toMatch(/redeemCoinsFor\(\{ db: getFirestore\(\), uid, packId \}\)/);
    expect(fn).toMatch(/const packId = req\.data && req\.data\.packId;/);
    expect(fn).not.toMatch(/req\.data\.uid|req\.data\.coins|req\.data\.amount|req\.data\.messages|req\.data\.cost/);
  });

  it('turns a pack coins do not buy away as an invalid argument, and returns every other answer', () => {
    expect(fn).toMatch(/if \(result\.status === 'invalid'\) throw new HttpsError\('invalid-argument'/);
    expect(fn).toMatch(/return result;/);
  });

  it('uses the swap logic from its own file', () => {
    expect(index).toMatch(/import \{ redeemCoins as redeemCoinsFor \} from '\.\/coinRedeem\.js';/);
  });
});

describe('paying coins', () => {
  const unlocks = read('functions', 'src', 'unlocks.js');
  it('is done inside the claim of the tier, in its transaction, and only from the server\'s own list of what a tier pays', () => {
    const body = unlocks.slice(unlocks.indexOf('export async function claimTier'));
    expect(body).toMatch(/const coins = coinsForTier\(tier\);/);
    expect(body).toMatch(/db\.runTransaction/);
    expect(body).toMatch(/tx\.set\(rewardsRef, \{ coins: count\(have\.coins\) \+ coins/);
    expect(unlocks).toMatch(/import \{ coinsForTier \} from '\.\/zownCoins\.js';/);
  });

  it('is not done by any other function: nothing but claimTier and the swap writes coins', () => {
    const writers = ['premiumPass.js', 'aiQuota.js', 'rewardsWallet.js', 'referrals.js', 'xpLedger.js'];
    writers.forEach((file) => expect(read('functions', 'src', file)).not.toMatch(/\bcoins\b\s*:/));
    expect(index).not.toMatch(/coins\s*:\s*(?:count|\d)/);
  });
});

describe('keeping coins out of the phone\'s reach', () => {
  it('keeps them in the rewards document, which the person can read and cannot write', () => {
    expect(rules).toMatch(/!\(docId in \[[^\]]*'premiumRewards'[^\]]*\]\)/);
    expect(read('functions', 'src', 'coinRedeem.js')).toMatch(/rewardsPath\(uid\)/);
  });

  it('is followed by the phone from that same document, and never written by it', () => {
    expect(read('services', 'progressSync.js')).toMatch(/follow\(uid, \['data', 'premiumRewards'\]/);
    const writers = ['store/premiumStore.js', 'app/paywall.jsx', 'app/rewards.jsx', 'app/battlepass.jsx'];
    writers.forEach((file) => expect(read(...file.split('/'))).not.toMatch(/setDoc|updateDoc|addDoc/));
  });
});

describe('the screens', () => {
  it('show coins on the Plans screen below the message packs, where they are swapped for a pack', () => {
    const paywall = read('app', 'paywall.jsx');
    expect(paywall).toMatch(/COIN_PACKS\.map\(/);
    expect(paywall).toMatch(/redeemCoins\(pack\.id\)/);
    expect(paywall).toMatch(/testID="coin-packs"/);
  });

  it('show the tag and say the coins on the Battle Pass, from the same list the server pays from', () => {
    const pass = read('app', 'battlepass.jsx');
    expect(pass).toMatch(/import \{ coinsForTier \} from '@\/lib\/zownCoins';/);
    expect(pass).toMatch(/tierCoinTag\(coinsForTier\(tier\.t\)\)/);
  });

  it('do not take a coin amount or a price from anywhere but lib/zownCoins.js', () => {
    ['app/paywall.jsx', 'app/battlepass.jsx', 'app/rewards.jsx', 'store/premiumStore.js'].forEach((file) => {
      expect(read(...file.split('/'))).not.toMatch(/coins:\s*[1-9]/);
    });
  });
});

describe('what is not built', () => {
  it('has no way to buy coins, and no coins for a workout: nothing that finishes a workout touches them', () => {
    ['store/workoutStore.js', 'services/purchases.js', 'functions/src/xpLedger.js'].forEach((file) => {
      expect(read(...file.split('/'))).not.toMatch(/zownCoins|redeemCoins|coinsForTier/);
    });
  });
});

describe('the docs', () => {
  const doc = read('docs', 'DEVICE_CHECKS.md');

  it('have a section for Zown Coins, with the order to deploy in and what they do not do', () => {
    expect(doc).toMatch(/## Zown Coins: earned on the Battle Pass, spent on AI messages/);
    expect(doc).toMatch(/firebase deploy --only functions:claimBattlePassTier,functions:redeemCoins --project zown-3c512/);
    expect(doc).toMatch(/\*\*Things this does not do\*\*/);
  });
});
