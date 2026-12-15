// What a person's plan lets them do on the server: which plan they have, whether a feature is open to it, and how many AI messages
// they have left today. Firestore is passed in, so it is tested without Firebase, and index.js stays the one place that touches the
// real service. The plans themselves (and their limits) are in entitlements.js, the same file the app uses.
//
//   entitlements/{uid}       the person's plan. Nobody can write it from the app (firestore.rules).
//   aiUsage/{uid}_{day}      { uid, day, insight: n, nutrition: n, instagram: n }, the comments the app asks for by itself, nutrition targets and Instagram imports used that day. Only these functions touch it.
//   aiUsage/{uid}_{month}    { uid, month, messages: n }, the messages a person sent that month (the Coach and the other AI helpers, counted together). Only these functions touch it.
//   users/{uid}/data/premiumRewards   { aiMessages: n, ... } the bonus messages the Premium Pass gave and the message packs add, spent once the plan's own messages run out (rewardsWallet.js).
import { effectiveTier, aiLimit, aiPeriod, bucketOf, aiDayKey, aiMonthKey, canUseFeature, featureTier } from './entitlements.js';
import { count as wholeCount, giveBackBonusMessage, rewardsPath } from './rewardsWallet.js';

/** The most nutrition targets (getNutritionRecommendations) one person can ask for in a day, on every plan. */
export const NUTRITION_DAILY_CAP = 5;

/**
 * The most Instagram recipe imports (instagramEmbed) one person can ask for in a day, on every plan. Every import that gets as far as
 * Instagram is counted, whether or not it finds a caption: what the limit protects is how often Google's network asks Instagram, and a
 * failed attempt asks just the same. A person importing recipes by hand will not come near it.
 */
export const INSTAGRAM_DAILY_CAP = 30;

const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** The plan the person has right now ('free' when they have no entitlement document). */
export async function tierOf(db, uid, now = new Date()) {
  const snap = await db.doc(`entitlements/${uid}`).get();
  return effectiveTier(snap.exists ? snap.data() : null, now);
}

/** Whether the person's plan includes a feature: { ok, tier, needs }. */
export async function checkFeature({ db, uid, feature, now = new Date() }) {
  const tier = await tierOf(db, uid, now);
  return { ok: canUseFeature(tier, feature), tier, needs: featureTier(feature) };
}

/**
 * What a postLLM request of this `kind` needs: the allowance it is counted in, and the feature the person's plan must include (null when
 * none). The daily Today brief ('brief') and the Coach's notes about a person ('memory', written from their chats when they open the
 * Coach) are counted with the comments the app asks for by itself ('insight'), so they cannot use up the messages a person chooses to
 * send, and both are open to every plan. Recipe import ('recipe') and the meal photo scanner ('mealScan') are counted with the other AI
 * helpers ('assist'), and each is part of Pro. Any other kind is counted as bucketOf() says and needs no feature.
 */
export function aiRequestPlan(kind) {
  if (kind === 'brief') return { bucket: 'insight', feature: null };
  if (kind === 'memory') return { bucket: 'insight', feature: null };
  if (kind === 'recipe') return { bucket: 'assist', feature: 'recipeImport' };
  if (kind === 'mealScan') return { bucket: 'assist', feature: 'mealPhotoScan' };
  return { bucket: bucketOf(kind), feature: null };
}

/**
 * Uses up one AI message from the person's allowance, in a transaction so two messages sent at once cannot both take the last one.
 * The messages a person sends ('coach' and 'assist', counted together) come from their plan's monthly allowance, which is none on Free; the
 * comments the app asks for by itself ('insight') come from a small daily one. Once the allowance of the messages a person sends is used up (from the
 * first message, on Free), a bonus message from a message pack or the Premium Pass (rewardsWallet.js) takes the place of one, if the person has any:
 * then `fromBonus` is true, the count stays where it was, and giveBackAiQuota must be told so. The daily comments never take one: they are asked for
 * by the app on its own, and must not use up what a person paid for.
 * Resolves to { ok, tier, bucket, field, period, limit, used, day, fromBonus? }; `field` is what the count is kept under and `day` is its key (the day,
 * or the month for a monthly one), both for giveBackAiQuota. When ok is false the allowance was already spent and nothing was changed.
 */
export async function takeAiQuota({ db, uid, kind, now = new Date() }) {
  const bucket = bucketOf(kind);
  const tier = await tierOf(db, uid, now);
  const limit = aiLimit(tier, bucket);
  const period = aiPeriod(bucket);
  const field = period === 'month' ? 'messages' : bucket;
  const day = period === 'month' ? aiMonthKey(now) : aiDayKey(now);
  const ref = db.doc(`aiUsage/${uid}_${day}`);
  const walletRef = db.doc(rewardsPath(uid));
  const taken = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const used = snap.exists ? count(snap.data()[field]) : 0;
    if (used >= limit) {
      // Pack messages pay for the messages a person sends, never for the comments the app asks for by itself.
      if (period !== 'month') return { ok: false, used };
      const wallet = await tx.get(walletRef);
      const bonus = wallet.exists ? wholeCount((wallet.data() || {}).aiMessages) : 0;
      if (bonus < 1) return { ok: false, used };
      tx.set(walletRef, { aiMessages: bonus - 1 }, { merge: true });
      return { ok: true, used, fromBonus: true };
    }
    tx.set(ref, { uid, [period]: day, [field]: used + 1 }, { merge: true });
    return { ok: true, used: used + 1 };
  });
  return { ...taken, tier, bucket, field, period, limit, day };
}

/**
 * A fixed daily cap for a kind of request that is not one of the plans' AI buckets, counted in the same aiUsage document and the same
 * way as takeAiQuota (a transaction, so two requests at once cannot both take the last one; the day starts over at midnight Eastern).
 * `field` is the name it is counted under. Resolves to { ok, used, field, limit, day }; when ok is false nothing was changed.
 */
export async function takeDailyCap({ db, uid, field, limit, now = new Date() }) {
  const day = aiDayKey(now);
  const ref = db.doc(`aiUsage/${uid}_${day}`);
  const taken = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const used = snap.exists ? count(snap.data()[field]) : 0;
    if (used >= limit) return { ok: false, used };
    tx.set(ref, { uid, day, [field]: used + 1 }, { merge: true });
    return { ok: true, used: used + 1 };
  });
  return { ...taken, field, limit, day };
}

/**
 * Gives back one message taken by takeAiQuota, or one request taken by takeDailyCap, for a request that failed before the person got anything.
 * `field` and `day` are the ones the take said (the field the count is kept under, and the key of the day or month it is kept for). Never goes
 * below zero. A message that was a bonus one (`fromBonus`, as takeAiQuota said) goes back to the person's bonus messages.
 */
export async function giveBackAiQuota({ db, uid, field, day, fromBonus = false }) {
  if (fromBonus) {
    await giveBackBonusMessage({ db, uid });
    return;
  }
  const ref = db.doc(`aiUsage/${uid}_${day}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const used = snap.exists ? count(snap.data()[field]) : 0;
    if (used > 0) tx.set(ref, { [field]: used - 1 }, { merge: true });
  });
}
