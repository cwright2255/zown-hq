// app/running/hiking/monitor.jsx
//
// A hike in progress. It is recorded the same way a run is: the GPS goes into
// the run tracker (store/runTrackerStore.js, lib/runTracker.js), fed by
// services/runTracking.js, so the hike keeps recording with the phone locked or
// the app in the background, and the distance, climb and route are the tracker's
// (smoothed, with jumps and shimmer filtered out) rather than raw readings.
// When the hike is finished it is saved with the route walked
// (store/hikingStore.js, lib/hikeLog.js), shown in the hike history, and can be
// shared to the feed.
//
// On top of the same position, this screen also does what it always did:
//   1. Periodic weather/alert re-checks (every 15 min) tied to the
//      hiker's actual current position, not just a one-time check at the
//      trailhead before setting out.
//   2. A real difficulty rating on completion (see lib/hikeDifficulty.js — the
//      verified Shenandoah National Park formula) with XP/badges scaled to it.
//   3. An off-trail warning when a path was chosen: buzz, spoken (or a
//      notification if the app is in the background) and a red banner with a Mute
//      button, once the hiker has strayed from the chosen path
//      (services/offRouteWatch.js, rules in lib/offRoute.js).
//   4. When no path was chosen, the trail's own marked paths are looked up (OpenStreetMap,
//      around the trail's map point, never the hiker's position), drawn on the display that
//      tracks the hiker, and one can be tapped to follow. Far from the trail (a test at home),
//      the display shows the trail instead of the hiker.
//
// Polls the weather every 15 minutes, not continuously — real weather
// conditions don't meaningfully change faster than that, and hammering a free
// public API on a fast interval would be inconsiderate of a service that costs
// NWS nothing to offer and everyone something to keep working.

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, Platform, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '@/components/ScreenHeader';
import PrimaryButton from '@/components/PrimaryButton';
import { colors, typography, spacing, radius } from '@/constants/theme';
import TrailSketchMap from '@/components/TrailSketchMap';
import HikeSos from '@/components/HikeSos';
import MapLayerButton from '@/components/MapLayerButton';
import { useHikeMapLayer } from '@/hooks/useHikeMapLayer';
import { StartMarker, FinishMarker, HereMarker } from '@/components/RunMapMarkers';
import { mapLook, ROUTE_COLOR, ROUTE_GLOW, ROUTE_WIDTH, ROUTE_GLOW_WIDTH, PATH_COLOR, OTHER_PATH_COLOR, OTHER_PATH_COLOR_SATELLITE } from '@/constants/runMap';
import { useHikingStore } from '@/store/hikingStore';
import { useOfflineTrailStore } from '@/store/offlineTrailStore';
import { useUserStore } from '@/store/userStore';
import { useExpStore } from '@/store/expStore';
import { useRunTrackerStore } from '@/store/runTrackerStore';
import { useSettingsStore } from '@/store/settingsStore';
import { getWeatherSnapshot } from '@/services/weatherService';
import { startTracking, stopTracking } from '@/services/runTracking';
import { trackedMs, gpsStatus, elevationGain, finishTracker } from '@/lib/runTracker';
import { distanceM } from '@/lib/gpsFilter';
import { MIN_HIKE_KM } from '@/lib/hikeLog';
import { calculateHikeDifficulty, estimateHikeCalories } from '@/lib/hikeDifficulty';
import { useBodyCompositionStore } from '@/store/bodyCompositionStore';
import { fetchRouteForMap, fetchOsmPaths } from '@/services/hikingService';
import { cachedRoute } from '@/lib/offlineTrails';
import { trailPoint, describeOsmFailure } from '@/lib/osmTrails';
import { routeRegion } from '@/lib/runDetail';
import { watchOffRoute } from '@/services/offRouteWatch';
import { distanceLabel } from '@/lib/offRoute';
import { distanceUnitLabel, formatDistance, formatDistanceValue } from '@/lib/distanceUnits';
import { localDateKey } from '@/lib/localDate';
import { sunTimes } from '@/lib/sunTimes';
import { daylightLeft, daylightAlert, formatDuration, formatClock } from '@/lib/hikeTime';

// Same safe/conditional import pattern already established in
// app/running/hiking/[id].jsx - react-native-maps needs a native
// rebuild and isn't available on web, so a top-level import would break
// the web build for everyone, not just hiking.
let MapView, Polyline, Marker, PROVIDER_DEFAULT;
if (Platform.OS !== 'web') {
  try {
    const Maps = require('react-native-maps');
    MapView = Maps.default || Maps.MapView;
    Polyline = Maps.Polyline;
    Marker = Maps.Marker;
    PROVIDER_DEFAULT = Maps.PROVIDER_DEFAULT;
  } catch (e) {
    console.warn('[hiking/monitor] react-native-maps failed to load:', e);
  }
}

const POLL_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
// The map follows the hiker once they are this far (metres) from where it is centred.
const RECENTRE_M = 40;
// The picture of the trail takes about half the screen's height, but never less than a
// readable size on a small phone or more than a tall one needs.
const MAP_SHARE = 0.48;
const MAP_MIN_HEIGHT = 280;
const MAP_MAX_HEIGHT = 520;
// Farther than this (metres) from every point of the paths being shown, the hiker is not on
// the trail yet (a test at home, or still on the drive), so the display shows the trail
// itself rather than following the hiker.
const FAR_FROM_TRAIL_M = 3000;

const SEVERITY_COLOR = {
  Extreme: '#B91C1C',
  Severe: '#EA580C',
  Moderate: '#D97706',
  Minor: '#65A30D',
  Unknown: colors.textSecondary,
};

