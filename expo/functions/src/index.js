import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentCreated, onDocumentDeleted } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import OpenAI from 'openai';
import { eraseUserAccount } from './accountErasure.js';
import { revokeAppleGrant } from './appleRevoke.js';
import { changeMemberCount } from './groupMemberCount.js';
import { changePostCount } from './postCounters.js';
import { getPeriod, challengeDocId, daysLeft } from './challengePeriods.js';
import { createChallengesOnce } from './challengeCreate.js';
import { handleClaim, fillLeaderboardEntry } from './xpLedger.js';
import { refreshTotals } from './lifetimeTotals.js';
import { runUnlocks, claimTier } from './unlocks.js';
import { settleExpiredDuels, countsNow } from './duelSettle.js';
import { numberInRange, trailServiceId, placePhotoName, foodSearchText } from './proxyInput.js';
import { trimUsdaFoods } from './usdaFoods.js';
import { instacartBody, instacartLink } from './instacartList.js';
import { trimBrowseResults } from './recipeBrowseTrim.js';
import { lookupYmoveExercise } from './ymoveExercise.js';
import { thumbnailNames, lookupYmoveThumbnails } from './ymoveThumbnails.js';
import { retryingFetch } from './ymoveNutrition.js';
import { searchFoodRows, foodRowById, barcodeAnswer } from './ymoveFoodRows.js';
import { askWithinScope, withScopePolicy, REFUSAL } from './scope.js';
import { readRecipe } from './recipeReply.js';
import { NUTRITION_EVIDENCE_NOTES } from './nutritionKnowledge.js';
import { recoveryDay } from './recoveryDay.js';
import { stravaDays, stravaActivities, eventsIn, onlyStrava, withoutStrava } from './stravaActivities.js';
import { sanitizeTrainingState, trainingStateText } from './trainingState.js';
import { getSpotifyAppToken as fetchSpotifyAppToken } from './spotifyAppToken.js';
import { checkFeature, tierOf, takeAiQuota, takeDailyCap, giveBackAiQuota, aiRequestPlan, NUTRITION_DAILY_CAP, INSTAGRAM_DAILY_CAP } from './aiQuota.js';
import { aiModelFor } from './aiModel.js';
import { signedInUid } from './bearerToken.js';
import { instagramUrl, embedUrl, fetchFromInstagram } from './instagramUrl.js';
import { readEmbedPage } from './instagramCaption.js';
import { FEATURE_NAMES, TIER_NAMES } from './entitlements.js';
import { getInviteStatus as inviteStatusFor, redeemInvite } from './referrals.js';
import { claimPremiumReward as claimPremiumRewardFor } from './premiumPass.js';
import { redeemCoins as redeemCoinsFor } from './coinRedeem.js';
import { scanCreditsOf, takeScanCredit } from './rewardsWallet.js';

initializeApp();

const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');
const SPOTIFY_CLIENT_ID = defineSecret('SPOTIFY_CLIENT_ID');
const SPOTIFY_CLIENT_SECRET = defineSecret('SPOTIFY_CLIENT_SECRET');
const RADAR_LIVE_SECRET_KEY = defineSecret('RADAR_LIVE_SECRET_KEY');
const RADAR_TEST_SECRET_KEY = defineSecret('RADAR_TEST_SECRET_KEY');
// ROOK aggregates WHOOP, Oura, Garmin, Fitbit, Withings, Polar, Dexcom
// under one integration — Apple Health / Health Connect (Apple Watch,
// Google/Wear OS watches) go through the on-device ROOK SDK already
// wired in app/health.jsx, a separate, real connection model from these.
// ROOK's /authorizer, /authorized, /revoke_auth, and /processed_data
// endpoints all require full Basic Auth (client_uuid:client_secret) per
// ROOK's own current API reference — confirmed this requires the secret
// even just to request a connection URL, unlike WHOOP/Oura's own OAuth
// (which only needed a public client id) — so none of this can be
// constructed client-side the way the previous, now-consolidated
// whoopService.js/ouraService.js were.
const ROOK_CLIENT_UUID = defineSecret('ROOK_CLIENT_UUID');
const ROOK_CLIENT_SECRET = defineSecret('ROOK_CLIENT_SECRET');
const ROOK_API_BASE = 'https://api.rook-connect.review'; // sandbox host - see comment above for why

// The Sign in with Apple key (the team's .p8 file and its id), used only to revoke a person's Apple token when they delete their
// account (appleRevoke.js). Set once: firebase functions:secrets:set APPLE_KEY_ID / APPLE_PRIVATE_KEY (docs/SOCIAL_SIGN_IN.md).
const APPLE_KEY_ID = defineSecret('APPLE_KEY_ID');
const APPLE_PRIVATE_KEY = defineSecret('APPLE_PRIVATE_KEY');

// Real, new: for the Spoonacular (recipeExtractionService.js) and
// RapidAPI (exerciseDbService.js, muscleVisualizerService.js) proxies
// below - these were previously read directly from
// process.env.EXPO_PUBLIC_* client-side, same class of exposure the
// Calorie API/ROOK secrets above already correctly avoid.
const SPOONACULAR_API_KEY = defineSecret('SPOONACULAR_API_KEY');
const RAPIDAPI_KEY = defineSecret('RAPIDAPI_KEY');
// TrailAPI (a RapidAPI product with its own key) and Google Places: the trail search, trail
// routes and trail photos in services/hikingService.js. They used to be read on the phone from
// EXPO_PUBLIC_TRAILAPI_KEY and EXPO_PUBLIC_GOOGLE_PLACES_API_KEY, which put both in the app
// itself. The proxies further down hold them instead.
const TRAILAPI_KEY = defineSecret('TRAILAPI_KEY');
const GOOGLE_PLACES_API_KEY = defineSecret('GOOGLE_PLACES_API_KEY');

function rookBasicAuthHeader() {
  const basic = Buffer.from(`${ROOK_CLIENT_UUID.value()}:${ROOK_CLIENT_SECRET.value()}`).toString('base64');
  return { Authorization: `Basic ${basic}` };
}

function getOpenAI() {
  return new OpenAI({ apiKey: OPENAI_API_KEY.value() });
}

function requireAuth(auth) {
  if (!auth?.uid) {
    throw new HttpsError('unauthenticated', 'Must be signed in');
  }
  return auth.uid;
}

// The plans (lib/entitlements.js). The app reads `details` to show the right upgrade screen; the message is for the logs.
//   permission-denied  the feature is on a higher plan than the person has
//   resource-exhausted the person has used their AI messages (this month's, or today's comments the app asks for by itself)
function planRequired(feature, gate) {
  return new HttpsError('permission-denied', `${FEATURE_NAMES[feature]} needs ${TIER_NAMES[gate.needs]}`, {
    reason: 'plan_required', feature, needs: gate.needs, tier: gate.tier,
  });
}

async function requireFeature(uid, feature) {
  const gate = await checkFeature({ db: getFirestore(), uid, feature });
  if (gate.ok) return;
  throw planRequired(feature, gate);
}

// A body scan is part of Pro and Legend, or a free scan from the Premium Pass (rewardsWallet.js) for a person on Free. Resolves to true when the person is
// getting it from a free scan, which is used up once the insight is made (generateBodyCompositionInsight), and to false when their plan includes it.
async function requireBodyScan(uid) {
  const db = getFirestore();
  const gate = await checkFeature({ db, uid, feature: 'bodyScan' });
  if (gate.ok) return false;
  if ((await scanCreditsOf(db, uid)) >= 1) return true;
  throw planRequired('bodyScan', gate);
}

function aiLimitReached(quota) {
  const when = quota.period === 'month' ? "This month's" : "Today's";
  return new HttpsError('resource-exhausted', `${when} ${quota.bucket} AI messages are used up`, {
    reason: 'ai_limit', bucket: quota.bucket, limit: quota.limit, tier: quota.tier,
  });
}

async function saveRecommendation(data)




{
  const db = getFirestore();
  const ref = await db.collection('aiRecommendations').add({
    ...data,
    isRead: false,
    createdAt: FieldValue.serverTimestamp()
  });
  return ref.id;
}

export const generateWorkoutPlan = onCall(
  { secrets: [OPENAI_API_KEY], region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    await requireFeature(uid, 'aiWorkoutPlan');
    const { fitnessLevel, goals, history, profile, trainingState } = req.data;

    // Real profile details (older app versions send none, so every line is optional).
    const p = profile && typeof profile === 'object' ? profile : {};
    const profileLines = [];
    if (Array.isArray(p.injuries) && p.injuries.length) {
      profileLines.push(`Injuries / areas to protect: ${p.injuries.slice(0, 8).join(', ')} - avoid or modify any exercise that loads them`);
    }
    if (p.daysPerWeek) profileLines.push(`Wants to train ${p.daysPerWeek} days a week - make the other days rest or light recovery`);
    if (p.sessionLength) profileLines.push(`Preferred session length: ${p.sessionLength} - keep each day to that`);
    if (p.timeOfDay) profileLines.push(`Prefers to train in the ${String(p.timeOfDay).toLowerCase()}`);
    if (p.weightKg) profileLines.push(`Body weight: ${p.weightKg} kg${p.targetWeightKg ? `, target ${p.targetWeightKg} kg` : ''}`);
    if (p.age) profileLines.push(`Age: ${p.age}`);
    if (p.gender) profileLines.push(`Gender: ${p.gender}`);
    if (p.activityLevel) profileLines.push(`Daily activity level: ${p.activityLevel}`);
    if (p.bodyFatPercent) profileLines.push(`Latest scan body fat: ${p.bodyFatPercent}%`);
    const profileText = profileLines.length ? ` About the user: ${profileLines.join('. ')}.` : '';

    // What the app knows about how they are training right now (the last 14 days' workouts and the muscles they worked, muscle load, lift
        // records, readiness, training load), checked and cut
    // down to known shapes (trainingState.js) because it comes from a phone. An older app sends none and gets the same prompt as before.
    const stateText = trainingStateText(sanitizeTrainingState(trainingState), {
      hasInjuries: Array.isArray(p.injuries) && p.injuries.length > 0,
    });

    const prompt = `Create a personalized 7-day workout plan for a ${fitnessLevel} user with goals: ${(Array.isArray(goals) ? goals : []).join(
      ', '
    ) || 'general fitness'}.${profileText}${stateText} Recent workout history: ${JSON.stringify(history ?? [])}. Return strict JSON with shape { "days": [{ "day": string, "focus": string, "exercises": [{ "name": string, "sets": number, "reps": number, "restSeconds": number }] }] }.`;

    const openai = getOpenAI();
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o',
      response_format: { type: 'json_object' },
      messages: withScopePolicy([
      { role: 'system', content: 'You are an elite personal trainer applying real exercise science, not generic advice. Core principles, per functions/EXERCISE_SCIENCE_KNOWLEDGE.md: (1) Progressive overload - prescribe small, consistent increases in volume, load, reps, or difficulty over time, never random variation. (2) Training volume is the primary driver of hypertrophy - aim for roughly 10-20 hard sets per muscle group per week, in the 6-15 rep range, taken close to failure (0-3 reps in reserve); training each muscle group twice a week beats once a week for most people. (3) For heavier strength-focused work, 70-85% of 1RM (roughly 1-3 reps shy of failure) is the most effective zone - very light work (65% 1RM or below) builds muscle but not much strength, very heavy work (90%+) builds strength efficiently but limits the volume a session can accumulate. (4) Beginners progress fastest with simple, consistent programming, staying a few reps from failure to build technique first; advanced lifters need more volume and exercise variation to keep progressing. (5) Build in a lighter deload week roughly every 4-8 weeks of consistent training. (6) When the goals or history suggest bodyweight/no-equipment training, calisthenics builds comparable strength and muscle to weighted training at equal effort - progress it with harder exercise variations, slower eccentric tempo, greater range of motion, or added unilateral work instead of endless extra reps. Always return valid JSON.' },
      { role: 'user', content: prompt }])

    });
    const content = completion.choices[0]?.message?.content ?? '{}';

    let structured = {};
    try {
      structured = JSON.parse(content);
    } catch {
      structured = { raw: content };
    }

    const recommendationId = await saveRecommendation({
      userId: uid,
      type: 'workout_plan',
      content,
      structuredData: structured,
      prompt
    });

    return { recommendationId, plan: structured };
  }
);

