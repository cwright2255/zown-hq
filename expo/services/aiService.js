import { useExpStore } from '@/store/expStore';
import { wearableService } from '@/services/wearableService';
import { useUserStore } from '@/store/userStore';
import { listDietRestrictions, getDietProfile, dietAiNote } from '@/lib/dietProfile';
import { ALCOHOL_NUTRITION_NOTE } from '@/lib/alcoholGuidance';
import { getGoalLabels, INJURY_LABELS } from '@/lib/userProfileData';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../src/config/firebase';
import { localDateKey } from '@/lib/localDate';
import { upgradeFromError } from '@/lib/upgradePrompt';
import { parseBrief } from '@/lib/todayBrief';
import { parseFacts } from '@/lib/coachMemory';
import { parseWordingReply } from '@/lib/sessionWording';

const withTimeout = async (p, ms, signal) => {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => {
      if (signal && 'aborted' in signal && signal.aborted) return;
      reject(new Error('Request timed out'));
    }, ms);
    p.then((v) => {
      clearTimeout(id);
      resolve(v);
    }).catch((e) => {
      clearTimeout(id);
      reject(e);
    });
  });
};

// Real fix: this previously fetched `${API_BASE_URL}/text/llm/` directly,
// a route that was never actually a real Cloud Function - unlike every
// other AI feature in this app, which all correctly use httpsCallable.
// Now calls the real postLLM Cloud Function (functions/src/index.js),
// added alongside this fix specifically to be its real backend. Retry/
// timeout/validation behavior is otherwise unchanged.
// `kind` says which AI allowance the request uses ('coach' and 'assist' share the month's messages, 'insight' is counted by the day,
// lib/entitlements.js); a request that does not say is counted as the Coach on the server.
const postLLM = async (messages, timeoutMs = 30000, retries = 1, kind) => {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const fn = httpsCallable(functions, 'postLLM');
      const result = await withTimeout(fn(kind ? { messages, kind } : { messages }), timeoutMs);
      const data = result?.data;
      if (!data || typeof data.completion !== 'string') throw new Error('Invalid LLM response');
      return data;
    } catch (e) {
      lastErr = e;
      // A daily limit or a plan that is too low is not a glitch: asking again gets the same answer.
      if (upgradeFromError(e)) break;
      if (attempt === retries) break;
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('LLM request failed');
};

const parseJSONSafe = (text) => {
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
};

const normalizeExercise = (e, fallbackDifficulty, idx) => {
  const name = typeof e?.name === 'string' && e.name.trim().length > 0 ? e.name : `Exercise ${idx + 1}`;
  const sets = Number.isFinite(e?.sets) ? Number(e.sets) : 3;
  const reps = Number.isFinite(e?.reps) ? Number(e.reps) : 10;
  const restTime = Number.isFinite(e?.restTime) ? Number(e.restTime) : 60;
  const description = typeof e?.description === 'string' ? e.description : '';
  const muscleGroups = Array.isArray(e?.muscleGroups) ? e.muscleGroups.map((m) => String(m)) : [];
  const equipment = Array.isArray(e?.equipment) ? e.equipment.map((m) => String(m)) : [];
  const difficulty = ['beginner', 'intermediate', 'advanced'].includes(e?.difficulty) ? e.difficulty : fallbackDifficulty;
  const duration = Number.isFinite(e?.duration) ? Number(e.duration) : undefined;
  const imageUrl = typeof e?.imageUrl === 'string' && e.imageUrl ? e.imageUrl : 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=500';
  return {
    id: `ex-${Date.now()}-${idx}`,
    name,
    sets,
    reps,
    duration,
    restTime,
    description,
    imageUrl,
    difficulty,
    muscleGroups,
    equipment
  };
};

const getWorkoutImage = (category) => {
  const images = {
    strength: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=500',
    cardio: 'https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?w=500',
    flexibility: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=500',
    hiit: 'https://images.unsplash.com/photo-1599058917212-d750089bc07e?w=500',
    yoga: 'https://images.unsplash.com/photo-1575052814086-f385e2e2ad1b?w=500',
    pilates: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?w=500',
    crossfit: 'https://images.unsplash.com/photo-1526506118085-60ce8714f8c5?w=500',
    bodyweight: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=500'
  };
  const key = typeof category === 'string' ? category.toLowerCase() : '';
  return images[key] ?? 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=500';
};

