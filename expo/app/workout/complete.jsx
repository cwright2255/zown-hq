import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  Share,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useWorkoutStore } from '@/store/workoutStore';
import { useUserStore } from '@/store/userStore';
import { useBadgeStore } from '@/store/badgeStore';
import { useRunningStore } from '@/store/runningStore';
import { useHikingStore } from '@/store/hikingStore';
import { activityOf, xpFor } from '@/lib/runStats';
import { useCommunityStore } from '@/store/communityStore';
import { shareRunToFeed, shareErrorText } from '@/services/runShare';
import { shareHikeToFeed, hikeShareErrorText } from '@/services/hikeShare';
import { useSettingsStore } from '@/store/settingsStore';
import { formatDistanceTight, formatDistanceValue, distanceUnitLabel } from '@/lib/distanceUnits';
import { journeyById } from '@/lib/virtualJourneys';
import JourneyFinishedCard from '@/components/JourneyFinishedCard';
import ProgramFeelCard from '@/components/ProgramFeelCard';
import { newestOf } from '@/lib/workoutOrder';
import { coolDownLink } from '@/lib/stretchRoutines';

function StatCard({ icon, number, label }) {
  return (
    <View style={styles.statCard}>
      <Ionicons name={icon} size={24} color="#000" />
      <Text style={styles.statNumber}>{number}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/* ââ Summary row ââ */

function SummaryRow({ label, value, isLast }) {
  return (
    <View style={[styles.summaryRow, isLast && { borderBottomWidth: 0 }]}>
      <Text style={styles.summaryRowLabel}>{label}</Text>
      <Text style={styles.summaryRowValue}>{value}</Text>
    </View>
  );
}

/* ââ Exercise completion row ââ */

function ExerciseRow({ exercise }) {
  return (
    <View style={styles.exerciseRow}>
      <Ionicons name="checkmark-circle" size={24} color="#22C55E" />
      <View style={styles.exerciseThumb}>
        <Ionicons name="body-outline" size={20} color="#999" />
      </View>
      <View style={styles.exerciseInfo}>
        <Text style={styles.exerciseName}>{exercise.name}</Text>
        <Text style={styles.exerciseDuration}>{exercise.duration}</Text>
      </View>
    </View>
  );
}

/* ââ Reward badge ââ */

function RewardBadge({ reward }) {
  return (
    <View style={styles.rewardBadge}>
      <View style={styles.rewardCircle}>
        <Ionicons name={reward.icon} size={24} color="#000" />
      </View>
      <Text style={styles.rewardLabel} numberOfLines={2}>
        {reward.label}
      </Text>
    </View>
  );
}

/* ââ Tab button ââ */

function TabButton({ label, active, onPress }) {
  return (
    <Pressable
      style={[styles.tab, active && styles.tabActive]}
      onPress={onPress}
    >
      <Text style={[styles.tabText, active && styles.tabTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

/* ââ Main screen ââ */

function formatDurationFromSeconds(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m} min`;
}

export default function WorkoutCompleteScreen() {
  const params = useLocalSearchParams();
  const isRunCompletion = params.type === 'run';
  const isHikeCompletion = params.type === 'hike';

  const completedWorkouts = useWorkoutStore(s => s.completedWorkouts) || [];
  const runs = useRunningStore(s => s.runs) || [];
  const hikes = useHikingStore(s => s.completedHikes) || [];
  const { user } = useUserStore();
  const { badges, loadBadges } = useBadgeStore();
  const { loadRuns } = useRunningStore();
  const { createPost } = useCommunityStore();
  const units = useSettingsStore((s) => s.units); // Settings > Distance Units: miles or km
  const [sharing, setSharing] = useState(false);
  const [shared, setShared] = useState(false);
  const [shareError, setShareError] = useState('');

  useEffect(() => {
    if (user?.uid) {
      loadBadges(user.uid);
      if (isRunCompletion) loadRuns(user.uid);
    }
  }, [user?.uid]);

  // The workout that finished last, by time: the list is not always oldest first (the server sends it newest first), so the last item is not always the one just finished.
  const lastWorkout = newestOf(completedWorkouts);
  // runs is newest first (runs[0] is the latest; the old code read the LAST
  // entry, which is the oldest run). The run screen passes the id of the run
  // it just saved; if that run was too short to save, no run is shown rather
  // than an older one.
  const savedRunId = typeof params.runId === 'string' ? params.runId : null;
  // Journeys this run or walk finished (app/running/active.jsx passes their ids, comma separated).
  const finishedJourneys = isRunCompletion && typeof params.journeys === 'string'
    ? params.journeys.split(',').map((id) => journeyById(id)).filter(Boolean)
    : [];
  const lastRun = savedRunId
    ? (runs.find((r) => r && String(r.id) === savedRunId) || null)
    : (runs.length > 0 ? runs[0] : null);
  // The hike that was just saved (the hike screen passes its id).
  const savedHikeId = typeof params.hikeId === 'string' ? params.hikeId : null;
  const lastHike = isHikeCompletion && savedHikeId
    ? (hikes.find((h) => h && String(h.id) === savedHikeId) || null)
    : null;
  const displayName = user?.displayName || user?.name || 'You';

  // Running redirects here too (app/running/active.jsx), but this screen
  // previously only ever read from workoutStore -- meaning after finishing
  // a run, it would show stale or empty workout data instead of the run
  // that was just completed. Branches on the ?type=run param set by that
  // redirect rather than guessing from whichever store happens to be
  // freshest. Hike completions carry their own data directly in the route
  // params (already fully computed in the monitor screen before
  // navigating here) rather than reading from a store, since there's
  // nothing to look up — the hike that was just completed IS the data.
  const realDuration = isHikeCompletion
    ? formatDurationFromSeconds(parseInt(params.durationSeconds, 10) || 0)
    : isRunCompletion
      ? (lastRun?.duration ? Math.floor(lastRun.duration / 60) + ' min' : '0 min')
      : (lastWorkout?.duration ? Math.floor(lastWorkout.duration / 60) + ' min' : '0 min');
  // A hike carries its own calories in the route params; without this the card
  // would show the calories of whatever gym workout was finished last.
  const realCalories = isHikeCompletion
    ? (parseInt(params.calories, 10) || 0)
    : isRunCompletion ? (lastRun?.calories || 0) : (lastWorkout?.caloriesBurned || 0);
  const realXP = isHikeCompletion
    ? (parseInt(params.xpEarned, 10) || 0)
    : isRunCompletion ? xpFor(activityOf(lastRun), lastRun?.distance || 0) : (lastWorkout?.xpEarned || 0);
  const realExercises = `${lastWorkout?.exercisesCompleted ?? 0}/${lastWorkout?.totalExercises ?? 0}`;

  const summaryStats = isHikeCompletion
    ? [
        { label: 'Distance', value: `${formatDistanceValue(params.distanceKm, units, 2)} ${distanceUnitLabel(units)}` },
        { label: 'Elevation Gain', value: `${params.elevationGainM || '0'} m` },
        { label: 'Difficulty', value: params.difficultyTier || 'Easy' },
        { label: 'Calories Burned', value: `${params.calories || '0'} kcal` },
        { label: 'XP Earned', value: `+${realXP} XP` },
      ]
    : isRunCompletion
      ? [
          { label: 'Distance', value: `${formatDistanceValue(lastRun?.distance || 0, units, 2)} ${distanceUnitLabel(units)}` },
          { label: 'Duration', value: realDuration },
          { label: 'Calories Burned', value: `${realCalories} kcal` },
          { label: 'XP Earned', value: `+${realXP} XP` },
        ]
      : [
          { label: 'Duration', value: realDuration },
          { label: 'Exercises Completed', value: realExercises },
          { label: 'Calories Burned', value: `${realCalories} kcal` },
          { label: 'XP Earned', value: `+${realXP} XP` },
        ];

  const exerciseList = lastWorkout?.exercises || [];
  const unlockedCount = badges.filter((b) => b.isUnlocked).length;

  // A run or hike that was already shared (from this screen or its own screen) shows as shared.
  const runShared = isRunCompletion && !!lastRun?.sharedPostId;
  const hikeShared = !!lastHike?.sharedPostId;
  const alreadyShared = shared || runShared || hikeShared;

  const handleShareToCommunity = async () => {
    if (!user?.uid || alreadyShared) return;
    setSharing(true);
    setShareError('');
    if (lastHike) {
      // A hike goes up as a hike card: distance, time, pace, climb, difficulty and the route with its ends hidden.
      const result = await shareHikeToFeed({
        hike: lastHike,
        user: { ...user, displayName },
        createPost,
        markShared: useHikingStore.getState().markHikeShared,
        units,
      });
      if (result.ok || result.reason === 'already-shared') setShared(true);
      else setShareError(hikeShareErrorText(result.reason));
      setSharing(false);
      return;
    }
    if (isRunCompletion) {
      // A run goes up as a run card: distance, time, pace and the route with its ends hidden.
      const result = await shareRunToFeed({
        run: lastRun,
        user: { ...user, displayName },
        createPost,
        markShared: useRunningStore.getState().markRunShared,
        units,
      });
      if (result.ok || result.reason === 'already-shared') setShared(true);
      else setShareError(shareErrorText(result.reason));
      setSharing(false);
      return;
    }
    try {
      const text = isHikeCompletion
        ? `Just completed a ${(params.difficultyTier || 'moderate').toLowerCase()} hike — ${formatDistanceTight(params.distanceKm, units, 2)}, ${params.elevationGainM}m elevation gain. 🥾`
        : `Just completed a workout — ${realExercises} exercises, ${realCalories} kcal burned. 💪`;
      await createPost({
        uid: user.uid,
        authorName: displayName,
        authorAvatar: user.profileImage,
        text,
        type: isHikeCompletion ? 'hike' : 'workout',
      });
      setShared(true);
    } catch (e) {
      console.warn('[complete] share to community failed:', e?.message);
      setShareError(shareErrorText('error'));
    } finally {
      setSharing(false);
    }
  };

  // Real, new: the header's share icon, distinct from the "Share to
  // Community" button below (an in-app post via createPost) - this
  // uses React Native's built-in OS share sheet instead, matching the
  // existing external-share pattern already established in
  // app/social.jsx/app/community.jsx/app/profile.jsx (Share.share, no
  // new dependency). Same type-aware message shape as
  // handleShareToCommunity above, kept as its own separate function
  // rather than refactored into a shared helper, so this fix doesn't
  // touch that already-working code. Includes "on Zown" since this
  // goes to an external app/contact who wouldn't otherwise have that
  // context, matching how social.jsx's own external share already
  // names the app.
  const handleShareExternally = async () => {
    const text = isHikeCompletion
      ? `Just completed a ${(params.difficultyTier || 'moderate').toLowerCase()} hike on Zown — ${formatDistanceTight(params.distanceKm, units, 2)}, ${params.elevationGainM}m elevation gain. 🥾`
      : isRunCompletion
        ? `Just finished a ${formatDistanceTight(lastRun?.distance || 0, units, 2)} ${activityOf(lastRun)} on Zown in ${realDuration}. 💪`
        : `Just completed a workout on Zown — ${realExercises} exercises, ${realCalories} kcal burned. 💪`;
    try {
      await Share.share({ message: text });
    } catch (e) {
      console.warn('[complete] external share failed:', e?.message);
    }
  };

  const router = useRouter();
  const [activeTab, setActiveTab] = useState('Summary');

  const handleClose = () => {
    router.replace(isHikeCompletion || isRunCompletion ? '/running/program' : '/workouts');
  };
  const coolDown = coolDownLink(isRunCompletion ? 'run' : isHikeCompletion ? 'hike' : 'workout');

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ââ Header ââ */}
        <View style={styles.header}>
          <Pressable style={styles.headerBtn} onPress={handleClose}>
            <Ionicons name="close" size={24} color="#000" />
          </Pressable>
          <Text style={styles.headerTitle}>Workout Complete</Text>
          <Pressable
            style={styles.headerBtn}
            onPress={handleShareExternally}
          >
            <Ionicons name="share-outline" size={22} color="#000" />
          </Pressable>
        </View>

        {/* ââ Celebration ââ */}
        <View style={styles.celebration}>
          <View style={styles.celebrationCircle}>
            <Ionicons name="checkmark" size={50} color="#000" />
          </View>
          <Text style={styles.celebrationTitle}>Great Job!</Text>
          <Text style={styles.celebrationName}>{displayName}</Text>
        </View>

        {finishedJourneys.map((journey) => (
          <JourneyFinishedCard
            key={journey.id}
            journey={journey}
            units={units}
            onPress={() => router.push(`/running/journeys/${journey.id}`)}
          />
        ))}

        {/* Stats row */}
        <View style={styles.statsRow}>
          <StatCard icon="flash-outline" number={String(realCalories)} label="Total calories" />
          <StatCard icon="star-outline" number={`+${realXP}`} label="XP Earned" />
        </View>

        {/* Tabs */}
        <View style={styles.tabRow}>
          <TabButton
            label="Summary"
            active={activeTab === 'Summary'}
            onPress={() => setActiveTab('Summary')}
          />
          <TabButton
            label="Exercises"
            active={activeTab === 'Exercises'}
            onPress={() => setActiveTab('Exercises')}
          />
        </View>

        {/* Tab content */}
        {activeTab === 'Summary' && (
          <View style={styles.tabContent}>
            <Text style={styles.sectionTitle}>Workout Summary</Text>
            {summaryStats.map((stat, idx) => (
              <SummaryRow
                key={stat.label}
                label={stat.label}
                value={stat.value}
                isLast={idx === summaryStats.length - 1}
              />
            ))}
          </View>
        )}

        {activeTab === 'Exercises' && (
          <View style={styles.tabContent}>
            {exerciseList.length === 0 ? (
              <Text style={styles.placeholderText}>No exercise detail recorded for this session.</Text>
            ) : (
              exerciseList.map((exercise, idx) => (
                <ExerciseRow
                  key={idx}
                  exercise={{
                    name: exercise.name,
                    duration: exercise.sets && exercise.reps ? `${exercise.sets} \u00d7 ${exercise.reps}` : '',
                  }}
                />
              ))
            )}
          </View>
        )}

        {/* Rewards */}
        <View style={styles.rewardsSection}>
          <Text style={styles.sectionTitle}>Rewards</Text>
          <Text style={styles.rewardsSubtitle}>
            You've earned {unlockedCount}/{badges.length} of all Rewards.
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rewardsCarousel}
          >
            {badges.filter((b) => b.isUnlocked).map((badge) => (
              <RewardBadge key={badge.id} reward={{ icon: 'trophy', label: badge.name }} />
            ))}
          </ScrollView>
        </View>

        {/* A run that was a session of a running program: how it felt, so the next session follows it (lib/runningAdapt.js) */}
        {isRunCompletion && savedRunId && <ProgramFeelCard runId={savedRunId} uid={user?.uid} />}

        {/* The route, pace and splits of the run that was just saved */}
        {isRunCompletion && lastRun && lastRun.id !== undefined && (
          <Pressable
            style={styles.shareButton}
            onPress={() => router.push(`/running/run/${lastRun.id}`)}
            testID="view-run-details"
          >
            <Ionicons name="map-outline" size={18} color="#000" />
            <Text style={styles.shareButtonText}>View route & splits</Text>
          </Pressable>
        )}

        {/* The route and details of the hike that was just saved */}
        {isHikeCompletion && lastHike && (
          <Pressable
            style={styles.shareButton}
            onPress={() => router.push(`/running/hiking/log/${lastHike.id}`)}
            testID="view-hike-details"
          >
            <Ionicons name="map-outline" size={18} color="#000" />
            <Text style={styles.shareButtonText}>View route & details</Text>
          </Pressable>
        )}

        {/* A stretch for afterward (app/workout/stretch): the routine for a run or a hike, the list for a workout */}
        <Pressable
          style={styles.shareButton}
          onPress={() => router.push(coolDown.route)}
          testID="cool-down-stretch"
        >
          <Ionicons name="body-outline" size={18} color="#000" />
          <Text style={styles.shareButtonText}>{coolDown.label}</Text>
        </Pressable>

        {/* Share to Community — real post, via store/communityStore.js */}
        <Pressable
          style={[styles.shareButton, alreadyShared && styles.shareButtonShared]}
          onPress={handleShareToCommunity}
          disabled={sharing || alreadyShared}
          testID="share-to-community"
        >
          <Ionicons
            name={alreadyShared ? 'checkmark-circle' : 'share-social-outline'}
            size={18}
            color={alreadyShared ? '#22C55E' : '#000'}
          />
          <Text style={[styles.shareButtonText, alreadyShared && { color: '#22C55E' }]}>
            {sharing ? 'Sharing…' : alreadyShared ? 'Shared to Community' : 'Share to Community'}
          </Text>
        </Pressable>
        {!!shareError && <Text style={styles.shareError} testID="share-error">{shareError}</Text>}

        {/* Bottom CTA */}
        <Pressable style={styles.ctaButton} onPress={handleClose}>
          <Text style={styles.ctaText}>{isHikeCompletion || isRunCompletion ? 'Back to Running' : 'Back to Workouts'}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

/* ââ Styles ââ */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },

  /* Header */
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 50 : 40,
    marginBottom: 24,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F0F0F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000',
  },

  /* Celebration */
  celebration: {
    alignItems: 'center',
    marginBottom: 24,
  },
  celebrationCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#F0F0F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  celebrationTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#000',
    textAlign: 'center',
    marginBottom: 4,
  },
  celebrationName: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },

  /* Stats row */
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 48,
    marginBottom: 32,
  },
  statCard: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 28,
    fontWeight: '800',
    color: '#000',
    textAlign: 'center',
    marginTop: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
    marginTop: 2,
  },

  /* Tabs */
  tabRow: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginBottom: 24,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: '#000',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '400',
    color: '#999',
  },
  tabTextActive: {
    fontWeight: '700',
    color: '#000',
  },

  /* Tab content */
  tabContent: {
    paddingHorizontal: 20,
  },
  placeholderText: {
    fontSize: 15,
    color: '#999',
    marginTop: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000',
    marginBottom: 12,
  },

  /* Summary rows */
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  summaryRowLabel: {
    fontSize: 15,
    color: '#333',
  },
  summaryRowValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#000',
  },

  /* Exercise rows */
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    gap: 12,
  },
  exerciseThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#F0F0F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  exerciseInfo: {
    flex: 1,
  },
  exerciseName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#000',
  },
  exerciseDuration: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },

  /* Rewards */
  rewardsSection: {
    marginTop: 20,
    paddingHorizontal: 20,
  },
  rewardsSubtitle: {
    fontSize: 13,
    color: '#999',
    marginBottom: 12,
  },
  rewardsCarousel: {
    paddingRight: 6,
  },
  rewardBadge: {
    width: 80,
    alignItems: 'center',
    marginRight: 12,
  },
  rewardCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#F0F0F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rewardLabel: {
    fontSize: 11,
    color: '#666',
    textAlign: 'center',
    marginTop: 6,
  },

  /* Share to Community */
  shareButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginHorizontal: 20, marginTop: 16,
    borderWidth: 1, borderColor: '#000', borderRadius: 14, paddingVertical: 14,
  },
  shareButtonShared: { borderColor: '#22C55E' },
  shareButtonText: { fontSize: 14, fontWeight: '700', color: '#000' },
  shareError: { fontSize: 13, color: '#EF4444', textAlign: 'center', marginTop: 8, paddingHorizontal: 20 },

  /* CTA */
  ctaButton: {
    marginHorizontal: 20,
    marginTop: 24,
    marginBottom: 40,
    backgroundColor: '#000',
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ctaText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
  },
});
