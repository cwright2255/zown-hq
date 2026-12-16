import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  Pressable,
  Modal,
  Platform,
  ActivityIndicator,
  TextInput,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useWorkoutStore } from '@/store/workoutStore';
import { useExpStore } from '@/store/expStore';
import { useUserStore } from '@/store/userStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTrainingFeedbackStore } from '@/store/trainingFeedbackStore';
import { useActiveMusicPlayer } from '@/store/useActiveMusicPlayer';
import { searchAscendExercise, extractExerciseMediaUrl, extractExerciseVideoUrl } from '@/services/exerciseDbService';
import { findYmoveDemo } from '@/services/ymoveService';
import { getProgram } from '@/data/workoutPrograms';
import { personalWeek } from '@/lib/programChanges';
import { useProgramChangesStore } from '@/store/programChangesStore';
import { isBodyweightExercise } from '@/services/exerciseDbService';
import { getNextPrescription, estimateOneRepMax } from '@/services/progressiveOverloadService';
import { getCurrentReadiness } from '@/services/wearableService';
import { localDateKey, shiftDateKey } from '@/lib/localDate';
import { getGoalIds } from '@/lib/userProfileData';
import { goalForLoad, countLowReadinessDays, trustedSets, isOutlierOneRepMax, prescriptionText } from '@/lib/loadRules';
import { adjustNextSet, repRangeOf } from '@/lib/setAdjust';
import {
  buildSteps, roundCount, finishedExercises, exercisesWithStepIn, stepSeconds, isSetExercise, isHold, plannedReps, repProgress, restAfterStep, nudgedRest,
  upNextLabel, REST_NUDGE_SECONDS,
} from '@/lib/workoutRounds';
import { countdownCue, SET_DONE_SECONDS } from '@/lib/workoutCues';
import { loadVoiceCues, setVoiceCues, voiceCuesOn, cueCount, cueSetDone, cueSetStart, stopCues } from '@/services/workoutCueService';
import DemoBackdrop from '@/components/DemoBackdrop';
import ExerciseDemo from '@/components/ExerciseDemo';
import RestOverlay from '@/components/RestOverlay';
import ThumbImage from '@/components/ThumbImage';
import { useExerciseThumbs } from '@/hooks/useExerciseThumbs';
import { thumbUrl } from '@/lib/thumbnailPick';
import { unitFromSetting, historyIn, targetIn, toPounds, fromPounds, weightText } from '@/lib/weightUnits';
import { setHitTarget, sessionOutcome } from '@/lib/trainingMeasures';
import { logWorkoutStarted, logWorkoutCompleted, logFirstWorkoutCompleted } from '@/src/services/analytics';
import { isFirstFinishedWorkout } from '@/lib/firstWorkout';
import { centerButtonLabel } from '@/lib/centerButtonLabel';
import { SPACE, SCREEN_MARGIN, MIN_TAP, ROW_HEIGHT, PILL, demoHeight, headerTop, pillBottom, scrollBottomPadding } from '@/lib/workoutLayout';

// Real workouts don't always carry an explicit hold-time per exercise (strength
// moves are sets x reps, performed at the user's own pace) — this estimates a
// reasonable on-screen timer duration from whatever the workout actually
// specifies, instead of a fixed placeholder list.
// Real fix: reps isn't always a single number - data/workoutPrograms.js's
// progressive-overload phases store it as a range string like "8-10" (see
// PROGRESSION_PHASES there), and exercise.sets * exercise.reps * 3 on a
// string like that produces NaN, which formatTime below then displays
// as the literal text "NaN:NaN". parseNumericReps handles both a plain
// number and a "X-Y" range (averaged) so this works for every reps shape
// currently used anywhere reachable from this screen.
function parseNumericReps(reps) {
  if (typeof reps === 'number') return reps;
  if (typeof reps === 'string') {
    const nums = reps.match(/\d+/g);
    if (nums && nums.length > 0) {
      const parsed = nums.map(Number);
      return parsed.reduce((sum, n) => sum + n, 0) / parsed.length;
    }
  }
  return null;
}

// The daily readings the Health screen keeps, for counting low-readiness days (lib/loadRules.js). The Health store opens the phone's storage
// the moment it loads, so it is taken here, when a prescription needs it, and one that cannot be had counts as no readings.
const dailyReadings = () => {
  try {
    return require('@/store/healthStore').useHealthStore.getState().readingsHistory;
  } catch {
    return undefined;
  }
};

// Real, new: for "Log Your Sets"'s reps placeholder specifically - a
// single, real starting number ("8"), not the range string itself
// ("8-10") and not parseNumericReps' averaged estimate (which would
// give a slightly-off "9" here). The lower bound, not the upper, since
// this is only ever shown before any real prescription exists for this
// exercise (see where it's used below) - a conservative starting point
// to climb from, consistent with how
// services/progressiveOverloadService.js's own double progression
// always starts at the bottom of a rep range and works up, not the
// reverse.
function parseRepsLowerBound(reps) {
  if (typeof reps === 'number') return reps;
  if (typeof reps === 'string') {
    const match = reps.match(/\d+/);
    if (match) return Number(match[0]);
  }
  return null;
}

function estimateExerciseSeconds(exercise) {
  if (typeof exercise?.duration === 'number' && exercise.duration > 0) {
    return exercise.duration;
  }
  const numericReps = parseNumericReps(exercise?.reps);
  if (exercise?.sets && numericReps) {
    return Math.max(20, Math.round(exercise.sets * numericReps * 3));
  }
  return 45;
}

// Maps a workout exercise's display name to one of the three exercise keys
// services/formAnalysisService.js has real angle-based analysis for, so the
// "Check my form" entry point only appears when it can actually say
// something useful — not for exercises it would just show a generic
// "tracking active" message for.
function matchFormCheckExercise(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('squat')) return 'squat';
  if (n.includes('push')) return 'pushup';
  if (n.includes('curl')) return 'bicepCurl';
  return null;
}

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

/* Ã¢ÂÂÃ¢ÂÂ Next-move card Ã¢ÂÂÃ¢ÂÂ */

// One of the steps still to come: the exercise, and which set of it (or how long it takes, for an exercise that is only timed).
function NextMoveCard({ exercise, step, seconds, onPress, image }) {
  return (
    <Pressable style={styles.nextCard} onPress={onPress}>
      <View style={styles.nextCardThumb}>
        <ThumbImage
          url={image}
          style={StyleSheet.absoluteFillObject}
          testID={`next-card-photo-${exercise.id}`}
          fallback={<Ionicons name={exercise.icon} size={28} color="#999" />}
        />
        <View style={styles.nextCardPlay}>
          <Ionicons name="play" size={14} color="#FFF" />
        </View>
      </View>
      <Text style={styles.nextCardName} numberOfLines={1}>
        {exercise.name}
      </Text>
      <Text style={styles.nextCardDuration}>
        {step.timed ? formatTime(seconds) : `Set ${step.setIndex + 1}`}
      </Text>
    </Pressable>
  );
}

/* Ã¢ÂÂÃ¢ÂÂ Popup menu option Ã¢ÂÂÃ¢ÂÂ */