const calculateXpReward = (difficulty, duration) => {
  const baseXp = 50;
  const mult = difficulty === 'beginner' ? 1 : difficulty === 'intermediate' ? 1.5 : difficulty === 'advanced' ? 2 : 1;
  const dur = Math.max(1, Math.ceil((Number.isFinite(duration) ? duration : 30) / 15));
  return Math.round(baseXp * mult * dur);
};

const getUserDietaryContext = () => {
  try {
    const user = typeof useUserStore !== 'undefined' ? useUserStore.getState().user : null;
    // Goals live on user.fitnessMetrics.targetGoals (onboarding / Edit Profile);
    // user.goals was never filled in, so this used to always be empty.
    const goals = getGoalLabels(user);
    const injuries = (Array.isArray(user?.fitnessMetrics?.injuries) ? user.fitnessMetrics.injuries : [])
      .map((id) => INJURY_LABELS[id] || String(id).replace(/_/g, ' '));
    const pref = user?.preferences?.dietaryPreference;
    // Real fix: this used to read user.preferences.dietaryPreference, a
    // field nothing sets, so these prompts never knew the user's diet.
    const restrictions = listDietRestrictions(user);
    if (typeof pref === 'string' && pref.trim().length > 0) {
      restrictions.push(pref.trim());
    }
    // What the AI is told about the chosen diet (what it is, what to watch, who needs a doctor).
    const dietNote = dietAiNote(getDietProfile(user).dietId);
    return { goals, restrictions, injuries, dietNote };
  } catch (e) {
    console.warn('[AI] user dietary context unavailable', e);
    return { goals: [], restrictions: [], injuries: [], dietNote: '' };
  }
};

export const chatAI = async (messages, timeoutMs = 30000, kind = 'coach') => {
  const data = await postLLM(messages, timeoutMs, 1, kind);
  return data.completion;
};

