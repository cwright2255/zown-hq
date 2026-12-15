// Zown Coins spent on AI messages, decided on the server (lib/zownCoins.js says what coins are and what they buy).
//
// A person swaps the coins for a pack's worth of bonus AI messages: the coins come off `coins` and the pack's messages go on `aiMessages` in
// their rewards document (users/{uid}/data/premiumRewards, written only by functions: firestore.rules), in one transaction, so two requests at
// once cannot spend the same coins twice and the balance can never go below zero. The messages are then used the way a store pack's are
// (aiQuota.js): after the plan's own messages for the month run out, and they never expire.
//
// This file holds only the logic. Firestore is passed in so it can be tested without Firebase.
import { coinPackById } from './zownCoins.js';
import { count, rewardsPath } from './rewardsWallet.js';

/**
 * Spends coins on a message pack.
 * @returns {Promise<{ status: 'redeemed'|'not-enough'|'invalid', coins?: number, aiMessages?: number, messages?: number, spent?: number }>}
 *   'redeemed':   the coins are taken and the messages added; `coins` and `aiMessages` are what the person has now
 *   'not-enough': the person has fewer coins than the pack costs (nothing is changed); `coins` is what they have
 *   'invalid':    `packId` is not one of the coin packs (nothing is changed)
 */
export async function redeemCoins({ db, uid, packId, now = new Date() }) {
  const pack = typeof packId === 'string' ? coinPackById(packId) : null;
  if (!pack) return { status: 'invalid' };
  const ref = db.doc(rewardsPath(uid));
  const stamp = now.toISOString();

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const have = (snap.exists && snap.data()) || {};
    const coins = count(have.coins);
    if (coins < pack.coins) return { status: 'not-enough', coins };
    const left = coins - pack.coins;
    const aiMessages = count(have.aiMessages) + pack.messages;
    tx.set(ref, { coins: left, aiMessages, updatedAt: stamp }, { merge: true });
    return { status: 'redeemed', coins: left, aiMessages, messages: pack.messages, spent: pack.coins };
  });
}
