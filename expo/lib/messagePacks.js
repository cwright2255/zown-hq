// lib/messagePacks.js
//
// The message packs on the plans screen (app/paywall.jsx): a person can add AI messages to their plan. A pack adds bonus messages to the
// same place the Premium Pass puts them (users/{uid}/data/premiumRewards, `aiMessages`), and the server spends those the way the screen says:
// only once the plan's own monthly messages are used up (for Free, which includes none, from the first message), and they do not expire
// (functions/src/aiQuota.js). They work for every plan, Free included.
//
// The sizes below are the one place to change what is offered. The price is not here and is not written anywhere in the app: a price
// comes from the store (App Store Connect, through RevenueCat) in the person's own currency, and the purchase that shows it is part of
// services/purchases.js (MESSAGE_PACKS_ENABLED). `id` is the product id to make in the store for each pack. Legend pays a member price: the
// same sizes as their own products (`<id>_member`), each made in the store at a lower price than the one it matches, so the screen shows
// Legend those and everyone else the standard ones.
export const MESSAGE_PACKS = Object.freeze([
  Object.freeze({ id: 'messages_25', messages: 25 }),
  Object.freeze({ id: 'messages_100', messages: 100 }),
  Object.freeze({ id: 'messages_250', messages: 250 }),
]);

/** The same packs at the member price Legend pays: a product of their own in the store for each, with the same number of messages. */
export const MEMBER_MESSAGE_PACKS = Object.freeze(
  MESSAGE_PACKS.map((pack) => Object.freeze({ id: `${pack.id}_member`, messages: pack.messages, member: true })),
);

/** The packs a plan is shown: the member ones for Legend, the standard ones for everyone else. */
export const packsFor = (tier) => (tier === 'legend' ? MEMBER_MESSAGE_PACKS : MESSAGE_PACKS);

/** The pack with this id (standard or member), or null. */
export const packById = (id) => [...MESSAGE_PACKS, ...MEMBER_MESSAGE_PACKS].find((pack) => pack.id === id) || null;

/** What a pack is called on the screen. */
export const packTitle = (pack) => `${pack.messages} messages`;

export const MESSAGE_PACKS_TITLE = 'More messages';
export const MESSAGE_PACKS_INTRO = "Out of messages? Add a pack. Pack messages are used only after your plan's messages for the month run out, they never expire, and they work on every plan.";
// Free includes no AI messages, so a pack is how a Free person starts; Legend pays less for the same packs.
export const MESSAGE_PACKS_INTRO_FREE = 'Free does not include AI messages. Add a pack to talk to Coach Z: each message uses one, they never expire, and Pro gives you a monthly allowance if you use them often.';
export const MESSAGE_PACKS_INTRO_MEMBER = "Out of messages? Add a pack at your member price. Pack messages are used only after your plan's messages for the month run out, and they never expire.";

/** What the screen says above the packs for a plan. */
export const packsIntroFor = (tier) => {
  if (tier === 'legend') return MESSAGE_PACKS_INTRO_MEMBER;
  return tier === 'pro' ? MESSAGE_PACKS_INTRO : MESSAGE_PACKS_INTRO_FREE;
};
export const MESSAGE_PACKS_NOT_OPEN = 'Message packs are not open yet.';