// Real fix: this is the actual, missing backend for the /text/llm/
// endpoint services/aiService.js's postLLM (client-side) and
// app/nutrition/scan.jsx both call directly via fetch() - that route
// was never a real Cloud Function, unlike every other AI feature here,
// which all correctly use onCall. Named postLLM to directly correspond
// with its client-side caller, same convention as
// searchAscendExercise's own client/server pair. Messages pass straight
// through to OpenAI, which already natively accepts both plain text and
// vision (image) content in this same array - no special handling
// needed here for scan.jsx's meal-photo use case once its own payload
// format is corrected to match (a separate, later step; this function
// itself is already vision-capable as-is).
export const postLLM = onCall(
  { secrets: [OPENAI_API_KEY], region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const { messages, kind } = req.data;
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new HttpsError('invalid-argument', 'messages must be a non-empty array');
    }

    // One message from the allowance of the person's plan (lib/entitlements.js): this month's, for the messages a person sends, and a message
    // pack's once that is used up (nothing is included on Free). `kind` says which: 'coach' for the Coach chat and 'assist' for the other
    // helpers ('recipe', counted as 'assist', for recipe import), both counted together; a request that says nothing, or something else, is
    // taken as 'coach'. A request the model declines as off-topic still counts; one that fails before the person gets anything is given back.
    // The daily Today brief ('brief') is open to every plan and counted by the day with the 'insight' comments; a feature that needs a plan is checked before anything is counted or sent.
    const { bucket, feature } = aiRequestPlan(kind);
    if (feature) await requireFeature(uid, feature);
    const db = getFirestore();
    const quota = await takeAiQuota({ db, uid, kind: bucket });
    if (!quota.ok) throw aiLimitReached(quota);

    try {
      const openai = getOpenAI();
      if (kind === 'recipe') {
        // Recipe import (services/recipeExtractionService.js): the app turns a post's caption, a page's details or pasted text into a
        // recipe. The topic check turned the captions of real recipe posts away as "outside fitness and health", so this kind goes
        // without it: the rule still goes first, the reply is asked for as JSON, and only a recipe read out of it (recipeReply.js) is
        // sent back, so this cannot be used to ask the model anything else. 'null' says there was none; the app already reads that.
        const reply = await askWithinScope(openai, { model: aiModelFor(quota.tier), messages, response_format: { type: 'json_object' } }, { gate: false });
        const recipe = readRecipe(reply.completion.choices[0]?.message?.content);
        if (!recipe) console.info('[postLLM] a recipe request came back without a recipe');
        return { completion: recipe ? JSON.stringify(recipe) : 'null' };
      }
      // The topic check and the answer start together (a person on topic waits for the slower one, not both); the answer is only
      // returned when the check says yes.
      const answer = await askWithinScope(openai, { model: aiModelFor(quota.tier), messages }, { parallel: true });
      if (answer.refused) {
        console.info('[postLLM] declined a request outside fitness and health');
        return { completion: REFUSAL, refused: true };
      }

      const content = answer.completion.choices[0]?.message?.content ?? '';
      return { completion: content };
    } catch (err) {
      await giveBackAiQuota({ db, uid, field: quota.field, day: quota.day, fromBonus: quota.fromBonus })
        .catch((e) => console.error('[postLLM] could not give the message back:', e?.message || e));
      throw err;
    }
  }
);

export const generateBodyCompositionInsight = onCall(
  { secrets: [OPENAI_API_KEY], region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const viaFreeScan = await requireBodyScan(uid);
    const { goal, age, scans } = req.data;

    if (!scans || scans.length === 0) {
      return {
        summary: 'No scans yet — take your first body scan to start tracking progress.',
        trend: 'none',
      };
    }

    const prompt = JSON.stringify({ goal, age: age ?? null, scans });

    const openai = getOpenAI();
    let completion;
    try {
      completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: withScopePolicy([
          {
            role: 'system',
            content:
              'You are a supportive, honest fitness coach reviewing a body-composition scan trend for a user. ' +
              'You will be given a goal, optionally the user\'s age, and a time-ordered list of scan measurements ' +
              '(circumferences in cm, estimated body fat % and BMI where available). Body-fat percentage derived from ' +
              'photos has real error margins (roughly ±3-5 percentage points is typical for single/dual-image ' +
              'estimation) — never state it with false precision or as a clinical diagnosis. Age, if provided, is for ' +
              'contextualizing realistic pacing only (e.g. don\'t suggest timelines typical of a 20-year-old to a ' +
              '55-year-old) — never mention it as a health risk factor or diagnose anything from it. Comment only on ' +
              'what the data actually shows; do not invent improvement or decline that is not supported by the numbers. ' +
              'Respond with strict JSON only: ' +
              '{"summary": string, "trend": "improving"|"steady"|"declining"|"mixed", "suggestion": string}.',
          },
          { role: 'user', content: prompt },
        ]),
      });
    } catch (err) {
      console.error('[generateBodyCompositionInsight] OpenAI call failed:', err?.message || err);
      throw err;
    }

    const text = completion.choices[0]?.message?.content ?? '';
    const cleaned = text.replace(/```json|```/g, '').trim();
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (err) {
      console.error('[generateBodyCompositionInsight] Failed to parse model output as JSON. Raw text:', text);
      throw err;
    }
    const result = {
      summary: parsed.summary || 'Scan recorded.',
      trend: parsed.trend || 'steady',
      suggestion: parsed.suggestion || '',
    };

    // A free scan from the Premium Pass is used up only now that the insight is made, so a scan that fails has nothing to give back. If another
    // request took the last one in the meantime, this one is turned away, like a person with no scan left.
    if (viaFreeScan) {
      const taken = await takeScanCredit({ db: getFirestore(), uid });
      if (!taken.ok) throw planRequired('bodyScan', { needs: 'pro', tier: 'free' });
    }

    await saveRecommendation({
      userId: uid,
      type: 'body_composition_insight',
      content: result.summary,
      prompt,
      structuredData: { trend: result.trend, suggestion: result.suggestion, scanCount: scans.length },
    });

    return result;
  }
);

// The most calorie-and-macro targets one person can ask for in a day (NUTRITION_DAILY_CAP, counted in aiUsage the way the Coach's messages
// are, and starting over at midnight Eastern). It is the same on every plan: the app asks once when someone sets or changes their goal.
// A request that fails before the person gets their answer is given back. The app reads `reason: 'daily_cap'` as a plain refusal.
function nutritionCapReached(cap) {
  return new HttpsError('resource-exhausted', `Today's ${cap.limit} nutrition targets are used up`, {
    reason: 'daily_cap', field: cap.field, limit: cap.limit,
  });
}

export const getNutritionRecommendations = onCall(
  { secrets: [OPENAI_API_KEY], region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const { recentWorkouts, goals, profile } = req.data;

    const cap = await takeDailyCap({ db: getFirestore(), uid, field: 'nutrition', limit: NUTRITION_DAILY_CAP });
    if (!cap.ok) throw nutritionCapReached(cap);

    // Real profile data, when available, grounds this in an actual BMR
    // calculation instead of a generic estimate - previously this was
    // never called with anything but goals/workouts (in fact never
    // called at all before this), so there was no real personalization
    // possible. Each line is only included if the real value is
    // present, rather than padding the prompt with unknowns.
    const p = profile || {};
    const profileLines = [];
    if (p.weightKg) profileLines.push(`Current weight: ${p.weightKg} kg`);
    if (p.targetWeightKg) profileLines.push(`Target weight: ${p.targetWeightKg} kg`);
    if (p.heightCm) profileLines.push(`Height: ${p.heightCm} cm`);
    if (p.age) profileLines.push(`Age: ${p.age}`);
    if (p.gender) profileLines.push(`Gender: ${p.gender}`);
    if (p.activityLevel) profileLines.push(`Activity level: ${p.activityLevel}`);
    if (p.nutritionPreference && p.nutritionPreference !== 'no_preference') {
      profileLines.push(`Dietary preference: ${p.nutritionPreference}`);
    }

    const prompt = `Calculate a personalized daily calorie and macro target for this user, and suggest 3 meal ideas that genuinely fit their real dietary preference.

Real profile data:
${profileLines.length ? profileLines.join('\n') : 'No profile data provided - use general population defaults and say so honestly in the summary rather than presenting the estimate as personalized.'}

Stated goals: ${(goals || []).join(', ') || 'none stated'}
Recent workouts (last 30 days): ${JSON.stringify(recentWorkouts ?? [])}

Base the calorie target on a real, honest calculation: derive BMR using the Mifflin-St Jeor equation from the real weight/height/age/gender given (if gender is not Male or Female, average the male and female formula results rather than guessing which applies), multiply by a realistic activity factor for the stated activity level, then adjust for the goal - a real, moderate deficit of roughly 300-500 kcal/day if target weight is below current weight, a moderate surplus of roughly 200-300 kcal/day if above, maintenance if equal or no target weight was given. Never recommend a deficit below 1200 kcal/day for any adult regardless of the numbers. For the protein target specifically (per functions/EXERCISE_SCIENCE_KNOWLEDGE.md), use roughly 1.6g per kg of body weight per day when weight is known and the user is doing resistance training with a muscle-building or recomposition goal - this is backed by meta-analysis evidence showing it meaningfully beats lower intakes for lean mass, roughly double the general RDA. Fall back to a reasonable general estimate only when weight is missing, and say so honestly. Split remaining calories between carbs and fat based on the stated dietary preference and remaining calorie budget. If a real dietary preference was given, make all 3 meal ideas genuinely fit it, not generic meals with a note bolted on.

${NUTRITION_EVIDENCE_NOTES}

Return strict JSON { "dailyMacros": { "calories": number, "protein": number, "carbs": number, "fat": number }, "mealIdeas": [{ "name": string, "description": string }], "summary": string }. "summary" is one honest sentence naming what actually shaped this number (e.g. "Based on your BMR, moderately active level, and a goal to lose 10 lbs, this targets a 400 kcal/day deficit.") - if profile data was missing, say that honestly instead.`;

    try {
      const openai = getOpenAI();
      // Free is written by the smaller model, like the Coach (functions/src/aiModel.js).
      const completion = await openai.chat.completions.create({
        model: aiModelFor(await tierOf(getFirestore(), uid)),
        response_format: { type: 'json_object' },
        messages: withScopePolicy([
        { role: 'system', content: 'You are a sports nutrition expert calculating real, personalized calorie and macro targets from real body metrics using established formulas (Mifflin-St Jeor for BMR). Always return valid JSON. Never invent a number you have not actually derived from the given data, and never state an estimate with false precision or as personalized when the real inputs to personalize it were not provided.' },
        { role: 'user', content: prompt }])

      });
      const content = completion.choices[0]?.message?.content ?? '{}';

      let structured = {};
      try {
        structured = JSON.parse(content);
      } catch {
        structured = { raw: content };
      }

      const recommendationId = await saveRecommendation({
        userId: uid,
        type: 'nutrition',
        content,
        structuredData: structured,
        prompt
      });

      return { recommendationId, recommendations: structured };
    } catch (err) {
      await giveBackAiQuota({ db: getFirestore(), uid, field: cap.field, day: cap.day }).catch((e) => console.error('[getNutritionRecommendations] could not give the request back', e));
      throw err;
    }
  }
);

export const refreshSpotifyToken = onCall(
  { secrets: [SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { refreshToken } = req.data;
    if (!refreshToken) {
      throw new HttpsError('invalid-argument', 'refreshToken required');
    }

    const clientId = SPOTIFY_CLIENT_ID.value();
    const clientSecret = SPOTIFY_CLIENT_SECRET.value();
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken
      }).toString()
    });

    if (!res.ok) {
      const body = await res.text();
      throw new HttpsError('internal', `Spotify refresh failed: ${body}`);
    }

    const data = await res.json();




    return {
      accessToken: data.access_token,
      expiresIn: data.expires_in,
      refreshToken: data.refresh_token
    };
  }
);

