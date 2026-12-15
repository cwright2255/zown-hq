// lib/messagePacks.js
//
// The message packs on the plans screen (app/paywall.jsx): a person whose AI messages for the day are used up can add more. A pack adds
// bonus messages to the same place the Premium Pass puts them (users/{uid}/data/premiumRewards, `aiMessages`), and the server already spends those
// the way the screen says: only when the day's own messages run out, and they do not expire (functions/src/aiQuota.js). They work for
// every plan.
//
// The sizes below are the one place to change what is offered. The price is not here and is not written anywhere in the app: a price
// comes from the store (App Store Connect, through RevenueCat) in the person's own currency, and the purchase that shows it is part of
// services/purchases.js (MESSAGE_PACKS_ENABLED). `id` is the product id to make in the store for each pack.
export const MESSAGE_PACKS = Object.freeze([
  Object.freeze({ id: 'messages_25', messages: 25 }),
  Object.freeze({ id: 'messages_100', messages: 100 }),
  Object.freeze({ id: 'messages_250', messages: 250 }),
]);

/** The pack with this id, or null. */
export const packById = (id) => MESSAGE_PACKS.find((pack) => pack.id === id) || null;

/** What a pack is called on the screen. */
export const packTitle = (pack) => `${pack.messages} messages`;

export const MESSAGE_PACKS_TITLE = 'More messages';
export const MESSAGE_PACKS_INTRO = "Out of messages for today? Add a pack. Pack messages are used only when your day's own run out, they never expire, and they work on every plan.";
export const MESSAGE_PACKS_NOT_OPEN = 'Message packs are not open yet.';
