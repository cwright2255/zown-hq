// lib/zownCoinsText.js: what the screens say about Zown Coins.
import {
  COINS_INTRO, COINS_TITLE, coinBalanceLine, coinButtonLabel, coinClaimAlert, coinsLabel, redeemAlert, tierCoinTag,
} from '../lib/zownCoinsText';

const PACK = { id: 'messages_25', messages: 25, coins: 3 };

describe('how coins are written', () => {
  it('says Zown Coin for one and Zown Coins for any other number, nought included', () => {
    expect(coinsLabel(1)).toBe('1 Zown Coin');
    expect(coinsLabel(2)).toBe('2 Zown Coins');
    expect(coinsLabel(0)).toBe('0 Zown Coins');
    expect(coinBalanceLine(1)).toBe('You have 1 Zown Coin');
    expect(coinBalanceLine(12)).toBe('You have 12 Zown Coins');
  });

  it('tags a tier that pays coins, and gives nothing for one that pays none', () => {
    expect(tierCoinTag(1)).toBe('+1 coin');
    expect(tierCoinTag(5)).toBe('+5 coins');
    expect(tierCoinTag(0)).toBeNull();
  });

  it('puts the cost on the button of a pack', () => {
    expect(coinButtonLabel(3)).toBe('Use 3 coins');
    expect(coinButtonLabel(1)).toBe('Use 1 coin');
  });

  it('titles the section Zown Coins', () => {
    expect(COINS_TITLE).toBe('Zown Coins');
  });
});

describe('what the Plans screen promises', () => {
  it('says how coins are earned, what they buy and when the messages are used', () => {
    expect(COINS_INTRO).toMatch(/Battle Pass/);
    expect(COINS_INTRO).toMatch(/AI messages/);
    expect(COINS_INTRO).toMatch(/after your plan's messages for the month run out/);
    expect(COINS_INTRO).toMatch(/never expire/);
  });

  it('says what coins are not: paid for workouts, bought or cashed out', () => {
    expect(COINS_INTRO).toMatch(/not paid for workouts/);
    expect(COINS_INTRO).toMatch(/cannot be bought/);
    expect(COINS_INTRO).toMatch(/cannot be cashed out/);
  });

  it('writes no price and no dollar sign', () => {
    expect(COINS_INTRO).not.toMatch(/[$€£]|USD/);
  });
});

describe('the alerts', () => {
  it('says how many coins a claimed tier paid, and where to spend them', () => {
    expect(coinClaimAlert(1)).toEqual({ title: 'Tier Claimed', message: '+1 Zown Coin added. Swap coins for AI messages under Plans.' });
    expect(coinClaimAlert(5).message).toBe('+5 Zown Coins added. Swap coins for AI messages under Plans.');
  });

  it('says what a swap gave and cost, and when the messages are used', () => {
    expect(redeemAlert('redeemed', PACK)).toEqual({
      title: 'Messages Added',
      message: "25 bonus AI messages are added for 3 Zown Coins. They are used when your plan's messages for the month run out.",
    });
  });

  it('says what a pack costs when there are not enough coins', () => {
    expect(redeemAlert('not-enough', PACK)).toEqual({ title: 'Not Enough Coins', message: '25 messages cost 3 Zown Coins. Claim more Battle Pass tiers to earn them.' });
  });

  it('says so when the swap could not be made', () => {
    expect(redeemAlert('failed', PACK)).toEqual({ title: 'Could Not Swap', message: 'The coins could not be swapped. Check your connection and try again.' });
  });

  it('says nothing when a second tap waits for the first, or for an answer it does not know', () => {
    expect(redeemAlert('busy', PACK)).toBeNull();
    expect(redeemAlert('whatever', PACK)).toBeNull();
    expect(redeemAlert(undefined, PACK)).toBeNull();
  });
});
