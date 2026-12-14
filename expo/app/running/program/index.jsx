import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useRunningStore } from '@/store/runningStore';
import { useUserStore } from '@/store/userStore';
import { useSettingsStore } from '@/store/settingsStore';
import { formatDistance, paceIn, paceUnitLabel } from '@/lib/distanceUnits';
import { RACE_KINDS } from '@/lib/virtualRaces';
import { JOURNEYS } from '@/lib/virtualJourneys';
import { useVirtualChallengeStore } from '@/store/virtualChallengeStore';
import VirtualRaceCard from '@/components/VirtualRaceCard';
import JourneyCard from '@/components/JourneyCard';
import ZownLogo from '@/components/ZownLogo';



/* ââ Static placeholder data ââ */

function SectionHeader({ title, onViewAll, viewAllTestID }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {onViewAll && (
        <Pressable onPress={onViewAll} testID={viewAllTestID}>
          <Text style={styles.viewAll}>View All</Text>
        </Pressable>
      )}
    </View>
  );
}

/* ââ Cards ââ */

function ProgramCard({ item }) {
  return (
    <Pressable
      style={styles.programCard}
      onPress={() => {
        router.push(`/running/${item.id}`);
      }}
    >
      <View style={styles.programImage}>
        <Ionicons name="calendar-outline" size={28} color="#999" />
      </View>
      <Text style={styles.cardTitle}>{item.title}</Text>
      <Text style={styles.cardSubtitle}>{item.subtitle}</Text>
    </Pressable>
  );
}

function StatBox({ value, label }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statBoxValue}>{value}</Text>
      <Text style={styles.statBoxLabel}>{label}</Text>
    </View>
  );
}

export default function RunningScreen() {
  const { getPersonalRecords, loadRuns, programs, loadRunningPrograms } = useRunningStore();
  const { user } = useUserStore();
  const units = useSettingsStore((s) => s.units); // Settings > Distance Units: miles or km
  const [records, setRecords] = useState({ longestRun: null, fastestPace: null, best5k: null, totalDistance: 0 });

  useEffect(() => {
    if (user?.uid) {
      loadRuns(user.uid).then(() => setRecords(getPersonalRecords()));
    }
  }, [user?.uid]);

  useEffect(() => {
    loadRunningPrograms();
  }, []);

  // Where you are on the journeys you have joined (kept on the phone, joined with your account's copy).
  useEffect(() => {
    useVirtualChallengeStore.getState().loadChallenges(user?.uid); // does nothing without a person
  }, [user?.uid]);

  // A pace saved as seconds per km, shown as m'ss" per km (per mile for imperial `units`).
  const fmtPace = (secPerKm) => {
    if (!secPerKm) return '--';
    const total = Math.round(paceIn(secPerKm, units));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}'${String(s).padStart(2, '0')}"`;
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Zown logo */}
        <ZownLogo />

        {/* Page title */}
        <Text style={styles.pageTitle}>Running</Text>

        {/* Start without a program: just track it */}
        <View style={styles.quickStartRow}>
          <Pressable
            style={[styles.quickStartBtn, styles.quickStartRun]}
            onPress={() => router.push('/running/active')}
            testID="start-free-run"
          >
            <Ionicons name="play" size={18} color="#FFF" />
            <Text style={styles.quickStartRunText}>Free run</Text>
          </Pressable>
          <Pressable
            style={[styles.quickStartBtn, styles.quickStartWalk]}
            onPress={() => router.push({ pathname: '/running/active', params: { activity: 'walk' } })}
            testID="start-free-walk"
          >
            <Ionicons name="walk-outline" size={20} color="#000" />
            <Text style={styles.quickStartWalkText}>Free walk</Text>
          </Pressable>
        </View>

        {/* Real personal records -- computed from actual run history, not
            a fake "Featured Runs" carousel of workouts nobody has done. */}
        <SectionHeader title="Your Stats" />
        <View style={styles.statsRow}>
          <StatBox value={records.totalDistance ? formatDistance(records.totalDistance, units, 1) : '--'} label="Total Distance" />
          <StatBox value={records.longestRun ? formatDistance(records.longestRun.distance, units, 1) : '--'} label="Longest Run" />
          <StatBox value={fmtPace(records.fastestPace?.pace)} label={`Best Pace ${paceUnitLabel(units)}`} />
        </View>

        {/* Running Programs -- real content from data/runningPrograms.js */}
        <SectionHeader title="Running Programs" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carousel}
        >
          {programs.map((item) => (
            <ProgramCard key={item.id} item={item} />
          ))}
        </ScrollView>

        {/* Hiking -- real nearby trails via Google Places, see
            services/hikingService.js. Fully functional, not gated. */}
        <Pressable style={styles.hikingBanner} onPress={() => router.push('/running/hiking')}>
          <View style={styles.hikingBannerIcon}>
            <Ionicons name="walk-outline" size={22} color="#FFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.hikingBannerTitle}>Hiking Near You</Text>
            <Text style={styles.hikingBannerSubtitle}>Real local trails, with directions to the trailhead</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#999" />
        </Pressable>

        {/* Virtual races -- timed races (a Local 5K every week, a Worldwide 10K every
            month: lib/virtualRaces.js) and journeys along a real route
            (lib/virtualJourneys.js). View All opens app/running/races/index.jsx. */}
        <SectionHeader title="Virtual Races" onViewAll={() => router.push('/running/races')} viewAllTestID="virtual-races-view-all" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carousel}
          testID="virtual-races-carousel"
        >
          {RACE_KINDS.map((kind) => (
            <VirtualRaceCard key={kind} kind={kind} />
          ))}
          {JOURNEYS.map((journey) => (
            <JourneyCard key={journey.id} journey={journey} />
          ))}
        </ScrollView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#000',
    marginBottom: 20,
    paddingHorizontal: 20,
  },

  /* Free run / free walk */
  quickStartRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, marginBottom: 24 },
  quickStartBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, height: 52, borderRadius: 26,
  },
  quickStartRun: { backgroundColor: '#000' },
  quickStartWalk: { backgroundColor: '#F5F5F5' },
  quickStartRunText: { fontSize: 15, fontWeight: '700', color: '#FFF' },
  quickStartWalkText: { fontSize: 15, fontWeight: '700', color: '#000' },

  /* Section header */
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 24,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  statBoxValue: { fontSize: 17, fontWeight: '800', color: '#000' },
  statBoxLabel: { fontSize: 11, color: '#999', marginTop: 2, textAlign: 'center' },

  hikingBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginHorizontal: 20, marginBottom: 24,
    backgroundColor: '#F5F5F5', borderRadius: 16, padding: 14,
  },
  hikingBannerIcon: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: '#22C55E',
    alignItems: 'center', justifyContent: 'center',
  },
  hikingBannerTitle: { fontSize: 15, fontWeight: '700', color: '#000' },
  hikingBannerSubtitle: { fontSize: 12, color: '#999', marginTop: 2 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000',
  },
  viewAll: {
    fontSize: 13,
    color: '#666',
    fontWeight: '600',
  },

  /* Carousel */
  carousel: {
    paddingLeft: 20,
    paddingRight: 6,
    marginBottom: 24,
  },

  /* Featured cards */
  featuredCard: {
    width: 200,
    marginRight: 14,
  },
  featuredImage: {
    height: 120,
    borderRadius: 14,
    backgroundColor: '#F0F0F0',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* Program cards */
  programCard: {
    width: 160,
    marginRight: 14,
  },
  programImage: {
    height: 100,
    borderRadius: 14,
    backgroundColor: '#E8E8E8',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* Shared card text */
  cardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
    marginTop: 8,
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
});