export const generateWorkoutPlan = async (request) => {
  try {
    console.log('[AI] generateWorkoutPlan request', request);
    let recoveryNote = '';
    try {
      const mood = await wearableService.getMoodDataFromWearables();
      if (mood) {
        const readinessLabel = mood.confidence >= 70 ? 'high-confidence' : mood.confidence >= 40 ? 'medium-confidence' : 'low-confidence';
        recoveryNote = `TodayRecovery(mood:${mood.mood}/5, energy:${mood.energy}/5, stress:${mood.stress}/5, sleep:${mood.sleep}/5, confidence:${mood.confidence} ${readinessLabel}).`;
      } else {
        recoveryNote = '';
      }
    } catch (e) {
      console.warn('[AI] wearable recovery fetch failed', e);
      recoveryNote = '';
    }

    const userCtx = getUserDietaryContext();
    const sys = {
      role: 'system',
      content:
      'You are a professional fitness trainer. Respond with ONLY valid minified JSON matching the schema {"name":string,"description":string,"difficulty":"beginner"|"intermediate"|"advanced","duration":number,"category":string,"exercises":[{"name":string,"description":string,"muscleGroups":string[],"sets":number,"reps":number,"duration"?:number,"restTime":number,"equipment":string[],"difficulty"?:"beginner"|"intermediate"|"advanced"}]}. No markdown, no code fences. If TodayRecovery indicates low recovery (mood<=2 or energy<=2 or stress>=4 or sleep<=2), favor deload, technique, mobility, zone2 and reduce volume/intensity by 20-40% with longer rests. If high recovery (mood>=4 and energy>=4 and stress<=2 and sleep>=4), you may increase intensity/volume modestly (10-20%) while staying safe. Respect user dietary restrictions for intra/post-workout fueling suggestions if any are implied.'
    };
    const combinedGoals = (request.goals && request.goals.length > 0 ? request.goals : userCtx.goals) ?? [];
    const usr = {
      role: 'user',
      content:
      `Create a workout plan. Level: ${request.fitnessLevel}. Goals: ${combinedGoals.join(', ')}. Duration: ${request.duration} minutes. Equipment: ${request.equipment.length > 0 ? request.equipment.join(', ') : 'none'}. PreferredGoalDefaults: ${userCtx.goals.join(', ')}. ${userCtx.restrictions.length > 0 ? `DietaryRestrictions:${userCtx.restrictions.join(', ')}.` : ''} ${userCtx.injuries.length > 0 ? `Injuries/areas to protect (avoid or modify exercises that stress them): ${userCtx.injuries.join(', ')}.` : ''} Include 4-8 exercises and ensure realistic rest times and reps. ${recoveryNote}`
    };

    const data = await postLLM([sys, usr], 35000, 1);
    const raw = typeof data.completion === 'string' ? data.completion.trim() : '';
    const parsed = parseJSONSafe(raw);
    const name = typeof parsed?.name === 'string' && parsed.name ? parsed.name : 'Personalized Workout';
    const description = typeof parsed?.description === 'string' ? parsed.description : '';
    const difficulty = ['beginner', 'intermediate', 'advanced'].includes(parsed?.difficulty) ? parsed.difficulty : request.fitnessLevel;
    const duration = Number.isFinite(parsed?.duration) ? Number(parsed.duration) : request.duration;
    const category = typeof parsed?.category === 'string' && parsed.category ? parsed.category : 'strength';
    const exercisesSource = Array.isArray(parsed?.exercises) ? parsed.exercises : [];
    const exercises = exercisesSource.slice(0, 12).map((e, i) => normalizeExercise(e, difficulty, i));
    const equipment = Array.isArray(parsed?.equipment) ? parsed.equipment.map((x) => String(x)) : request.equipment;
    const muscleGroups = Array.from(new Set(exercises.flatMap((e) => e.muscleGroups))).slice(0, 8);
    const calories = Math.max(50, Math.round((duration || 30) * (difficulty === 'advanced' ? 9 : difficulty === 'intermediate' ? 7 : 5)));

    const workout = {
      id: `ai-${Date.now()}`,
      name,
      description,
      duration,
      difficulty,
      category,
      exercises,
      imageUrl: getWorkoutImage(category),
      equipment,
      muscleGroups,
      calories,
      xpReward: calculateXpReward(difficulty, duration),
      isCustom: false
    };

    try {
      if (typeof useExpStore !== 'undefined') {
        const addExpActivity = useExpStore.getState().addExpActivity;
        addExpActivity({
          id: Date.now().toString(),
          type: 'mainMission',
          baseExp: 1125,
          multiplier: 1.0,
          date: localDateKey(),
          description: `Created ${workout.name} workout plan`,
          completed: true
        }, useUserStore.getState().user?.uid);
      }
    } catch (e) {
      console.error('EXP add error', e);
    }

    return workout;
  } catch (error) {
    console.error('Error generating workout plan', error);
    throw new Error('Failed to generate workout plan. Please try again.');
  }
};

