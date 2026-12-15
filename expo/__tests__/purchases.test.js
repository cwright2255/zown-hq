// Buying a plan (services/purchases.js). Stage 1 has no store connection: this says so, and the plans screen shows "Coming soon".
// When RevenueCat is connected these change, and so should this.
import { MESSAGE_PACKS_ENABLED, PURCHASES_ENABLED, purchaseMessagePack, purchasePlan } from '../services/purchases';

describe('buying a plan before the store is connected', () => {
  it('is switched off', () => {
    expect(PURCHASES_ENABLED).toBe(false);
  });

  it('buys nothing, and says subscriptions are not open yet', async () => {
    expect(await purchasePlan('pro')).toEqual({ ok: false, error: 'Subscriptions are not open yet.' });
    expect(await purchasePlan('legend')).toEqual({ ok: false, error: 'Subscriptions are not open yet.' });
  });
});

describe('buying a message pack before the store is connected', () => {
  it('has its own switch, which is off, apart from the one for the plans', () => {
    expect(MESSAGE_PACKS_ENABLED).toBe(false);
    expect(MESSAGE_PACKS_ENABLED).not.toBe(undefined);
  });

  it('buys nothing, and says packs are not open yet', async () => {
    expect(await purchaseMessagePack('messages_25')).toEqual({ ok: false, error: 'Message packs are not open yet.' });
    expect(await purchaseMessagePack('messages_250')).toEqual({ ok: false, error: 'Message packs are not open yet.' });
  });
});
