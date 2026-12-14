import React from 'react';
import { AppState, Modal, View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatClock } from '@/lib/stepTimers';
import { keepScreenOn } from '@/services/keepAwake';
import {
  buildTimeline, locate, phaseLabel, routineMinutes, sideLabel, spokenLine, stepStartsMs, timelineSeconds,
} from '@/lib/stretchRoutines';

// The guided stretch: one stretch at a time in large type with a countdown, a few seconds to get into position before each one, a
// pause for changing sides, spoken cues that can be turned off, and the screen kept awake. It plays the steps lib/stretchRoutines.js builds
// for a routine.
//
// The clock is kept as how much of the routine has gone by (`base`, and `since` while it runs), not as a count of ticks, so the time
// stays right however late a tick is. The routine pauses by itself when the app goes to the background, because someone who takes a call
// halfway through a stretch would come back to find the routine had moved on.

const TICK_MS = 250;

// Says a line, first stopping anything still being said, so a new step is never spoken over the last one.
const speak = (text) => {
  try {
    Speech.stop();
    Speech.speak(text, { rate: 1.0 });
  } catch (e) {
    // No voice on this phone; the screen says it too.
  }
};

const buzz = (kind) => {
  try {
    const run = kind === 'done'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Promise.resolve(run).catch(() => {});
  } catch (e) {
    // No buzz on this phone.
  }
};