export const generateNutritionAdvice = async (
goals,
currentWeight,
targetWeight,
dietaryRestrictions) =>
{
  try {
    let recoveryNote = '';
    // Stays null when there is no wearable reading: the XP history below must not claim a readiness nobody measured.
    let readiness = null;
    try {
      const mood = await wearableService.getMoodDataFromWearables();
      if (mood) {
        const high = mood.mood >= 4 && mood.energy >= 4 && mood.stress <= 2 && mood.sleep >= 4;
        const low = mood.mood <= 2 || mood.energy <= 2 || mood.sleep <= 2 || mood.stress >= 4;
        readiness = high ? 'high' : low ? 'low' : 'medium';
        const readinessLabel = mood.confidence >= 70 ? 'high-confidence' : mood.confidence >= 40 ? 'medium-confidence' : 'low-confidence';
        recoveryNote = `TodayRecovery(mood:${mood.mood}/5, energy:${mood.energy}/5, stress:${mood.stress}/5, sleep:${mood.sleep}/5, readiness:${readiness}, confidence:${mood.confidence} ${readinessLabel}).`;
      }
    } catch (e) {
      console.warn('[AI] wearable recovery fetch failed', e);
    }

    const userCtx = getUserDietaryContext();
    const finalGoals = goals && goals.length > 0 ? goals : userCtx.goals;
    const finalRestrictions = (dietaryRestrictions && dietaryRestrictions.length > 0 ? dietaryRestrictions : userCtx.restrictions) ?? [];
    // The note describes the diet from the profile, so it is only used when the restrictions came from the profile too.
    const dietGuidance = dietaryRestrictions && dietaryRestrictions.length > 0 ? '' : userCtx.dietNote;
    const sys = {
      role: 'system',
      content:
      'You are a certified nutritionist. Use TodayRecovery if provided to autoregulate nutrition. Rules: High readiness -> raise carbs by 10-20% (focus starches around training), modestly lower fats, keep protein ~1.6-2.2 g/kg. Low readiness -> emphasize recovery foods (omega-3, berries, leafy greens, turmeric/ginger), keep protein ~1.8-2.2 g/kg, shift carbs to lower-GI and earlier in day, add electrolytes and fluids, limit caffeine late. Medium -> balanced split. Respect restrictions. Output 120-180 words, terse bullet-like lines. Include: daily calories, macro split with gram targets, fueling timing, 3-5 food ideas, 2 tips adapted to readiness. No preamble. ' + ALCOHOL_NUTRITION_NOTE
    };
    const usr = {
      role: 'user',
      content:
      `Goals: ${finalGoals.join(', ')}. PreferredGoalDefaults: ${userCtx.goals.join(', ')}. ${currentWeight ? `Current: ${currentWeight}kg. ` : ''}${targetWeight ? `Target: ${targetWeight}kg. ` : ''}${finalRestrictions.length > 0 ? `Restrictions: ${finalRestrictions.join(', ')}. ` : ''}${dietGuidance ? `DietGuidance: ${dietGuidance}. ` : ''}${recoveryNote} Provide precise, safe, practical guidance for today.`
    };

    const data = await postLLM([sys, usr], 28000, 1);
    try {
      if (typeof useExpStore !== 'undefined') {
        const addExpActivity = useExpStore.getState().addExpActivity;
        addExpActivity({
          id: Date.now().toString(),
          type: 'sideMission',
          baseExp: 375,
          multiplier: 1.0,
          date: localDateKey(),
          description: readiness ? `Received nutrition advice (${readiness} readiness)` : 'Received nutrition advice',
          completed: true
        }, useUserStore.getState().user?.uid);
      }
    } catch (e) {
      console.error('EXP add error', e);
    }
    return data.completion;
  } catch (error) {
    console.error('Error generating nutrition advice', error);
    throw new Error('Failed to generate nutrition advice. Please try again.');
  }
};

