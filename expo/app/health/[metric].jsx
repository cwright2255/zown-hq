// The detail page behind "View more" in a Home tile: Heart, Sleep, Resting HRV and Hydration (/health/heart, /health/sleep, /health/hrv,
// /health/hydration). It reads what the Home tile reads (healthStore.rookRecovery, readingsHistory and hydration, the workouts, runs and
// hikes Home has loaded, and the person's age and gender), makes the page in lib/metricDetail.js and draws it with
// components/MetricDetail.jsx. A name that is not one of the four gets a short "no such page" with a way back.
import React, { useMemo } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useHealthStore } from '@/store/healthStore';
import { useUserStore } from '@/store/userStore';
import { useWorkoutStore } from '@/store/workoutStore';
import { useRunningStore } from '@/store/runningStore';
import { useHikingStore } from '@/store/hikingStore';
import MetricDetail from '@/components/MetricDetail';
import { h } from '@/components/healthStyles';
import { localDateKey } from '@/lib/localDate';
import { metricPage } from '@/lib/metricDetail';
import { aggregateDailyLoad } from '@/lib/trainingLoad';

// The floating bottom navigation sits about 100 points above the bottom edge (28 up, 60 tall) and its Home button rises another 20, so the
// last card needs that much room under it.
const NAV_ROOM = 120;

export default function MetricScreen() {
  const params = useLocalSearchParams();
  const key = Array.isArray(params?.metric) ? params.metric[0] : params?.metric;
  const recovery = useHealthStore((s) => s.rookRecovery);
  const history = useHealthStore((s) => s.readingsHistory);
  const hydration = useHealthStore((s) => s.hydration);
  const user = useUserStore((s) => s.user);
  const completedWorkouts = useWorkoutStore((s) => s.completedWorkouts);
  const runs = useRunningStore((s) => s.runs);
  const completedHikes = useHikingStore((s) => s.completedHikes);
  const today = localDateKey(new Date());
  const age = user?.age;
  const gender = user?.gender;

  const page = useMemo(() => {
    const dailyLoad = aggregateDailyLoad({ completedWorkouts: completedWorkouts ?? [], runs: runs ?? [], completedHikes: completedHikes ?? [] });
    return metricPage(key, { recovery, history, hydration, age, gender, today, dailyLoad });
  }, [key, recovery, history, hydration, age, gender, today, completedWorkouts, runs, completedHikes]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable
          testID="metric-back"
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={10}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={24} color="#000" />
        </Pressable>
      </View>
      <ScrollView testID="metric-scroll" style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {page ? (
          <MetricDetail
            page={page}
            today={today}
            onOpenSource={(url) => { Linking.openURL(url).catch(() => {}); }}
          />
        ) : (
          <View testID="metric-missing" style={h.card}>
            <Text style={styles.missingTitle}>No such page</Text>
            <Text style={styles.missingText}>There is no detail page with that name. Your readings are on the Health tab.</Text>
            <Pressable testID="metric-missing-health" onPress={() => router.replace('/health')} accessibilityRole="button" style={styles.missingBtn}>
              <Text style={styles.missingBtnText}>Open Health</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { height: 44, justifyContent: 'center', paddingHorizontal: 12 },
  back: { width: 44, height: 44, justifyContent: 'center' },
  scroll: { flex: 1 },
  content: { paddingTop: 4, paddingBottom: NAV_ROOM },
  missingTitle: { fontSize: 16, fontWeight: '700', color: '#000', marginBottom: 6 },
  missingText: { fontSize: 13, color: '#666', lineHeight: 18, marginBottom: 16 },
  missingBtn: { backgroundColor: '#000', height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  missingBtnText: { fontSize: 14, fontWeight: '700', color: '#FFF' },
});
