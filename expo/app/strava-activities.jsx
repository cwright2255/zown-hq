// app/strava-activities.jsx
//
// The person's Strava activities, fetched through ROOK (functions/src/index.js getRookActivities), reached from Connect Health Data once
// Strava is connected. Strava's API agreement lets an app show a person's Strava data to that person only, so this screen keeps what it
// loads in its own state: nothing is saved, counted for XP, challenges or leaderboards, put in a share, or given to the Coach
// (__tests__/stravaStaysApart.test.js checks that no other file reaches for it). Strava's brand rules ask for the words "Powered by Strava"
// beside its data and for no Strava logo that suggests Strava made the app, so there is no logo here.
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, RefreshControl, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import ScreenHeader from '@/components/ScreenHeader';
import { colors, typography, spacing, radius } from '@/constants/theme';
import { useSettingsStore } from '@/store/settingsStore';
import { fetchStravaActivities } from '@/services/stravaActivityService';
import { planRedirect } from '@/lib/upgradePrompt';
import {
  MOST_PAGES, PRIVATE_NOTE, POWERED_BY, pageDays, mergeActivities, groupByDay, dayHeading, timeOfDay, activityLine, stravaErrorText,
} from '@/lib/stravaActivities';

export default function StravaActivitiesScreen() {
  const router = useRouter();
  const units = useSettingsStore((s) => s.units); // Settings > Distance Units: miles or km
  const [activities, setActivities] = useState([]);
  const [pages, setPages] = useState(0); // how many 14-day pages have been loaded
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error' | 'locked'
  const [message, setMessage] = useState('');
  const [failedDays, setFailedDays] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const alive = useRef(true);
  const [redirect, setRedirect] = useState(null);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // Loads one page of days (0 is the last 14 days) and merges it into what is shown. Resolves to whether it worked.
  const loadPage = useCallback(async (page) => {
    try {
      const { activities: got, failedDays: failed } = await fetchStravaActivities(pageDays(page));
      if (!alive.current) return false;
      setActivities((current) => mergeActivities(current, got));
      setFailedDays(failed);
      setStatus('ready');
      return true;
    } catch (e) {
      if (!alive.current) return false;
      const to = planRedirect(e);
      if (to) {
        setRedirect(to);
        setStatus('locked');
      } else {
        setMessage(stravaErrorText(e));
        setStatus((s) => (s === 'ready' ? 'ready' : 'error'));
        setFailedDays((n) => n + 1); // shown above the list when something is already on screen
      }
      return false;
    }
  }, []);

  const loadFirst = useCallback(async () => {
    setStatus('loading');
    setMessage('');
    setRedirect(null);
    setFailedDays(0);
    setPages(1);
    await loadPage(0);
  }, [loadPage]);

  useEffect(() => { loadFirst(); }, [loadFirst]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadPage(0);
    if (alive.current) setRefreshing(false);
  };

  const showEarlier = async () => {
    if (loadingMore || pages >= MOST_PAGES) return;
    setLoadingMore(true);
    const ok = await loadPage(pages);
    if (alive.current) {
      if (ok) setPages((n) => n + 1);
      setLoadingMore(false);
    }
  };

  const groups = useMemo(() => groupByDay(activities), [activities]);
  const now = new Date();

  return (
    <View style={styles.safe}>
      <ScreenHeader title="Strava activities" showBack variant="light" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Text testID="strava-note" style={styles.note}>{PRIVATE_NOTE}</Text>

        {status === 'loading' && <ActivityIndicator testID="strava-loading" color={colors.textSecondary} style={styles.spinner} />}

        {status === 'locked' && (
          <View testID="strava-locked">
            <Text style={styles.body}>Seeing your Strava activities is part of Pro, the same as connecting Strava.</Text>
            <Pressable
              testID="strava-plans"
              accessibilityRole="button"
              onPress={() => router.push(redirect || { pathname: '/paywall', params: { feature: 'wearableSync' } })}
              style={styles.button}
            >
              <Text style={styles.buttonText}>See plans</Text>
            </Pressable>
          </View>
        )}

        {status === 'error' && (
          <View testID="strava-error">
            <Text style={styles.body}>{message}</Text>
            <Pressable testID="strava-retry" accessibilityRole="button" onPress={loadFirst} style={styles.button}>
              <Text style={styles.buttonText}>Try again</Text>
            </Pressable>
          </View>
        )}

        {status === 'ready' && groups.length === 0 && (
          <Text testID="strava-empty" style={styles.body}>
            {pages > 1 ? `No Strava activities in the last ${pages * 14} days.` : 'No Strava activities in the last 14 days. Activities can take a few minutes to arrive after you finish.'}
          </Text>
        )}

        {status === 'ready' && failedDays > 0 && (
          <Text testID="strava-partial" style={styles.warn}>Some days could not be loaded. Pull down to try again.</Text>
        )}

        {status === 'ready' && groups.map((g) => (
          <View key={g.day} testID={`strava-day-${g.day}`}>
            <Text style={styles.dayHeading}>{dayHeading(g.day, now)}</Text>
            {g.items.map((a) => (
              <View key={a.id} testID={`strava-activity-${a.id}`} style={styles.row} accessible accessibilityLabel={`${a.type}, ${timeOfDay(a.start)}. ${activityLine(a, units)}`}>
                <View style={styles.rowHead}>
                  <Text style={styles.type}>{a.type}</Text>
                  <Text style={styles.time}>{timeOfDay(a.start)}</Text>
                </View>
                <Text style={styles.detail}>{activityLine(a, units)}</Text>
              </View>
            ))}
          </View>
        ))}

        {status === 'ready' && pages < MOST_PAGES && (
          <Pressable testID="strava-more" accessibilityRole="button" onPress={showEarlier} disabled={loadingMore} style={[styles.button, styles.more]}>
            {loadingMore ? <ActivityIndicator color={colors.text} /> : <Text style={styles.buttonText}>Show earlier</Text>}
          </Pressable>
        )}

        <Text testID="strava-powered" style={styles.powered}>{POWERED_BY}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.base, paddingBottom: spacing.xxl },
  note: { ...typography.bodySmall, color: colors.textSecondary, marginBottom: spacing.lg },
  spinner: { marginVertical: spacing.xl },
  body: { ...typography.body, color: colors.textSecondary, marginBottom: spacing.md },
  warn: { ...typography.bodySmall, color: colors.textSecondary, marginBottom: spacing.md },
  dayHeading: { ...typography.h4, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.xs },
  row: { paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  type: { ...typography.body, color: colors.text, fontWeight: '600' },
  time: { ...typography.bodySmall, color: colors.textSecondary },
  detail: { ...typography.bodySmall, color: colors.textSecondary, marginTop: 2 },
  button: {
    alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  more: { marginTop: spacing.lg },
  buttonText: { ...typography.body, color: colors.text, fontWeight: '600' },
  powered: { ...typography.bodySmall, color: colors.textSecondary, marginTop: spacing.xl },
});