export const getAIDailyTargets = async (params) => {
  try {
    let readiness = 'medium';
    let recoveryNote = '';
    try {
      const mood = await wearableService.getMoodDataFromWearables();
      if (mood) {
        const high = mood.mood >= 4 && mood.energy >= 4 && mood.stress <= 2 && mood.sleep >= 4;
        const low = mood.mood <= 2 || mood.energy <= 2 || mood.sleep <= 2 || mood.stress >= 4;
        readiness = high ? 'high' : low ? 'low' : 'medium';
        const readinessLabel = mood.confidence >= 70 ? 'high-confidence' : mood.confidence >= 40 ? 'medium-confidence' : 'low-confidence';
        recoveryNote = `TodayRecovery(mood:${mood.mood}/5, energy:${mood.energy}/5, stress:${mood.stress}/5, sleep:${mood.sleep}/5, readiness:${readiness}, confidence:${mood.confidence} ${readinessLabel}).`;
      }
    } catch (e) {
      console.warn('[AI] wearable readiness unavailable', e);
    }

    const userCtx = getUserDietaryContext();
    const finalGoals = params.goals && params.goals.length > 0 ? params.goals : userCtx.goals;
    const finalRestrictions = (params.dietaryRestrictions && params.dietaryRestrictions.length > 0 ? params.dietaryRestrictions : userCtx.restrictions) ?? [];
    const dietGuidance = params.dietaryRestrictions && params.dietaryRestrictions.length > 0 ? '' : userCtx.dietNote;
    const sys = {
      role: 'system',
      content:
      'You are a sports nutrition coach. Return ONLY minified JSON matching {"calories":number,"protein":number,"carbs":number,"fat":number,"water":number,"rationale"?:string}. Use readiness to auto-regulate: high -> +10-20% carbs and calories, slight fat down; low -> carbs -10-20% (prefer low-GI), increase water/electrolytes by 250-500ml, keep protein 1.8-2.2 g/kg; medium -> balanced. Respect dietary restrictions. No text outside JSON.'
    };

    const usr = {
      role: 'user',
      content: `Goals: ${finalGoals.join(', ')}. PreferredGoalDefaults: ${userCtx.goals.join(', ')}. ${params.currentWeightKg ? `Weight:${params.currentWeightKg}kg. ` : ''}Activity:${params.activityLevel ?? 'moderate'}. ${finalRestrictions.length > 0 ? `Restrictions:${finalRestrictions.join(', ')}. ` : ''}${dietGuidance ? `DietGuidance:${dietGuidance}. ` : ''}${recoveryNote}`
    };


    const data = await postLLM([sys, usr], 22000, 1);
    const raw = typeof data.completion === 'string' ? data.completion.trim() : '';
    const parsed = parseJSONSafe(raw);
    if (parsed && Number.isFinite(parsed.calories) && Number.isFinite(parsed.protein) && Number.isFinite(parsed.carbs) && Number.isFinite(parsed.fat)) {
      return {
        calories: Math.max(1000, Math.round(parsed.calories)),
        protein: Math.max(0, Math.round(parsed.protein)),
        carbs: Math.max(0, Math.round(parsed.carbs)),
        fat: Math.max(0, Math.round(parsed.fat)),
        water: Math.max(1500, Math.round(parsed.water ?? 2000)),
        rationale: typeof parsed.rationale === 'string' ? parsed.rationale : undefined
      };
    }
    throw new Error('Invalid AI targets');
  } catch (e) {
    console.error('AI daily targets failed', e);
    // Sensible fallback derived from goals
    const baseCalories = params.goals.includes('fat loss') ? 1900 : params.goals.includes('muscle gain') ? 2400 : 2100;
    return {
      calories: baseCalories,
      protein: 150,
      carbs: 220,
      fat: 65,
      water: 2200,
      rationale: 'Fallback defaults'
    };
  }
};

export const getAIMacroSplitForPreset = async (params) => {
  try {
    const sys = {
      role: 'system',
      content:
      'Return ONLY minified JSON {"protein":number,"carbs":number,"fat":number,"note"?:string}. Compute grams for the given calories and named preset: balanced, highProtein, lowCarb, keto, carbLoad, recovery. Typical ratios: balanced 30/40/30, highProtein 40/35/25, lowCarb 35/25/40, keto 25/5/70, carbLoad 25/60/15, recovery 30/50/20. No text outside JSON.'
    };
    const usr = {
      role: 'user',
      content: `Preset:${params.preset}. Calories:${params.calories}.`
    };
    const data = await postLLM([sys, usr], 16000, 0);
    const raw = typeof data.completion === 'string' ? data.completion.trim() : '';
    const parsed = parseJSONSafe(raw);
    if (parsed && Number.isFinite(parsed.protein) && Number.isFinite(parsed.carbs) && Number.isFinite(parsed.fat)) {
      return {
        protein: Math.max(0, Math.round(parsed.protein)),
        carbs: Math.max(0, Math.round(parsed.carbs)),
        fat: Math.max(0, Math.round(parsed.fat)),
        note: typeof parsed.note === 'string' ? parsed.note : undefined
      };
    }
    throw new Error('Invalid macro JSON');
  } catch (e) {
    console.warn('AI macro split failed, using local ratios', e);
    const cal = Math.max(1200, Math.round(params.calories));
    const ratios = {
      balanced: { p: 0.30, c: 0.40, f: 0.30 },
      highProtein: { p: 0.40, c: 0.35, f: 0.25 },
      lowCarb: { p: 0.35, c: 0.25, f: 0.40 },
      keto: { p: 0.25, c: 0.05, f: 0.70 },
      carbLoad: { p: 0.25, c: 0.60, f: 0.15 },
      recovery: { p: 0.30, c: 0.50, f: 0.20 }
    };
    const r = ratios[params.preset];
    return {
      protein: Math.round(cal * r.p / 4),
      carbs: Math.round(cal * r.c / 4),
      fat: Math.round(cal * r.f / 9),
      note: 'Local fallback'
    };
  }
};

