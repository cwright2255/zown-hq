// components/TrailDaylight.jsx
//
// On the trail page: how long the path takes to walk, whether the daylight lasts
// for it, and when the light is best for photographs. Everything is worked out on
// the phone (lib/hikeTime.js, lib/sunTimes.js), so it shows with no signal. Only
// the clock the times are shown on comes from the network (the trail's time zone,
// the same lookup the weather uses); without it they show on the phone's clock and
// the card says so.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, typography, spacing, radius } from '@/constants/theme';
import { sunTimes, sunPosition, compassPoint } from '@/lib/sunTimes';
import {
  estimateHikeMinutes, formatDuration, formatClock, daylightPlan,
} from '@/lib/hikeTime';
import { getTimeZone } from '@/services/weatherService';

const HOUR_MS = 3600000;
const BASIS_NOTE = {
  profile: "Worked out stretch by stretch from the trail's height profile (Naismith's rule with Langmuir's corrections for descents).",
  climb: "Worked out from the distance and the total climb (Naismith's rule).",
  distance: "Worked out from the distance only, with the climb not counted: it may take longer.",
};

const valid = (n) => typeof n === 'number' && Number.isFinite(n);

export default function TrailDaylight({ latitude, longitude, route, trailLengthKm }) {
  const [now, setNow] = useState(() => new Date());
  const [timeZone, setTimeZone] = useState(null);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setTimeZone(null);
    if (valid(latitude) && valid(longitude)) {
      getTimeZone(latitude, longitude).then((zone) => { if (!cancelled) setTimeZone(zone || null); });
    }
    return () => { cancelled = true; };
  }, [latitude, longitude]);

  const minuteKey = Math.floor(now.valueOf() / 60000);
  const sun = useMemo(
    () => (valid(latitude) && valid(longitude) ? sunTimes(new Date(minuteKey * 60000), latitude, longitude) : null),
    [latitude, longitude, minuteKey],
  );
  const estimate = useMemo(() => estimateHikeMinutes({
    distanceKm: route && valid(route.distanceKm) ? route.distanceKm : trailLengthKm,
    elevationGainM: route ? route.elevationGainM : null,
    profile: route ? route.elevationProfile : null,
  }), [route, trailLengthKm]);

  if (!sun) return null;
  const clock = (d) => formatClock(d, timeZone);
  const polar = sun.polar !== null;
  const plan = !polar && estimate
    ? daylightPlan({ now: new Date(minuteKey * 60000), minutes: estimate.minutes, sunrise: sun.sunrise, sunset: sun.sunset })
    : null;

  let planText = null;
  let planWarn = false;
  if (polar) {
    planText = sun.polar === 'day' ? 'The sun does not set here today.' : 'The sun does not rise here today.';
  } else if (plan) {
    const finish = plan.finishAt ? clock(plan.finishAt) : '';
    const sunset = clock(sun.sunset);
    if (plan.status === 'ok') {
      planText = `Start now and you finish about ${finish}, ${formatDuration(plan.spareMin)} before sunset (${sunset}).`;
    } else if (plan.status === 'tight') {
      planText = `Start now and you finish about ${finish}, only ${formatDuration(plan.spareMin)} before sunset (${sunset}). Take a light.`;
      planWarn = true;
    } else if (plan.status === 'short') {
      // The latest start that finishes 30 minutes before sunset is always already past when the hike is too long
      // for the daylight that is left, so it is said as a time to plan for, not one to hurry to.
      planText = plan.startBy.valueOf() >= sun.sunrise.valueOf()
        ? `Too late to start now. To finish 30 minutes before sunset (${sunset}), start by ${clock(plan.startBy)}.`
        : `This is longer than a day's light (sunrise ${clock(sun.sunrise)}, sunset ${sunset}). Plan to take a light, or split it over two days.`;
      planWarn = true;
    } else if (plan.status === 'dark') {
      if (plan.nextStart) {
        planText = `It is dark now. Sunrise is at ${clock(plan.nextStart)}.`;
      } else {
        const tomorrow = sunTimes(new Date(minuteKey * 60000 + 14 * HOUR_MS), latitude, longitude);
        planText = tomorrow && tomorrow.sunrise
          ? `The sun has set. Tomorrow's sunrise is at ${clock(tomorrow.sunrise)}.`
          : 'The sun has set.';
      }
      planWarn = true;
    }
  }

  const sunsetBearing = !polar ? sunPosition(sun.sunset, latitude, longitude) : null;
  const sunriseBearing = !polar ? sunPosition(sun.sunrise, latitude, longitude) : null;
  const range = (a, b) => `${clock(a)} to ${clock(b)}`;

  return (
    <View style={styles.card} testID="trail-daylight">
      <Text style={styles.title}>Time and daylight</Text>

      {estimate && (
        <View style={styles.block}>
          <Text style={styles.big} testID="trail-daylight-time">
            {`Walking time about ${formatDuration(estimate.minutes)}`}
          </Text>
          <Text style={styles.note} testID="trail-daylight-basis">
            {`${BASIS_NOTE[estimate.basis]} It does not include rests.`}
          </Text>
        </View>
      )}

      {planText && (
        <View style={styles.planRow}>
          <Ionicons name={planWarn ? 'warning-outline' : 'sunny-outline'} size={16} color={planWarn ? colors.text : colors.textSecondary} />
          <Text style={[styles.planText, planWarn && styles.planWarn]} testID="trail-daylight-plan">{planText}</Text>
        </View>
      )}

      {!polar && (
        <View style={styles.block} testID="trail-daylight-photo">
          <Text style={styles.sub}>Photo light</Text>
          <View style={styles.line}>
            <Text style={styles.label}>Sunrise</Text>
            <Text style={styles.value}>{`${clock(sun.sunrise)}, toward the ${compassPoint(sunriseBearing.azimuthDeg)}`}</Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>Sunset</Text>
            <Text style={styles.value}>{`${clock(sun.sunset)}, toward the ${compassPoint(sunsetBearing.azimuthDeg)}`}</Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>Golden hour</Text>
            <Text style={styles.value}>{`${range(sun.sunrise, sun.goldenMorningEnd)} and ${range(sun.goldenEveningStart, sun.sunset)}`}</Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>Twilight</Text>
            <Text style={styles.value}>{`${range(sun.dawn, sun.sunrise)} and ${range(sun.sunset, sun.dusk)}`}</Text>
          </View>
        </View>
      )}

      <Text style={styles.note} testID="trail-daylight-zone">
        {timeZone ? "Times are on the trail's clock." : "Times are on your phone's clock."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.md, borderRadius: radius.md, backgroundColor: colors.card, padding: spacing.md },
  title: { ...typography.caption, color: colors.textSecondary, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  block: { marginTop: spacing.sm },
  big: { ...typography.body, color: colors.text, fontWeight: '700' },
  note: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  planRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs, marginTop: spacing.sm },
  planText: { ...typography.bodySmall, color: colors.text, flex: 1 },
  planWarn: { fontWeight: '700' },
  sub: { ...typography.bodySmall, color: colors.text, fontWeight: '700', marginBottom: 2 },
  line: { flexDirection: 'row', gap: spacing.sm, marginTop: 2 },
  label: { ...typography.caption, color: colors.textSecondary, width: 84 },
  value: { ...typography.caption, color: colors.text, flex: 1 },
});