// The Spotify app token (client credentials) for the public catalogue. Spotify wants the client secret to hand one out, so
// the phone asks here and only ever receives the token. See spotifyAppToken.js.
export const getSpotifyAppToken = onCall(
  { region: 'us-central1', maxInstances: 10, secrets: [SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET] },
  async (req) => {
    requireAuth(req.auth);
    const clientId = SPOTIFY_CLIENT_ID.value();
    const clientSecret = SPOTIFY_CLIENT_SECRET.value();
    if (!clientId || !clientSecret) {
      throw new HttpsError('failed-precondition', 'Spotify is not set up on the server');
    }
    try {
      return await fetchSpotifyAppToken({ clientId, clientSecret });
    } catch (error) {
      console.warn('[getSpotifyAppToken] failed', { status: error?.status });
      throw new HttpsError('internal', error?.message || 'Spotify app token request failed');
    }
  }
);

// Requests a real ROOK connection URL for a given API-based data source
// (WHOOP, Oura, Garmin, Fitbit, Withings, Polar, Dexcom — the exact enum
// ROOK's /authorizer endpoint accepts). Returns null (not a fabricated
// URL) if the user is already authorized for that source, matching
// ROOK's own real documented behavior for that case.
export const getRookAuthorizerUrl = onCall(
  { secrets: [ROOK_CLIENT_UUID, ROOK_CLIENT_SECRET], region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    // Connecting a wearable is part of Pro: ROOK charges by the people who connect one. Seeing what is connected and
    // disconnecting stay open to every plan, so a person whose plan has ended can still remove a device.
    await requireFeature(uid, 'wearableSync');
    const { dataSource } = req.data;
    const validSources = ['Garmin', 'Oura', 'Polar', 'Fitbit', 'Withings', 'Whoop', 'Dexcom', 'Strava'];
    if (!validSources.includes(dataSource)) {
      throw new HttpsError('invalid-argument', `dataSource must be one of ${validSources.join(', ')}`);
    }

    const res = await fetch(
      `${ROOK_API_BASE}/api/v1/user_id/${uid}/data_source/${dataSource}/authorizer`,
      { headers: rookBasicAuthHeader() }
    );
    if (!res.ok) {
      // Real diagnostic, not decoration: surfacing only res.status (no
      // body) on the first 401 hid the actual reason ROOK's server
      // rejected the request, which is why the sandbox-host fix alone
      // wasn't enough to resolve this - we were guessing at a second
      // cause with no real evidence. This exposes exactly what ROOK's
      // API itself says is wrong.
      const bodyText = await res.text().catch(() => '');
      console.error('[ROOK] authorizer request failed', { status: res.status, body: bodyText });
      throw new HttpsError('internal', `ROOK authorizer request failed: ${res.status} - ${bodyText}`);
    }
    const data = await res.json();
    return { authorized: data.authorized, authorizationUrl: data.authorization_url || null };
  }
);

// Real connected-source status across every ROOK-supported provider —
// the v2 endpoint ROOK's own docs specifically recommend over the
// deprecated v1 one.
export const getRookConnectedSources = onCall(
  { secrets: [ROOK_CLIENT_UUID, ROOK_CLIENT_SECRET], region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const res = await fetch(
      `${ROOK_API_BASE}/api/v2/user_id/${uid}/data_sources/authorized`,
      { headers: rookBasicAuthHeader() }
    );
    if (!res.ok) {
      throw new HttpsError('internal', `ROOK authorized-sources request failed: ${res.status}`);
    }
    const data = await res.json();
    return { dataSources: data.data_sources || [] };
  }
);

export const revokeRookDataSource = onCall(
  { secrets: [ROOK_CLIENT_UUID, ROOK_CLIENT_SECRET], region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const { dataSource } = req.data;
    if (!dataSource) {
      throw new HttpsError('invalid-argument', 'dataSource required');
    }
    const res = await fetch(
      `${ROOK_API_BASE}/api/v1/user_id/${uid}/data_sources/revoke_auth`,
      {
        method: 'POST',
        headers: { ...rookBasicAuthHeader(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ data_source: dataSource }),
      }
    );
    // 204 (no content) is a real, documented success case here alongside
    // 200 — both mean the revoke went through.
    if (!res.ok && res.status !== 204) {
      throw new HttpsError('internal', `ROOK revoke request failed: ${res.status}`);
    }
    return { revoked: true };
  }
);

// Real recovery signal from whichever ROOK-connected source the user
// actually has — sleep health (real HRV, resting HR, sleep efficiency)
// and physical health (real HRV, resting HR, stress) summaries for
// today, normalized into the same shape this app's recovery logic
// already expects (lib/muscleFatigue.js's getRecoveryModifier).
// Deliberately does NOT invent a single "recovery score" the way WHOOP
// or Oura each compute their own proprietary one — ROOK doesn't provide
// that composite, only the real underlying physiological signals, and
// this app's HRV-based fallback path already handles that correctly
// without needing a fabricated score to stand in for one.
export const getRookRecoveryData = onCall(
  { secrets: [ROOK_CLIENT_UUID, ROOK_CLIENT_SECRET], region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    await requireFeature(uid, 'wearableSync');
    // The person's own day when the app sends it (see recoveryDay.js); the UTC date for older versions of the app.
    const today = recoveryDay(req.data?.date);
    const headers = rookBasicAuthHeader();

    const [sleepRes, physicalRes] = await Promise.all([
      fetch(`${ROOK_API_BASE}/v2/processed_data/sleep_health/summary?user_id=${uid}&date=${today}`, { headers }),
      fetch(`${ROOK_API_BASE}/v2/processed_data/physical_health/summary?user_id=${uid}&date=${today}`, { headers }),
    ]);

    // 204 = real, documented "no content for this user/date yet" — not
    // an error, just genuinely nothing to report (e.g. hasn't synced
    // today). Returns null so the client falls back to manual sleep
    // entry, the same honest-empty-state pattern used throughout this
    // app rather than a fabricated placeholder.
    if (sleepRes.status === 204 && physicalRes.status === 204) return null;
    if (!sleepRes.ok && sleepRes.status !== 204) throw new HttpsError('internal', `ROOK sleep summary failed: ${sleepRes.status}`);
    if (!physicalRes.ok && physicalRes.status !== 204) throw new HttpsError('internal', `ROOK physical summary failed: ${physicalRes.status}`);

    const sleepData = sleepRes.status === 204 ? null : await sleepRes.json();
    const physicalData = physicalRes.status === 204 ? null : await physicalRes.json();

    // Strava's data is for the athlete's own Strava screen only (stravaActivities.js), so a reading that comes only from Strava is ignored:
    // recovery goes on to the Coach and the Today brief.
    const sleepSources = sleepData?.sleep_health?.summary?.sleep_summary?.metadata?.sources_of_data_array;
    const physicalSources = physicalData?.physical_health?.summary?.physical_summary?.metadata?.sources_of_data_array;
    const sleepHr = onlyStrava(sleepSources) ? undefined : sleepData?.sleep_health?.summary?.sleep_summary?.heart_rate;
    const sleepScores = onlyStrava(sleepSources) ? undefined : sleepData?.sleep_health?.summary?.sleep_summary?.scores;
    const sleepDuration = onlyStrava(sleepSources) ? undefined : sleepData?.sleep_health?.summary?.sleep_summary?.duration;
    const physicalHr = onlyStrava(physicalSources) ? undefined : physicalData?.physical_health?.summary?.physical_summary?.heart_rate;
    const sourcesUsed = withoutStrava(sleepSources || physicalSources || []);

    if (!sleepHr && !physicalHr) return null;

    return {
      hrv: sleepHr?.hrv_avg_rmssd_float ?? physicalHr?.hrv_avg_rmssd_float ?? null,
      restingHeartRate: sleepHr?.hr_resting_bpm_int ?? physicalHr?.hr_resting_bpm_int ?? null,
      sleepEfficiency: sleepScores?.sleep_efficiency_1_100_score_int ?? null,
      sleepHours: sleepDuration?.sleep_duration_seconds_int
        ? Math.round((sleepDuration.sleep_duration_seconds_int / 3600) * 10) / 10
        : null,
      source: sourcesUsed[0] || 'rook',
    };
  }
);

// Real security fix, not a style preference: ROOK's own official
// "Getting Started" documentation explicitly warns "Do not include
// client uuid and secret in .env files or directly in the source code.
// These values will be embedded in the JavaScript bundle at build time
// and can be extracted through reverse engineering" — which is exactly
// what app/_layout.jsx's RookWrapper was doing, reading
// EXPO_PUBLIC_ROOK_SECRET (and EXPO_PUBLIC_ROOK_CLIENT_UUID) directly
// from a static build-time env var, baking the real secret into every
// compiled app binary regardless of platform. ROOK's <RookSyncGate>
// component genuinely does need these values as props on-device (this
// is real, confirmed from ROOK's own SDK docs, not avoidable) — the fix
// is fetching them from here, an authenticated callable, at runtime,
// instead of embedding them in the static bundle. This reuses the exact
// same ROOK_CLIENT_UUID/ROOK_CLIENT_SECRET secrets already defined above
// for the REST API functions, rather than introducing a second,
// redundant credential scheme.
export const getRookSdkCredentials = onCall(
  { secrets: [ROOK_CLIENT_UUID, ROOK_CLIENT_SECRET], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    return {
      clientUUID: ROOK_CLIENT_UUID.value(),
      secret: ROOK_CLIENT_SECRET.value(),
      // Hardcoded rather than a 4th secret — matches this app's current
      // real stage (still sandbox everywhere; see the ROOK_ENVIRONMENT
      // value already used by the REST API functions above). Update
      // this when the app actually moves to a production ROOK account.
      environment: 'sandbox',
    };
  }
);

// The signed-in person's Strava activities, through ROOK, for the Strava activities screen (app/strava-activities.jsx) and nothing else.
// Strava's API agreement lets an app show a person's Strava data to that person only, so this returns the activities to the caller and
// forgets them: nothing is written to Firestore, nothing about an activity is logged (only a status code when ROOK refuses), and no other
// function reads them. They are not counted for XP, challenges or leaderboards, and the Coach never sees them (stravaActivities.js).
// ROOK answers one day per request, so the app sends the days it wants (up to 31, 14 at a time). Seeing them is part of Pro, as
// connecting Strava is.
export const getRookActivities = onCall(
  { secrets: [ROOK_CLIENT_UUID, ROOK_CLIENT_SECRET], region: 'us-central1', maxInstances: 10, timeoutSeconds: 60 },
  async (req) => {
    const uid = requireAuth(req.auth);
    await requireFeature(uid, 'wearableSync');
    const days = stravaDays(req.data?.days);
    if (days.length === 0) throw new HttpsError('invalid-argument', 'days required');
    const headers = rookBasicAuthHeader();

    const events = [];
    let failedDays = 0;
    let lastStatus = 0;
    for (let i = 0; i < days.length; i += 7) {
      const answers = await Promise.all(days.slice(i, i + 7).map(async (day) => {
        try {
          const res = await fetch(
            `${ROOK_API_BASE}/v2/processed_data/physical_health/events/activity?user_id=${encodeURIComponent(uid)}&date=${day}`,
            { headers }
          );
          // 204: nothing for that day. 422: a day ROOK has no data for, or a person it does not know (not connected yet). Neither is a failure.
          if (res.status === 204 || res.status === 422) return { events: [] };
          if (!res.ok) return { status: res.status };
          return { events: eventsIn(await res.json()) };
        } catch {
          return { status: 0 };
        }
      }));
      for (const answer of answers) {
        if (answer.events) events.push(...answer.events);
        else { failedDays += 1; lastStatus = answer.status; }
      }
    }

    if (failedDays === days.length) {
      console.warn('[getRookActivities] request failed', { status: lastStatus });
      if (lastStatus === 0) throw new HttpsError('unavailable', 'ROOK could not be reached');
      throw new HttpsError('internal', `ROOK activity request failed: ${lastStatus}`);
    }
    return { activities: stravaActivities(events), failedDays };
  }
);

const CADENCE_GUIDANCE = {
  daily: 'achievable within a single day — a concrete, specific target like a rep count, a single workout, or minutes of activity today',
  weekly: 'achievable within 7 days — typically 3-5 workouts or a multi-day streak within the week',
  monthly: 'achievable within about 30 days — a larger cumulative goal, e.g. 12-16 workouts, or trying multiple categories for variety',
};