export default function StretchPlayer({ routine, onClose }) {
  const insets = useSafeAreaInsets();
  const timeline = React.useMemo(() => buildTimeline(routine), [routine]);
  const starts = React.useMemo(() => stepStartsMs(timeline), [timeline]);
  const totalMs = timelineSeconds(timeline) * 1000;

  // How much of the routine had gone by when the clock was last set, and when it last started running (null while paused).
  const [base, setBase] = React.useState(0);
  const [since, setSince] = React.useState(() => Date.now());
  const [now, setNow] = React.useState(() => Date.now());
  const [voice, setVoice] = React.useState(true);

  const elapsed = base + (since === null ? 0 : now - since);
  const pos = locate(timeline, elapsed);
  const step = timeline[pos.index];
  const running = since !== null && !pos.done;

  // Always the newest values, for the listeners and effects below that must not start over each time they change.
  const latest = React.useRef({});
  latest.current = { base, since, voice };
  const announced = React.useRef(null);

  React.useEffect(() => keepScreenOn('stretch'), []);
  React.useEffect(() => () => { try { Speech.stop(); } catch (e) { /* nothing was speaking */ } }, []);

  React.useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [running]);

  const pause = () => {
    const { base: b, since: s } = latest.current;
    if (s === null) return;
    setBase(b + (Date.now() - s));
    setSince(null);
  };
  const resume = () => {
    const t = Date.now();
    setNow(t);
    setSince(t);
  };

  // Out of sight, so on hold.
  React.useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') pause();
    });
    return () => sub && sub.remove && sub.remove();
  }, []);

  // Each new step is said and felt once. Going back to a step says it again, because the person asked for it.
  React.useEffect(() => {
    if (pos.done) {
      if (announced.current !== 'done') {
        announced.current = 'done';
        if (latest.current.voice) speak('Nice work. That is the end of the routine.');
        buzz('done');
      }
      return;
    }
    if (!step || announced.current === step.key) return;
    announced.current = step.key;
    if (latest.current.voice) speak(spokenLine(step));
    buzz('step');
  }, [pos.index, pos.done]);

  const goTo = (index) => {
    const target = index >= timeline.length ? totalMs : starts[Math.max(0, index)];
    const t = Date.now();
    setBase(target);
    setNow(t);
    setSince(latest.current.since === null ? null : t);
  };
  const goBack = () => goTo(pos.intoMs > 2000 ? pos.index : pos.index - 1);
  const goNext = () => goTo(pos.index + 1);

  const again = () => {
    announced.current = null;
    const t = Date.now();
    setBase(0);
    setNow(t);
    setSince(t);
  };

  const toggleVoice = () => {
    if (voice) {
      try { Speech.stop(); } catch (e) { /* nothing was speaking */ }
    }
    setVoice(!voice);
  };

  // The stretch after this one, for a hint while this one runs.
  const nextStretch = step ? timeline.find((s) => s.stretchIndex === step.stretchIndex + 1) : undefined;
  const seconds = Math.ceil(pos.remainingMs / 1000);
  const percent = totalMs === 0 ? 0 : Math.min(100, (elapsed / totalMs) * 100);

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View testID="stretch-container" style={[styles.container, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.topBar}>
          <TouchableOpacity testID="stretch-close" accessibilityRole="button" accessibilityLabel="Close the stretch" onPress={onClose} style={styles.topButton}>
            <Text style={styles.topButtonText}>Close</Text>
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>{routine && routine.title}</Text>
          <TouchableOpacity
            testID="stretch-voice"
            accessibilityRole="button"
            accessibilityLabel={voice ? 'Turn voice cues off' : 'Turn voice cues on'}
            onPress={toggleVoice}
            style={[styles.topButton, styles.voiceButton]}>
            <Ionicons name={voice ? 'volume-high' : 'volume-mute'} size={22} color="#000000" />
          </TouchableOpacity>
        </View>

        {timeline.length === 0 ? (
          <View style={styles.center}>
            <Text testID="stretch-empty" style={styles.empty}>This routine has no stretches yet.</Text>
          </View>
        ) : pos.done ? (
          <>
            <View style={styles.center}>
              <Text testID="stretch-done" style={styles.doneTitle}>Nice work</Text>
              <Text testID="stretch-done-detail" style={styles.doneDetail}>
                {`${routineMinutes(routine)} min of stretching, done. Drink some water and take it easy for a minute.`}
              </Text>
            </View>
            <View style={styles.controls}>
              <TouchableOpacity testID="stretch-again" accessibilityRole="button" style={[styles.controlButton, styles.controlSide]} onPress={again}>
                <Text style={styles.controlSideText}>Do it again</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="stretch-finish" accessibilityRole="button" style={[styles.controlButton, styles.controlMain]} onPress={onClose}>
                <Text style={styles.controlMainText}>Done</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            <Text testID="stretch-count" style={styles.count}>{`Stretch ${step.stretchIndex + 1} of ${step.stretchCount}`}</Text>
            <View style={styles.track}>
              <View testID="stretch-progress" style={[styles.fill, { width: `${percent}%` }]} />
            </View>

            <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
              <Text testID="stretch-phase" style={styles.phase}>{phaseLabel(step)}</Text>
              <Text testID="stretch-name" style={styles.name}>{step.name}</Text>
              {step.phase === 'prep' && step.perSide ? (
                <Text testID="stretch-side" style={styles.side}>Both sides, starting with the left</Text>
              ) : sideLabel(step) ? (
                <Text testID="stretch-side" style={styles.side}>{sideLabel(step)}</Text>
              ) : null}
              <Text
                testID="stretch-clock"
                accessibilityLabel={`${seconds} seconds left`}
                style={styles.clock}>
                {formatClock(pos.remainingMs / 1000)}
              </Text>
              <View testID="stretch-how" style={styles.how}>
                {step.how.map((line, i) => (
                  <Text key={i} style={styles.howLine}>{line}</Text>
                ))}
              </View>
              {step.phase !== 'prep' && nextStretch ? (
                <Text testID="stretch-next-up" style={styles.nextUp}>{`Next: ${nextStretch.name}`}</Text>
              ) : null}
            </ScrollView>

            <View style={styles.controls}>
              <TouchableOpacity testID="stretch-prev" accessibilityRole="button" accessibilityLabel="Back" style={[styles.controlButton, styles.controlSide]} onPress={goBack}>
                <Ionicons name="play-skip-back" size={22} color="#000000" />
              </TouchableOpacity>
              <TouchableOpacity
                testID="stretch-pause"
                accessibilityRole="button"
                style={[styles.controlButton, styles.controlMain]}
                onPress={since === null ? resume : pause}>
                <Text style={styles.controlMainText}>{since === null ? 'Resume' : 'Pause'}</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="stretch-next" accessibilityRole="button" accessibilityLabel="Next" style={[styles.controlButton, styles.controlSide]} onPress={goNext}>
                <Ionicons name="play-skip-forward" size={22} color="#000000" />
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF', paddingHorizontal: 20 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  topButton: { minWidth: 72, paddingVertical: 10 },
  voiceButton: { alignItems: 'flex-end' },
  topButtonText: { fontSize: 16, fontWeight: '600', color: '#000000' },
  title: { flex: 1, textAlign: 'center', fontSize: 15, color: '#666666' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  empty: { fontSize: 18, color: '#666666', textAlign: 'center' },
  count: { marginTop: 18, fontSize: 14, fontWeight: '600', color: '#666666' },
  track: { height: 4, borderRadius: 2, backgroundColor: '#EEEEEE', marginTop: 8, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: '#000000' },
  body: { flex: 1, marginTop: 12 },
  bodyContent: { paddingVertical: 16 },
  phase: { fontSize: 14, fontWeight: '800', letterSpacing: 1.5, color: '#666666', textTransform: 'uppercase' },
  name: { marginTop: 6, fontSize: 30, lineHeight: 38, fontWeight: '700', color: '#000000' },
  side: { marginTop: 4, fontSize: 18, fontWeight: '600', color: '#333333' },
  clock: { marginTop: 18, fontSize: 72, fontWeight: '800', color: '#000000', fontVariant: ['tabular-nums'] },
  how: { marginTop: 18, gap: 10 },
  howLine: { fontSize: 18, lineHeight: 26, color: '#222222' },
  nextUp: { marginTop: 24, fontSize: 15, fontWeight: '600', color: '#666666' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  controlButton: { paddingVertical: 18, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  controlSide: { flex: 1, borderWidth: 1, borderColor: '#000000', backgroundColor: '#FFFFFF' },
  controlSideText: { fontSize: 18, fontWeight: '700', color: '#000000' },
  controlMain: { flex: 2, backgroundColor: '#000000' },
  controlMainText: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  doneTitle: { fontSize: 34, fontWeight: '800', color: '#000000', textAlign: 'center' },
  doneDetail: { marginTop: 12, fontSize: 18, lineHeight: 26, color: '#444444', textAlign: 'center' },
});
