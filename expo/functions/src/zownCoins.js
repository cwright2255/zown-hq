// lib/zownCoins.js
//
// Zown Coins: credit inside the app that is earned on the free side of the Battle Pass and spent on AI messages. Nothing else.
//
//   Earned     a coin reward sits on some tiers (COIN_REWARDS below). It is paid by the server when the tier is claimed, once, and only
//              once the level in the person's XP ledger has reached the tier (functions/src/unlocks.js claimTier). A finished workout earns none.
//   Spent      on a message pack: the person swaps coins for the same number of bonus AI messages the store pack would add (COIN_PACKS below),
//              by the server (functions/src/coinRedeem.js). The bonus messages go where packs and the Premium Pass put theirs and are used the
//              same way: only after the plan's messages for the month run out, and they never expire.
//   Kept       in the person's rewards document, users/{uid}/data/premiumRewards, field `coins`, which only the functions write (firestore.rules).
//   Not        sold, not cashed out, not paid for a workout, and not spent on anything physical (gear and the Fit Box stay in dollars on the web store).
//
// One coin is worth one dollar at the standard price of a message pack. The price of a pack is set in the store (it is not written anywhere in
// the app), so COIN_PACKS below has to be kept in step with it: change the coin cost of a pack here if the store price of it changes.
//
// This file is used by the app AND by the Cloud Functions (functions/src/zownCoins.js is an exact copy: a deployed function cannot import from
// the app, and __tests__/zownCoinsParity.test.js makes sure the two never differ). So it must stay free of imports.

export const COIN_NAME = 'Zown Coin';
export const COIN_NAME_PLURAL = 'Zown Coins';

// tier -> coins. Every fifth tier pays one coin, every 25th two, and the last one five: 27 coins on the whole pass, about $27 of messages.
const SCHEDULE = [
  [5, 1], [10, 1], [15, 1], [20, 1],
  [25, 2],
  [30, 1], [35, 1], [40, 1], [45, 1],
  [50, 2],
  [55, 1], [60, 1], [65, 1], [70, 1],
  [75, 2],
  [80, 1], [85, 1], [90, 1], [95, 1],
  [100, 5],
];

/** The tiers that pay coins, in order: { tier, coins }. */
export const COIN_REWARDS = Object.freeze(SCHEDULE.map(([tier, coins]) => Object.freeze({ tier, coins })));

/** How many coins the whole Battle Pass pays. */
export const COINS_ON_THE_PASS = COIN_REWARDS.reduce((sum, r) => sum + r.coins, 0);

/** The coins a tier pays when it is claimed (0 for a tier that pays none, and for anything that is not a tier). */
export const coinsForTier = (tier) => {
  const found = COIN_REWARDS.find((r) => r.tier === tier);
  return found ? found.coins : 0;
};

// The packs coins can be spent on: the same ids and sizes as the standard store packs (lib/messagePacks.js; __tests__/zownCoins.test.js checks
// they match), and what each costs in coins, one coin to the dollar of the pack's standard price: $3, $10 and $20.
export const COIN_PACKS = Object.freeze([
  Object.freeze({ id: 'messages_25', messages: 25, coins: 3 }),
  Object.freeze({ id: 'messages_100', messages: 100, coins: 10 }),
  Object.freeze({ id: 'messages_250', messages: 250, coins: 20 }),
]);

/** The coin pack with this id, or null. */
export const coinPackById = (id) => COIN_PACKS.find((pack) => pack.id === id) || null;