// Real per-user opt-in for AI-generated community challenges (see
// generateChallenges below). Challenges themselves live in the shared
// /challenges collection, not here — this just tracks which ones this
// user has joined. Nothing to update: leaving and rejoining is a
// delete + recreate, not an edit, so there's no partial-state case to
// handle.
export const generateChallenges = onCall(
  { secrets: [OPENAI_API_KEY], region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const db = getFirestore();
    const now = new Date();

    // Real calendar boundaries for each cadence, cut at midnight in New York like the AI limits (see challengePeriods.js, which
    // the app shares so both agree on which period a challenge is in).
    const periods = {
      daily: getPeriod('daily', now),
      weekly: getPeriod('weekly', now),
      monthly: getPeriod('monthly', now),
      seasonal: getPeriod('seasonal', now),
    };

    // Only generate cadences that don't already have a current challenge
    // — repeat visits within the same day/week/month/season should never
    // create duplicates. (Two people asking at the same moment both get
    // past this check; the fixed document ids below make the second
    // write a no-op.)
    const existingChecks = await Promise.all(
      Object.entries(periods).map(([cadence, period]) =>
        db.collection('challenges')
          .where('cadence', '==', cadence)
          .where('periodKey', '==', period.periodKey)
          .limit(1)
          .get()
      )
    );

    const cadenceNames = Object.keys(periods);
    const needed = cadenceNames.filter((_, i) => existingChecks[i].empty);

    if (needed.length === 0) {
      return { generated: [], communityStats: null };
    }

    // Real community stats, computed fresh on every call rather than
    // cached on a schedule — current real usage (see /workouts
    // collection size today) is small enough that this is cheap. Worth
    // moving to a scheduled daily aggregate instead of computing this
    // inline once usage grows enough to make that cost noticeable.
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const workoutsSnap = await db.collection('workouts')
      .where('completed', '==', true)
      .where('date', '>=', thirtyDaysAgo)
      .limit(500)
      .get();

    const categoryCounts = {};
    const difficultyCounts = {};
    const activeUserIds = new Set();
    workoutsSnap.docs.forEach((doc) => {
      const w = doc.data();
      if (w.category) categoryCounts[w.category] = (categoryCounts[w.category] || 0) + 1;
      if (w.difficulty) difficultyCounts[w.difficulty] = (difficultyCounts[w.difficulty] || 0) + 1;
      if (w.userId) activeUserIds.add(w.userId);
    });

    // Real leaderboard/streak/level distribution — the other half of
    // "community data" (see store/leaderboardStore.js), already
    // client-readable but not previously used to inform anything.
    const leaderboardSnap = await db.collection('leaderboard').limit(200).get();
    let totalStreak = 0;
    let totalLevel = 0;
    let lbCount = 0;
    leaderboardSnap.docs.forEach((doc) => {
      const l = doc.data();
      if (typeof l.streak === 'number') totalStreak += l.streak;
      if (typeof l.level === 'number') totalLevel += l.level;
      lbCount += 1;
    });

    const communityStats = {
      activeUsersLast30Days: activeUserIds.size,
      totalCompletedWorkoutsLast30Days: workoutsSnap.size,
      topCategories: Object.entries(categoryCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, count]) => ({ name, count })),
      difficultyBreakdown: difficultyCounts,
      avgStreakDays: lbCount > 0 ? Math.round((totalStreak / lbCount) * 10) / 10 : null,
      avgLevel: lbCount > 0 ? Math.round((totalLevel / lbCount) * 10) / 10 : null,
      leaderboardSampleSize: lbCount,
    };

    const guidanceLines = needed.map((c) => {
      if (c === 'seasonal') {
        return `- seasonal: tied to the current ${periods.seasonal.seasonName} season — an ambitious, multi-week cumulative goal or long streak, scaled to however many days remain in the season (${daysLeft(periods.seasonal, now)} days left)`;
      }
      return `- ${c}: ${CADENCE_GUIDANCE[c]}`;
    });

    const prompt = `Generate exactly one fitness challenge for each of these cadences: ${needed.join(', ')}.

What "achievable" means for each requested cadence:
${guidanceLines.join('\n')}

Real community activity data from the last 30 days (${communityStats.totalCompletedWorkoutsLast30Days} completed workouts from ${communityStats.activeUsersLast30Days} active users):
${JSON.stringify(communityStats, null, 2)}

Base these on established fitness industry guidelines (e.g. ACSM/CDC recommend 150+ minutes/week of moderate cardio or 75+ minutes/week vigorous, plus 2+ strength sessions/week) and well-known real challenge formats. Use the community data to calibrate difficulty and focus: if average streak is low, lean beginner-friendly; if one category dominates activity, favor a different, underrepresented category to encourage variety. Do not invent statistics beyond what's given above.

Return strict JSON: { "challenges": [{ "cadence": string, "title": string, "description": string, "category": string, "difficulty": "beginner"|"intermediate"|"advanced", "goalType": "workout_count"|"streak_days", "goalTarget": number, "basedOn": string }] }. Return exactly one object per requested cadence, with "cadence" set to exactly one of: ${needed.join(', ')}. "basedOn" is one honest sentence naming the specific guideline or community stat that shaped this challenge.`;

    const openai = getOpenAI();
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o',
      response_format: { type: 'json_object' },
      messages: withScopePolicy([
        {
          role: 'system',
          content: 'You are a fitness program designer creating realistic, achievable community challenges grounded in real activity data and established exercise science guidelines. Always return valid JSON. Never invent statistics beyond what you are given.',
        },
        { role: 'user', content: prompt },
      ]),
    });

    const content = completion.choices[0]?.message?.content ?? '{}';
    let structured = {};
    try {
      structured = JSON.parse(content);
    } catch {
      structured = { challenges: [] };
    }

    const rawChallenges = Array.isArray(structured.challenges) ? structured.challenges : [];
    const toWrite = [];
    const usedCadences = new Set();

    rawChallenges.forEach((c) => {
      // Defensive: only accept a cadence we actually asked for, and only
      // once each — an LLM occasionally returning a duplicate or
      // unexpected cadence shouldn't silently overwrite another one.
      if (!needed.includes(c.cadence) || usedCadences.has(c.cadence)) return;
      usedCadences.add(c.cadence);

      const cadence = c.cadence;
      const period = periods[cadence];
      const goalType = c.goalType === 'streak_days' ? 'streak_days' : 'workout_count';
      const doc = {
        title: c.title || 'Fitness Challenge',
        description: c.description || '',
        category: c.category || 'General',
        difficulty: ['beginner', 'intermediate', 'advanced'].includes(c.difficulty) ? c.difficulty : 'beginner',
        cadence,
        periodKey: period.periodKey,
        goalType,
        goalTarget: typeof c.goalTarget === 'number' && c.goalTarget > 0 ? Math.round(c.goalTarget) : 1,
        basedOn: c.basedOn || '',
        startDate: period.start,
        endDate: period.end,
        communityStatsSnapshot: communityStats,
        createdBy: uid,
        source: 'ai_generated',
        createdAt: FieldValue.serverTimestamp(),
      };
      // One fixed id per cadence and period, so the same challenge written twice is one document.
      toWrite.push({ id: challengeDocId(cadence, period.periodKey), data: doc, period });
    });

    const { created: createdIds } = await createChallengesOnce({
      db,
      challenges: toWrite.map(({ id, data }) => ({ id, data })),
    });
    // Only what this call wrote is returned; a challenge a moment-earlier request already made is loaded by the app afterwards.
    const created = toWrite
      .filter(({ id }) => createdIds.includes(id))
      .map(({ id, data, period }) => ({
        id,
        ...data,
        startDate: period.start.toISOString(),
        endDate: period.end.toISOString(),
      }));

    return { generated: created, communityStats };
  }
);

// Real proxy for Calorie API's food search - kept server-side rather
// than called directly from the app because Calorie API's own React
// Native integration guide explicitly recommends against embedding this
// key in a mobile client (a compiled binary can be decompiled and the
// key extracted). The real key lives only in CALORIE_API_KEY below,
// never in the app bundle. Returns the raw Calorie API response
// verbatim - services/calorieApiService.js on the client already has
// the field-mapping logic for the real per-100g response shape, no
// need to duplicate that here.
const CALORIE_API_KEY = defineSecret('CALORIE_API_KEY');
const CALORIE_API_BASE_URL = 'https://calorieapiadmin.com/api/v1'; // real base URL confirmed from https://calorieapi.com/docs - NOT api.calorieapi.com, which their own blog content inconsistently uses

export const searchCalorieApiFoods = onCall(
  { secrets: [CALORIE_API_KEY], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { query } = req.data;
    if (!query || !query.trim()) {
      throw new HttpsError('invalid-argument', 'query required');
    }

    const res = await fetch(
      `${CALORIE_API_BASE_URL}/search/foods?q=${encodeURIComponent(query)}`,
      { headers: { 'X-API-Key': CALORIE_API_KEY.value() } }
    );

    if (!res.ok) {
      // Real diagnostic on failure, matching the same pattern already
      // proven useful for ROOK above - the previous direct-from-client
      // 401 gave no visibility into Calorie API's own stated reason.
      const bodyText = await res.text().catch(() => '');
      console.error('[searchCalorieApiFoods] request failed', { status: res.status, body: bodyText });
      throw new HttpsError('internal', `Calorie API search failed: ${res.status} - ${bodyText}`);
    }

    return await res.json();
  }
);

export const getCalorieApiFoodById = onCall(
  { secrets: [CALORIE_API_KEY], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { id } = req.data;
    if (!id) {
      throw new HttpsError('invalid-argument', 'id required');
    }

    const res = await fetch(`${CALORIE_API_BASE_URL}/foods/${id}`, {
      headers: { 'X-API-Key': CALORIE_API_KEY.value() }
    });

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      console.error('[getCalorieApiFoodById] request failed', { status: res.status, body: bodyText });
      throw new HttpsError('internal', `Calorie API food detail failed: ${res.status} - ${bodyText}`);
    }

    return await res.json();
  }
);

// USDA FoodData Central, for the figures a Calorie API record leaves out (sodium, saturated fat, fibre). The key is a
// secret held here, not in the app. Only the generic datasets are asked for (Foundation and SR Legacy: the
// "Survey (FNDDS)" search was refused by the service in some spellings and added nothing). The answer is cut down
// to the few figures the app compares (usdaFoods.js); lib/usdaFill.js decides in the app whether any of it is used.
// The key goes in the address, as FoodData Central's own examples do, so nothing here logs or returns the address.
const USDA_API_KEY = defineSecret('USDA_API_KEY');
const USDA_BASE_URL = 'https://api.nal.usda.gov/fdc/v1';
const USDA_DATA_TYPES = 'Foundation,SR Legacy';

export const searchUsdaFoods = onCall(
  { secrets: [USDA_API_KEY], region: 'us-central1', maxInstances: 10, timeoutSeconds: 15 },
  async (req) => {
    requireAuth(req.auth);
    const query = foodSearchText(req.data?.query);
    if (query === null) throw new HttpsError('invalid-argument', 'query required');

    let res;
    try {
      res = await fetch(
        `${USDA_BASE_URL}/foods/search?query=${encodeURIComponent(query)}&dataType=${encodeURIComponent(USDA_DATA_TYPES)}&pageSize=25&api_key=${encodeURIComponent(USDA_API_KEY.value())}`
      );
    } catch {
      console.warn('[searchUsdaFoods] could not be reached');
      throw new HttpsError('internal', 'USDA search could not be reached');
    }
    if (!res.ok) {
      console.warn('[searchUsdaFoods] request failed', { status: res.status });
      throw new HttpsError('internal', `USDA search failed: ${res.status}`);
    }
    const data = await res.json().catch(() => null);
    if (data === null) throw new HttpsError('internal', 'USDA search sent no readable answer');
    return { foods: trimUsdaFoods(data) };
  }
);