function formatElapsed(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function HikeWeatherMonitorScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const trailId = typeof params.id === 'string' ? params.id : '';
  const mapId = typeof params.mapId === 'string' ? params.mapId : null;
  const pathName = typeof params.pathName === 'string' ? params.pathName : null;
  const { getTrailById, addCompletedHike } = useHikingStore();
  const { trails: offlineTrails, keepTrail } = useOfflineTrailStore();
  const { scans: bodyScans } = useBodyCompositionStore();
  const { user } = useUserStore();
  const { addExpActivity } = useExpStore();
  // The copy kept on the phone covers a trail that is not in the last search (no
  // signal, or the app was restarted), so the hike is still saved under its name.
  const record = offlineTrails[trailId] || null;
  const trail = getTrailById(trailId) || (record ? record.trail : null);
  const keptRoute = cachedRoute(record, mapId);

  // The hike being recorded. Everything measured lives in the tracker store.
  const tracker = useRunTrackerStore((s) => s.tracker);
  const units = useSettingsStore((s) => s.units); // Settings > Distance Units: miles or km
  const [now, setNow] = useState(() => Date.now());
  const [isMonitoring, setIsMonitoring] = useState(true);
  const [startPoint, setStartPoint] = useState(null); // first position, before the tracker has one
  const [mapCenter, setMapCenter] = useState(null);
  const [plannedRoute, setPlannedRoute] = useState(null); // { coordinates, ... } | null - the path the user picked before starting, if any
  const [snapshot, setSnapshot] = useState(null);
  const [weatherFailed, setWeatherFailed] = useState(false); // the last weather check could not reach the network
  const [viewChoice, setViewChoice] = useState(null); // null: automatic, else 'map' or 'trail'
  const [mapLayer, setMapLayer] = useHikeMapLayer(); // 'map' (grey) or 'satellite': one choice for the hiking maps, kept on the phone
  const [offTrail, setOffTrail] = useState(null); // null, or { distanceM } while strayed from the chosen path
  const [offMuted, setOffMuted] = useState(false); // off-trail warnings switched off for this hike
  const [isChecking, setIsChecking] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [showLeave, setShowLeave] = useState(false);
  const [completing, setCompleting] = useState(false);
  // The marked paths of the trail, looked up when no path was chosen before starting (or the
  // one chosen has no line): { status: 'idle' | 'loading' | 'done' | 'error', maps, routes }.
  const [routeSettled, setRouteSettled] = useState(!mapId); // the chosen path's line has arrived, or there is none to wait for
  const [nearby, setNearby] = useState({ status: 'idle', maps: [], routes: {} });
  const [nearbyTry, setNearbyTry] = useState(0); // bumped by "Try again"
  const [followId, setFollowId] = useState(null); // the nearby path tapped to follow, if any
  const { height: windowHeight } = useWindowDimensions();
  const mapHeight = Math.round(Math.min(MAP_MAX_HEIGHT, Math.max(MAP_MIN_HEIGHT, windowHeight * MAP_SHARE)));
  const hasPlannedLine = !!plannedRoute && Array.isArray(plannedRoute.coordinates) && plannedRoute.coordinates.length > 1;
  const needNearby = routeSettled && !hasPlannedLine;
  // Where the trail is, not where the hiker is: its paths are looked for here.
  const spot = trailPoint(trail);
  const spotLat = spot ? spot.latitude : null;
  const spotLon = spot ? spot.longitude : null;
  const spotName = trail && typeof trail.name === 'string' ? trail.name : '';

  const pollIntervalRef = useRef(null);
  const endedRef = useRef(false);
  // Refs mirroring the state the poll callback needs, specifically so the
  // interval itself can be created exactly ONCE on mount and never torn
  // down. A first version of this depended on the position directly in the
  // effect that owns the interval — but the position updates from GPS every
  // few seconds while actually hiking, which cleared and recreated the
  // interval before it ever reached its real 15-minute mark. Verified this
  // concretely (simulated 30 minutes of position updates against a 15-minute
  // interval) before trusting the fix — the interval never once got an
  // uninterrupted 15 minutes to fire.
  const currentLocationRef = useRef(null);
  const previousAlertIdsRef = useRef(new Set());
  const audioEnabledRef = useRef(true);
  const offWatchRef = useRef(null);
  const offMutedRef = useRef(false);

  const currentLocation = tracker.current || startPoint;
  // Where the emergency panel says the hiker is: the last GPS reading as the phone gave it, with how accurate it was and
  // when, else the smoothed position, else the first position found at the start.
  const lastRaw = tracker.lastRaw;
  const sosPosition = useMemo(() => {
    if (lastRaw) return { latitude: lastRaw.lat, longitude: lastRaw.lng, accuracyM: lastRaw.acc, at: lastRaw.t };
    if (currentLocation) return { latitude: currentLocation.latitude, longitude: currentLocation.longitude, accuracyM: null, at: null };
    return null;
  }, [lastRaw, currentLocation]);
  const elapsed = Math.floor(trackedMs(tracker, now) / 1000);
  // Daylight left where the hiker is, worked out on the phone (no signal needed). Looked at once a minute, and
  // for a place to the nearest hundredth of a degree (about a kilometre), not on every GPS reading.
  const sunMinute = Math.floor(now / 60000);
  const sunLat = currentLocation ? Math.round(currentLocation.latitude * 100) / 100 : null;
  const sunLon = currentLocation ? Math.round(currentLocation.longitude * 100) / 100 : null;
  const daylight = useMemo(() => {
    if (sunLat === null || sunLon === null) return null;
    const at = new Date(sunMinute * 60000);
    const t = sunTimes(at, sunLat, sunLon);
    if (!t || t.polar || !t.sunrise || !t.sunset) return null;
    return { ...daylightLeft(at, t.sunrise, t.sunset), sunrise: t.sunrise, sunset: t.sunset };
  }, [sunMinute, sunLat, sunLon]);
  const daylightSpokenRef = useRef([]);
  useEffect(() => {
    const alert = daylightAlert(daylight, daylightSpokenRef.current);
    if (!alert) return;
    daylightSpokenRef.current = Array.from(new Set([...daylightSpokenRef.current, ...alert.spoken]));
    if (audioEnabledRef.current) Speech.speak(alert.message, { rate: 0.95 });
  }, [daylight && daylight.status, daylight && daylight.minutes]);
  const distanceKm = tracker.distanceM / 1000;
  const elevationGainM = elevationGain(tracker);
  const walkedPath = tracker.route;
  const gps = gpsStatus(tracker, now);
  const isPaused = tracker.status === 'paused' || tracker.status === 'auto';
  // The map picture needs a signal. Left on automatic, the screen shows the trail
  // alone (a plain dark picture) once a check could not reach the network, and
  // the person can pick either at any time.
  const view = !MapView ? 'trail' : (viewChoice || (weatherFailed ? 'trail' : 'map'));

  // Whether the last weather check could not reach the network. Only a change is
  // passed on, so a check that goes the same way as the last does not redraw.
  const weatherFailedRef = useRef(false);
  const noteNetwork = useCallback((failed) => {
    if (weatherFailedRef.current === failed) return;
    weatherFailedRef.current = failed;
    setWeatherFailed(failed);
  }, []);

  const runWeatherCheck = useCallback(async (latitude, longitude, isFirstCheck) => {
    setIsChecking(true);
    try {
      const result = await getWeatherSnapshot(latitude, longitude);
      noteNetwork(false);
      setSnapshot(result);

      const newAlertIds = new Set(result.alerts.map((a) => a.id));
      // Only speak/flag alerts that are genuinely NEW since the last
      // check — re-announcing the same still-active alert every 15
      // minutes would train someone to tune the warning out, exactly the
      // opposite of what a safety feature should do.
      const newlyAppeared = result.alerts.filter((a) => !previousAlertIdsRef.current.has(a.id));
      if (!isFirstCheck && newlyAppeared.length > 0 && audioEnabledRef.current) {
        const worst = newlyAppeared[0];
        Speech.stop();
        Speech.speak(`Weather alert: ${worst.event} for your area. ${worst.headline || ''}`, { rate: 0.95 });
      } else if (isFirstCheck && result.alerts.length > 0 && audioEnabledRef.current) {
        Speech.speak(`Before you start: ${result.alerts[0].event} is active for this area.`, { rate: 0.95 });
      }
      previousAlertIdsRef.current = newAlertIds;
    } catch (e) {
      console.warn('[HikeMonitor] weather check failed:', e?.message);
      noteNetwork(true);
    } finally {
      setIsChecking(false);
    }
  }, []);

  // The path the user picked on the trail screen's "Choose a Path" picker.
  // The line kept on the phone is used straight away (it works with no signal);
  // otherwise the real route is fetched here (rather than trying to serialize a
  // whole GPX coordinate array through URL params, which would be fragile for a
  // large track) using the same real fetchRouteForMap this screen's own mapId
  // param references, and kept for next time.
  useEffect(() => {
    if (!mapId) return undefined;
    if (keptRoute) {
      setPlannedRoute(keptRoute);
      return undefined;
    }
    let cancelled = false;
    fetchRouteForMap(mapId).catch(() => null).then((result) => {
      if (cancelled) return;
      setPlannedRoute(result);
      setRouteSettled(true);
      if (result && trail) keepTrail({ trail, routes: { [mapId]: result } });
    });
    return () => { cancelled = true; };
  }, [mapId, keptRoute]);

  // With no path to show, look for the trail's marked paths (OpenStreetMap, around the
  // trail's own map point: the same question the trail page asks, so the answer it already
  // has is reused), draw them where the hiker is being tracked, and let one be picked to follow.
  useEffect(() => {
    if (!needNearby) return undefined;
    if (spotLat === null) {
      setNearby({ status: 'done', maps: [], routes: {} });
      return undefined;
    }
    let cancelled = false;
    setNearby((n) => ({ ...n, status: 'loading' }));
    // The trail's name is part of the question (so the paths named like it come first, and the trail page's answer is reused).
    fetchOsmPaths({ latitude: spotLat, longitude: spotLon, name: spotName, fresh: nearbyTry > 0 })
      .then((found) => {
        if (!cancelled) setNearby({ status: 'done', maps: found.maps, routes: found.routes });
      })
      .catch((e) => {
        if (!cancelled) setNearby({ status: 'error', maps: [], routes: {}, failure: describeOsmFailure(e) });
      });
    return () => { cancelled = true; };
  }, [needNearby, spotLat, spotLon, spotName, nearbyTry]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (status !== 'granted') {
        setIsMonitoring(false);
        return;
      }
      // Auto-pause is off for a hike: climbing a steep trail is slower than the
      // speed auto-pause treats as standing still. The kind includes the trail,
      // so only a hike on THIS trail that was left paused is picked up again.
      // `resume` comes from the prompt shown when the app opens with a hike that
      // was being recorded when it was closed: that one is picked up however long ago.
      const mode = useRunTrackerStore.getState().begin({
        autoPause: false,
        kind: `hike:${trailId}`,
        resume: params.resume === '1',
        context: { mapId, pathName },
      });
      if (mode === 'resumed' && useRunTrackerStore.getState().tracker.status === 'paused') {
        setShowLeave(true);
      }
      try {
        await startTracking({ label: 'hike' });
      } catch (e) {
        console.warn('[HikeMonitor] tracking error:', e?.message);
      }
      // A first position for the weather check and to centre the map before the
      // tracker has its own reading.
      try {
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled) return;
        const loc = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        if (!currentLocationRef.current) currentLocationRef.current = loc;
        setStartPoint(loc);
        await runWeatherCheck(loc.latitude, loc.longitude, true);
      } catch (e) {
        console.warn('[HikeMonitor] could not get a first position:', e?.message);
      }
    })();

    const clock = setInterval(() => setNow(Date.now()), 1000);

    // Created exactly once, on mount — reads currentLocationRef at fire
    // time rather than depending on position state directly, so frequent GPS
    // updates during real movement can't keep resetting this before it ever
    // reaches its real 15-minute mark (see the comment on currentLocationRef
    // above — this was verified as a real bug, not a theoretical one).
    pollIntervalRef.current = setInterval(() => {
      if (currentLocationRef.current) {
        runWeatherCheck(currentLocationRef.current.latitude, currentLocationRef.current.longitude, false);
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(clock);
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      Speech.stop();
      // Leaving this screen without finishing the hike pauses it, so nothing
      // keeps counting unseen; it is picked up again when the screen reopens.
      if (!endedRef.current) useRunTrackerStore.getState().pause(Date.now());
    };
  }, []);

  // Off-trail warnings: watches the hike against the chosen path once its line is
  // known (from the phone's copy or fetched), until the screen closes. The watch
  // is keyed on the shape of the line, not the object, so the copy being kept on
  // the phone a moment after it was fetched does not restart it mid-hike.
  // The path being followed: the one chosen before starting, or a nearby one tapped on this screen.
  const followed = followId && nearby.routes[followId] ? nearby.routes[followId] : null;
  const followedMap = followed ? nearby.maps.find((m) => m.id === followId) : null;
  const activeRoute = followed || plannedRoute;
  const activePathName = followed ? (followedMap && followedMap.name) || null : pathName;
  // The other nearby paths, drawn faint (tap one on the map to follow it).
  const otherPaths = useMemo(
    () => (nearby.status === 'done'
      ? nearby.maps
        .filter((m) => m.id !== followId && nearby.routes[m.id])
        .map((m) => ({ id: m.id, coordinates: nearby.routes[m.id].coordinates }))
      : []),
    [nearby, followId],
  );
  const otherLines = useMemo(() => otherPaths.map((p) => p.coordinates), [otherPaths]);
  const routeLine = activeRoute && Array.isArray(activeRoute.coordinates) ? activeRoute.coordinates : null;
  // How far the hiker is from the paths on show. Far away (a test at home, or still on the
  // drive), the display shows the trail itself; close by, it follows the hiker.
  const trailPoints = useMemo(
    () => [routeLine, ...otherLines].reduce((all, line) => (Array.isArray(line) ? all.concat(line) : all), []),
    [routeLine, otherLines],
  );
  const trailDistanceM = useMemo(() => {
    if (!currentLocation) return null;
    let least = Infinity;
    trailPoints.forEach((p) => {
      const d = distanceM(currentLocation, p);
      if (d < least) least = d;
    });
    return Number.isFinite(least) ? least : null;
  }, [currentLocation && currentLocation.latitude, currentLocation && currentLocation.longitude, trailPoints]);
  const farFromTrail = trailDistanceM !== null && trailDistanceM > FAR_FROM_TRAIL_M;
  const trailRegion = useMemo(
    () => (farFromTrail ? routeRegion(trailPoints, { padding: 1.4 }) : null),
    [farFromTrail, trailPoints],
  );
  const routeKey = routeLine && routeLine.length > 1
    ? [routeLine.length, routeLine[0]?.latitude, routeLine[0]?.longitude,
      routeLine[routeLine.length - 1]?.latitude, routeLine[routeLine.length - 1]?.longitude].join(':')
    : '';
  const routeLineRef = useRef(null);
  routeLineRef.current = routeLine;
  useEffect(() => {
    setOffTrail((v) => (v === null ? v : null)); // an alert about the old line is over
    if (!routeKey) return undefined;
    const line = routeLineRef.current;
    const watch = watchOffRoute({
      route: line,
      speak: () => audioEnabledRef.current,
      onChange: ({ off, distanceM }) => setOffTrail(off ? { distanceM } : null),
    });
    if (offMutedRef.current) watch.mute();
    offWatchRef.current = watch;
    return () => {
      watch.stop();
      if (offWatchRef.current === watch) offWatchRef.current = null;
    };
  }, [routeKey]);

  const handleMuteOffRoute = () => {
    offMutedRef.current = true;
    if (offWatchRef.current) offWatchRef.current.mute();
    setOffMuted(true);
    setOffTrail(null);
  };

  // The weather check reads the tracker's position when there is one.
  useEffect(() => {
    if (tracker.current) currentLocationRef.current = tracker.current;
  }, [tracker.current]);

  // The map follows the hiker, but not on every reading (that would fight a
  // hand moving the map): only once they are well away from where it is centred.
  useEffect(() => {
    if (!currentLocation) return;
    if (!mapCenter || distanceM(mapCenter, currentLocation) > RECENTRE_M) setMapCenter(currentLocation);
  }, [currentLocation && currentLocation.latitude, currentLocation && currentLocation.longitude]);

  // Keeps audioEnabledRef in sync so the long-lived poll interval's
  // callback always reads the current toggle state without needing to be
  // in that interval's own effect dependencies.
  useEffect(() => {
    audioEnabledRef.current = audioEnabled;
  }, [audioEnabled]);

  const handleManualCheck = () => {
    if (currentLocation) runWeatherCheck(currentLocation.latitude, currentLocation.longitude, false);
  };

  const handlePause = () => {
    useRunTrackerStore.getState().pause(Date.now());
  };

  const handleResume = () => {
    useRunTrackerStore.getState().resume(Date.now());
    setShowLeave(false);
    // GPS is switched off after a very long pause; make sure it is on again.
    startTracking({ label: 'hike' }).catch((e) => console.warn('[HikeMonitor] tracking error:', e?.message));
  };

  // Throws the recording away and leaves. Used when there is nothing worth
  // keeping (under MIN_HIKE_KM) or when the person says so.
  const handleDiscard = () => {
    endedRef.current = true;
    Speech.stop();
    stopTracking();
    useRunTrackerStore.getState().reset();
    router.back();
  };

  // A minimum real distance before this counts as a "completed hike" for
  // rewards purposes — otherwise opening this screen and immediately
  // ending it would trivially farm XP and badges for a hike that never
  // actually happened.
  const hasTrackedRealHike = distanceKm >= MIN_HIKE_KM;

  // The back arrow. A hike with real distance on it is paused and the person is
  // asked what to do, so a stray tap does not lose hours of recording.
  const handleBack = () => {
    if (!hasTrackedRealHike) {
      handleDiscard();
      return;
    }
    useRunTrackerStore.getState().pause(Date.now());
    setShowLeave(true);
  };

  const handleCompleteHike = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    setCompleting(true);
    setShowLeave(false);
    Speech.stop();
    try {
      // The numbers come from the tracker (moving time only). It is cleared
      // only once the hike is saved, so a failure here loses nothing.
      const summary = finishTracker(useRunTrackerStore.getState().tracker, Date.now());
      const km = summary.distance;
      const seconds = summary.duration;
      const difficulty = calculateHikeDifficulty({ distanceKm: km, elevationGainM: summary.elevGain });
      const baseXp = Math.round(km * 40); // same per-km rate order of magnitude as running's XP, before the difficulty multiplier
      const totalXp = Math.round(baseXp * difficulty.xpMultiplier);
      // Real weight from the most recent body scan when available (see
      // §15 — the body-composition feature), rather than always falling
      // back to a generic default — the MET-based calorie formula scales
      // directly with body weight, so a real value meaningfully improves
      // the estimate over a stranger's average.
      const latestScan = [...bodyScans].sort((a, b) => new Date(b.createdAtLocal || 0) - new Date(a.createdAtLocal || 0))[0];
      const calories = estimateHikeCalories({
        tier: difficulty.tier,
        durationSeconds: seconds,
        weightKg: latestScan?.weightKg,
      });

      const record = addCompletedHike({
        trailId: trail?.id || null,
        trailName: trail?.name || 'Untitled hike',
        pathName: activePathName || null,
        distanceKm: km,
        elevationGainM: summary.elevGain,
        elevationLossM: summary.elevLoss,
        durationSeconds: seconds,
        difficultyScore: difficulty.score,
        difficultyTier: difficulty.tier,
        calories,
        xpEarned: totalXp,
        startTime: summary.startTime,
        coords: summary.coords,
      }, user?.uid);

      stopTracking();
      useRunTrackerStore.getState().reset();

      addExpActivity?.({
        id: Date.now().toString(),
        type: 'hiking',
        baseExp: baseXp,
        multiplier: difficulty.xpMultiplier,
        // What the server needs to work the XP out for itself (lib/xpClaims.js).
        distanceKm: km,
        durationSec: seconds,
        date: localDateKey(),
        description: `Completed a ${difficulty.tier.toLowerCase()} hike — ${Number(formatDistanceValue(record.distanceKm, units, 2))}${distanceUnitLabel(units)}, ${difficulty.elevationGainFt}ft gain`,
        completed: true,
      }, user?.uid);

      // The hiking badges (First Trail, Strenuous Summit, Trail Blazer) are the server's to decide: it works them out from the hikes
      // saved above and the XP claim just filed (functions/src/unlocks.js), and the phone shows what it unlocked.

      router.replace({
        pathname: '/workout/complete',
        params: {
          type: 'hike',
          hikeId: record.id,
          distanceKm: String(record.distanceKm),
          elevationGainM: String(record.elevationGainM),
          durationSeconds: String(seconds),
          difficultyTier: difficulty.tier,
          calories: String(calories),
          xpEarned: String(totalXp),
        },
      });
    } catch (e) {
      console.warn('[HikeMonitor] complete hike failed:', e?.message);
      endedRef.current = false;
      setCompleting(false);
    }
  };

  // What the paths block says: it is looking, found none, could not look, or what to do with the ones found.
  let pathsNote = null;
  if (nearby.status === 'error') {
    pathsNote = nearby.failure && nearby.failure.busy ? 'The trail path service is busy. Try again in a minute.' : "Couldn't load the trail paths. Check your signal and try again.";
  } else if (nearby.status === 'done') {
    if (nearby.maps.length === 0) pathsNote = 'No marked paths found near this trailhead.';
    else if (!followed) pathsNote = 'Tap a path to follow it. You will be warned if you leave it.';
  } else pathsNote = 'Looking for trail paths…';

  const worstAlert = snapshot?.alerts?.[0];
  const current = snapshot?.forecast?.[0];
  const liveDifficulty = calculateHikeDifficulty({ distanceKm, elevationGainM });

  // One line saying why the clock is stopped, or what is wrong with the GPS.
  let banner = null;
  if (tracker.status === 'paused') {
    banner = { icon: 'pause', text: 'Paused', warn: false };
  } else if (tracker.status === 'auto') {
    banner = { icon: 'pause-circle', text: 'Auto-paused. Start moving to resume.', warn: false };
  } else if (tracker.status === 'running' && gps !== 'good' && gps !== 'fair') {
    const text = gps === 'lost' ? 'GPS signal lost' : gps === 'weak' ? 'Weak GPS signal' : 'Searching for GPS...';
    banner = { icon: 'locate', text, warn: true };
  }

  if (!isMonitoring) {
    return (
      <View style={styles.screen}>
        <ScreenHeader
          title="Hike"
          showBack
          variant="light"
          rightAction={<HikeSos position={null} now={now} trailName={trail?.name || ''} pathName={pathName || ''} />}
        />
        <View style={styles.centerBlock}>
          <Ionicons name="location-outline" size={40} color={colors.textSecondary} />
          <Text style={styles.centerText} testID="hike-no-location">
            Location access is needed to record your hike and watch the weather along the way.
          </Text>
        </View>
      </View>
    );
  }

  // A plain View, not a SafeAreaView: ScreenHeader already pads itself for the status bar
  // and notch, so a safe area around it added the same space a second time and left a
  // blank band above the title.
  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={trail?.name || 'Hike'}
        showBack
        variant="light"
        onBack={handleBack}
        rightAction={
          <View style={styles.headerActions}>
            <HikeSos position={sosPosition} now={now} trailName={trail?.name || ''} pathName={pathName || ''} />
            <Pressable onPress={() => setAudioEnabled((v) => !v)} hitSlop={8}>
              <Ionicons name={audioEnabled ? 'volume-high' : 'volume-mute'} size={20} color={colors.text} />
            </Pressable>
          </View>
        }
      />

      <ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: 220 }}>
        {currentLocation && (
          <View style={[styles.mapWrap, { height: mapHeight }]} testID="hike-display">
            {view === 'trail' ? (
              <TrailSketchMap
                planned={routeLine || undefined}
                walked={farFromTrail ? undefined : walkedPath}
                others={otherLines}
                current={farFromTrail ? null : currentLocation}
                style={styles.map}
                testID="hike-trail-view"
              />
            ) : (
              <MapView
                style={styles.map}
                provider={PROVIDER_DEFAULT}
                {...mapLook(mapLayer)}
                region={trailRegion || {
                  latitude: (mapCenter || currentLocation).latitude,
                  longitude: (mapCenter || currentLocation).longitude,
                  latitudeDelta: 0.01,
                  longitudeDelta: 0.01,
                }}
              >
                {otherPaths.map((p) => (
                  <Polyline
                    key={p.id}
                    coordinates={p.coordinates}
                    strokeColor={mapLayer === 'satellite' ? OTHER_PATH_COLOR_SATELLITE : OTHER_PATH_COLOR}
                    strokeWidth={4}
                    tappable
                    onPress={() => setFollowId(p.id)}
                  />
                ))}
                {routeLine && (
                  <Polyline coordinates={routeLine} strokeColor={PATH_COLOR} strokeWidth={5} lineDashPattern={[8, 6]} zIndex={1} />
                )}
                {walkedPath.length > 1 && (
                  <Polyline coordinates={walkedPath} strokeColor={ROUTE_GLOW} strokeWidth={ROUTE_GLOW_WIDTH} lineCap="round" lineJoin="round" zIndex={2} />
                )}
                {walkedPath.length > 1 && (
                  <Polyline coordinates={walkedPath} strokeColor={ROUTE_COLOR} strokeWidth={ROUTE_WIDTH} lineCap="round" lineJoin="round" zIndex={3} />
                )}
                {routeLine && routeLine.length > 1 && (
                  <Marker coordinate={routeLine[0]} anchor={{ x: 0.5, y: 0.5 }} zIndex={4} tracksViewChanges={false}>
                    <StartMarker testID="hike-map-start" />
                  </Marker>
                )}
                {routeLine && routeLine.length > 1 && (
                  <Marker coordinate={routeLine[routeLine.length - 1]} anchor={{ x: 0.5, y: 0.5 }} zIndex={5} tracksViewChanges={false}>
                    <FinishMarker testID="hike-map-finish" />
                  </Marker>
                )}
                <Marker coordinate={currentLocation} anchor={{ x: 0.5, y: 0.5 }} zIndex={6}>
                  <HereMarker testID="hike-map-here" />
                </Marker>
              </MapView>
            )}
            {MapView && view === 'map' && (
              <MapLayerButton layer={mapLayer} onChange={setMapLayer} style={styles.mapLayerButton} testID="hike-map-layer" />
            )}
            {MapView && (
              <View style={styles.viewToggle}>
                {['map', 'trail'].map((mode) => (
                  <Pressable
                    key={mode}
                    testID={`hike-view-${mode}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: view === mode }}
                    style={[styles.viewPill, view === mode && styles.viewPillActive]}
                    onPress={() => setViewChoice(mode)}
                    hitSlop={6}
                  >
                    <Text style={[styles.viewPillText, view === mode && styles.viewPillTextActive]}>
                      {mode === 'map' ? 'Map' : 'Trail'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}
        {currentLocation && MapView && view === 'trail' && viewChoice === null && weatherFailed && (
          <Text style={styles.offlineNote} testID="hike-offline-note">
            No signal, so the map picture is off. Your trail and your position still show.
          </Text>
        )}
        {farFromTrail && (
          <Text style={styles.offlineNote} testID="hike-far-note">
            {`You are ${formatDistance(trailDistanceM / 1000, units, 0)} from this trail, so the display shows the trail. It follows you once you are close.`}
          </Text>
        )}
        {currentLocation && needNearby && (
          <View style={styles.pathsBlock} testID="hike-paths">
            {pathsNote && <Text style={styles.pathsNote} testID="hike-paths-note">{pathsNote}</Text>}
            {nearby.status === 'error' && !!(nearby.failure && nearby.failure.details) && (
              <Text style={styles.pathsNote} testID="hike-paths-details">{`Details: ${nearby.failure.details}`}</Text>
            )}
            {nearby.status === 'error' && (
              <Pressable
                style={styles.pathsRetry}
                onPress={() => setNearbyTry((n) => n + 1)}
                accessibilityRole="button"
                testID="hike-paths-retry"
              >
                <Text style={styles.pathsRetryText}>Try again</Text>
              </Pressable>
            )}
            {nearby.status === 'done' && nearby.maps.length > 0 && (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pathChips} testID="hike-path-picker">
                  {nearby.maps.map((m) => {
                    const on = followId === m.id;
                    return (
                      <Pressable
                        key={m.id}
                        testID={`hike-path-${m.id}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        style={[styles.pathChip, on && styles.pathChipOn]}
                        onPress={() => setFollowId(on ? null : m.id)}
                      >
                        <Text style={[styles.pathChipName, on && styles.pathChipTextOn]} numberOfLines={1}>{m.name}</Text>
                        {Number.isFinite(m.distanceKm) && (
                          <Text style={[styles.pathChipLength, on && styles.pathChipTextOn]}>{formatDistance(m.distanceKm, units, 1)}</Text>
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <Text style={styles.pathsCredit} testID="hike-osm-credit">Path data © OpenStreetMap contributors</Text>
              </>
            )}
          </View>
        )}
        <View style={styles.elapsedCard}>
          <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.elapsedText} testID="hike-elapsed">
            {isPaused ? `Paused at ${formatElapsed(elapsed)}` : `Hiking for ${formatElapsed(elapsed)}`}
          </Text>
        </View>
        {daylight && daylight.status !== 'unknown' && (
          <View style={styles.daylightRow} testID="hike-daylight">
            <Ionicons name="sunny-outline" size={14} color={colors.textSecondary} />
            <Text style={[styles.daylightText, (daylight.status === 'after-sunset' || (daylight.status === 'daylight' && daylight.minutes <= 30)) && styles.daylightLow]}>
              {daylight.status === 'daylight' && `Sunset ${formatClock(daylight.sunset)}, ${formatDuration(daylight.minutes)} of daylight left`}
              {daylight.status === 'before-sunrise' && `Sunrise at ${formatClock(daylight.sunrise)}`}
              {daylight.status === 'after-sunset' && `The sun set at ${formatClock(daylight.sunset)}`}
            </Text>
          </View>
        )}
        {routeLine && routeLine.length > 1 && (
          <Text style={styles.offRouteNote} testID="hike-off-route-status">
            {offMuted ? 'Off-trail warnings are muted for this hike.' : 'Off-trail warnings are on for the path you chose.'}
          </Text>
        )}

        {banner && (
          <View style={[styles.banner, banner.warn ? styles.bannerWarn : styles.bannerPause]} testID="hike-banner">
            <Ionicons name={banner.icon} size={14} color="#FFF" />
            <Text style={styles.bannerText}>{banner.text}</Text>
          </View>
        )}

        {offTrail && (
          <View style={[styles.banner, styles.bannerOff]} testID="hike-off-route-banner" accessibilityRole="alert">
            <Ionicons name="warning" size={14} color="#FFF" />
            <Text style={styles.bannerText}>{`Off the trail, about ${distanceLabel(offTrail.distanceM, units)} from the route`}</Text>
            <Pressable onPress={handleMuteOffRoute} hitSlop={8} testID="hike-off-route-mute" accessibilityRole="button">
              <Text style={styles.bannerAction}>Mute</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue} testID="hike-distance">{formatDistance(distanceKm, units, 2)}</Text>
            <Text style={styles.statLabel}>Distance</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue} testID="hike-climb">{Math.round(elevationGainM)} m</Text>
            <Text style={styles.statLabel}>Elevation gain</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue} testID="hike-difficulty">{liveDifficulty.tier}</Text>
            <Text style={styles.statLabel}>Difficulty so far</Text>
          </View>
        </View>

        {worstAlert ? (
          <View style={[styles.alertCard, { backgroundColor: SEVERITY_COLOR[worstAlert.severity] }]}>
            <Ionicons name="warning" size={24} color="#FFF" />
            <Text style={styles.alertCardEvent}>{worstAlert.event}</Text>
            <Text style={styles.alertCardHeadline}>{worstAlert.headline}</Text>
            {worstAlert.instruction && (
              <Text style={styles.alertCardInstruction}>{worstAlert.instruction}</Text>
            )}
            {snapshot.alerts.length > 1 && (
              <Text style={styles.alertCardMore}>
                +{snapshot.alerts.length - 1} more active alert{snapshot.alerts.length > 2 ? 's' : ''}
              </Text>
            )}
          </View>
        ) : (
          <View style={styles.clearCard}>
            <Ionicons name="checkmark-circle" size={22} color={colors.green} />
            <Text style={styles.clearText}>No active weather alerts for your current location</Text>
          </View>
        )}

        {current && (
          <View style={styles.forecastCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.forecastLabel}>{current.name}</Text>
              <Text style={styles.forecastText}>{current.shortForecast}</Text>
              <Text style={styles.forecastSub}>{current.windDirection} {current.windSpeed}</Text>
            </View>
            <Text style={styles.tempText}>{current.temperatureF}°F</Text>
          </View>
        )}

        <Text style={styles.lastCheckedText}>
          {isChecking ? 'Checking current conditions…' : snapshot ? `Last checked ${new Date(snapshot.checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} — rechecks automatically every 15 min` : ''}
        </Text>

        <Pressable style={styles.manualCheckBtn} onPress={handleManualCheck} disabled={isChecking}>
          {isChecking ? <ActivityIndicator size="small" color={colors.text} /> : <Ionicons name="refresh" size={16} color={colors.text} />}
          <Text style={styles.manualCheckText}>Check now</Text>
        </Pressable>
      </ScrollView>

      {showLeave ? (
        <View style={styles.bottomBar} testID="hike-leave-panel">
          <Text style={styles.leaveText}>
            {hasTrackedRealHike
              ? 'Your hike is paused. Nothing is lost if you keep going.'
              : 'Your hike is paused. It is too short to save yet.'}
          </Text>
          <PrimaryButton title="Resume" onPress={handleResume} />
          {hasTrackedRealHike && (
            <PrimaryButton
              title={completing ? 'Saving…' : 'Finish & save'}
              variant="outline"
              onPress={handleCompleteHike}
              disabled={completing}
              style={{ marginTop: spacing.sm }}
            />
          )}
          <Pressable style={styles.discardBtn} onPress={handleDiscard} testID="hike-discard">
            <Text style={styles.discardText}>Discard hike</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.bottomBar, styles.bottomRow]}>
          <Pressable
            style={styles.pauseBtn}
            onPress={isPaused ? handleResume : handlePause}
            accessibilityRole="button"
            testID="hike-pause-button"
          >
            <Ionicons name={isPaused ? 'play' : 'pause'} size={22} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            {hasTrackedRealHike ? (
              <PrimaryButton
                title={completing ? 'Saving…' : `Complete Hike (+${Math.round(distanceKm * 40 * liveDifficulty.xpMultiplier)} XP)`}
                onPress={handleCompleteHike}
                disabled={completing}
              />
            ) : (
              <PrimaryButton title="End Monitoring" onPress={handleDiscard} />
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  centerBlock: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, gap: spacing.sm },
  centerText: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
  mapWrap: { borderRadius: radius.lg, overflow: 'hidden', marginBottom: spacing.md },
  pathsBlock: { marginBottom: spacing.md },
  pathsNote: { ...typography.caption, color: colors.textSecondary, marginBottom: spacing.xs },
  pathsRetry: {
    alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 14, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border,
  },
  pathsRetryText: { ...typography.caption, color: colors.text, fontWeight: '700' },
  pathChips: { gap: spacing.sm, paddingVertical: 2 },
  pathChip: {
    maxWidth: 220, paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.lg,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  pathChipOn: { backgroundColor: colors.text, borderColor: colors.text },
  pathChipName: { fontSize: 13, fontWeight: '700', color: colors.text },
  pathChipLength: { ...typography.caption, color: colors.textSecondary, marginTop: 1 },
  pathChipTextOn: { color: '#FFFFFF' },
  pathsCredit: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.xs },
  map: { width: '100%', height: '100%' },
  viewToggle: {
    position: 'absolute', top: spacing.sm, right: spacing.sm, flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: radius.pill, padding: 2,
  },
  mapLayerButton: { position: 'absolute', top: spacing.sm, left: spacing.sm },
  viewPill: { paddingVertical: 4, paddingHorizontal: 12, borderRadius: radius.pill },
  viewPillActive: { backgroundColor: '#FFFFFF' },
  viewPillText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  viewPillTextActive: { color: '#000000' },
  offlineNote: { ...typography.caption, color: colors.textSecondary, marginTop: -spacing.sm, marginBottom: spacing.md },
  elapsedCard: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.md },
  elapsedText: { ...typography.bodySmall, color: colors.textSecondary },
  banner: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6,
    paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill, marginBottom: spacing.md,
  },
  bannerPause: { backgroundColor: 'rgba(74,144,217,0.92)' },
  bannerWarn: { backgroundColor: 'rgba(217,119,6,0.92)' },
  bannerOff: { backgroundColor: 'rgba(185,28,28,0.95)' },
  bannerText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  bannerAction: { color: '#FFF', fontSize: 12, fontWeight: '800', textDecorationLine: 'underline', marginLeft: 6 },
  daylightRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: -spacing.sm, marginBottom: spacing.md },
  daylightText: { ...typography.caption, color: colors.textSecondary },
  daylightLow: { color: colors.text, fontWeight: '700' },
  offRouteNote: { ...typography.caption, color: colors.textSecondary, marginTop: -spacing.sm, marginBottom: spacing.md },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  statBox: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: spacing.sm, alignItems: 'center' },
  statValue: { fontSize: 16, fontWeight: '800', color: colors.text },
  statLabel: { ...typography.caption, color: colors.textSecondary, marginTop: 2, textAlign: 'center' },
  alertCard: { borderRadius: radius.lg, padding: spacing.base, marginBottom: spacing.md },
  alertCardEvent: { color: '#FFF', fontSize: 20, fontWeight: '800', marginTop: spacing.xs },
  alertCardHeadline: { color: 'rgba(255,255,255,0.95)', fontSize: 14, marginTop: spacing.xs },
  alertCardInstruction: { color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: spacing.sm, fontStyle: 'italic' },
  alertCardMore: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: spacing.sm },
  clearCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.base, marginBottom: spacing.md,
  },
  clearText: { ...typography.bodySmall, color: colors.text, flex: 1 },
  forecastCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card,
    borderRadius: radius.md, padding: spacing.sm, marginBottom: spacing.sm,
  },
  forecastLabel: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  forecastText: { ...typography.bodySmall, color: colors.text, marginTop: 2 },
  forecastSub: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  tempText: { fontSize: 24, fontWeight: '700', color: colors.text, marginLeft: spacing.sm },
  lastCheckedText: { ...typography.caption, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xs },
  manualCheckBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    marginTop: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
  },
  manualCheckText: { ...typography.bodySmall, color: colors.text, fontWeight: '600' },
  bottomBar: { position: 'absolute', left: spacing.base, right: spacing.base, bottom: spacing.lg },
  bottomRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pauseBtn: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center',
  },
  leaveText: { ...typography.bodySmall, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.sm },
  discardBtn: { alignItems: 'center', paddingVertical: spacing.md },
  discardText: { ...typography.bodySmall, color: '#B91C1C', fontWeight: '700' },
});