export const getAIWorkoutPlan = async (
fitnessLevel,
goal,
duration,
equipment) =>
{
  try {
    const workout = await generateWorkoutPlan({
      fitnessLevel: ['beginner', 'intermediate', 'advanced'].includes(fitnessLevel) ? fitnessLevel : 'beginner',
      goals: [goal],
      duration,
      equipment
    });
    return workout;
  } catch (error) {
    console.error('Error getting AI workout plan', error);
    throw new Error('Failed to generate workout plan. Please try again.');
  }
};

export const getFitnessMetrics = async (_userId) => {
  try {
    const wearableData = await wearableService.getMoodDataFromWearables();
    const devices = wearableService.getConnectedDevices();
    if (!devices.length) {
      // No connected health source — return nulls rather than fabricated numbers
      // so the UI can show a real "connect a device" empty state instead of
      // silently displaying invented stats.
      return {
        steps: null, sleep: null, activity: null, heartRate: null,
        source: null,
      };
    }
    const raw = await wearableService.syncData(devices[0].id);
    return {
      steps: raw ? { daily: raw.steps, weekly: null, monthly: null } : null,
      sleep: raw ? { duration: raw.sleepHours, quality: wearableData?.sleep, deepSleep: null, remSleep: null } : null,
      activity: raw ? { activeMinutes: raw.activeMinutes, caloriesBurned: raw.calories, standingHours: null } : null,
      heartRate: raw ? { resting: raw.restingHeartRate, average: raw.heartRate, max: null } : null,
      source: devices[0].name,
    };
  } catch (error) {
    console.error('Error getting fitness metrics', error);
    throw new Error('Failed to retrieve fitness metrics. Please try again.');
  }
};

/**
 * AI commentary on a user's body-composition scan history, in light of their
 * stated goal. Takes real scan trend data (from bodyCompositionStore, backed
 * by Firestore) — never fabricates a trend the data doesn't show.
 * @param {{ goal: string, age?: number, scans: Array<{date:string, measurements:object|null}> }} params
 */
export const generateBodyCompositionInsight = async ({ goal, age, scans }) => {
  if (!scans || scans.length === 0) {
    return {
      summary: 'No scans yet — take your first body scan to start tracking progress.',
      trend: 'none',
    };
  }

  try {
    const fn = httpsCallable(functions, 'generateBodyCompositionInsight');
    const result = await fn({ goal, age: age ?? null, scans });
    return result.data;
  } catch (error) {
    if (error?.code !== 'functions/unauthenticated') {
      console.error('Error generating body composition insight', error);
    }
    return {
      summary: 'Scan saved. AI commentary is temporarily unavailable.',
      trend: 'unknown',
    };
  }
};

/**
 * AI commentary on a user's real cross-domain training load (see
 * lib/trainingLoad.js — a real acute:chronic workload ratio computed from
 * actual completed workouts, runs, and hikes). Takes the already-computed
 * real numbers; never asked to estimate or guess the ratio itself.
 * @param {{ trainingLoad: object }} params
 */
export const generateTrainingLoadInsight = async ({ trainingLoad }) => {
  if (!trainingLoad || trainingLoad.zone === 'insufficient_data') return null;

  const sys = {
    role: 'system',
    content:
      'You are a supportive, honest fitness coach commenting on a real acute:chronic training load reading ' +
      '(a real sports-science method comparing someone\'s last 7 days of training to their typical 4-week ' +
      'average, combined across whatever mix of workouts, runs, and hikes they actually did). You will be ' +
      'given the real ratio, zone, and the real underlying numbers. Comment only on what the data actually ' +
      'shows — never invent a cause (an injury, a specific life event) the data does not support. Be clear ' +
      'this is a training-load awareness signal, not a medical or injury diagnosis — some real, published ' +
      'research questions how predictive this specific method is, so stay measured rather than alarmist, ' +
      'especially in the high-risk zone. Keep it to 1-2 sentences. Respond with strict JSON only: ' +
      '{"comment": string}.',
  };
  const usr = { role: 'user', content: JSON.stringify(trainingLoad) };

  try {
    // Asked for by the Health screen on its own, so it has an allowance of its own and never uses up the person's messages.
    const data = await postLLM([sys, usr], 15000, 1, 'insight');
    // A request the scope check turned away comes back as a polite refusal, which is not a comment on anyone's training.
    if (data?.refused) return null;
    // postLLM resolves to { completion }: the reply text. (This used to read an OpenAI-shaped reply that never arrives here, so the
    // comment was always empty.)
    // The reply is asked to be JSON only; if the model adds a few words or a code fence around it, the JSON is still found.
    // A reply with no pair of braces in it is not a comment, and has nothing to parse (the slice is empty, which throws).
    const text = data.completion;
    const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const comment = typeof parsed?.comment === 'string' ? parsed.comment.trim() : '';
    return comment || null;
  } catch (error) {
    console.error('Error generating training load insight', error);
    return null;
  }
};