// Real barcode lookup - replaces the previous approach in
// app/nutrition/barcode-scan.jsx, which sent the barcode number to an
// LLM and explicitly asked it to "create a plausible food product" when
// the barcode wasn't recognized, fabricating data rather than reporting
// an honest miss. Calorie API's real barcode endpoint checks its own
// catalog first, falls back to Open Food Facts, and returns a genuine
// 404 ("Food not found for barcode") when neither has it - that 404 is
// a real, expected outcome here, not an error condition, so it's
// returned as { found: false } rather than thrown, letting the client
// route to manual search exactly as Calorie API's own docs recommend,
// instead of inventing a product that doesn't exist.
export const lookupCalorieApiBarcode = onCall(
  { secrets: [CALORIE_API_KEY], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { barcode } = req.data;
    if (!barcode) {
      throw new HttpsError('invalid-argument', 'barcode required');
    }

    const res = await fetch(`${CALORIE_API_BASE_URL}/search/barcode/${encodeURIComponent(barcode)}`, {
      headers: { 'X-API-Key': CALORIE_API_KEY.value() }
    });

    if (res.status === 404) {
      return { found: false };
    }

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      console.error('[lookupCalorieApiBarcode] request failed', { status: res.status, body: bodyText });
      throw new HttpsError('internal', `Calorie API barcode lookup failed: ${res.status} - ${bodyText}`);
    }

    const data = await res.json();
    return { found: true, ...data };
  }
);

// Order the grocery list through Instacart. The phone sends the lines it still has to buy; this asks Instacart's Developer Platform for a
// shopping list page and sends back only its address, which the phone opens (the person picks a store and checks out on Instacart).
// The key is Instacart's API key, held here as a secret and never in the app: firebase functions:secrets:set INSTACART_API_KEY.
// A development key only works on Instacart's development host, so INSTACART_BASE_URL (functions/.env) can name it while testing;
// anything else, or nothing, is the production host. What goes to Instacart is built in instacartList.js, from the lines alone.
const INSTACART_API_KEY = defineSecret('INSTACART_API_KEY');
const INSTACART_PRODUCTION_URL = 'https://connect.instacart.com';
const INSTACART_DEVELOPMENT_URL = 'https://connect.dev.instacart.tools';

export const createInstacartLink = onCall(
  { secrets: [INSTACART_API_KEY], region: 'us-central1', maxInstances: 10, timeoutSeconds: 20 },
  async (req) => {
    requireAuth(req.auth);
    const body = instacartBody(req.data?.items);
    if (body === null) throw new HttpsError('invalid-argument', 'items required');
    const key = INSTACART_API_KEY.value();
    if (!key) throw new HttpsError('failed-precondition', 'Instacart is not set up on the server');
    const base = process.env.INSTACART_BASE_URL === INSTACART_DEVELOPMENT_URL ? INSTACART_DEVELOPMENT_URL : INSTACART_PRODUCTION_URL;

    let res;
    try {
      res = await fetch(`${base}/idp/v1/products/products_link`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(body.request),
      });
    } catch {
      console.warn('[createInstacartLink] could not be reached');
      throw new HttpsError('unavailable', 'Instacart could not be reached');
    }
    if (!res.ok) {
      console.warn('[createInstacartLink] request failed', { status: res.status });
      throw new HttpsError('internal', `Instacart request failed: ${res.status}`);
    }
    const url = instacartLink(await res.json().catch(() => null));
    if (url === null) {
      console.warn('[createInstacartLink] no usable link in the answer');
      throw new HttpsError('internal', 'Instacart sent no link');
    }
    return { url, count: body.count, trimmed: body.trimmed };
  }
);

export const onWorkoutComplete = onDocumentCreated(
  { document: 'workouts/{workoutId}', region: 'us-central1' },
  async (event) => {
    const data = event.data?.data();
    if (!data) return;

    const userId = data.userId;
    const db = getFirestore();

    // The lifetime totals (users/{uid}/stats/totals) and the unlocks follow every saved workout record, one saved part way as well as a
    // finished one: Workout History lists both. Counted again from the records each time (lifetimeTotals.js). A failure here must not
    // stop the goals, duels and notification below, so it is logged; the next workout counts again and puts it right.
    try {
      const stillThere = await db.doc(`workouts/${event.params.workoutId}`).get();
      // A person who erased their account while this waited has nothing left to count, and must not get a totals document back.
      if (stillThere.exists && userId) {
        await refreshTotals({
          db,
          uid: userId,
          extra: data.completed ? { lastWorkoutAt: FieldValue.serverTimestamp() } : {}
        });
        await runUnlocks({ db, uid: userId });
      }
    } catch (e) {
      console.error('[onWorkoutComplete] totals or unlocks failed', e);
    }

    if (!data.completed) return;

    const goalsSnap = await db.
    collection('goals').
    where('userId', '==', userId).
    where('completed', '==', false).
    get();

    const batch = db.batch();
    for (const doc of goalsSnap.docs) {
      const g = doc.data();
      if (g.type === 'general_fitness' || g.type === 'endurance') {
        const next = g.current + 1;
        batch.update(doc.ref, {
          current: next,
          completed: next >= g.target
        });
      }
    }

    // Real duel progress, computed and written server-side because
    // neither participant's device can read the other's private workout
    // history directly (see firestore.rules: workouts/{id} is
    // owner-only read) - this is the only place duel progress is ever
    // written, clients only ever read it. workout_count duels get +1
    // per completed workout; calories/duration duels get the real value
    // straight off this completion event, never estimated.
    // first_to_target duels settle the instant someone reaches the
    // target, right here. most_by_deadline duels are deliberately NOT
    // settled here - "most by a date" has no single completion event to
    // hook, so the settleDuels schedule settles them once the date has
    // passed (see duelSettle.js); until then the phone shows who is ahead.
    const duelsSnap = await db.collection('duels')
      .where('participantIds', 'array-contains', userId)
      .where('status', '==', 'active')
      .get();

    const nowMs = Date.now();
    duelsSnap.docs.forEach((docSnap) => {
      const duel = docSnap.data();
      // A duel that runs to a date stops counting at that date: work done after it is not in the result (settleDuels settles it).
      if (!countsNow(duel, nowMs)) return;
      let delta = 0;
      if (duel.type === 'workout_count') delta = 1;
      else if (duel.type === 'calories') delta = data.caloriesBurned || 0;
      else if (duel.type === 'duration') delta = data.duration || 0;
      if (delta <= 0) return;

      const currentProgress = duel.progress?.[userId] || 0;
      const newProgress = currentProgress + delta;
      const update = { [`progress.${userId}`]: newProgress };

      if (duel.mode === 'first_to_target' && newProgress >= duel.goalTarget) {
        update.status = 'completed';
        update.winnerId = userId;
        update.completedAt = FieldValue.serverTimestamp();
      }
      batch.update(docSnap.ref, update);
    });

    await batch.commit();

    const devicesSnap = await db.
    collection('users').
    doc(userId).
    collection('devices').
    get();
    const tokens = devicesSnap.docs.
    map((d) => d.data().token).
    filter((t) => !!t);

    if (tokens.length > 0) {
      await getMessaging().sendEachForMulticast({
        tokens,
        notification: {
          title: 'Workout complete 💪',
          body: 'Great work! Your stats have been updated.'
        }
      });
    }
  }
);

// Instagram recipe import. Requests to Instagram from a phone get a generic login-wall page, while the same request from Google's
// network returns the real post, so the fetch runs here, using the same extraction pattern as services/recipeExtractionService.js.
//
// Anyone who can reach this address can send it a web address, so it only ever fetches an https address on instagram.com or
// www.instagram.com (judged on the parsed address, and again on every redirect: functions/src/instagramUrl.js), and what it says back
// when something goes wrong is the same few plain sentences whatever the page looked like. The details go to the log, not to the caller.
//
// It also needs to know who is asking: the app sends the person's Firebase sign-in token (lib/signInHeader.js) and a request without a
// good one is answered 401 before anything is read. Each person may import INSTAGRAM_DAILY_CAP posts a day, counted the way the
// Coach's messages are (aiQuota.js: the day ends at midnight Eastern); past that the answer is 429. Only a link that passed the address
// check is counted, and every one that did is, found or not (see INSTAGRAM_DAILY_CAP).
function embedProblem(res, status, logged, detail) {
  console.warn('[instagramEmbed]', logged, detail ?? '');
  const said = {
    400: 'Send the link to an Instagram post.',
    401: 'Sign in to import from Instagram.',
    404: 'No caption was found for that post.',
    405: 'Method not allowed',
    429: 'That is today\'s limit for importing from Instagram. Try again tomorrow.',
    502: 'Instagram did not answer. Try again in a moment.',
    500: 'Something went wrong reading that post.',
  };
  res.status(status).json({ error: said[status] });
}

export const instagramEmbed = onRequest(
  { region: 'us-central1', cors: true },
  async (req, res) => {
    if (req.method !== 'POST') {
      embedProblem(res, 405, 'not a POST');
      return;
    }

    const uid = await signedInUid(req, (token) => getAuth().verifyIdToken(token));
    if (!uid) {
      embedProblem(res, 401, 'no good sign-in token');
      return;
    }

    const { url } = req.body || {};
    const parsed = instagramUrl(url);
    if (!parsed) {
      embedProblem(res, 400, 'not an Instagram address', typeof url === 'string' ? url.slice(0, 200) : typeof url);
      return;
    }

    try {
      const cap = await takeDailyCap({ db: getFirestore(), uid, field: 'instagram', limit: INSTAGRAM_DAILY_CAP });
      if (!cap.ok) {
        embedProblem(res, 429, 'daily limit reached', uid);
        return;
      }

      const response = await fetchFromInstagram(
        embedUrl(parsed),
        { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RecipeBot/1.0)' } },
      );

      if (!response) {
        embedProblem(res, 502, 'redirected away from Instagram', parsed.href);
        return;
      }
      if (!response.ok) {
        embedProblem(res, 502, 'Instagram answered with an error', response.status);
        return;
      }

      const html = await response.text();

      // The caption, and when they are there the user name and picture, in either of the two shapes Instagram has used for them
      // (functions/src/instagramCaption.js).
      const page = readEmbedPage(html);
      if (!page.ok) {
        if (page.reason === 'would-not-decode') {
          embedProblem(res, 500, 'caption would not decode', page.detail);
        } else if (page.reason === 'empty') {
          embedProblem(res, 404, 'caption decoded to nothing');
        } else {
          const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
          embedProblem(res, 404, 'no caption pattern', {
            status: response.status,
            chars: html.length,
            title: titleMatch?.[1] || 'none',
            partialMarker: html.includes('edge_media_to_caption'),
            loginMarker: /log ?in|Log In|challenge|rate.?limit|Sorry, this page/i.test(html),
          });
        }
        return;
      }

      res.status(200).json({ caption: page.caption, username: page.username, thumbnail: page.thumbnail });
    } catch (error) {
      embedProblem(res, 500, 'failed', error?.message);
    }
  }
);

/* ── Spoonacular recipe proxies ──
 * Previously called directly from services/recipeExtractionService.js
 * with process.env.EXPO_PUBLIC_SPOONACULAR_API_KEY read client-side.
 * Same three endpoints, same URL construction, moved server-side so
 * the real key only ever lives here. */

export const extractSpoonacularRecipe = onCall(
  { secrets: [SPOONACULAR_API_KEY], region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    // Recipe import is part of Pro (lib/entitlements.js), here as for the AI import in postLLM; a call costs Spoonacular points.
    await requireFeature(uid, 'recipeImport');
    const { url } = req.data;
    if (!url) {
      throw new HttpsError('invalid-argument', 'url required');
    }

    const extractUrl = `https://api.spoonacular.com/recipes/extract?url=${encodeURIComponent(url)}&includeNutrition=true&apiKey=${SPOONACULAR_API_KEY.value()}`;
    const res = await fetch(extractUrl);
    const data = await res.json().catch(() => null);

    if (!res.ok) {
      console.error('[extractSpoonacularRecipe] request failed', { status: res.status, message: data?.message });
      throw new HttpsError('internal', `Spoonacular extract failed: ${res.status}${data?.message ? ` - ${data.message}` : ''}`);
    }

    return data;
  }
);

export const browseSpoonacularRecipes = onCall(
  { secrets: [SPOONACULAR_API_KEY], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { params, number } = req.data;

    const query = new URLSearchParams({
      ...(params || {}),
      number: String(number || 12),
      addRecipeInformation: 'true',
      addRecipeNutrition: 'true',
      apiKey: SPOONACULAR_API_KEY.value(),
    });
    const res = await fetch(`https://api.spoonacular.com/recipes/complexSearch?${query}`);
    const data = await res.json().catch(() => null);

    if (!res.ok || !Array.isArray(data?.results)) {
      console.error('[browseSpoonacularRecipes] request failed', { status: res.status, message: data?.message });
      throw new HttpsError('internal', `Spoonacular browse failed: ${res.status}${data?.message ? ` - ${data.message}` : ''}`);
    }

    // Only the fields the Recipes tab reads (recipeBrowseTrim.js): the whole answer is megabytes the phone does not use.
    return { ...data, results: trimBrowseResults(data.results) };
  }
);

