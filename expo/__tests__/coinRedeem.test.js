// Zown Coins spent on a message pack, decided on the server (functions/src/coinRedeem.js). These run the real logic against a small stand-in for
// Firestore in which transactions run one at a time and commit all at once, as in the real database.
import { redeemCoins } from '../functions/src/coinRedeem';
import { COIN_PACKS } from '../functions/src/zownCoins';

function makeDb(seed = {}) {
  const docs = new Map(Object.entries(seed));
  let queue = Promise.resolve();
  const ref = (path) => ({ path, get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }) });
  return {
    docs,
    doc: ref,
    runTransaction: (fn) => {
      const run = queue.then(async () => {
        const writes = [];
        const result = await fn({
          get: async (r) => r.get(),
          set: (r, data, opts) => writes.push([r.path, opts && opts.merge ? { ...docs.get(r.path), ...data } : data]),
        });
        writes.forEach(([path, data]) => docs.set(path, data));
        return result;
      });
      queue = run.catch(() => {});
      return run;
    },
  };
}

const NOW = new Date('2026-12-15T15:00:00.000Z');
const WALLET = 'users/alice/data/premiumRewards';
const redeem = (db, packId, uid = 'alice') => redeemCoins({ db, uid, packId, now: NOW });
const snapshot = (db) => JSON.stringify([...db.docs.entries()]);

describe('swapping coins for a pack', () => {
  it('takes the coins and adds the pack\'s messages, each in its own field of the rewards document', async () => {
    const db = makeDb({ [WALLET]: { coins: 12, aiMessages: 5 } });
    const result = await redeem(db, 'messages_100');
    expect(result).toEqual({ status: 'redeemed', coins: 2, aiMessages: 105, messages: 100, spent: 10 });
    expect(db.docs.get(WALLET)).toEqual({ coins: 2, aiMessages: 105, updatedAt: NOW.toISOString() });
  });

  it('works for each of the three packs at its own cost', async () => {
    for (const pack of COIN_PACKS) {
      const db = makeDb({ [WALLET]: { coins: 30 } });
      // eslint-disable-next-line no-await-in-loop
      const result = await redeem(db, pack.id);
      expect(result).toMatchObject({ status: 'redeemed', coins: 30 - pack.coins, aiMessages: pack.messages, messages: pack.messages, spent: pack.coins });
    }
  });

  it('spends the last coins exactly, down to none', async () => {
    const db = makeDb({ [WALLET]: { coins: 3 } });
    expect(await redeem(db, 'messages_25')).toMatchObject({ status: 'redeemed', coins: 0, aiMessages: 25 });
    expect(db.docs.get(WALLET).coins).toBe(0);
  });

  it('leaves everything else in the rewards document alone', async () => {
    const claims = { 5: { at: 'x', kind: 'aiMessages', amount: 25 } };
    const db = makeDb({ [WALLET]: { coins: 5, scanCredits: 2, claims } });
    await redeem(db, 'messages_25');
    expect(db.docs.get(WALLET)).toEqual({ coins: 2, aiMessages: 25, scanCredits: 2, claims, updatedAt: NOW.toISOString() });
  });

  it('starts the messages from nothing when there are none yet', async () => {
    const db = makeDb({ [WALLET]: { coins: 3 } });
    expect((await redeem(db, 'messages_25')).aiMessages).toBe(25);
  });

  it('works on the person\'s own document only', async () => {
    const db = makeDb({ [WALLET]: { coins: 3 }, 'users/bob/data/premiumRewards': { coins: 50, aiMessages: 7 } });
    await redeem(db, 'messages_25');
    expect(db.docs.get('users/bob/data/premiumRewards')).toEqual({ coins: 50, aiMessages: 7 });
    const other = makeDb({ [WALLET]: { coins: 3 } });
    expect(await redeem(other, 'messages_25', 'carol')).toMatchObject({ status: 'not-enough', coins: 0 });
  });
});

describe('not having enough coins', () => {
  it('changes nothing and says how many the person has', async () => {
    const db = makeDb({ [WALLET]: { coins: 2, aiMessages: 4 } });
    const before = snapshot(db);
    expect(await redeem(db, 'messages_25')).toEqual({ status: 'not-enough', coins: 2 });
    expect(snapshot(db)).toBe(before);
  });

  it('is the answer one coin short of a pack', async () => {
    const db = makeDb({ [WALLET]: { coins: 19 } });
    expect(await redeem(db, 'messages_250')).toEqual({ status: 'not-enough', coins: 19 });
  });

  it('is the answer with no rewards document at all, and none is made', async () => {
    const db = makeDb();
    expect(await redeem(db, 'messages_25')).toEqual({ status: 'not-enough', coins: 0 });
    expect(db.docs.size).toBe(0);
  });

  it('does not believe a balance that is not a whole number of coins', async () => {
    for (const coins of [-5, 2.9, '50', null, NaN, Infinity, {}, [], true]) { // none of them is 3 or more whole coins
      const db = makeDb({ [WALLET]: { coins } });
      const before = snapshot(db);
      // eslint-disable-next-line no-await-in-loop
      const result = await redeem(db, 'messages_25');
      expect(result.status).toBe('not-enough');
      expect(snapshot(db)).toBe(before);
    }
  });

  it('counts a balance with cents as the whole coins it holds', async () => {
    const db = makeDb({ [WALLET]: { coins: 3.9 } });
    expect(await redeem(db, 'messages_25')).toMatchObject({ status: 'redeemed', coins: 0 });
  });
});

describe('a pack that coins do not buy', () => {
  it('is turned away as invalid, and nothing is read or changed', async () => {
    const db = makeDb({ [WALLET]: { coins: 100 } });
    const before = snapshot(db);
    for (const packId of ['messages_25_member', 'messages_999', '', 'MESSAGES_25', null, undefined, 25, {}, ['messages_25']]) {
      // eslint-disable-next-line no-await-in-loop
      expect(await redeem(db, packId)).toEqual({ status: 'invalid' });
    }
    expect(snapshot(db)).toBe(before);
  });
});

describe('spending coins more than once', () => {
  it('takes the cost each time, and stops when the coins run out', async () => {
    const db = makeDb({ [WALLET]: { coins: 7 } });
    expect(await redeem(db, 'messages_25')).toMatchObject({ status: 'redeemed', coins: 4, aiMessages: 25 });
    expect(await redeem(db, 'messages_25')).toMatchObject({ status: 'redeemed', coins: 1, aiMessages: 50 });
    expect(await redeem(db, 'messages_25')).toEqual({ status: 'not-enough', coins: 1 });
    expect(db.docs.get(WALLET)).toMatchObject({ coins: 1, aiMessages: 50 });
  });

  it('cannot spend the same coins twice when two swaps arrive together', async () => {
    const db = makeDb({ [WALLET]: { coins: 3 } });
    const results = await Promise.all([redeem(db, 'messages_25'), redeem(db, 'messages_25')]);
    expect(results.map((r) => r.status).sort()).toEqual(['not-enough', 'redeemed']);
    expect(db.docs.get(WALLET)).toMatchObject({ coins: 0, aiMessages: 25 });
  });
});
