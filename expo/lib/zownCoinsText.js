// lib/zownCoinsText.js
//
// What the screens say about Zown Coins (lib/zownCoins.js has the rules): the Plans screen, the Battle Pass tiers and the alerts. App only.
import { COIN_NAME, COIN_NAME_PLURAL } from './zownCoins';

export const COINS_TITLE = COIN_NAME_PLURAL;
export const COINS_INTRO = "Earn coins by claiming Battle Pass tiers, then swap them for AI messages. They are used like a message pack: after your plan's messages for the month run out, and they never expire. Coins are not paid for workouts, cannot be bought and cannot be cashed out.";

/** '1 Zown Coin', '3 Zown Coins'. */
export const coinsLabel = (n) => `${n} ${n === 1 ? COIN_NAME : COIN_NAME_PLURAL}`;

/** How many coins the person has, for the line on the Plans screen and My Rewards. */
export const coinBalanceLine = (n) => `You have ${coinsLabel(n)}`;

/** The tag on a Battle Pass tier that pays coins: '+1 coin'. Null for a tier that pays none. */
export const tierCoinTag = (coins) => (coins > 0 ? `+${coins} ${coins === 1 ? 'coin' : 'coins'}` : null);

/** What a pack on the Plans screen says it costs in coins: 'Use 3 coins'. */
export const coinButtonLabel = (coins) => `Use ${coins} ${coins === 1 ? 'coin' : 'coins'}`;

/** The alert after a tier that paid coins was claimed. */
export const coinClaimAlert = (coins) => ({
  title: 'Tier Claimed',
  message: `+${coinsLabel(coins)} added. Swap coins for AI messages under Plans.`,
});

/** The alert after a swap, for the answer the store gives. Null when there is nothing to say (a second tap while the first is on its way). */
export function redeemAlert(status, pack) {
  switch (status) {
    case 'redeemed':
      return {
        title: 'Messages Added',
        message: `${pack.messages} bonus AI messages are added for ${coinsLabel(pack.coins)}. They are used when your plan's messages for the month run out.`,
      };
    case 'not-enough': return { title: 'Not Enough Coins', message: `${pack.messages} messages cost ${coinsLabel(pack.coins)}. Claim more Battle Pass tiers to earn them.` };
    case 'failed': return { title: 'Could Not Swap', message: 'The coins could not be swapped. Check your connection and try again.' };
    default: return null;
  }
}