// Real, new: batches several browseSpoonacularRecipes-shaped queries into
// one callable invocation. The main Recipes screen (app/recipes.jsx) opens
// to four sections (Featured/Post-Workout/Meal Prep/Quick & Easy) that all
// share the same trigger and always fetch together - previously that meant
// four separate httpsCallable round trips, each one independently able to
// cold-start this function from zero (no minInstances is set on any
// function in this file). One batched call means at most one cold start
// instead of up to four firing at once; the four Spoonacular queries
// themselves still run concurrently, just server-side via Promise.all
// below, where a second (or third, or fourth) section doesn't pay a fresh
// cold start just to join the first. A single section's Spoonacular call
// failing returns an empty result for that key instead of rejecting the
// whole batch, matching how each section already fails independently today
// (one bad query shouldn't blank out the other three). Deliberately
// separate from browseSpoonacularRecipes above rather than a replacement -
// search and the category pills on the same screen only ever need one
// section at a time, so there's nothing for them to batch.
export const browseSpoonacularRecipesBatch = onCall(
  { secrets: [SPOONACULAR_API_KEY], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { sections } = req.data;
    if (!Array.isArray(sections) || sections.length === 0) {
      throw new HttpsError('invalid-argument', 'sections required');
    }

    const results = await Promise.all(sections.map(async (section) => {
      const query = new URLSearchParams({
        ...(section?.params || {}),
        number: String(section?.number || 12),
        addRecipeInformation: 'true',
        addRecipeNutrition: 'true',
        apiKey: SPOONACULAR_API_KEY.value(),
      });
      try {
        const res = await fetch(`https://api.spoonacular.com/recipes/complexSearch?${query}`);
        const data = await res.json().catch(() => null);
        if (!res.ok || !Array.isArray(data?.results)) {
          console.error('[browseSpoonacularRecipesBatch] section failed', { key: section?.key, status: res.status, message: data?.message });
          return { key: section?.key, results: [] };
        }
        return { key: section?.key, results: trimBrowseResults(data.results) };
      } catch (error) {
        console.error('[browseSpoonacularRecipesBatch] section threw', { key: section?.key, message: error?.message });
        return { key: section?.key, results: [] };
      }
    }));

    return { sections: results };
  }
);

export const getSpoonacularRecipeById = onCall(
  { secrets: [SPOONACULAR_API_KEY], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { id } = req.data;
    if (!id) {
      throw new HttpsError('invalid-argument', 'id required');
    }

    const res = await fetch(`https://api.spoonacular.com/recipes/${id}/information?includeNutrition=true&apiKey=${SPOONACULAR_API_KEY.value()}`);
    const data = await res.json().catch(() => null);

    if (!res.ok || !data?.title) {
      console.error('[getSpoonacularRecipeById] request failed', { status: res.status, message: data?.message });
      throw new HttpsError('internal', `Spoonacular getById failed: ${res.status}${data?.message ? ` - ${data.message}` : ''}`);
    }

    return data;
  }
);

/* ── ExerciseDB (AscendAPI/RapidAPI) proxy ──
 * Previously services/exerciseDbService.js's runAscendSearch, called
 * with process.env.EXPO_PUBLIC_RAPIDAPI_KEY read client-side. Only
 * this one endpoint is proxied - fetchAscendExercises and
 * fetchAscendBodyParts in that same file are dead code (never called
 * from anywhere reachable) and were removed rather than proxied, since
 * building a proxy for functionality nobody can trigger would be
 * wasted effort. searchAscendExercise's own two-step retry logic (try
 * the exact name, then a simplified name if that comes back empty)
 * stays client-side unchanged - this proxies only the single,
 * underlying search call each of those two attempts makes. */

// Real fix: threshold was never set, so this used AscendAPI's own default
// of 0.4 (0 = exact match, 1 = very loose match, per their docs at
// docs.ascendapi.com) - loose enough that a two-word exercise name like
// "Bicep Curl" could come back with a completely unrelated top result
// (confirmed from a real report: "Bicep Curl" returned a weighted sit-up,
// "Lat Pulldown" returned an unrelated row variant). 0.2 is a meaningfully
// tighter match without being so strict that small wording differences
// between the AI workout planner's phrasing and this database's own names
// return nothing. Paired with a second, independent layer of defense in
// services/exerciseDbService.js's isPlausibleMatch, which checks the
// returned name actually shares real words with the query before
// accepting it - a tighter threshold alone doesn't guarantee that, since
// AscendAPI's fuzzy matching is edit-distance-based, not aware of exercise
// semantics.
export const searchAscendExercise = onCall(
  { secrets: [RAPIDAPI_KEY], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { query } = req.data;
    if (!query) {
      throw new HttpsError('invalid-argument', 'query required');
    }

    const ASCEND_BASE = 'https://edb-with-videos-and-images-by-ascendapi.p.rapidapi.com/api/v1';
    const ASCEND_HOST = 'edb-with-videos-and-images-by-ascendapi.p.rapidapi.com';
    const headers = {
      'x-rapidapi-key': RAPIDAPI_KEY.value(),
      'x-rapidapi-host': ASCEND_HOST,
    };

    const url = `${ASCEND_BASE}/exercises/search?search=${encodeURIComponent(query)}&threshold=0.2`;
    const res = await fetch(url, { headers });

    if (!res.ok) {
      console.warn('[searchAscendExercise] request failed', { status: res.status, query });
      return null;
    }
    const json = await res.json().catch(() => null);
    const results = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
    const top = results[0] || null;
    if (!top) return null;

    // Real, new: the search result above only ever carries a static
    // imageUrl (confirmed against AscendAPI's own docs - see
    // extractExerciseMediaUrl in services/exerciseDbService.js). Fetching
    // this same exercise's full record by id returns real animated
    // gifUrls instead. Done here, server-side, as a second fetch on the
    // same already-proven host/key rather than a new Cloud Function the
    // client would have to call separately - app/workout/active.jsx still
    // only waits on one round trip either way. Falls back to the
    // search-only record (still has a usable static imageUrl) if this
    // second fetch fails for any reason - never worse than before.
    if (top.exerciseId) {
      try {
        const detailRes = await fetch(`${ASCEND_BASE}/exercises/${encodeURIComponent(top.exerciseId)}`, { headers });
        if (detailRes.ok) {
          const detailJson = await detailRes.json().catch(() => null);
          if (detailJson?.data) return detailJson.data;
        } else {
          console.warn('[searchAscendExercise] exercise detail request failed', { status: detailRes.status, exerciseId: top.exerciseId });
        }
      } catch (error) {
        console.warn('[searchAscendExercise] exercise detail request threw', { exerciseId: top.exerciseId, message: error?.message });
      }
    }
    return top;
  }
);

// The demonstration video of an exercise, from YMove's exercise API (ymoveExercise.js has the steps): the workout screen asks with the name it has and
// gets back the exercise's id and name, a video to play and its picture, or null (no match, no video, or YMove could not be asked), and then tries its
// other video source. The key is YMove's API key, held here as a secret and never in the app: firebase functions:secrets:set YMOVE_API_KEY.
// Nothing is saved: YMove's video links expire after 48 hours, and its plan allows streaming only.
const YMOVE_API_KEY = defineSecret('YMOVE_API_KEY');

export const getYmoveExercise = onCall(
  { secrets: [YMOVE_API_KEY], region: 'us-central1', maxInstances: 10, timeoutSeconds: 30 },
  async (req) => {
    requireAuth(req.auth);
    const query = typeof req.data?.query === 'string' ? req.data.query.trim() : '';
    if (!query || query.length > 120) throw new HttpsError('invalid-argument', 'query required');
    const apiKey = YMOVE_API_KEY.value();
    if (!apiKey) throw new HttpsError('failed-precondition', 'YMove is not set up on the server');
    return lookupYmoveExercise({ query, apiKey });
  }
);

// The pictures of exercises, for the grey boxes in the app (ymoveThumbnails.js has what is asked and sent): up to ten names in one call, and for each name
// the addresses of its picture or null. YMove's picture addresses are static and may be kept; no video is asked for, so none of this counts toward the
// plan's monthly limit of exercises. A name that YMove could not be asked about is left out of the answer, so the app asks again later.
export const getYmoveThumbnails = onCall(
  { secrets: [YMOVE_API_KEY], region: 'us-central1', maxInstances: 10, timeoutSeconds: 30 },
  async (req) => {
    requireAuth(req.auth);
    const names = thumbnailNames(req.data?.names);
    if (names === null) throw new HttpsError('invalid-argument', 'names required');
    const apiKey = YMOVE_API_KEY.value();
    if (!apiKey) throw new HttpsError('failed-precondition', 'YMove is not set up on the server');
    return { thumbnails: await lookupYmoveThumbnails({ names, apiKey, fetchFn: retryingFetch() }) };
  }
);

// Food search, one food and barcode lookup from YMove's food API, with the same key and plan as the exercise videos (ymoveFoodRows.js has what is left out
// and why). They answer in the shapes the Calorie API's functions above answer in (rows with calories_100g and so on, a barcode answer with
// nutrition_per_100g), so the app's food screens, rating and USDA fill read them as they did. A failure to reach YMove is an error, and the app says the
// search could not be reached; a barcode YMove has no product for is { found: false }, as before. YMove refuses requests that come too fast (429), so each asks
// once more after a short wait. Nothing is saved and nothing that was searched for or scanned is logged.
const FOOD_CALL = { secrets: [YMOVE_API_KEY], region: 'us-central1', maxInstances: 10, timeoutSeconds: 20 };

function ymoveFoodKey() {
  const apiKey = YMOVE_API_KEY.value();
  if (!apiKey) throw new HttpsError('failed-precondition', 'YMove is not set up on the server');
  return apiKey;
}

export const searchFoodDatabase = onCall(FOOD_CALL, async (req) => {
  requireAuth(req.auth);
  const query = foodSearchText(req.data?.query);
  if (query === null) throw new HttpsError('invalid-argument', 'query required');
  const answer = await searchFoodRows({ query, apiKey: ymoveFoodKey(), fetchFn: retryingFetch() });
  if (!answer) throw new HttpsError('internal', 'Food search could not be reached');
  return answer;
});

export const getFoodFromDatabase = onCall(FOOD_CALL, async (req) => {
  requireAuth(req.auth);
  const id = typeof req.data?.id === 'string' || typeof req.data?.id === 'number' ? String(req.data.id).trim() : '';
  if (!id || id.length > 120) throw new HttpsError('invalid-argument', 'id required');
  const answer = await foodRowById({ id, apiKey: ymoveFoodKey(), fetchFn: retryingFetch() });
  if (!answer) throw new HttpsError('not-found', 'Food could not be loaded');
  return answer;
});

export const lookupFoodBarcode = onCall(FOOD_CALL, async (req) => {
  requireAuth(req.auth);
  const code = typeof req.data?.barcode === 'string' || typeof req.data?.barcode === 'number' ? String(req.data.barcode).trim() : '';
  if (!code) throw new HttpsError('invalid-argument', 'barcode required');
  const answer = await barcodeAnswer({ code, apiKey: ymoveFoodKey(), fetchFn: retryingFetch() });
  if (!answer) throw new HttpsError('internal', 'Barcode lookup could not be reached');
  return answer;
});

/* ── Muscle Visualizer (RapidAPI) proxies ──
 * Previously services/muscleVisualizerService.js's fetchAsDataUri,
 * called with process.env.EXPO_PUBLIC_RAPIDAPI_KEY read client-side.
 * That client-side version used FileReader.readAsDataURL to build a
 * base64 data URI from the fetched blob - FileReader doesn't exist in
 * this server environment, so the equivalent here is Buffer-based:
 * fetch the image, read it as an ArrayBuffer, and base64-encode that
 * directly. Same three URL-building shapes as the three exported
 * client functions, one Cloud Function each to match, sharing this one
 * internal (non-exported) fetch+encode helper since only the URL
 * differs between them. */