/**
 * The daily Today brief: the AI's note for today from `messages` (lib/todayBrief.js buildBriefMessages). Resolves to { headline, points },
 * or null when the AI gave nothing usable, the scope check turned the request away, the allowance for the day is used up or the call
 * failed. Open to every plan, and counted with the comments the app asks for by itself ('brief' on the server uses that allowance), so it
 * never uses up the messages a person sends. Never throws.
 * @param {{ messages: { role: string, content: string }[] }} params
 */
export const generateTodayBrief = async ({ messages }) => {
  if (!Array.isArray(messages) || !messages.length) return null;
  try {
    // One try: the answer is kept for the day (or its absence for half an hour), so a retry here would only double the cost of a failure.
    const data = await postLLM(messages, 30000, 0, 'brief');
    if (data?.refused) return null;
    return parseBrief(data.completion);
  } catch (error) {
    // A used-up allowance is not a fault worth logging; anything else is.
    if (!upgradeFromError(error)) console.error('Error generating the Today brief', error);
    return null;
  }
};

/**
 * The words around Today's Session: the AI's reply to `messages` (lib/sessionWording.js wordingMessages), read as the JSON object it was asked
 * for. Resolves to that object, or null when the reply holds none, the scope check turned the request away, the allowance for the day is used
 * up or the call failed. Counted with the comments the app asks for by itself ('insight', open to every plan), so it never uses up the messages
 * a person sends. What the object says is not trusted here: lib/sessionWording.js checkWording checks it against the engine's session. One
 * try, and it never throws: the session is complete without these words.
 * @param {{ messages: { role: string, content: string }[] }} params
 */
export const generateSessionWording = async ({ messages }) => {
  if (!Array.isArray(messages) || !messages.length) return null;
  try {
    const data = await postLLM(messages, 25000, 0, 'insight');
    if (data?.refused) return null;
    return parseWordingReply(data.completion);
  } catch (error) {
    // A daily limit used up is not a fault worth logging; anything else is.
    if (!upgradeFromError(error)) console.error('Error wording Today\'s Session', error);
    return null;
  }
};

/**
 * The Coach's notes about a person, updated from the latest chat: `messages` is built by lib/coachMemory.js buildMemoryMessages and
 * `current` is the list of notes the person has now. Resolves to the new list of notes, or null when the AI gave nothing usable (or an
 * empty list for a person who has notes: lib/coachMemory.js parseFacts), the scope check turned the request away, the allowance is used up
 * or the call failed. Counted with the comments the app asks for by itself ('memory' on the server), so it never uses up the messages a
 * person sends. Never throws.
 * @param {{ messages: { role: string, content: string }[], current?: string[] }} params
 */
export const generateCoachMemory = async ({ messages, current }) => {
  if (!Array.isArray(messages) || !messages.length) return null;
  try {
    // One try: the chat is looked at again the next time the Coach opens, so a retry here would only double the cost of a failure.
    const data = await postLLM(messages, 30000, 0, 'memory');
    if (data?.refused) return null;
    return parseFacts(data.completion, current);
  } catch (error) {
    // A daily limit used up is not a fault worth logging; anything else is.
    if (!upgradeFromError(error)) console.error('Error updating the Coach notes', error);
    return null;
  }
};
