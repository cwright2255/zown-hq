// lib/zownCoins.js: what Zown Coins are worth, which Battle Pass tiers pay them and what they buy.
import {
  COINS_ON_THE_PASS, COIN_NAME, COIN_NAME_PLURAL, COIN_PACKS, COIN_REWARDS, coinPackById, coinsForTier,
} from '../lib/zownCoins';
import { MESSAGE_PACKS } from '../lib/messagePacks';

describe('the tiers that pay coins', () => {
  it('are every fifth tier from 5 to 100, in order', () => {
    expect(COIN_REWARDS.map((r) => r.tier)).toEqual(Array.from({ length: 20 }, (_, i) => (i + 1) * 5));
  });

  it('pay a coin, two on every 25th tier and five on the last', () => {
    COIN_REWARDS.forEach((r) => {
      const expected = r.tier === 100 ? 5 : r.tier % 25 === 0 ? 2 : 1;
      expect(r.coins).toBe(expected);
    });
  });

  it('add up to the 27 coins the whole pass pays', () => {
    expect(COINS_ON_THE_PASS).toBe(27);
    expect(COIN_REWARDS.reduce((sum, r) => sum + r.coins, 0)).toBe(27);
  });

  it('are the answer of coinsForTier, which is 0 for any tier that pays nothing and for anything that is not a tier', () => {
    expect(coinsForTier(5)).toBe(1);
    expect(coinsForTier(25)).toBe(2);
    expect(coinsForTier(100)).toBe(5);
    [0, 1, 4, 6, 99, 101, -5, 5.5, '5', null, undefined, NaN, {}, []].forEach((tier) => expect(coinsForTier(tier)).toBe(0));
  });

  it('cannot be changed from outside the list', () => {
    expect(Object.isFrozen(COIN_REWARDS)).toBe(true);
    expect(Object.isFrozen(COIN_REWARDS[0])).toBe(true);
  });
});

describe('the packs coins buy', () => {
  it('are the same packs as the standard ones in the store, with the same ids and sizes', () => {
    expect(COIN_PACKS.map(({ id, messages }) => ({ id, messages }))).toEqual(MESSAGE_PACKS.map(({ id, messages }) => ({ id, messages })));
  });

  it('cost a coin for each dollar of the standard price: $3, $10 and $20', () => {
    expect(COIN_PACKS.map((p) => p.coins)).toEqual([3, 10, 20]);
  });

  it('give a bigger pack a better rate than a smaller one', () => {
    const rate = (p) => p.coins / p.messages;
    expect(rate(COIN_PACKS[1])).toBeLessThan(rate(COIN_PACKS[0]));
    expect(rate(COIN_PACKS[2])).toBeLessThan(rate(COIN_PACKS[1]));
  });

  it('can be looked up by id, and the member packs are not among them', () => {
    expect(coinPackById('messages_100')).toEqual({ id: 'messages_100', messages: 100, coins: 10 });
    ['messages_100_member', 'messages_999', '', null, undefined, 100].forEach((id) => expect(coinPackById(id)).toBeNull());
  });

  it('are the first thing a person can afford on the pass: the smallest pack costs no more than the first coins paid by tier 15', () => {
    const upTo15 = COIN_REWARDS.filter((r) => r.tier <= 15).reduce((sum, r) => sum + r.coins, 0);
    expect(upTo15).toBeGreaterThanOrEqual(COIN_PACKS[0].coins);
  });
});

describe('the name', () => {
  it('is Zown Coin, and Zown Coins for more than one', () => {
    expect(COIN_NAME).toBe('Zown Coin');
    expect(COIN_NAME_PLURAL).toBe('Zown Coins');
  });
});