async function fetchMuscleVizAsBase64(url, label) {
  const MUSCLE_VIZ_HOST = 'muscle-visualizer-api.p.rapidapi.com';
  const res = await fetch(url, {
    headers: {
      'X-RapidAPI-Key': RAPIDAPI_KEY.value(),
      'X-RapidAPI-Host': MUSCLE_VIZ_HOST,
    },
  });
  if (!res.ok) {
    const bodyText = await res.text().catch(() => '');
    console.error(`[${label}] request failed`, { status: res.status, body: bodyText });
    throw new HttpsError('internal', `Muscle Visualizer ${label} failed: ${res.status} - ${bodyText}`);
  }
  const contentType = res.headers.get('content-type') || 'image/png';
  const arrayBuffer = await res.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString('base64');
  return { base64, contentType };
}

// normalizeMuscleNames (lowercase, trimmed) stays client-side - it's a
// pure, local function with no key involved, no reason to round-trip
// it through a network call.
const MUSCLE_VIZ_BASE = 'https://muscle-visualizer-api.p.rapidapi.com/v1';
// More muscles than the body has: a longer list is not a real request.
const MUSCLE_LIST_MAX = 60;

export const getMuscleVisualizeImage = onCall(
  { secrets: [RAPIDAPI_KEY], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { muscles, color, gender, size } = req.data;
    if (!Array.isArray(muscles) || !muscles.length || muscles.length > MUSCLE_LIST_MAX) {
      throw new HttpsError('invalid-argument', 'muscles required');
    }

    const musclesParam = encodeURIComponent(muscles.join(','));
    const colorParam = encodeURIComponent(color || '#E74C3C');
    const url = `${MUSCLE_VIZ_BASE}/visualize/muscles?muscles=${musclesParam}&color=${colorParam}&gender=${encodeURIComponent(gender || 'male')}&background=transparent&size=${encodeURIComponent(size || 'small')}&format=png`;
    return fetchMuscleVizAsBase64(url, 'getMuscleVisualizeImage');
  }
);

export const getWorkoutVisualizeImage = onCall(
  { secrets: [RAPIDAPI_KEY], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { targetMuscles, secondaryMuscles, gender, size } = req.data;
    if (!Array.isArray(targetMuscles) || !targetMuscles.length || targetMuscles.length > MUSCLE_LIST_MAX) {
      throw new HttpsError('invalid-argument', 'targetMuscles required');
    }

    let url = `${MUSCLE_VIZ_BASE}/visualize/workout?targetMuscles=${encodeURIComponent(targetMuscles.join(','))}&targetMusclesColor=%23E74C3C&gender=${encodeURIComponent(gender || 'male')}&background=transparent&size=${encodeURIComponent(size || 'small')}&format=png`;
    if (Array.isArray(secondaryMuscles) && secondaryMuscles.length) {
      url += `&secondaryMuscles=${encodeURIComponent(secondaryMuscles.join(','))}&secondaryMusclesColor=%23F39C12`;
    }
    return fetchMuscleVizAsBase64(url, 'getWorkoutVisualizeImage');
  }
);

export const getHeatmapVisualizeImage = onCall(
  { secrets: [RAPIDAPI_KEY], region: 'us-central1' },
  async (req) => {
    requireAuth(req.auth);
    const { muscleColors, gender, size } = req.data;
    if (!Array.isArray(muscleColors) || !muscleColors.length || muscleColors.length > MUSCLE_LIST_MAX) {
      throw new HttpsError('invalid-argument', 'muscleColors required');
    }

    const muscles = muscleColors.map((m) => m.muscle);
    const colors = muscleColors.map((m) => encodeURIComponent(m.color));
    const url = `${MUSCLE_VIZ_BASE}/visualize/heatmap?muscles=${encodeURIComponent(muscles.join(','))}&colors=${colors.join(',')}&gender=${encodeURIComponent(gender || 'male')}&background=transparent&size=${encodeURIComponent(size || 'small')}&format=png`;
    return fetchMuscleVizAsBase64(url, 'getHeatmapVisualizeImage');
  }
);

// ---------------------------------------------------------------------------
// Trail search, trail routes and trail photos (TrailAPI and Google Places).
//
// services/hikingService.js used to call both services itself, with the two keys read
// from EXPO_PUBLIC_* variables, which puts them inside the app. These functions make the
// same requests and hand back the service's answer as it came; the app still turns that
// answer into its own trail records exactly as before. Signed-in callers only. Each
// function builds the outgoing address and the fixed parts of the request (the trail
// types, the fields asked for) itself, from values checked in proxyInput.js, so the app
// cannot use them to ask either service anything else.
// ---------------------------------------------------------------------------
const TRAILAPI_BASE = 'https://trailapi-trailapi.p.rapidapi.com';
const TRAILAPI_HOST = 'trailapi-trailapi.p.rapidapi.com';
const PLACES_API_BASE = 'https://places.googleapis.com/v1';

// Trail-relevant Places types and the fields asked for: the same lists the app used.
const PLACES_TRAIL_TYPES = ['hiking_area', 'park', 'state_park', 'national_park'];
const PLACES_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.photos',
  'places.regularOpeningHours',
  'places.types',
  'places.googleMapsUri',
].join(',');

// A small ceiling on how many copies of each run at once, so a flood of calls cannot
// become a flood of paid requests.
const TRAIL_PROXY_OPTIONS = { region: 'us-central1', maxInstances: 10 };

// The first pictures of a places search come back with it, as `photoUri` on the place, so the cards have their pictures when they
// are drawn. Asking for each one separately from the phone (getPlacesPhotoUri below) meant a call per card, each to a function
// that may be starting from nothing: up to ten wake-ups at once, and the pictures showed seconds after the list. The phone draws
// about ten cards at first (the list's own first batch); the rest are asked for as they scroll into view, as before. 500 pixels
// wide is what the list's cards ask for (app/running/hiking/index.jsx). A picture that does not come in time is left out, and the
// phone asks for it the old way.
const PLACES_PHOTOS_WITH_SEARCH = 10;
const PLACES_SEARCH_PHOTO_WIDTH_PX = 500;
const PLACES_SEARCH_PHOTO_WAIT_MS = 3000;

// A Places photo as a short-lived address (Google's own answer; the address needs no key, which is why the phone can load it).
async function placesPhotoUri(photoName, maxWidthPx, signal) {
  const res = await fetch(
    `${PLACES_API_BASE}/${photoName}/media?maxWidthPx=${Math.round(maxWidthPx)}&skipHttpRedirect=true`,
    { headers: { 'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY.value() }, ...(signal ? { signal } : {}) }
  );
  if (!res.ok) {
    console.warn('[getPlacesPhotoUri] request failed', { status: res.status });
    throw new HttpsError('internal', `Places photo failed: ${res.status}`);
  }
  const data = await res.json().catch(() => null);
  if (!data || typeof data.photoUri !== 'string') {
    throw new HttpsError('internal', 'Places photo sent no address');
  }
  return data.photoUri;
}

// Puts `photoUri` on each of the first places that has a photo, all at once. Never fails the search: a place whose picture could
// not be had is left as it is.
async function addPhotoAddresses(places) {
  if (!Array.isArray(places)) return;
  await Promise.all(places.slice(0, PLACES_PHOTOS_WITH_SEARCH).map(async (place) => {
    const photoName = placePhotoName(place?.photos?.[0]?.name);
    if (photoName === null) return;
    try {
      place.photoUri = await placesPhotoUri(photoName, PLACES_SEARCH_PHOTO_WIDTH_PX, AbortSignal.timeout(PLACES_SEARCH_PHOTO_WAIT_MS));
    } catch (e) {
      // Left out: the phone asks for this picture on its own when the card is drawn.
    }
  }));
}

function trailApiHeaders() {
  return { 'x-rapidapi-key': TRAILAPI_KEY.value(), 'x-rapidapi-host': TRAILAPI_HOST };
}

async function trailApiGet(path, label) {
  const res = await fetch(`${TRAILAPI_BASE}${path}`, { method: 'GET', headers: trailApiHeaders() });
  if (!res.ok) {
    console.warn(`[${label}] request failed`, { status: res.status });
    throw new HttpsError('internal', `TrailAPI ${label} failed: ${res.status}`);
  }
  return res;
}

export const searchTrailApiNearby = onCall(
  { ...TRAIL_PROXY_OPTIONS, secrets: [TRAILAPI_KEY] },
  async (req) => {
    requireAuth(req.auth);
    const lat = numberInRange(req.data?.latitude, -90, 90);
    const lon = numberInRange(req.data?.longitude, -180, 180);
    const radiusMiles = numberInRange(req.data?.radiusMiles, 0, 200);
    if (lat === null || lon === null || radiusMiles === null) {
      throw new HttpsError('invalid-argument', 'latitude, longitude and radiusMiles required');
    }
    const res = await trailApiGet(`/?lat=${lat}&lon=${lon}&radius=${Math.round(radiusMiles)}`, 'searchTrailApiNearby');
    const data = await res.json().catch(() => null);
    if (data === null) throw new HttpsError('internal', 'TrailAPI search sent no readable answer');
    return data;
  }
);

export const getTrailApiMaps = onCall(
  { ...TRAIL_PROXY_OPTIONS, secrets: [TRAILAPI_KEY] },
  async (req) => {
    requireAuth(req.auth);
    const trailId = trailServiceId(req.data?.trailId);
    if (trailId === null) throw new HttpsError('invalid-argument', 'trailId required');
    const res = await trailApiGet(`/trails/${encodeURIComponent(trailId)}/maps/`, 'getTrailApiMaps');
    const data = await res.json().catch(() => null);
    if (data === null) throw new HttpsError('internal', 'TrailAPI maps sent no readable answer');
    return data;
  }
);

export const getTrailApiGpx = onCall(
  { ...TRAIL_PROXY_OPTIONS, secrets: [TRAILAPI_KEY] },
  async (req) => {
    requireAuth(req.auth);
    const mapId = trailServiceId(req.data?.mapId);
    if (mapId === null) throw new HttpsError('invalid-argument', 'mapId required');
    const res = await trailApiGet(`/trails/map/${encodeURIComponent(mapId)}/gpx/`, 'getTrailApiGpx');
    // GPX is XML, so it goes back as text for the app to parse.
    return { gpx: await res.text() };
  }
);

export const searchPlacesNearby = onCall(
  { ...TRAIL_PROXY_OPTIONS, secrets: [GOOGLE_PLACES_API_KEY] },
  async (req) => {
    requireAuth(req.auth);
    const latitude = numberInRange(req.data?.latitude, -90, 90);
    const longitude = numberInRange(req.data?.longitude, -180, 180);
    // Places accepts a radius above 0 and up to 50,000 metres.
    const radiusMeters = numberInRange(req.data?.radiusMeters, 1, 50000);
    if (latitude === null || longitude === null || radiusMeters === null) {
      throw new HttpsError('invalid-argument', 'latitude, longitude and radiusMeters required');
    }
    const res = await fetch(`${PLACES_API_BASE}/places:searchNearby`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY.value(),
        'X-Goog-FieldMask': PLACES_FIELD_MASK,
      },
      body: JSON.stringify({
        includedTypes: PLACES_TRAIL_TYPES,
        maxResultCount: 20,
        rankPreference: 'DISTANCE',
        locationRestriction: { circle: { center: { latitude, longitude }, radius: radiusMeters } },
      }),
    });
    if (!res.ok) {
      console.warn('[searchPlacesNearby] request failed', { status: res.status });
      throw new HttpsError('internal', `Places searchNearby failed: ${res.status}`);
    }
    const data = await res.json().catch(() => null);
    if (data === null) throw new HttpsError('internal', 'Places search sent no readable answer');
    await addPhotoAddresses(data.places);
    return data;
  }
);

// A Places photo as a short-lived address the phone can show. (Google's own answer; the
// address needs no key, which is why the phone can load it directly.)
export const getPlacesPhotoUri = onCall(
  { ...TRAIL_PROXY_OPTIONS, secrets: [GOOGLE_PLACES_API_KEY] },
  async (req) => {
    requireAuth(req.auth);
    const photoName = placePhotoName(req.data?.photoName);
    if (photoName === null) throw new HttpsError('invalid-argument', 'photoName required');
    // Places accepts 1 to 4800.
    const maxWidthPx = req.data?.maxWidthPx === undefined ? 500 : numberInRange(req.data.maxWidthPx, 1, 4800);
    if (maxWidthPx === null) throw new HttpsError('invalid-argument', 'maxWidthPx must be 1 to 4800');
    return { photoUri: await placesPhotoUri(photoName, maxWidthPx) };
  }
);