function MenuOption({ icon, label, onPress, danger }) {
  return (
    <Pressable style={styles.menuOption} onPress={onPress}>
      <Ionicons
        name={icon}
        size={20}
        color={danger ? '#FF3B30' : '#000'}
        style={{ marginRight: 12 }}
      />
      <Text
        style={[styles.menuOptionText, danger && { color: '#FF3B30' }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/* Ã¢ÂÂÃ¢ÂÂ Main screen Ã¢ÂÂÃ¢ÂÂ */

export default function ActiveWorkoutScreen() {
  const router = useRouter();
  // The room the screen has: the notch and home indicator, and the height of the window (lib/workoutLayout.js has the rules).
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const params = useLocalSearchParams();
  const workoutId = typeof params.id === 'string' ? params.id : '';

  // Real, new: this screen now also launches a specific day within a
  // workout program (from app/workout/program/session/[id].jsx's Start
  // Session button), not just a saved workout template. Mirrors how
  // app/running/active.jsx already accepts programId/week/session
  // params for running programs, rather than going through a generic
  // template lookup.
  const programId = typeof params.programId === 'string' ? params.programId : '';
  const programWeekParam = typeof params.week === 'string' ? parseInt(params.week, 10) : null;
  const programDayIndexParam = typeof params.dayIndex === 'string' ? parseInt(params.dayIndex, 10) : null;
  const isProgramSession = !!programId && programWeekParam != null && programDayIndexParam != null;
  const program = isProgramSession ? getProgram(programId) : null;
  // The day as the person has it when the workout opens: the exercises they swapped (lib/programChanges.js) are the ones it holds.
  const programDay = useMemo(
    () => (isProgramSession ? personalWeek(programId, programWeekParam, useProgramChangesStore.getState().changes)?.days[programDayIndexParam] : null),
    [isProgramSession, programId, programWeekParam, programDayIndexParam]
  );

  // Each store is asked for just what this screen uses (a selector), not handed whole: while a workout is on, a change somewhere else in a
  // store (a saved set landing in the history, XP being added, a profile loading) no longer draws the whole screen again.
  const workouts = useWorkoutStore((s) => s.workouts);
  const customWorkouts = useWorkoutStore((s) => s.customWorkouts);
  const addCompletedWorkout = useWorkoutStore((s) => s.addCompletedWorkout);
  const logSet = useWorkoutStore((s) => s.logSet);
  const getExerciseHistory = useWorkoutStore((s) => s.getExerciseHistory);
  const addExpActivity = useExpStore((s) => s.addExpActivity);
  const user = useUserStore((s) => s.user);
  // Settings > Weight Units. What is saved is always pounds (lib/weightUnits.js): the unit chosen is how a weight is typed and shown here, and the
  // target is worked out in it.
  const weightUnit = useSettingsStore((s) => unitFromSetting(s.weightUnits));
  const workoutStartRef = useRef(new Date().toISOString());
  const { isConnected: musicConnected, trackName, artistName, isPlaying: isMusicPlaying, playTrack, pauseTrack, nextTrack, previousTrack } = useActiveMusicPlayer();
  const [showMusicPlayer, setShowMusicPlayer] = useState(false);

  const selectedWorkout = useMemo(
    () => isProgramSession ? null : [...workouts, ...customWorkouts].find((w) => String(w.id) === workoutId) || null,
    [workouts, customWorkouts, workoutId, isProgramSession]
  );

  const [exercises] = useState(() => {
    const source = isProgramSession ? (programDay?.exercises || []) : (selectedWorkout?.exercises || []);
    return source.map((ex, i) => ({
      id: ex.id ?? `ex-${i}`,
      name: ex.name,
      seconds: estimateExerciseSeconds(ex),
      icon: 'body-outline',
      sets: ex.sets,
      reps: ex.reps,
      // How long to rest after a set of it, when the plan or the Coach gave one (lib/workoutRounds.js's restSecondsFor).
      restSeconds: ex.restSeconds,
      // Real fix: previously dropped here, which meant
      // lib/muscleFatigue.js's attributeWorkout always saw an empty
      // muscleGroups array for every completed strength workout -
      // fatigue was only ever getting signal from runs/hikes, never
      // from lifting. Populated by the AI generator and manual workout
      // builder alike (same field app/workout/[id].jsx already reads
      // successfully pre-workout); static program days
      // (data/workoutPrograms.js) don't carry it yet, so program-based
      // sessions still won't contribute muscle-specific fatigue - a
      // real, separate data gap, not something this fix papers over.
      muscleGroups: ex.muscleGroups || [],
    }));
  });

  // Real, new: so a completed program-day session records a real name
  // ("Sweat Symphony - Day A") instead of falling back to the
  // generic "Workout" - selectedWorkout is null in program-session mode,
  // which previously would have meant exactly that generic fallback.
  const workoutDisplayName = isProgramSession
    ? `${program?.title || 'Program'} - ${programDay?.day || 'Day'}`
    : selectedWorkout?.name || 'Workout';

  // What the analytics events call this workout: its id, or the program's id for a program day.
  const analyticsWorkoutId = selectedWorkout?.id ?? (isProgramSession ? programId : null);
  // The cloud copy of what the person has told the training engine (store/trainingFeedbackStore.js) is brought in once the person is known, so the
  // counts below are added to the right copy.
  useEffect(() => {
    if (user?.uid) useTrainingFeedbackStore.getState().startSync(user.uid);
  }, [user?.uid]);
  // One "workout started" each time this screen opens (continuing a saved workout opens it again, and is a new session).
  const startLoggedRef = useRef(false);
  useEffect(() => {
    if (startLoggedRef.current) return;
    startLoggedRef.current = true;
    logWorkoutStarted(analyticsWorkoutId, workoutDisplayName);
  }, [analyticsWorkoutId, workoutDisplayName]);
  // Real, new: resumes from where the user left off if this workout was
  // previously saved-and-exited (see handleSaveAndExit's
  // saveWorkoutProgress call and store/workoutStore.js's inProgress
  // state) - previously currentIndex/completedSet always started fresh
  // regardless, so tapping "Continue Workout" from the detail screen
  // (which correctly showed the saved progress) still dropped the user
  // back at exercise 1 with an empty progress bar. Read once via
  // getState() rather than the reactive hook, since this only needs to
  // run at mount time for these lazy initializers.
  const savedProgress = useWorkoutStore.getState().inProgress?.[workoutId];
  const savedIndices = savedProgress?.completedIndices || [];
  // The sets already logged for each exercise when this screen opened (a workout saved part way and continued): { exerciseIndex: sets }.
  const savedSets = savedProgress?.setsDone || {};
  // The exercises already done when this screen opened (a workout saved part way and continued): what was logged for them is in an earlier save, so
  // they are not read as skipped now.
  const restoredIndices = useRef(savedIndices);

  // The workout is done in rounds: set 1 of every exercise in order, then set 2 of every exercise, and so on to the last set (lib/workoutRounds.js).
  // Each step is one set of one exercise. A workout picked up again leaves out what is already done; when that is everything, the whole workout is shown.
  const [steps] = useState(() => {
    const rest = buildSteps(exercises, { complete: new Set(savedIndices), sets: savedSets });
    return rest.length ? rest : buildSteps(exercises);
  });
  const totalRounds = useMemo(() => roundCount(exercises), [exercises]);
  // How many steps the whole workout has, and how many were done before this screen opened (for scaling a part-way save).
  const allStepsCount = useMemo(() => buildSteps(exercises).length, [exercises]);
  const [stepIndex, setStepIndex] = useState(0);
  const stepIndexRef = useRef(0);
  stepIndexRef.current = stepIndex;
  // The steps gone past: a set logged, a timed exercise finished, or a step skipped over. An exercise is done once all its steps are.
  const [passedSteps, setPassedSteps] = useState(() => new Set());
  const markPassed = (idx) => setPassedSteps((prev) => (prev.has(idx) ? prev : new Set(prev).add(idx)));
  // The steps that were done: a set logged or run out on its timer (a step skipped over is passed but not done). This is what Workout Progress counts, and what
  // tells a set that was done but not rated from one that was skipped.
  const [doneSteps, setDoneSteps] = useState(() => new Set());
  const markSetDone = (idx) => {
    setDoneSteps((prev) => (prev.has(idx) ? prev : new Set(prev).add(idx)));
    markPassed(idx);
  };
  const currentStep = steps[stepIndex];
  const currentIndex = currentStep ? currentStep.exerciseIndex : 0;
  const currentSetIndex = currentStep ? currentStep.setIndex : 0;
  const completedSet = useMemo(() => {
    const ids = new Set(restoredIndices.current.map((i) => exercises[i]?.id).filter(Boolean));
    finishedExercises(steps, passedSteps).forEach((i) => {
      const id = exercises[i]?.id;
      if (id) ids.add(id);
    });
    return ids;
  }, [steps, passedSteps, exercises]);
  const [isPlaying, setIsPlaying] = useState(true);
  // The set is paced a rep at a time: the box shows which rep it is and the seconds left to do it in, at 3 seconds a rep (lib/workoutRounds.js's
  // stepSeconds and repProgress). The timer under that counts down the whole set. A hold (a timed exercise, or reps written as a time) has no reps to pace.
  // The reps are the ones the reps box starts at (the low end of a range such as "8-10", or the target the load rules gave), so the box and the pace agree.
  const planSeconds = (idx) => {
    const st = steps[idx];
    const ex = st && exercises[st.exerciseIndex];
    if (!ex) return 45;
    return stepSeconds(ex, st.timed ? undefined : plannedReps(ex) || undefined);
  };
  // The reps to pace in the step at `idx` (`known` is the target the load rules gave for the set, when they gave one): 0 when there are none.
  const repsForStep = (idx, known) => {
    const st = steps[idx];
    const ex = st && exercises[st.exerciseIndex];
    if (!ex || isHold(ex, st)) return 0;
    const reps = known ?? plannedReps(ex);
    return reps > 0 ? reps : 0;
  };
  const [timeLeft, setTimeLeft] = useState(() => planSeconds(0));
  const [stepTotal, setStepTotal] = useState(() => planSeconds(0));
  const [stepReps, setStepReps] = useState(() => repsForStep(0));
  // The rest between sets: the seconds left before the set on screen starts, or null when it is not a rest. The set's own timer waits for it.
  const [restLeft, setRestLeft] = useState(null);
  const [restTotal, setRestTotal] = useState(0);
  // Whether the step on screen is over: its timer ran out, or its set was logged. On the last step that finishes the workout.
  const [stepComplete, setStepComplete] = useState(false);
  const stepCompleteRef = useRef(false);
  stepCompleteRef.current = stepComplete;
  // The last number counted down out loud (the step and the number), so a pause and a resume do not say it twice.
  const cueSpokenRef = useRef(null);
  const [showMenu, setShowMenu] = useState(false);
  // False once the screen is closed, so a lookup or a saved choice that comes back late does not set state on it.
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);
  // Whether the voice counts down the end of a set and says it is done (kept between visits; the menu turns it on and off).
  const [voiceOn, setVoiceOn] = useState(() => voiceCuesOn());
  useEffect(() => {
    loadVoiceCues().then((on) => { if (aliveRef.current) setVoiceOn(on); });
    return () => stopCues();
  }, []);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // Real, new: real per-set weight/reps logging, feeding
  // services/progressiveOverloadService.js real data instead of just
  // the workout template's planned targets. Keyed by exercise id (not
  // just "the current exercise") so logged sets and in-progress typing
  // survive navigating back to an earlier exercise via
  // jumpToExercise/previous. loggedSetsByExercise holds sets already
  // logged+persisted this session; setInputs holds the still-being-typed
  // weight/reps for a not-yet-logged set, keyed by `${exerciseId}-${setIndex}`.
  const [loggedSetsByExercise, setLoggedSetsByExercise] = useState({});
  const [setInputs, setSetInputs] = useState({});
  const [loggingSetKey, setLoggingSetKey] = useState(null);

  // Real, new: the actual "adaptive" piece - once real logged history
  // exists for an exercise, fetches it plus today's real wearable
  // readiness and runs it through
  // services/progressiveOverloadService.js's getNextPrescription, so
  // "your target today" reflects both past performance and how
  // recovered the user actually is right now, not just a fixed
  // rep/set target. Keyed by exercise id so switching exercises and
  // back doesn't lose what was already fetched.
  const [prescriptions, setPrescriptions] = useState({});
  // The target for the next set of each exercise once a set of it has been rated (lib/setAdjust.js): what the Easy, OK or Hard says about how the
  // set went, carried into the next round's set of that exercise. Keyed by exercise id; it takes the place of the day's prescription.
  const [nextTargets, setNextTargets] = useState({});

  // Real, new: PR celebration. priorBests holds each exercise's real
  // best from BEFORE this session - best estimated 1RM
  // (services/progressiveOverloadService.js's estimateOneRepMax) for
  // weighted exercises, best rep count for bodyweight ones (weight is
  // always 0 there, so estimateOneRepMax correctly returns null and
  // reps is the only real signal). Computed once per exercise, in the
  // same fetch the prescription effect below already makes, then
  // updated in place by handleLogSet whenever a set actually beats it -
  // keyed by exercise id for the same reason prescriptions is.
  // prCelebration holds the one most recently detected PR to display;
  // null means no celebration is showing right now.
  const [priorBests, setPriorBests] = useState({});
  const [prCelebration, setPrCelebration] = useState(null);

  const timerRef = useRef(null);
  const currentExercise = exercises[currentIndex];
  const totalExercises = exercises.length;

  /* Demo video lookup, per exercise: the one on screen, and the one that comes next (looked up as soon as the one on screen has been, so its video is
     there when its set starts), not the whole upcoming list, to keep API calls to a minimum. YMove first (a real video of the movement, found through
     the getYmoveExercise function), then AscendAPI when YMove has no
     match, no video or cannot be reached. Cached by exercise id in a ref
     so skipping back to an exercise already checked this session
     doesn't refetch it. Nothing found is saved: YMove's video links
     expire after 48 hours and its plan allows streaming only. */
  // What the lookup found for each exercise: { videoUrl, imageUrl } (a real video of the movement when there is one, otherwise the GIF or picture).
  const [demoMedia, setDemoMedia] = useState({});
  const [demoLoading, setDemoLoading] = useState({});
  // The size each exercise's clip says it is, {width, height}, by exercise id: the video box extends the clip's studio into the space beside it from it.
  const [clipSizes, setClipSizes] = useState({});
  const rememberClipSize = (id, size) => setClipSizes((was) => (was[id]?.width === size.width && was[id]?.height === size.height ? was : { ...was, [id]: size }));
  const [showFullscreenVideo, setShowFullscreenVideo] = useState(false);
  const checkedVideoIdsRef = useRef(new Set());

  const lookupDemo = (ex) => {
    if (!ex || checkedVideoIdsRef.current.has(ex.id)) return;
    checkedVideoIdsRef.current.add(ex.id);
    setDemoLoading((prev) => ({ ...prev, [ex.id]: true }));
    (async () => {
      let media = null;
      try {
        media = await findYmoveDemo(ex.name);
        if (!media) {
          const record = await searchAscendExercise(ex.name);
          const videoUrl = extractExerciseVideoUrl(record);
          const imageUrl = extractExerciseMediaUrl(record);
          if (videoUrl || imageUrl) media = { videoUrl: videoUrl || null, imageUrl: imageUrl || null };
        }
      } catch (e) {
        console.warn('[ActiveWorkout] exercise video lookup failed:', ex.name, e?.message);
      }
      if (aliveRef.current) {
        setDemoMedia((prev) => ({ ...prev, [ex.id]: media }));
        setDemoLoading((prev) => ({ ...prev, [ex.id]: false }));
      }
    })();
  };

  useEffect(() => {
    lookupDemo(exercises[currentIndex]);
  }, [currentIndex, exercises]);

  // The exercise after this set, once the one on screen has been looked up (an exercise looked up already is not looked up again).
  const upNext = steps[stepIndex + 1] ? exercises[steps[stepIndex + 1].exerciseIndex] : null;
  useEffect(() => {
    if (!upNext || upNext.id === currentExercise?.id || !currentExercise || !(currentExercise.id in demoMedia)) return;
    lookupDemo(upNext);
  }, [upNext?.id, currentExercise?.id, demoMedia]);

  // The next exercise's video, once it is known and while it is another exercise than the one on screen (a second set of the same exercise has its video already).
  const preloadNext = upNext && upNext.id !== currentExercise?.id && demoMedia[upNext.id]?.videoUrl ? upNext : null;

  // The pictures of the workout's exercises for the Next Moves cards (YMove's, hooks/useExerciseThumbs.js); a card whose exercise has none keeps its grey box.
  const exerciseNames = useMemo(() => exercises.map((e) => e?.name).filter((n) => typeof n === 'string' && n.trim()), [exercises]);
  const thumbs = useExerciseThumbs(exerciseNames);

  const currentMedia = currentExercise ? demoMedia[currentExercise.id] : null;
  const hasDemo = !!(currentMedia && (currentMedia.videoUrl || currentMedia.imageUrl));
  const isCurrentVideoLoading = currentExercise ? demoLoading[currentExercise.id] === true : false;

  // Small helper so the two TextInputs in each unlogged set row don't
  // each need their own inline setSetInputs callback.
  const updateSetInput = (exerciseId, setIndex, field, value) => {
    const key = `${exerciseId}-${setIndex}`;
    setSetInputs((prev) => ({ ...prev, [key]: { ...prev[key], [field]: value } }));
  };

  // Real, new: fetches this exercise's real logged history plus
  // today's real wearable readiness, then computes the actual next
  // prescription - the piece that makes progressive overload adaptive
  // rather than just logged. Only for strength exercises (same
  // sets/reps check as "Log Your Sets" itself), and only once per
  // exercise per this workout session: the prescription is derived
  // from the last PAST session's history, which doesn't change as the
  // user logs sets for THIS session, so there's nothing to re-fetch
  // for until their next visit to this exercise on a different day.
  useEffect(() => {
    if (!currentExercise?.sets || !currentExercise?.reps || !user?.uid) return;
    if (prescriptions[currentExercise.id] !== undefined) return;
    let cancelled = false;
    (async () => {
      try {
        const [history, readiness] = await Promise.all([
          getExerciseHistory(currentExercise.name, user.uid),
          getCurrentReadiness(),
        ]);
        if (cancelled) return;
        const prescription = targetIn(getNextPrescription(historyIn(history, weightUnit), {
          readiness,
          exerciseName: currentExercise.name,
          bodyweight: isBodyweightExercise(currentExercise.name),
          goal: goalForLoad(getGoalIds(user)),
          level: user?.fitnessLevel,
          unit: weightUnit,
          lowReadinessDays: countLowReadinessDays(dailyReadings()),
        }), weightUnit);
        setPrescriptions((prev) => ({ ...prev, [currentExercise.id]: prescription }));

        // Real, new: same history, for PR detection rather than
        // prescribing the next target. null (not 0) when nothing
        // qualifies yet, so the first time ever logging a brand-new
        // exercise has no baseline to "beat" and correctly never
        // celebrates.
        let bestOneRepMax = null;
        let bestReps = null;
        // Without a set far above what the person has recently done (a mistyped weight), through today so a restart mid-workout still
        // remembers what was done earlier today (lib/loadRules.js's outlier guard).
        trustedSets(history, shiftDateKey(localDateKey(), 1)).forEach((s) => {
          const oneRm = estimateOneRepMax(s.weight, s.reps);
          if (oneRm && (bestOneRepMax === null || oneRm > bestOneRepMax)) bestOneRepMax = oneRm;
          if (typeof s.reps === 'number' && (bestReps === null || s.reps > bestReps)) bestReps = s.reps;
        });
        setPriorBests((prev) => ({ ...prev, [currentExercise.id]: { bestOneRepMax, bestReps } }));
      } catch (e) {
        console.warn('[ActiveWorkout] prescription fetch failed:', e?.message);
      }
    })();
    return () => { cancelled = true; };
  }, [currentExercise?.id, user?.uid]);

  /* Real form-check matching: form-check.jsx only has pose-detection
     rules built for squat/pushup/bicepCurl (see its EXERCISES const),
     not an arbitrary exercise name, so this maps a generated name to
     one of those three real ids and returns null for anything else.
     The button below only renders when this resolves to a real id,
     rather than linking to a check that would silently run against
     the wrong movement. */
  const formCheckExerciseId = useMemo(() => {
    const normalized = (currentExercise?.name || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!normalized) return null;
    if (normalized.includes('squat')) return 'squat';
    if (normalized.includes('pushup')) return 'pushup';
    if (normalized.includes('bicepcurl') || normalized.includes('curl')) return 'bicepCurl';
    return null;
  }, [currentExercise]);

  /* Ã¢ÂÂÃ¢ÂÂ Progress tracking Ã¢ÂÂÃ¢ÂÂ */
  const completedCount = completedSet.size;
  // Sets logged this session (a part-way save of a workout still in its first round has no finished exercise, but it has sets), and how much of the
  // whole workout is done, counting what was done before this screen opened.
  const loggedSetCount = Object.values(loggedSetsByExercise).reduce((n, list) => n + list.filter(Boolean).length, 0);
  const doneBeforeCount = Math.max(0, allStepsCount - steps.length);
  const workoutRatio = allStepsCount > 0 ? Math.min(1, (doneBeforeCount + passedSteps.size) / allStepsCount) : 1;

  // What is saved for each exercise of this workout: the plan (sets, reps, muscle tags) and what was actually done: whether the exercise
  // was finished and the sets that were logged (weight, reps and the Easy / Moderate / Hard button pressed). lib/muscleRecovery.js reads
  // these to work out how recovered each muscle is; a workout saved without them is read from its planned sets.
  const exercisesToSave = () => exercises.map((e) => ({
    name: e.name,
    sets: e.sets,
    reps: e.reps,
    muscleGroups: e.muscleGroups || [],
    done: completedSet.has(e.id),
    performed: (loggedSetsByExercise[e.id] || []).filter(Boolean).map(({ weight, reps, rpe }) => ({ weight, reps, rpe })),
  }));

  // A workout the engine built (Today's Session) tells it, when it ends, which exercises were skipped (done with no set logged) and whether it was cut
  // short. Any other workout tells it nothing. Never holds up saving.
  const reportEnd = (partial) => {
    try {
      // An exercise whose set ran out on its timer was done, though not rated: only one that was passed over without a set done is a skip.
      const worked = exercisesWithStepIn(steps, doneSteps);
      const done = exercisesToSave()
        .map((x, i) => (worked.has(i) ? { ...x, done: false } : x))
        .filter((_, i) => !restoredIndices.current.includes(i));
      const outcome = sessionOutcome(selectedWorkout?.source, done, partial);
      if (outcome) useTrainingFeedbackStore.getState().recordEnd(outcome);
    } catch (e) {
      console.warn('[ActiveWorkout] training measures failed:', e?.message);
    }
  };

  /* Ã¢ÂÂÃ¢ÂÂ Timer Ã¢ÂÂÃ¢ÂÂ */
  // The step to show: its timer starts again from the set it is for. `targets` is the targets of the next sets when they have just changed.
  const secondsFor = (idx, targets = nextTargets) => {
    const st = steps[idx];
    const ex = st && exercises[st.exerciseIndex];
    if (!ex) return 45;
    if (st.timed) return stepSeconds(ex, undefined);
    const known = (targets[ex.id] ?? prescriptions[ex.id])?.targetReps;
    return stepSeconds(ex, known ?? (plannedReps(ex) || undefined));
  };
  // Shows the set at `idx` and starts it (skipping, going back and jumping come here too; the rest between sets is in finishSet and moveOn).
  const goToStep = (idx, targets = nextTargets) => {
    if (idx < 0 || idx >= steps.length) return;
    const seconds = secondsFor(idx, targets);
    const st = steps[idx];
    const ex = st && exercises[st.exerciseIndex];
    cueSpokenRef.current = null;
    setStepIndex(idx);
    setTimeLeft(seconds);
    setStepTotal(seconds);
    setStepReps(repsForStep(idx, ex ? (targets[ex.id] ?? prescriptions[ex.id])?.targetReps : undefined));
    setStepComplete(false);
    setRestLeft(null);
    setRestTotal(0);
    setIsPlaying(true);
  };

  // The set at `idx` is over (its timer ran out, or it was rated before that): it counts as done, and the rest begins on it, so that it can still be rated
  // while the person rests. `reps` is what was done when that is known. After the last set there is no rest, and the workout is done. A rest of no seconds
  // goes straight on to the next set (with `targets`, the targets of the next sets when they have just changed).
  const finishSet = (idx, reps, targets = nextTargets) => {
    markSetDone(idx);
    setTimeLeft(0);
    if (idx >= steps.length - 1) {
      setStepComplete(true);
      setIsPlaying(false);
      return;
    }
    const st = steps[idx];
    const ex = st && exercises[st.exerciseIndex];
    const rest = restAfterStep(ex, st, reps || plannedReps(ex) || undefined);
    if (rest > 0) {
      setStepComplete(true);
      setRestTotal(rest);
      setRestLeft(rest);
      setIsPlaying(true);
    } else {
      goToStep(idx + 1, targets);
    }
  };

  // The rest is over (it ran out, or was skipped): the next set starts.
  const moveOn = () => {
    if (stepIndex < steps.length - 1) {
      cueSetStart();
      goToStep(stepIndex + 1);
    } else {
      setRestLeft(null);
    }
  };

  // The back and forward buttons make the rest shorter or longer while it counts down (the time already rested stays as it was); one that takes the rest to
  // nothing ends it.
  const adjustRest = (delta) => {
    if (restLeft === null) return;
    const next = nudgedRest(restLeft, delta);
    if (next <= 0) {
      moveOn();
      return;
    }
    setRestTotal((total) => total + (next - restLeft));
    setRestLeft(next);
  };

  /* The set counts down (and stops while the workout is paused, in a rest, or once the set is over). */
  useEffect(() => {
    if (isPlaying && timeLeft > 0 && restLeft === null && !stepComplete) {
      timerRef.current = setInterval(() => {
        setTimeLeft((t) => t - 1);
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, timeLeft, restLeft, stepComplete]);

  /* The rest counts down (and stops while the workout is paused); when it is over the next set starts. */
  useEffect(() => {
    if (restLeft === null) return undefined;
    if (restLeft <= 0) {
      moveOn();
      return undefined;
    }
    if (!isPlaying) return undefined;
    const id = setInterval(() => setRestLeft((t) => (t === null ? t : t - 1)), 1000);
    return () => clearInterval(id);
  }, [restLeft, isPlaying]);

  /* When the timer hits 0 the set is over: it is said, and the rest begins (the set is rated while resting). */
  useEffect(() => {
    if (timeLeft === 0 && isPlaying && !stepComplete && restLeft === null) {
      cueSetDone();
      finishSet(stepIndex, stepReps || undefined);
    }
  }, [timeLeft, isPlaying]);

  /* The target the load rules (or the last set) give for the set on screen arrives after the set has started: the pace follows it, from where the set is. */
  const targetRepsNow = currentExercise ? (nextTargets[currentExercise.id] ?? prescriptions[currentExercise.id])?.targetReps : undefined;
  useEffect(() => {
    if (stepComplete || restLeft !== null || !currentStep) return;
    const reps = repsForStep(stepIndex, targetRepsNow);
    if (reps === stepReps) return;
    const seconds = secondsFor(stepIndex);
    const elapsed = stepTotal - timeLeft;
    setStepReps(reps);
    setStepTotal(seconds);
    setTimeLeft(Math.max(0, seconds - elapsed));
  }, [targetRepsNow, stepIndex]);

  /* The last seconds of a set are counted down out loud, each said once. */
  useEffect(() => {
    if (!isPlaying || restLeft !== null || stepComplete) return;
    const n = countdownCue(timeLeft, stepTotal);
    if (n === null) return;
    const key = `${stepIndex}:${n}`;
    if (cueSpokenRef.current === key) return;
    cueSpokenRef.current = key;
    cueCount(n);
  }, [timeLeft, isPlaying]);

  /* Advance to the next set (a set that was not rated is passed over) */
  const advanceToNext = () => {
    if (stepIndex < steps.length - 1) {
      markPassed(stepIndex);
      goToStep(stepIndex + 1);
    }
  };

  /* Skip back (in a rest: a shorter rest) */
  const skipBack = () => {
    if (restLeft !== null) {
      adjustRest(-REST_NUDGE_SECONDS);
    } else if (stepIndex > 0) {
      goToStep(stepIndex - 1);
    }
  };

  /* Skip forward (pass over this step and go on; in a rest: a longer rest) */
  const skipForward = () => {
    if (restLeft !== null) {
      adjustRest(REST_NUDGE_SECONDS);
      return;
    }
    markPassed(stepIndex);
    if (stepIndex < steps.length - 1) {
      goToStep(stepIndex + 1);
    } else {
      setStepComplete(true);
      setIsPlaying(false);
    }
  };

  /* Center button handler */
  const handleCenterButton = () => {
    if (restLeft !== null) {
      // During a rest the button skips what is left of it and starts the next set (a rest that is paused is started again, as a set is).
      if (isPlaying) moveOn();
      else setIsPlaying(true);
    } else if (stepComplete) {
      advanceToNext();
    } else {
      if (isPlaying) stopCues();
      setIsPlaying((p) => !p);
    }
  };

  const jumpToStep = (idx) => goToStep(idx);

  const progressPercent = stepTotal > 0 ? ((stepTotal - timeLeft) / stepTotal) * 100 : 0;
  // What the box shows: the rest while resting, otherwise the rep the set is on and the seconds left for it (a set with no reps to pace shows the set's time).
  const isResting = restLeft !== null;
  const pace = !isResting && stepReps > 0 ? repProgress(stepReps, stepTotal - timeLeft) : null;
  let paceLabel = null;
  if (isResting) paceLabel = restTotal - restLeft < SET_DONE_SECONDS ? 'Set done' : 'Rest';
  else if (pace) paceLabel = pace.done ? 'Set done' : `Rep ${pace.rep} of ${stepReps}`;
  let clockSeconds = timeLeft;
  if (isResting) clockSeconds = restLeft;
  else if (pace) clockSeconds = pace.secondsLeft;
  let barPercent = progressPercent;
  if (isResting) barPercent = restTotal > 0 ? ((restTotal - restLeft) / restTotal) * 100 : 0;

  // Workout Progress counts the sets that were done: one that was skipped over is not.
  const overallProgressPercent = steps.length > 0 ? (doneSteps.size / steps.length) * 100 : 0;

  /* Ã¢ÂÂÃ¢ÂÂ Upcoming exercises Ã¢ÂÂÃ¢ÂÂ */
  const upcomingSteps = steps.slice(stepIndex + 1);

  /* Ã¢ÂÂÃ¢ÂÂ Center button icon Ã¢ÂÂÃ¢ÂÂ */
  // Real, new: logs one set's real weight/reps/rpe, both to local state
  // (so the UI switches that row from input to completed) and to
  // Firestore via workoutStore's logSet, which is the actual data
  // services/progressiveOverloadService.js runs on. rpe comes from
  // whichever of the three Easy/Moderate/Hard buttons was tapped -
  // tapping one submits the set, there's no separate save step.
  const handleLogSet = async (exercise, setIndex, rpe) => {
    const inputKey = `${exercise.id}-${setIndex}`;
    const input = setInputs[inputKey];
    const isBodyweight = isBodyweightExercise(exercise.name);
    // Real, new: falls back to the real prescription
    // (services/progressiveOverloadService.js's actual output for this
    // exercise) when the user never touched the input - which is now
    // the common case, since the fields visually start pre-filled with
    // this exact value (see the render logic above). ?? specifically
    // (not ||) so a field the user deliberately cleared (an empty
    // string, still a real value) isn't silently overwritten by the
    // prescription - only a genuinely untouched field (undefined) falls
    // back.
    const prescription = nextTargets[exercise.id] ?? prescriptions[exercise.id];
    const weightSource = input?.weight ?? (prescription ? String(prescription.weight) : undefined);
    const repsSource = input?.reps ?? (prescription ? String(prescription.targetReps) : undefined);
    const logStep = stepIndex;
    // Typed (or pre-filled) in the unit on screen, saved and compared in pounds.
    const weight = isBodyweight ? 0 : toPounds(parseFloat(weightSource), weightUnit);
    const reps = parseInt(repsSource, 10);
    if ((!isBodyweight && (!weight || weight <= 0)) || !reps || reps <= 0) return;

    setLoggingSetKey(inputKey);
    try {
      await logSet(exercise.name, weight, reps, rpe, workoutId, user?.uid);
      setLoggedSetsByExercise((prev) => {
        const list = [...(prev[exercise.id] || [])];
        list[setIndex] = { weight, reps, rpe, isBodyweight };
        return { ...prev, [exercise.id]: list };
      });
      markSetDone(logStep);

      // Counted for the training engine's measures: whether this set reached the target the load rules gave (the weight is compared in the unit on
      // screen, the one the target is in). A set with no target to reach is not counted.
      const typedWeight = parseFloat(weightSource);
      // against the day's target from the load rules, not the one the last set moved (lib/setAdjust.js): what is measured is whether the rules' target can be reached.
      const hit = setHitTarget({ weight: typedWeight, reps, prescription: prescriptions[exercise.id], bodyweight: isBodyweight });
      if (hit !== null) useTrainingFeedbackStore.getState().recordSet(hit);

      // Real, new: PR celebration - compares this just-logged set
      // against priorBests (this exercise's real best from before this
      // session). Updates priorBests in place the moment a PR fires, so
      // a later set today that repeats (but doesn't beat) this same
      // weight/reps doesn't re-celebrate, while a further improvement
      // later in the same session correctly celebrates again. Skipped
      // entirely when priorBests has no entry yet for this exercise -
      // either it hasn't loaded yet, or (same result either way) there's
      // no real baseline to say was beaten.
      const prior = priorBests[exercise.id];
      if (prior) {
        if (isBodyweight) {
          if (prior.bestReps != null && reps > prior.bestReps) {
            setPriorBests((prev) => ({ ...prev, [exercise.id]: { ...prev[exercise.id], bestReps: reps } }));
            setPrCelebration({ exerciseName: exercise.name, type: 'reps', reps, previousReps: prior.bestReps });
          }
        } else {
          const oneRm = estimateOneRepMax(weight, reps);
          // A set more than 1.5 times the best so far is far likelier a typing slip than a lift: it is logged, but not celebrated, and
          // the best stays where it was.
          if (oneRm && prior.bestOneRepMax != null && oneRm > prior.bestOneRepMax && !isOutlierOneRepMax(oneRm, prior.bestOneRepMax)) {
            setPriorBests((prev) => ({ ...prev, [exercise.id]: { ...prev[exercise.id], bestOneRepMax: oneRm } }));
            setPrCelebration({
              exerciseName: exercise.name,
              type: 'oneRepMax',
              weight,
              reps,
              oneRepMax: oneRm,
              previousOneRepMax: prior.bestOneRepMax,
            });
          }
        }
      }

      // The next set of this exercise is adjusted from how this one felt (lib/setAdjust.js), and only ever down: a Hard set takes the weight down
      // first, and a Hard one after that takes the reps down; an Easy or OK one leaves the next set as it was. `reduced` carries which of the two has
      // happened so far in this workout. A first session with no target to start from is adjusted from the set itself.
      const planned = repRangeOf(exercise.reps);
      const aimedAt = prescription
        ?? (planned ? { weight: isBodyweight ? 0 : typedWeight, targetReps: planned.min, repRange: planned } : null);
      const adjusted = adjustNextSet({
        target: aimedAt ? { ...aimedAt, repRange: aimedAt.repRange ?? planned ?? undefined } : null,
        done: { weight: typedWeight, reps },
        rating: rpe,
        level: user?.fitnessLevel,
        unit: weightUnit,
        bodyweight: isBodyweight,
      });
      const targets = adjusted
        ? { ...nextTargets, [exercise.id]: { weight: adjusted.weight, targetReps: adjusted.targetReps, repRange: aimedAt.repRange ?? planned ?? undefined, repsLeft: aimedAt.repsLeft, reduced: adjusted.reduced ?? undefined } }
        : nextTargets;
      if (adjusted) setNextTargets(targets);

      // A set rated before its timer ran out is over now, and the rest begins; one rated in the rest, or at the end of the workout, is only logged (the rest
      // goes on). Nothing is done when the person has already moved on from this set while it was being saved.
      if (stepIndexRef.current === logStep && !stepCompleteRef.current) {
        finishSet(logStep, reps, targets);
      }
    } finally {
      setLoggingSetKey(null);
    }
  };

  const centerIcon = useMemo(() => {
    if (restLeft !== null) return isPlaying ? 'play-forward' : 'play';
    if (stepComplete) return 'play-forward';
    if (isPlaying) return 'pause';
    return 'play';
  }, [restLeft, stepComplete, isPlaying]);

  /* Ã¢ÂÂÃ¢ÂÂ Exit handlers Ã¢ÂÂÃ¢ÂÂ */
  const handleSaveAndExit = async () => {
    setShowExitConfirm(false);

    // Real fix: previously this saved nothing at all, just navigated
    // back. Reuses the exact same addCompletedWorkout call/shape the
    // normal "finish workout" button already uses below (see the
    // isWorkoutDone block) - triggered here instead with whatever
    // progress actually exists at the moment of exit. Only saves if at
    // least one exercise was actually completed - a 0-exercise workout
    // entry isn't a meaningful history record worth cluttering the log
    // with, so an immediate exit behaves the same as Discard.
    if (completedCount > 0 || loggedSetCount > 0) {
      // Real, new: persists which exercise indices are done, keyed by
      // this workout template's id, so app/workout/[id].jsx can show
      // real "X/4 moves" progress and a "Continue Workout" option
      // instead of always resetting to 0/4 - the addCompletedWorkout
      // call below logs a history record for stats/XP, which is a
      // separate concern from this resumable, per-template state.
      const completedIndices = exercises
        .map((e, i) => (completedSet.has(e.id) ? i : null))
        .filter((i) => i !== null);
      // And how many sets of each exercise are logged, so that continuing the workout picks up at the right set of the right round.
      const setsDone = {};
      exercises.forEach((e, i) => {
        const count = Math.max(Number(savedSets[i]) || 0, (loggedSetsByExercise[e.id] || []).length);
        if (count > 0) setsDone[i] = count;
      });
      if (selectedWorkout?.id) {
        await useWorkoutStore.getState().saveWorkoutProgress(selectedWorkout.id, completedIndices, user?.uid, { setsDone });
      }

      const elapsedSeconds = Math.max(
        1,
        Math.round((Date.now() - new Date(workoutStartRef.current).getTime()) / 1000)
      );
      const completionRatio = workoutRatio;
      const caloriesBurned = Math.round(
        (selectedWorkout?.calories ?? Math.round(elapsedSeconds * 0.15)) * completionRatio
      );
      // Real fix, distinct from the existing full-completion path below:
      // that path never scales xpEarned by completionRatio (only
      // calories are) - but it never mattered there, since
      // completionRatio is always 1 by the time that path is reachable
      // (every exercise must be done to get there). Here,
      // completionRatio can genuinely be less than 1, so xp is scaled
      // too - awarding full xp for a partial workout would be
      // inconsistent with how calories already work here, and
      // exploitable (exit after one exercise, still earn the full
      // reward every time).
      const xpEarned = Math.round((selectedWorkout?.xpReward ?? 100) * completionRatio);

      await addCompletedWorkout({
        workoutId: selectedWorkout?.id ?? null,
        name: workoutDisplayName,
        category: selectedWorkout?.category,
        difficulty: selectedWorkout?.difficulty,
        exercises: exercisesToSave(),
        duration: elapsedSeconds,
        exercisesCompleted: completedCount,
        totalExercises,
        caloriesBurned,
        xpEarned,
        completedAt: new Date().toISOString(),
        startedAt: workoutStartRef.current,
        // New field, not present on the normal full-completion path -
        // exercisesCompleted < totalExercises already implies this, but
        // an explicit flag is clearer for any future UI that lists
        // workout history and wants to show "partial" vs "completed".
        partial: true,
        // Real fix: without this, the store's addCompletedWorkout
        // forced completed:true on every Firestore write regardless of
        // what was passed here, so this partial save was
        // indistinguishable from a genuinely finished workout anywhere
        // that field is checked. Explicit false, not left to a default.
        completed: false,
      }, user?.uid);
      reportEnd(true);

      // Which badges and achievements this earns is the server's to decide (functions/src/unlocks.js, after the workout is saved).

      addExpActivity?.({
        id: Date.now().toString(),
        type: 'workout',
        baseExp: xpEarned,
        multiplier: 1.0,
        date: localDateKey(),
        description: `Saved ${completedCount}/${totalExercises} exercises of ${selectedWorkout?.name || 'workout'}`,
        completed: true,
      }, user?.uid);
    }

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/workouts');
    }
  };

  const handleDiscardAndExit = () => {
    setShowExitConfirm(false);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/workouts');
    }
  };

  const isLastStep = stepIndex === steps.length - 1;
  const isWorkoutDone = isLastStep && stepComplete;

  if (totalExercises === 0) {
    return (
      <View style={[styles.container, { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }]}>
        <Ionicons name="alert-circle-outline" size={40} color="#999" />
        <Text style={{ color: '#FFF', fontSize: 16, marginTop: 12, textAlign: 'center' }}>
          {selectedWorkout
            ? "This workout doesn't have any exercises yet."
            : "We couldn't find that workout."}
        </Text>
        <Pressable
          style={{ marginTop: 20, paddingVertical: 12, paddingHorizontal: 24, borderRadius: 24, backgroundColor: '#FFF' }}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/workouts'))}
        >
          <Text style={{ color: '#000', fontWeight: '700' }}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header: back + three-dot menu. showMenu/setShowMenu and the
          Modal it opens already existed further down this file with no
          button anywhere that ever called setShowMenu(true), same for
          the exit-confirm flow this back button now opens instead of
          leaving the workout with no confirmation. */}
      <View style={[styles.header, { paddingTop: headerTop(insets.top) }]} testID="workout-header">
        <Pressable
          style={styles.headerBtn}
          testID="workout-back"
          onPress={() => setShowExitConfirm(true)}
          accessibilityRole="button"
          accessibilityLabel="Back"
          accessibilityHint="Asks whether to save your progress"
        >
          <Ionicons name="chevron-back" size={26} color="#000" />
        </Pressable>
        <Pressable style={styles.headerBtn} testID="workout-menu" onPress={() => setShowMenu(true)} accessibilityRole="button" accessibilityLabel="Workout menu">
          <Ionicons name="ellipsis-vertical" size={22} color="#000" />
        </Pressable>
      </View>

      <Text style={styles.exerciseTitle} testID="exercise-title">{currentExercise?.name || 'Exercise'}</Text>

      {formCheckExerciseId && (
        <Pressable
          style={styles.formCheckLink}
          testID="form-check-link"
          hitSlop={SPACE.sm}
          accessibilityRole="button"
          onPress={() => router.push(`/workout/form-check?exercise=${formCheckExerciseId}`)}
        >
          <Ionicons name="camera-outline" size={16} color="#FFF" />
          <Text style={styles.formCheckLinkText}>Check my form</Text>
        </Pressable>
      )}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding(insets.bottom) }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Video / demo area: about a third of the screen, so the set to log is in view without scrolling. The whole clip shows, centered (nothing
            is cropped or zoomed), and the space beside it is the clip's own studio carried on outward from the clip's edge (components/DemoBackdrop.jsx),
            so the clip seems to fill the box. The full-screen button shows it larger. */}
        <View style={[styles.videoArea, { height: demoHeight(windowHeight) }]} testID="video-area">
          {hasDemo ? (
            [
              <DemoBackdrop key={`backdrop-${currentExercise.id}`} imageUrl={currentMedia.imageUrl} clipSize={clipSizes[currentExercise.id]} />,
              <ExerciseDemo
                key={currentExercise.id}
                videoUrl={currentMedia.videoUrl}
                imageUrl={currentMedia.imageUrl}
                style={StyleSheet.absoluteFillObject}
                fit="contain"
                playing={isPlaying && !isResting}
                onSize={(size) => rememberClipSize(currentExercise.id, size)}
                onError={(e) => console.warn('[ActiveWorkout] exercise demo failed to load:', e)}
              />,
              // The video of the exercise that comes next is loaded behind this one, held on its first frame and hidden (the same video, kept by the
              // exercise's id, becomes the one on screen when its set starts), so the box never opens on black while a video loads.
              preloadNext && (
                <ExerciseDemo
                  key={preloadNext.id}
                  testID="exercise-demo-preload"
                  videoUrl={demoMedia[preloadNext.id].videoUrl}
                  style={[StyleSheet.absoluteFillObject, styles.demoPreload]}
                  fit="contain"
                  playing={false}
                  onSize={(size) => rememberClipSize(preloadNext.id, size)}
                />
              ),
            ]
          ) : (
            <Ionicons name="body-outline" size={80} color="#666" />
          )}

          {isCurrentVideoLoading && (
            <ActivityIndicator size="small" color="#555" style={styles.videoLoadingSpinner} />
          )}

          {/* The rest: the seconds left as one big number over the held movement, and what is next (a check first, when the set has just ended) */}
          {isResting && (
            <RestOverlay
              seconds={restLeft}
              setDone={restTotal - restLeft < SET_DONE_SECONDS}
              nextLabel={upNextLabel(steps[stepIndex + 1], upNext, currentStep)}
            />
          )}

          {/* Fullscreen button, only enabled once a real demo video is loaded */}
          <Pressable
            style={styles.fullscreenBtn}
            testID="fullscreen-demo"
            hitSlop={SPACE.sm}
            onPress={() => setShowFullscreenVideo(true)}
            disabled={!hasDemo}
            accessibilityRole="button"
            accessibilityLabel="Full screen demo"
          >
            <Ionicons name="expand-outline" size={20} color={hasDemo ? '#FFF' : 'rgba(255,255,255,0.4)'} />
          </Pressable>

          {/* Which rep the set is on (or that it is a rest), then the progress and the seconds left for the rep (or the rest) */}
          {paceLabel && (
            <View style={styles.paceBadge} pointerEvents="none">
              <Text style={styles.paceText} testID="pace-label">{paceLabel}</Text>
            </View>
          )}
          <View style={styles.playbackControls}>
            <View style={styles.playbackBarBg}>
              <View
                testID="pace-bar"
                style={[
                  styles.playbackBarFill,
                  { width: barPercent + '%' },
                ]}
              />
            </View>
            <Text style={styles.timerText} testID="pace-clock">{formatTime(clockSeconds)}</Text>
          </View>
        </View>


        {/* The set to log: weight, reps and how it felt, for the set the round is on, strength exercises only (the ones with sets and reps).
            One set at a time: the next one comes up when this one is rated. What the target and the Easy / OK / Hard buttons mean is in the
            Help screen's FAQ (app/profile/help.jsx), not here. Feeds services/progressiveOverloadService.js. */}
        {currentStep && isSetExercise(currentExercise) && (() => {
          const isBodyweight = isBodyweightExercise(currentExercise.name);
          // The target for this set: what the last set of this exercise said about the next one (lib/setAdjust.js), or else the day's target
          // from the load rules. Both fields start filled with it; typing over it works as usual. With no target yet (a first session) the
          // reps show the bottom of the plan's range as a hint, and the weight is left for the person.
          const target = nextTargets[currentExercise.id] ?? prescriptions[currentExercise.id];
          const placeholderReps = target?.targetReps ?? parseRepsLowerBound(currentExercise.reps);
          const setIndex = currentSetIndex;
          const logged = loggedSetsByExercise[currentExercise.id]?.[setIndex];
          const inputKey = `${currentExercise.id}-${setIndex}`;
          const input = setInputs[inputKey] || {};
          const isLogging = loggingSetKey === inputKey;
          const text = target ? prescriptionText(target, { bodyweight: isBodyweight, unit: weightUnit }) : null;
          return (
            <View style={styles.setLogSection} testID="set-log-section">
              <Text style={styles.setLogTitle}>{`Round ${currentStep.round} of ${totalRounds}`}</Text>
              {text && (
                <View style={styles.prescriptionCard}>
                  <Text style={styles.prescriptionTarget}>{text.target}</Text>
                </View>
              )}
              {logged ? (
                <View style={styles.setRowDone}>
                  <Ionicons name="checkmark-circle" size={18} color="#4CD964" />
                  <Text style={styles.setRowDoneText}>
                    {logged.isBodyweight
                      ? `Set ${setIndex + 1}: ${logged.reps} reps`
                      : `Set ${setIndex + 1}: ${weightText(logged.weight, weightUnit)} x ${logged.reps} reps`}
                  </Text>
                </View>
              ) : (
                <>
                  {/* Row one: the set, and the weight and reps to type. Row two: how it felt, three equal buttons across the width. */}
                  <View style={styles.setRow}>
                    <Text style={styles.setRowLabel} testID="set-row-label">Set {setIndex + 1}</Text>
                    <View style={styles.setInputs}>
                      {!isBodyweight && (
                        <>
                          <TextInput
                            style={styles.setInput}
                            testID="set-weight-input"
                            placeholder={weightUnit}
                            placeholderTextColor="#666"
                            keyboardType="numeric"
                            value={input.weight ?? (target ? String(target.weight) : '')}
                            onChangeText={(v) => updateSetInput(currentExercise.id, setIndex, 'weight', v)}
                          />
                          <Text style={styles.setInputX}>x</Text>
                        </>
                      )}
                      <TextInput
                        style={styles.setInput}
                        testID="set-reps-input"
                        placeholder={placeholderReps != null ? String(placeholderReps) : ''}
                        placeholderTextColor="#666"
                        keyboardType="numeric"
                        value={input.reps ?? (target ? String(target.targetReps) : '')}
                        onChangeText={(v) => updateSetInput(currentExercise.id, setIndex, 'reps', v)}
                      />
                    </View>
                  </View>
                  {isLogging ? (
                    <View style={styles.rpeButtons} testID="rate-row">
                      <ActivityIndicator size="small" color="#000" />
                    </View>
                  ) : (
                    <View style={styles.rpeButtons} testID="rate-row">
                      <Pressable testID="rate-easy" accessibilityRole="button" style={[styles.rpeBtn, styles.rpeBtnEasy]} onPress={() => handleLogSet(currentExercise, setIndex, 'easy')}>
                        <Text style={styles.rpeBtnText}>Easy</Text>
                      </Pressable>
                      <Pressable testID="rate-ok" accessibilityRole="button" style={[styles.rpeBtn, styles.rpeBtnModerate]} onPress={() => handleLogSet(currentExercise, setIndex, 'moderate')}>
                        <Text style={styles.rpeBtnText}>OK</Text>
                      </Pressable>
                      <Pressable testID="rate-hard" accessibilityRole="button" style={[styles.rpeBtn, styles.rpeBtnHard]} onPress={() => handleLogSet(currentExercise, setIndex, 'hard')}>
                        <Text style={styles.rpeBtnText}>Hard</Text>
                      </Pressable>
                    </View>
                  )}
                </>
              )}
            </View>
          );
        })()}
        {/* Ã¢ÂÂÃ¢ÂÂ Exercise progress bar Ã¢ÂÂÃ¢ÂÂ */}
        <View style={styles.progressSection} testID="progress-section">
          <View style={styles.progressRow}>
            <Text style={styles.progressLabel}>Workout Progress</Text>
            <Text style={styles.progressCount}>
              {doneSteps.size}/{steps.length}
            </Text>
          </View>
          <View style={styles.progressBarBg}>
            <View
              style={[
                styles.progressBarFill,
                { width: overallProgressPercent + '%' },
              ]}
            />
          </View>
        </View>

        {/* Ã¢ÂÂÃ¢ÂÂ Next moves Ã¢ÂÂÃ¢ÂÂ */}
        <View style={styles.nextMovesHeader} testID="next-moves-header">
          <Text style={styles.nextMovesTitle}>Next Moves</Text>
          <Text style={styles.nextMovesCount}>
            {stepIndex + 1}/{steps.length}
          </Text>
        </View>

        {upcomingSteps.length > 0 ? (
          // The cards of the steps still to come (a set of an exercise each, round by round), as a list that draws only the ones near the screen (a long workout has many).
          <FlatList
            horizontal
            data={upcomingSteps}
            keyExtractor={(st) => `${st.exerciseIndex}-${st.setIndex}`}
            renderItem={({ item: st, index: idx }) => (
              <NextMoveCard
                exercise={exercises[st.exerciseIndex]}
                step={st}
                seconds={stepSeconds(exercises[st.exerciseIndex], undefined)}
                image={thumbUrl(thumbs?.[exercises[st.exerciseIndex].name], 'landscape')}
                onPress={() => jumpToStep(stepIndex + 1 + idx)}
              />
            )}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.nextMovesCarousel}
            initialNumToRender={4}
            maxToRenderPerBatch={4}
            windowSize={5}
          />
        ) : (
          <View style={styles.allDoneRow}>
            <Ionicons name="checkmark-circle" size={24} color="#22C55E" />
            <Text style={styles.allDoneText}>Last set!</Text>
          </View>
        )}
      </ScrollView>

      {/* Ã¢ÂÂÃ¢ÂÂ Floating control pill Ã¢ÂÂÃ¢ÂÂ */}
      <View style={[styles.floatingControlsWrapper, { bottom: pillBottom(insets.bottom) }]} testID="floating-controls">
        <View style={styles.floatingPill} testID="floating-pill">
          {/* Skip back */}
          <Pressable
            style={styles.skipBtn}
            onPress={skipBack}
            disabled={stepIndex === 0 && !isResting}
            accessibilityRole="button"
            accessibilityLabel={isResting ? `Rest ${REST_NUDGE_SECONDS} seconds shorter` : 'Previous exercise'}
          >
            <Ionicons
              name="play-back"
              size={20}
              color={stepIndex === 0 && !isResting ? 'rgba(255,255,255,0.3)' : '#FFF'}
            />
          </Pressable>

          {/* Center play/pause/advance */}
          <Pressable
            testID="workout-center"
            style={[
              styles.centerBtn,
              isWorkoutDone && { backgroundColor: '#22C55E' },
            ]}
            accessibilityRole="button"
            accessibilityLabel={centerButtonLabel(isWorkoutDone, stepComplete, isPlaying, isResting)}
            onPress={isWorkoutDone ? async () => {
              const elapsedSeconds = Math.max(
                1,
                Math.round((Date.now() - new Date(workoutStartRef.current).getTime()) / 1000)
              );
              // The step on screen counts as done: finishing it is what ends the workout.
              const completionRatio = allStepsCount > 0 ? Math.min(1, (doneBeforeCount + new Set([...passedSteps, stepIndex]).size) / allStepsCount) : 1;
              const caloriesBurned = Math.round(
                (selectedWorkout?.calories ?? Math.round(elapsedSeconds * 0.15)) * completionRatio
              );
              const xpEarned = selectedWorkout?.xpReward ?? 100;

              // Whether this is the first workout the person has finished all the way (one saved part-way does not count). Worked
              // out before this one goes into the history.
              const isFirstWorkout = isFirstFinishedWorkout(useWorkoutStore.getState().completedWorkouts);

              await addCompletedWorkout({
                workoutId: selectedWorkout?.id ?? null,
                name: workoutDisplayName,
                category: selectedWorkout?.category,
                difficulty: selectedWorkout?.difficulty,
                exercises: exercisesToSave(),
                duration: elapsedSeconds,
                exercisesCompleted: completedCount,
                totalExercises,
                caloriesBurned,
                xpEarned,
                completedAt: new Date().toISOString(),
                startedAt: workoutStartRef.current,
                // Which program day this was, so the program's tile on the Workouts tab can say where the person is (lib/trainingProgramProgress.js).
                // Only a day finished all the way carries it: the part-way save above does not, so it does not count.
                ...(isProgramSession ? { programId, programWeek: programWeekParam, programDay: programDayIndexParam } : {}),
              }, user?.uid);
              reportEnd(false);

              // Only a workout finished all the way is "completed" for analytics; saving and leaving early is not.
              logWorkoutCompleted(analyticsWorkoutId, Math.round(elapsedSeconds / 60), caloriesBurned);
              if (isFirstWorkout) logFirstWorkoutCompleted();

              // Which badges and achievements this earns (First Workout, the workout counts, streaks, calories, level, XP) is the
              // server's to decide (functions/src/unlocks.js, after the workout is saved); the phone only shows what it unlocked.

              addExpActivity?.({
                id: Date.now().toString(),
                type: 'workout',
                baseExp: xpEarned,
                multiplier: 1.0,
                date: localDateKey(),
                description: `Completed ${selectedWorkout?.name || 'workout'}`,
                completed: true,
              }, user?.uid);

              // The XP, level and streak on the leaderboard are the server's: the claim filed just above is what puts
              // this workout on them (functions/src/xpLedger.js).

              router.replace('/workout/complete');
            } : handleCenterButton}
          >
            <Ionicons
              name={isWorkoutDone ? 'checkmark' : centerIcon}
              size={26}
              color={isWorkoutDone ? '#FFF' : '#000'}
            />
          </Pressable>

          {/* Skip forward */}
          <Pressable
            style={styles.skipBtn}
            onPress={skipForward}
            disabled={isWorkoutDone}
            accessibilityRole="button"
            accessibilityLabel={isResting ? `Rest ${REST_NUDGE_SECONDS} seconds longer` : 'Next exercise'}
          >
            <Ionicons
              name="play-forward"
              size={20}
              color={isWorkoutDone ? 'rgba(255,255,255,0.3)' : '#FFF'}
            />
          </Pressable>
        </View>
      </View>

      {/* Fullscreen demo video */}
      <Modal
        visible={showFullscreenVideo}
        animationType="fade"
        onRequestClose={() => setShowFullscreenVideo(false)}
      >
        <View style={styles.fullscreenVideoContainer}>
          <Pressable
            style={[styles.fullscreenCloseBtn, { top: headerTop(insets.top) }]}
            onPress={() => setShowFullscreenVideo(false)}
            accessibilityRole="button"
            accessibilityLabel="Close full screen demo"
          >
            <Ionicons name="close" size={28} color="#FFF" />
          </Pressable>
          {hasDemo && (
            <ExerciseDemo
              videoUrl={currentMedia.videoUrl}
              imageUrl={currentMedia.imageUrl}
              style={styles.fullscreenVideo}
              fit="contain"
            />
          )}
        </View>
      </Modal>

      {/* Three-dot popup menu */}
      <Modal
        visible={showMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMenu(false)}
      >
        <Pressable
          style={[styles.menuBackdrop, { paddingTop: headerTop(insets.top) + MIN_TAP }]}
          onPress={() => setShowMenu(false)}
        >
          <View style={styles.menuCard}>
            <MenuOption
              icon="musical-notes-outline"
              label="Music"
              onPress={() => {
                setShowMenu(false);
                setShowMusicPlayer(true); setShowMenu(false);
              }}
            />
            <MenuOption
              icon="pause-circle-outline"
              label="Pause Workout"
              onPress={() => {
                stopCues();
                setIsPlaying(false);
                setShowMenu(false);
              }}
            />
            <MenuOption
              icon={voiceOn ? 'volume-high-outline' : 'volume-mute-outline'}
              label={voiceOn ? 'Voice Cues: On' : 'Voice Cues: Off'}
              onPress={() => {
                const next = !voiceOn;
                setVoiceOn(next);
                setVoiceCues(next);
                setShowMenu(false);
              }}
            />
            <MenuOption
              icon="exit-outline"
              label="Exit Workout"
              danger
              onPress={() => {
                setShowMenu(false);
                setIsPlaying(false);
                setShowExitConfirm(true);
              }}
            />
          </View>
        </Pressable>
      </Modal>

      {/* Ã¢ÂÂÃ¢ÂÂ Exit confirmation modal Ã¢ÂÂÃ¢ÂÂ */}
      <Modal
        visible={showExitConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setShowExitConfirm(false)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Exit Workout?</Text>
            <Text style={styles.confirmSubtitle}>
              Would you like to save your progress?
            </Text>

            <Pressable style={styles.confirmSaveBtn} onPress={handleSaveAndExit}>
              <Text style={styles.confirmSaveBtnText}>Save Progress</Text>
            </Pressable>

            <Pressable
              style={styles.confirmDiscardBtn}
              onPress={handleDiscardAndExit}
            >
              <Text style={styles.confirmDiscardBtnText}>Discard Workout</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Real, new: PR celebration - fires from handleLogSet whenever a
          logged set beats priorBests for the current exercise. Same
          backdrop/card shell as the exit-confirm modal above for visual
          consistency; trophy + gold (#FFD700) matches the "Personal
          Records" language already established on the analytics screen. */}
      <Modal
        visible={!!prCelebration}
        transparent
        animationType="fade"
        onRequestClose={() => setPrCelebration(null)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.prCard}>
            <View style={styles.prTrophyCircle}>
              <Ionicons name="trophy" size={40} color="#FFD700" />
            </View>
            <Text style={styles.prTitle}>New Personal Record!</Text>
            <Text style={styles.prExerciseName}>{prCelebration?.exerciseName}</Text>
            {prCelebration?.type === 'reps' ? (
              <>
                <Text style={styles.prStat}>{prCelebration.reps} reps</Text>
                <Text style={styles.prSubtext}>
                  Beats your previous best of {prCelebration.previousReps} reps.
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.prStat}>
                  {weightText(prCelebration?.weight, weightUnit)} × {prCelebration?.reps} reps
                </Text>
                <Text style={styles.prSubtext}>
                  Estimated 1-rep max: ~{Math.round(fromPounds(prCelebration?.oneRepMax, weightUnit) || 0)} {weightUnit}, up from ~
                  {Math.round(fromPounds(prCelebration?.previousOneRepMax, weightUnit) || 0)} {weightUnit}.
                </Text>
              </>
            )}
            <Pressable style={styles.prDismissBtn} onPress={() => setPrCelebration(null)}>
              <Text style={styles.prDismissBtnText}>Keep Going</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    
      {/* Spotify Mini Player */}
      <Modal visible={showMusicPlayer} transparent animationType="slide" onRequestClose={() => setShowMusicPlayer(false)}>
        <Pressable style={{flex:1,backgroundColor:'rgba(0,0,0,0.5)',justifyContent:'flex-end'}} onPress={() => setShowMusicPlayer(false)}>
          <Pressable style={{backgroundColor:'#1A1A1A',borderTopLeftRadius:24,borderTopRightRadius:24,padding:24,paddingBottom:40}} onPress={() => {}}>
            <View style={{width:40,height:4,borderRadius:2,backgroundColor:'#444',alignSelf:'center',marginBottom:20}} />
            {musicConnected ? (
              <>
                <Text style={{fontSize:18,fontWeight:'800',color:'#FFF',textAlign:'center',marginBottom:4}}>
                  {trackName || 'No Track Playing'}
                </Text>
                <Text style={{fontSize:13,color:'#999',textAlign:'center',marginBottom:24}}>
                  {artistName || 'Unknown Artist'}
                </Text>
                <View style={{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:32}}>
                  <Pressable onPress={() => router.push('/music-search')} accessibilityRole="button" accessibilityLabel="Search for a song">
                    <Ionicons name="search" size={22} color="#FFF" />
                  </Pressable>
                  <Pressable onPress={previousTrack} accessibilityRole="button" accessibilityLabel="Previous song"><Ionicons name="play-skip-back" size={28} color="#FFF" /></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={isMusicPlaying ? 'Pause music' : 'Play music'} onPress={() => {
                    const action = isMusicPlaying ? pauseTrack() : playTrack();
                    action.catch((e) => {
                      const noDevice = e?.message?.includes('No active device');
                      Alert.alert(
                        'Playback Failed',
                        noDevice
                          ? 'Open Spotify once on this phone (or another device) so it can receive playback, then try again.'
                          : (e?.message || 'Could not update playback.')
                      );
                    });
                  }} style={{width:60,height:60,borderRadius:30,backgroundColor:'#1DB954',justifyContent:'center',alignItems:'center'}}>
                    <Ionicons name={isMusicPlaying ? 'pause' : 'play'} size={28} color="#FFF" />
                  </Pressable>
                  <Pressable onPress={nextTrack} accessibilityRole="button" accessibilityLabel="Next song"><Ionicons name="play-skip-forward" size={28} color="#FFF" /></Pressable>
                </View>
              </>
            ) : (
              <View style={{alignItems:'center'}}>
                <Ionicons name="musical-notes" size={40} color="#1DB954" style={{marginBottom:16}} />
                <Text style={{fontSize:16,fontWeight:'700',color:'#FFF',marginBottom:8}}>Connect Music</Text>
                <Text style={{fontSize:13,color:'#999',marginBottom:20,textAlign:'center'}}>Connect Spotify or Apple Music to control your music during workouts</Text>
                <Pressable onPress={() => { setShowMusicPlayer(false); router.push('/profile/settings'); }} style={{backgroundColor:'#1DB954',paddingHorizontal:32,paddingVertical:14,borderRadius:24}}>
                  <Text style={{fontSize:15,fontWeight:'700',color:'#FFF'}}>Connect</Text>
                </Pressable>
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      </View>
  );
}

/* Ã¢ÂÂÃ¢ÂÂ Styles Ã¢ÂÂÃ¢ÂÂ */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    // The screen sets this from the safe area (scrollBottomPadding); this is the value with no inset.
    paddingBottom: scrollBottomPadding(0),
  },

  /* Header */
  // The top padding is set from the safe area on the screen (headerTop). Each button is a 44 x 44 target; the icon sits in its middle, so with 8 of
  // padding the arrow lines up with the 16 margin of the blocks below.
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACE.sm,
    marginBottom: SPACE.sm,
  },
  headerBtn: {
    width: MIN_TAP,
    height: MIN_TAP,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Exercise title */
  exerciseTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#000',
    paddingHorizontal: SCREEN_MARGIN,
    marginBottom: SPACE.md,
  },

  // A 32-high pill; the hitSlop on it makes the target 48.
  formCheckLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: SPACE.sm,
    marginHorizontal: SCREEN_MARGIN,
    marginTop: -SPACE.sm,
    marginBottom: SPACE.md,
    backgroundColor: '#000',
    borderRadius: 16,
    minHeight: 32,
    paddingVertical: SPACE.xs,
    paddingHorizontal: SPACE.md,
  },
  formCheckLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFF',
  },

  /* Video area Ã¢ÂÂ CHANGE 1: taller */
  // The height is set on the screen (demoHeight): about a third of the window.
  videoArea: {
    marginHorizontal: SCREEN_MARGIN,
    borderRadius: 16,
    backgroundColor: '#1A1A1A',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  fullscreenBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    // Dark, so it shows over the light studio beside the clip as well as over the clip.
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playbackControls: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playbackBarBg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    // A dark track under the white fill, so the bar shows on the light studio too.
    backgroundColor: 'rgba(0,0,0,0.35)',
    overflow: 'hidden',
  },
  playbackBarFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFF',
  },
  // Over the video, above the progress bar: "Rep 4 of 12" or "Rest". A dark pill so it reads over any picture.
  paceBadge: {
    position: 'absolute',
    left: 16,
    bottom: 36,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  paceText: {
    fontSize: 14,
    color: '#FFF',
    fontWeight: '700',
  },
  // Over the video, so a dark pill: white text on its own is lost on the light backgrounds of the clips.
  timerText: {
    fontSize: 14,
    color: '#FFF',
    fontWeight: '700',
    minWidth: 48,
    textAlign: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.55)',
    fontVariant: ['tabular-nums'],
  },
  demoPreload: {
    opacity: 0,
  },
  videoLoadingSpinner: {
    position: 'absolute',
  },
  fullscreenVideoContainer: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenCloseBtn: {
    position: 'absolute',
    // The top is set from the safe area on the screen (headerTop).
    right: SPACE.md,
    zIndex: 10,
    width: MIN_TAP,
    height: MIN_TAP,
    borderRadius: MIN_TAP / 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenVideo: {
    width: '100%',
    height: '70%',
  },

  /* CHANGE 3: Progress bar */
  progressSection: {
    paddingHorizontal: SCREEN_MARGIN,
    marginTop: SPACE.lg,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  progressCount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000',
  },

  /* Real, new: set logging */
  setLogSection: {
    paddingHorizontal: SCREEN_MARGIN,
    marginTop: SPACE.md,
  },
  setLogTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000',
    marginBottom: SPACE.sm,
  },
  prescriptionCard: {
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#000',
    padding: 12,
    marginBottom: SPACE.md,
  },
  prescriptionTarget: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000',
  },
  // Row one: the set's name on the left, the weight and reps to type on the right (48 high).
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACE.md,
  },
  setRowLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000',
  },
  setInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  setInput: {
    width: 80,
    height: ROW_HEIGHT,
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 12,
    paddingHorizontal: SPACE.sm,
    fontSize: 16,
    textAlign: 'center',
    color: '#000',
  },
  setInputX: {
    fontSize: 16,
    color: '#666',
  },
  // Row two: Easy, OK and Hard, three equal buttons across the width, 48 high with 8 between them.
  rpeButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
    minHeight: ROW_HEIGHT,
  },
  rpeBtn: {
    flex: 1,
    height: ROW_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  rpeBtnEasy: { backgroundColor: '#34C759' },
  rpeBtnModerate: { backgroundColor: '#8E8E93' },
  rpeBtnHard: { backgroundColor: '#FF3B30' },
  rpeBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFF',
  },
  setRowDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    minHeight: ROW_HEIGHT,
  },
  setRowDoneText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000',
  },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E5E5E5',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#000',
  },

  /* Next moves */
  nextMovesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SCREEN_MARGIN,
    marginTop: SPACE.lg,
    marginBottom: 12,
  },
  nextMovesTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000',
  },
  nextMovesCount: {
    fontSize: 14,
    color: '#666',
  },
  nextMovesCarousel: {
    paddingLeft: SCREEN_MARGIN,
  },
  /* CHANGE 2: bigger cards */
  nextCard: {
    width: 168,
    marginRight: SPACE.md,
  },
  nextCardThumb: {
    height: 112,
    borderRadius: 12,
    backgroundColor: '#E8E8E8',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  nextCardPlay: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  nextCardName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
    marginTop: SPACE.sm,
  },
  nextCardDuration: {
    fontSize: 12,
    color: '#999',
    marginTop: SPACE.xs,
  },
  allDoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SCREEN_MARGIN,
    marginTop: SPACE.xs,
  },
  allDoneText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#22C55E',
  },

  /* CHANGE 4: Floating control pill */
  // The distance from the bottom is set on the screen (pillBottom): above the home indicator.
  floatingControlsWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 100,
  },
  floatingPill: {
    flexDirection: 'row',
    backgroundColor: '#000',
    borderRadius: PILL.height / 2,
    paddingVertical: PILL.padding,
    paddingHorizontal: SPACE.md,
    gap: PILL.gap,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: -2 },
      },
      android: { elevation: 8 },
      default: {
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: -2 },
      },
    }),
  },
  // The two skip buttons are 44 x 44 targets with a 20-pt icon in the middle.
  skipBtn: {
    width: PILL.sideSize,
    height: PILL.sideSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBtn: {
    width: PILL.centerSize,
    height: PILL.centerSize,
    borderRadius: PILL.centerSize / 2,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Popup menu */
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    // The top is set from the safe area on the screen: just under the menu button.
    paddingRight: SPACE.md,
  },
  menuCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 8,
    width: 200,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 8 },
      default: {
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
    }),
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TAP,
    paddingVertical: 12,
    paddingHorizontal: SPACE.md,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  menuOptionText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#000',
  },

  /* Exit confirmation */
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 24,
    width: '80%',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 12 },
      default: {
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 4 },
      },
    }),
  },
  confirmTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000',
  },
  confirmSubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 8,
    marginBottom: 20,
  },
  confirmSaveBtn: {
    backgroundColor: '#000',
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  confirmSaveBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
  },
  confirmDiscardBtn: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#FF3B30',
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmDiscardBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FF3B30',
  },

  /* PR celebration - same card shell as confirmCard (white, 16px
     radius, 24px padding, 80% width) with its own content styling. */
  prCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 24,
    width: '80%',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 6 },
    }),
  },
  prTrophyCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#1A1A1A',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  prTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#000',
    textAlign: 'center',
  },
  prExerciseName: {
    fontSize: 15,
    color: '#666',
    marginTop: 4,
    marginBottom: 14,
    textAlign: 'center',
  },
  prStat: {
    fontSize: 26,
    fontWeight: '800',
    color: '#000',
    textAlign: 'center',
  },
  prSubtext: {
    fontSize: 13,
    color: '#666',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  prDismissBtn: {
    backgroundColor: '#000',
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  prDismissBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
  },
});