// ---------------------------------------------------------------------------
// Delete my account: erases everything stored about the caller, then their
// sign-in account (see accountErasure.js for exactly what and in what order).
//
// Only the signed-in person can delete themselves, and only if they signed in
// within the last 5 minutes, the same rule Firebase applies to deleting your
// own account from the phone. The app asks them to sign in again when this
// answers `failed-precondition`.
// ---------------------------------------------------------------------------
const RECENT_SIGN_IN_SECONDS = 5 * 60;

// Stops ROOK sending wearable data for this person. Best effort: the erase does
// not fail if ROOK is down.
async function revokeRookForUser(uid) {
  const headers = rookBasicAuthHeader();
  const list = await fetch(`${ROOK_API_BASE}/api/v2/user_id/${uid}/data_sources/authorized`, { headers });
  if (!list.ok) throw new Error(`ROOK source list failed: ${list.status}`);
  const body = await list.json();
  for (const source of body.data_sources || []) {
    const name = source?.data_source;
    if (!name || source.authorized === false) continue;
    await fetch(`${ROOK_API_BASE}/api/v1/user_id/${uid}/data_sources/revoke_auth`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ data_source: name }),
    });
  }
}

// The Apple user id linked to this account, or null when they never used Sign in with Apple. If the account cannot be read for
// any reason other than not existing, this refuses rather than guess: guessing "no Apple" would erase an Apple account
// without disconnecting it.
async function linkedAppleUserId(uid) {
  let record;
  try {
    record = await getAuth().getUser(uid);
  } catch (e) {
    if (e?.code === 'auth/user-not-found') return null;
    console.error('[deleteMyAccount] could not read the sign-in account:', e?.code || e?.message || e);
    throw new HttpsError('unavailable', 'apple-check-failed');
  }
  const apple = (record?.providerData || []).find((p) => p?.providerId === 'apple.com');
  return apple ? String(apple.uid) : null;
}

// What the app is told when Apple would not take the token back. Nothing has been erased at this point.
const APPLE_FAILURES = {
  'invalid-code': ['failed-precondition', 'apple-code-rejected'],
  'wrong-account': ['failed-precondition', 'apple-wrong-account'],
  unavailable: ['unavailable', 'apple-unavailable'],
};

export const deleteMyAccount = onCall(
  {
    secrets: [ROOK_CLIENT_UUID, ROOK_CLIENT_SECRET, APPLE_KEY_ID, APPLE_PRIVATE_KEY],
    region: 'us-central1',
    timeoutSeconds: 540,
    memory: '512MiB',
  },
  async (req) => {
    const uid = requireAuth(req.auth);
    const signedInAt = Number(req.auth?.token?.auth_time);
    if (!Number.isFinite(signedInAt) || Date.now() / 1000 - signedInAt > RECENT_SIGN_IN_SECONDS) {
      throw new HttpsError('failed-precondition', 'recent-login-required');
    }

    // First, before anything is erased: an account that signs in with Apple must be disconnected from the person's Apple ID
    // (App Review guideline 5.1.1(v)). The app gets a fresh one-time code from Apple for this; if Apple will not take it back the
    // person is told, nothing is lost, and they can try again.
    const appleUserId = await linkedAppleUserId(uid);
    if (appleUserId) {
      const code = typeof req.data?.appleAuthorizationCode === 'string' ? req.data.appleAuthorizationCode.trim() : '';
      if (!code) throw new HttpsError('failed-precondition', 'apple-code-required');
      try {
        await revokeAppleGrant({
          authorizationCode: code,
          expectedUserId: appleUserId,
          keyId: APPLE_KEY_ID.value(),
          privateKey: APPLE_PRIVATE_KEY.value(),
        });
      } catch (e) {
        console.error('[deleteMyAccount] could not revoke the Apple token:', e?.code || 'unknown');
        const [status, message] = APPLE_FAILURES[e?.code] || ['internal', 'apple-revoke-failed'];
        throw new HttpsError(status, message);
      }
    }

    const result = await eraseUserAccount({
      uid,
      db: getFirestore(),
      bucket: getStorage().bucket(),
      auth: getAuth(),
      revokeIntegrations: revokeRookForUser,
    });

    if (!result.ok) {
      const failed = result.steps.filter((s) => !s.ok && s.required !== false).map((s) => s.name);
      throw new HttpsError('internal', 'delete-incomplete', { failed });
    }
    return { deleted: true };
  }
);

// The member count on a community group follows the people who joined it: when a person's own users/{uid}/groupMemberships/{groupId}
// document appears the count goes up by one, and when it goes (they left, or their account was erased) it goes down by one. The app
// does not write the count, and the rules let only an admin change a group. See groupMemberCount.js.
export const onGroupJoined = onDocumentCreated(
  { document: 'users/{uid}/groupMemberships/{groupId}', region: 'us-central1' },
  (event) => changeMemberCount({
    db: getFirestore(),
    groupId: event.params.groupId,
    delta: 1,
    eventId: event.id,
    stamp: FieldValue.serverTimestamp(),
  })
);

export const onGroupLeft = onDocumentDeleted(
  { document: 'users/{uid}/groupMemberships/{groupId}', region: 'us-central1' },
  (event) => changeMemberCount({
    db: getFirestore(),
    groupId: event.params.groupId,
    delta: -1,
    eventId: event.id,
    stamp: FieldValue.serverTimestamp(),
  })
);

// The like, comment and share counts on a community post follow the documents that make them: when a person's like
// (communityPosts/{postId}/likes/{uid}), comment or share (shares/{uid}) appears the count goes up by one, and when it goes it
// goes down by one. The app does not write the counts and the rules refuse anyone who tries. Each event is applied once, so a
// repeated delivery or a retry after a failure never counts twice. See postCounters.js.
const postCountTrigger = (kind, path, delta, onEvent) => onEvent(
  { document: path, region: 'us-central1', retry: true },
  (event) => changePostCount({
    db: getFirestore(),
    postId: event.params.postId,
    kind,
    delta,
    eventId: event.id,
    stamp: FieldValue.serverTimestamp(),
  })
);

export const onPostLiked = postCountTrigger('likes', 'communityPosts/{postId}/likes/{uid}', 1, onDocumentCreated);
export const onPostUnliked = postCountTrigger('likes', 'communityPosts/{postId}/likes/{uid}', -1, onDocumentDeleted);
export const onPostCommented = postCountTrigger('comments', 'communityPosts/{postId}/comments/{commentId}', 1, onDocumentCreated);
export const onCommentRemoved = postCountTrigger('comments', 'communityPosts/{postId}/comments/{commentId}', -1, onDocumentDeleted);
export const onPostShared = postCountTrigger('shares', 'communityPosts/{postId}/shares/{uid}', 1, onDocumentCreated);
export const onShareRemoved = postCountTrigger('shares', 'communityPosts/{postId}/shares/{uid}', -1, onDocumentDeleted);

// A person's XP, level, streak and distance are kept here, not by the app. The app files a claim for what it earned as
// users/{uid}/xpClaims/{claimId} (the rules let it create one and never change it); this checks it, adds it to the ledger at
// users/{uid}/stats/xp, and puts the result on the leaderboard entry, which the rules let only a function write. A failed run is
// tried again (each claim is applied once however many times that happens). See xpLedger.js and xpRules.js.
async function accountCreatedMs(uid) {
  try {
    const user = await getAuth().getUser(uid);
    const created = Date.parse(user.metadata && user.metadata.creationTime);
    return Number.isFinite(created) ? created : null;
  } catch (e) {
    // An account that no longer exists has no age; anything else is worth trying again.
    if (e && e.code === 'auth/user-not-found') return null;
    throw e;
  }
}

export const onXpClaim = onDocumentCreated(
  { document: 'users/{uid}/xpClaims/{claimId}', region: 'us-central1', retry: true },
  async (event) => {
    const db = getFirestore();
    const outcome = await handleClaim({
      db,
      uid: event.params.uid,
      claimId: event.params.claimId,
      accountCreatedMs: () => accountCreatedMs(event.params.uid),
    });
    // The ledger's XP, level and streak may have just moved, and a race, journey or hike may have just been accepted: see what that
    // unlocks (unlocks.js). A failure is logged, not thrown, so it does not make the claim run again; the next claim, workout or
    // sign-in works the unlocks out again.
    if (outcome !== 'gone' && outcome !== 'ignored') {
      try {
        await runUnlocks({ db, uid: event.params.uid });
      } catch (e) {
        console.error('[onXpClaim] unlocks failed', e);
      }
    }
    return outcome;
  }
);

// What the person's records add up to, for the app to catch up when it opens: counts the lifetime workout totals if they are not
// there yet (or are from before the totals were counted on the server), and works out every achievement and badge earned so far.
// What comes of it reaches the phone through the documents it follows (services/progressSync.js); the totals are returned too.
export const syncMyProgress = onCall(
  { region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const { totals } = await runUnlocks({ db: getFirestore(), uid });
    return { totals };
  }
);

// A Battle Pass tier is claimed here, not on the phone: it is recorded (users/{uid}/data/battlePass) only once the level in the XP
// ledger has reached the tier. See unlocks.js.
export const claimBattlePassTier = onCall(
  { region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const tier = req.data && req.data.tier;
    const result = await claimTier({ db: getFirestore(), uid, tier });
    if (result.status === 'invalid') throw new HttpsError('invalid-argument', 'tier must be a whole number from 1 to 100');
    return result;
  }
);

// The reward on a Premium tier (every fifth one) is claimed here, by a person with the Premium Pass whose level has reached it, and given here:
// bonus AI messages, a free body scan, a week of Legend, or a single-use code for the shop. See premiumPass.js.
export const claimPremiumReward = onCall(
  { region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const tier = req.data && req.data.tier;
    const result = await claimPremiumRewardFor({ db: getFirestore(), uid, tier });
    if (result.status === 'invalid') throw new HttpsError('invalid-argument', 'tier must be a whole number from 5 to 100 that is a multiple of 5');
    return result;
  }
);

// Zown Coins are spent here, on a message pack: the coins come off the person's balance and the pack's bonus AI messages are added, in one
// transaction. Coins are earned on Battle Pass tiers (claimBattlePassTier) and on nothing else. See coinRedeem.js and lib/zownCoins.js.
export const redeemCoins = onCall(
  { region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const packId = req.data && req.data.packId;
    const result = await redeemCoinsFor({ db: getFirestore(), uid, packId });
    if (result.status === 'invalid') throw new HttpsError('invalid-argument', 'packId must be one of the message packs coins can buy');
    return result;
  }
);

// The person's invite code (made the first time it is asked for) and how their invites are going, and joining with a friend's code, which
// gives both of them free Pro days. Everything is decided here, not on the phone. See referrals.js.
export const getInviteStatus = onCall(
  { region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    return inviteStatusFor({ db: getFirestore(), uid });
  }
);

export const redeemInviteCode = onCall(
  { region: 'us-central1' },
  async (req) => {
    const uid = requireAuth(req.auth);
    const code = req.data && typeof req.data.code === 'string' ? req.data.code.slice(0, 64) : '';
    return redeemInvite({ db: getFirestore(), uid, code, accountCreatedMs: () => accountCreatedMs(uid) });
  }
);

// Duels that run to a date are settled once the date has passed (duelSettle.js). Hourly, so a duel is settled within the hour.
// The settle is safe to run twice: a duel already settled is skipped.
export const settleDuels = onSchedule(
  { schedule: 'every 60 minutes', region: 'us-central1', timeZone: 'UTC' },
  async () => {
    const result = await settleExpiredDuels({ db: getFirestore() });
    if (result.settled > 0) console.log('[settleDuels] settled', result);
  }
);

// The app cannot write XP on a leaderboard entry, so an entry it has just created (the first one, or one put back after the person
// chose to be shown again) is filled in from the ledger here.
export const onLeaderboardEntryCreated = onDocumentCreated(
  { document: 'leaderboard/{uid}', region: 'us-central1' },
  (event) => fillLeaderboardEntry({
    db: getFirestore(),
    uid: event.params.uid,
    entry: event.data && event.data.data(),
  })
);
