import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, TextInput,
  KeyboardAvoidingView, Platform, ActivityIndicator, Keyboard,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Spacing as spacing, Radius as radius } from '@/src/constants/tokens';
import { chatAI } from '@/services/aiService';
import { upgradeFromError } from '@/lib/upgradePrompt';
import {
  logAICoachUsed, logCoachFeedback, logCoachProposalOutcome, logCoachActionProblem,
} from '@/src/services/analytics';
import {
  extractCoachAction, hasActionBlock, normalizeActions, describeActions, buildQuestion, endsWithQuestion, classifyReply, CALENDAR_OFF_NOTE,
  blockToKeep, chatForModel,
} from '@/lib/coachActions';
import { actionTypesOf, pressThumb, replyProblems } from '@/lib/coachFeedback';
import { executeCoachActions } from '@/services/coachActionService';
import {
  loadSnapshotSources, loadHabitSources, buildSnapshotFromStores, buildCatalogFromStores, buildCalendarChangeFromStores, readPlanningContext,
} from '@/services/coachSnapshotService';
import {
  buildCoachSystemPrompt, getCoachHistory, saveCoachMessage,
  summarizeLiftPRs, summarizeCardioVolume, buildUserDataContext,
} from '@/services/coachService';
import { refreshCoachMemory, loadCoachMemory, getCachedCoachMemory } from '@/services/coachMemoryService';
import { useUserStore } from '@/store/userStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useWorkoutStore } from '@/store/workoutStore';
import { useRunningStore } from '@/store/runningStore';
import { useHikingStore } from '@/store/hikingStore';
import { PRIMARY_LIFT_MUSCLES } from '@/lib/crossDomainInsights';
import { aggregateDailyLoad, calculateTrainingLoad } from '@/lib/trainingLoad';
import { readTrainingState } from '@/services/trainingStateService';
import { unitFromSetting } from '@/lib/weightUnits';

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  content: "👋 Hey, I'm Coach Z, your ZOWN AI coach. This is our own space to talk through your training, form, nutrition, or anything else on your mind - I'll remember what we've talked about here.",
};

// Real, new: a dedicated, ongoing coach - distinct from
// app/profile/help.jsx's AI tab (a FAQ assistant, local-only history,
// no real user context). Loads real, persisted history from Firestore
// on mount (services/coachService.js) so returning here later shows the
// real, prior conversation, and every message includes a system prompt
// built from the user's own, real, stored goals/injuries/fitness level -
// not a generic chatbot persona.
export default function CoachScreen() {
  const { user } = useUserStore();
  const { completedWorkouts, loadWorkouts, getExerciseHistory } = useWorkoutStore();
  const { runs, loadRuns } = useRunningStore();
  const { completedHikes, loadCompletedHikes } = useHikingStore();
  const [chatHistory, setChatHistory] = useState([WELCOME_MESSAGE]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [chatMessage, setChatMessage] = useState('');
  const [isAiThinking, setIsAiThinking] = useState(false);
  // null until the one-time load below finishes, so the model is never told
  // "here is the user's data" before there is any.
  const [liftPRs, setLiftPRs] = useState(null);
  const scrollViewRef = useRef(null);
  const insets = useSafeAreaInsets();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  // Always-current copy of the chat for the async handlers below, so a
  // reply that finishes later never works from an out-of-date list.
  const chatRef = useRef(chatHistory);
  chatRef.current = chatHistory;

  // The input bar sits above the home indicator when the keyboard is down
  // (it used to sit right on the screen edge), and snug against the
  // keyboard when it is up.
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardOpen(true);
      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user?.uid) {
        setIsLoadingHistory(false);
        return;
      }
      try {
        const history = await getCoachHistory(user.uid);
        if (!cancelled && history.length > 0) {
          setChatHistory(history);
        }
        // The Coach's notes about this person (Settings > AI Coach > What your Coach remembers): look at what was said since the last
        // look and keep what is worth remembering. Never throws or holds anything up; the notes are put to the Coach on each send below.
        refreshCoachMemory({ uid: user.uid, history });
      } catch (e) {
        console.warn('[Coach] failed to load history:', e?.message);
        loadCoachMemory(user.uid);
      } finally {
        if (!cancelled) setIsLoadingHistory(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.uid]);

  // Real, new: this is what actually lets the coach cite real numbers
  // instead of only ever giving generic encouragement - a compact,
  // honest summary of the user's actual logged lifts/runs/hikes, built
  // fresh into every message below (services/coachService.js). Loads
  // the three stores' own data directly (same loader calls app/health.jsx
  // already makes) since there's no shared cache between screens, then
  // fetches each primary lift's real set-by-set history the same way
  // lib/crossDomainInsights.js's plateau detection already does.
  // One-time load per user. Deliberately depends ONLY on user?.uid: the
  // store loaders below replace runs/completedHikes/completedWorkouts with
  // brand-new arrays when they finish, so an effect that both called them
  // AND listed that data as a dependency re-triggered itself forever (a
  // continuous reload loop that froze and crashed the screen). The derived
  // numbers are computed in the useMemo below instead, which re-runs on
  // data changes without re-fetching anything.
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    // Fasting for the Coach's snapshot. Not part of the Promise.all below on purpose: it never rejects and gives up
    // after a few seconds, but even so nothing else should wait on it.
    loadHabitSources(user.uid);
    (async () => {
      try {
        await Promise.all([loadWorkouts(user.uid), loadRuns(user.uid), loadCompletedHikes(user.uid), loadSnapshotSources(user.uid)]);
        if (cancelled) return;

        const liftNames = Object.keys(PRIMARY_LIFT_MUSCLES);
        const histories = await Promise.all(
          liftNames.map((name) => getExerciseHistory(name, user.uid))
        );
        if (cancelled) return;

        const historiesByLift = {};
        liftNames.forEach((name, i) => { historiesByLift[name] = histories[i]; });
        setLiftPRs(summarizeLiftPRs(historiesByLift));
      } catch (e) {
        console.warn('[Coach] failed to load training data context:', e?.message);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.uid]);

  const injuries = user?.fitnessMetrics?.injuries;
  const dataContext = useMemo(() => {
    if (liftPRs === null) return null;
    try {
      const workouts = completedWorkouts || [];
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const monthlyWorkoutCount = workouts.filter((w) => {
        const d = w.date?.toDate ? w.date.toDate() : new Date(w.date);
        return !Number.isNaN(d.getTime()) && d.getTime() >= thirtyDaysAgo;
      }).length;
      // The last 14 days' workouts and the muscles they worked, the muscle load and readiness, worked out the way the Health screen
      // does. Read on its own, so a reading that cannot be had leaves out only these lines and not the rest of what the Coach is told.
      let trainingState = null;
      try { trainingState = readTrainingState({ liftPRs, injuries }); } catch { trainingState = null; }
      return {
        liftPRs,
        cardioVolume: summarizeCardioVolume({ runs: runs || [], completedHikes: completedHikes || [], days: 7 }),
        monthlyWorkoutCount,
        trainingLoad: calculateTrainingLoad(
          aggregateDailyLoad({ completedWorkouts: workouts, runs: runs || [], completedHikes: completedHikes || [] })
        ),
        trainingState,
      };
    } catch (e) {
      // A problem summarizing the data must never take down the chat; the
      // coach just answers without the data context.
      console.warn('[Coach] failed to build data context:', e?.message);
      return null;
    }
  }, [liftPRs, runs, completedHikes, completedWorkouts, injuries]);

  // ---- Chat helpers -------------------------------------------------------

  const scrollToEndSoon = () => setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);

  const appendMessage = (role, content, extra = {}) => {
    const msg = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, role, content, ...extra };
    setChatHistory((prev) => [...prev, msg]);
    if (user?.uid) {
      saveCoachMessage(user.uid, role, content).catch((e) =>
        console.warn('[Coach] failed to save message:', e?.message)
      );
    }
    scrollToEndSoon();
    return msg;
  };

  const updateAction = (messageId, patch) => {
    setChatHistory((prev) =>
      prev.map((m) => (m.id === messageId && m.action ? { ...m, action: { ...m.action, ...patch } } : m))
    );
  };

  // The newest proposal still waiting for a Yes / No.
  const findPending = () => [...chatRef.current].reverse().find((m) => m.action?.status === 'pending') || null;

  // The coach only ever PROPOSES. Nothing is created until the user taps
  // Yes (or types a plain "yes"), and the result is reported back in chat.
  const confirmAction = async (messageId) => {
    const msg = chatRef.current.find((m) => m.id === messageId);
    if (!msg || msg.action?.status !== 'pending') return;
    updateAction(messageId, { status: 'running' });
    const types = actionTypesOf(msg.action.actions);
    try {
      const result = await executeCoachActions(msg.action.actions, user);
      const allFailed = result.failures.length >= msg.action.actions.length;
      logCoachProposalOutcome(allFailed ? 'failed' : result.failures.length > 0 ? 'partly' : 'accepted', types);
      updateAction(messageId, allFailed ? { status: 'pending' } : { status: 'done', links: result.links });
      appendMessage('assistant', result.message);
    } catch (e) {
      console.warn('[Coach] action failed:', e?.message);
      logCoachProposalOutcome('failed', types);
      updateAction(messageId, { status: 'pending' });
      appendMessage('assistant', "Sorry, I couldn't save that. Nothing was changed - please try again.");
    }
  };

  // A thumb on one of the coach's answers. The rating is kept on the message while the screen is open and counted in the analytics
  // (lib/coachFeedback.js): the kind of answer and the kinds of action in it, never the words.
  const rateMessage = (messageId, pressed) => {
    const msg = chatRef.current.find((m) => m.id === messageId);
    if (!msg || !msg.rateable) return;
    const next = pressThumb(msg.rating, pressed);
    setChatHistory((prev) => prev.map((m) => (m.id === messageId ? { ...m, rating: next.rating } : m)));
    if (next.log) logCoachFeedback(next.rating, msg.feedbackKind, msg.actionTypes, next.changed);
  };

  const declineAction = (messageId) => {
    const msg = chatRef.current.find((m) => m.id === messageId);
    if (!msg || msg.action?.status !== 'pending') return;
    updateAction(messageId, { status: 'declined' });
    logCoachProposalOutcome('declined', actionTypesOf(msg.action.actions));
    appendMessage('assistant', "No problem - I haven't added anything. Tell me what you'd like changed and I'll adjust it.");
  };

  const handleSend = async (textToSend) => {
    const text = textToSend || chatMessage;
    if (!text.trim() || isAiThinking) return;

    // A short typed "yes" / "no" answers the open proposal, same as the buttons.
    const pending = findPending();
    const verdict = pending ? classifyReply(text) : null;
    if (pending && verdict) {
      setChatMessage('');
      appendMessage('user', text.trim().slice(0, 500));
      if (verdict === 'yes') await confirmAction(pending.id);
      else declineAction(pending.id);
      return;
    }

    const userMsg = {
      id: Date.now().toString(),
      role: 'user',
      content: text.trim().slice(0, 500),
    };

    // Snapshot of the conversation BEFORE this message, for the model. The latest replies that came with buttons start with their block again,
    // as the Coach is told to write them (lib/coachActions.js chatForModel); the chat on the screen is not changed.
    const historyForModel = chatForModel(chatRef.current.filter((m) => m.id !== 'welcome'));

    // Anything else typed means the old proposal is being changed or
    // dropped; its buttons go away so a stale one can't be tapped later.
    if (pending) logCoachProposalOutcome('changed', actionTypesOf(pending.action.actions));
    setChatHistory((prev) => [
      ...prev.map((m) => (m.action?.status === 'pending' ? { ...m, action: { ...m.action, status: 'superseded' } } : m)),
      userMsg,
    ]);
    setChatMessage('');
    setIsAiThinking(true);
    scrollToEndSoon();

    if (user?.uid) {
      saveCoachMessage(user.uid, 'user', userMsg.content).catch((e) =>
        console.warn('[Coach] failed to save user message:', e?.message)
      );
    }

    try {
      // Settings > "Let the coach add to my calendar", read fresh on every send so a change made since the last message counts.
      const calendar = useSettingsStore.getState().coachCanAddToCalendar !== false;
      const systemMsg = buildCoachSystemPrompt(user, new Date(), { calendar, memory: getCachedCoachMemory(user.uid) });
      // Real, new: rebuilt fresh on every send, same as systemMsg itself -
      // reflects whatever's actually been loaded so far rather than a
      // stale snapshot from when the screen first mounted. Omitted
      // entirely (not sent as an empty/placeholder message) until the
      // real fetch above finishes, so the model is never told "here is
      // the user's data" with nothing actually in it yet.
      // The lift weights are written in the unit chosen in Settings > Weight Units, read fresh like the calendar setting above.
      const dataMsg = dataContext ? buildUserDataContext({ ...dataContext, weightUnit: unitFromSetting(useSettingsStore.getState().weightUnits) }) : null;
      // Profile, weight trend, goals, nutrition and calendar, read fresh.
      let snapshotMsg = null;
      try { snapshotMsg = buildSnapshotFromStores(user); } catch (e) { console.warn('[Coach] snapshot skipped:', e?.message); }
      // The training programs and saved recipes (names and numbers only), so the coach can talk about them and put a program on the calendar.
      const catalogMsg = buildCatalogFromStores({ calendar });
      // The events it may move or delete, each with the id it must use (none when the calendar switch is off).
      const changeMsg = buildCalendarChangeFromStores({ calendar });
      const messagesPayload = [systemMsg]
        .concat(snapshotMsg ? [snapshotMsg] : [])
        .concat(catalogMsg ? [catalogMsg] : [])
        .concat(changeMsg ? [changeMsg] : [])
        .concat(dataMsg ? [dataMsg] : [])
        .concat(historyForModel)
        .concat(userMsg)
        .map((m) => ({ role: m.role, content: m.content }));

      // Longer timeout than a plain chat reply: a full plan with its
      // action block is a much bigger answer.
      const response = await chatAI(messagesPayload, 45000);

      // Pull the machine-readable block out so raw JSON is never shown,
      // validate it, and attach it as a Yes / No proposal.
      const { text: replyText, actions: rawActions, repaired } = extractCoachAction(response);
      let proposal = null;
      let calendarBlocked = 0;
      let notes = [];
      let opens = [];
      let normalized = null;
      if (rawActions) {
        normalized = normalizeActions(rawActions, { user, calendar, ...readPlanningContext() });
        const { actions } = normalized;
        calendarBlocked = normalized.calendarBlocked;
        notes = normalized.notes || [];
        opens = normalized.opens || [];
        const lines = describeActions(actions);
        if (actions.length > 0 && lines.length > 0) proposal = { status: 'pending', actions, lines, links: [] };
      }

      // What the app had to fix or turn down in this reply, counted by short code (lib/coachFeedback.js); it says how often the model slips.
      const attempted = actionTypesOf(rawActions);
      replyProblems({ hadBlock: hasActionBlock(response), rawActions, normalized, repaired }).forEach((code) => logCoachActionProblem(code, attempted));

      // One per answer the coach gave: a plain reply, or a reply that comes with something to add (a Yes / No proposal).
      logAICoachUsed(proposal ? 'proposal' : 'chat');

      let content = replyText;
      if (proposal) {
        if (!content) content = "Here's what I put together.";
        if (!endsWithQuestion(content)) content = `${content}\n\n${buildQuestion(proposal.actions)}`;
      } else if (!content && opens.length > 0) {
        content = 'Tap below to open it.';
      } else if (!content && calendarBlocked === 0 && notes.length === 0) {
        content = "I couldn't put that together cleanly. Tell me the days and times you'd like and I'll try again.";
      }
      // Calendar items the coach sent anyway are left off the card; say so, so the answer above is not read as an offer to add them.
      if (calendarBlocked > 0) content = content ? `${content}\n\n${CALENDAR_OFF_NOTE}` : CALENDAR_OFF_NOTE;
      // A program the coach asked to put on the calendar that could not be (the wrong number of days, a bad date): say what is needed.
      if (notes.length > 0) content = content ? `${content}\n\n${notes.join(' ')}` : notes.join(' ');

      // The actions as the Coach wrote them, kept with a reply that came with buttons (a Yes / No card, or a screen to open), so the next
      // messages show the model that reply the way it wrote it. Never shown.
      const keptBlock = proposal || opens.length > 0 ? blockToKeep(rawActions) : '';
      const assistantMsg = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content,
        ...(keptBlock ? { block: keptBlock } : {}),
        // Open to a thumb. What is kept for the analytics is only the kind of answer and the kinds of action in it.
        rateable: true,
        feedbackKind: proposal ? 'proposal' : 'chat',
        actionTypes: proposal ? actionTypesOf(proposal.actions) : 'none',
        ...(proposal ? { action: proposal } : {}),
        // Screens the coach was asked to open: a button each, shown with the answer (nothing opens until it is tapped).
        ...(opens.length > 0 ? { opens } : {}),
      };
      setChatHistory((prev) => [...prev, assistantMsg]);

      if (user?.uid) {
        saveCoachMessage(user.uid, 'assistant', assistantMsg.content, keptBlock ? { block: keptBlock } : undefined).catch((e) =>
          console.warn('[Coach] failed to save assistant message:', e?.message)
        );
      }
    } catch (e) {
      console.error('[Coach] chatAI failed:', e?.message);
      // Today's messages are used up: say so, and offer the plans when there is a higher one (the reply is not saved to the history).
      const limit = upgradeFromError(e);
      setChatHistory((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: limit ? limit.message : "Sorry, I couldn't respond just now. Please try again in a moment.",
          ...(limit && limit.needs ? { upgrade: limit.needs } : {}),
          // Whatever the plan, the person can add a message pack (the Plans screen, packs first), even Legend, who has no higher plan.
          ...(limit && limit.kind === 'ai_limit' ? { morePacks: true } : {}),
        },
      ]);
    } finally {
      setIsAiThinking(false);
      scrollToEndSoon();
    }
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.backButton}>
          <Ionicons name="chevron-back" size={24} color="#000000" />
        </Pressable>
        <Text style={s.headerTitle}>Coach Z</Text>
        <View style={s.placeholder} />
      </View>

      {isLoadingHistory ? (
        <View style={s.loadingContainer}>
          <ActivityIndicator size="small" color="#000000" />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={s.tabContent}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}
        >
          <ScrollView
            ref={scrollViewRef}
            contentContainerStyle={s.chatScroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
          >
            {chatHistory.map((msg) => (
              <View
                key={msg.id}
                style={[s.chatBubbleContainer, msg.role === 'user' ? s.bubbleRight : s.bubbleLeft]}
              >
                {msg.role !== 'user' && (
                  <View style={s.avatarContainer}>
                    <Text style={s.avatarText}>Z</Text>
                  </View>
                )}
                <View
                  style={[
                    s.chatBubble,
                    msg.role === 'user' ? s.chatBubbleUser : s.chatBubbleAssistant,
                    msg.action && s.chatBubbleWide,
                  ]}
                >
                  <Text style={[s.chatText, msg.role === 'user' ? s.chatTextUser : s.chatTextAssistant]}>
                    {msg.content}
                  </Text>

                  {(msg.opens || []).map((link) => (
                    <Pressable key={link.route} testID="coach-open-link" accessibilityRole="button" onPress={() => router.push(link.route)} style={s.actionLinkRow}>
                      <Text style={s.actionLink}>{`${link.label} ›`}</Text>
                    </Pressable>
                  ))}

                  {msg.upgrade && (
                    <Pressable testID="coach-see-plans" accessibilityRole="button" style={s.upgradeButton} onPress={() => router.push('/paywall')}>
                      <Text style={s.upgradeButtonText}>See plans</Text>
                    </Pressable>
                  )}

                  {msg.morePacks && (
                    <Pressable
                      testID="coach-more-messages"
                      accessibilityRole="button"
                      style={s.moreButton}
                      onPress={() => router.push({ pathname: '/paywall', params: { section: 'messages' } })}>
                      <Text style={s.moreButtonText}>Get more messages</Text>
                    </Pressable>
                  )}

                  {msg.action && (
                    <View style={s.actionCard}>
                      {msg.action.lines.map((line, i) => (
                        <Text key={i} style={s.actionLine}>{`• ${line}`}</Text>
                      ))}

                      {msg.action.status === 'pending' && (
                        <View style={s.actionButtons}>
                          <Pressable style={s.yesButton} onPress={() => confirmAction(msg.id)}>
                            <Text style={s.yesButtonText}>Yes, do it</Text>
                          </Pressable>
                          <Pressable style={s.noButton} onPress={() => declineAction(msg.id)}>
                            <Text style={s.noButtonText}>No thanks</Text>
                          </Pressable>
                        </View>
                      )}

                      {msg.action.status === 'running' && (
                        <View style={s.actionStatusRow}>
                          <ActivityIndicator size="small" color="#000000" />
                          <Text style={s.actionStatusText}>Adding it now...</Text>
                        </View>
                      )}

                      {msg.action.status === 'done' && (msg.action.links || []).map((link) => (
                        <Pressable key={link.route} onPress={() => router.push(link.route)} style={s.actionLinkRow}>
                          <Text style={s.actionLink}>{`${link.label} ›`}</Text>
                        </Pressable>
                      ))}

                      {msg.action.status === 'declined' && <Text style={s.actionStatusText}>Not added</Text>}
                      {msg.action.status === 'superseded' && <Text style={s.actionStatusText}>Replaced by a newer message</Text>}
                    </View>
                  )}

                  {msg.rateable && (
                    <View style={s.feedbackRow} testID="coach-feedback">
                      {[['up', 'Good answer'], ['down', 'Not a good answer']].map(([thumb, label]) => (
                        <Pressable
                          key={thumb}
                          accessibilityRole="button"
                          accessibilityLabel={label}
                          accessibilityState={{ selected: msg.rating === thumb }}
                          hitSlop={6}
                          onPress={() => rateMessage(msg.id, thumb)}
                          style={s.feedbackButton}
                        >
                          <Ionicons
                            name={msg.rating === thumb ? `thumbs-${thumb}` : `thumbs-${thumb}-outline`}
                            size={16}
                            color={msg.rating === thumb ? '#000000' : '#666666'}
                          />
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            ))}

            {isAiThinking && (
              <View style={[s.chatBubbleContainer, s.bubbleLeft]}>
                <View style={s.avatarContainer}>
                  <Text style={s.avatarText}>Z</Text>
                </View>
                <View style={[s.chatBubble, s.chatBubbleAssistant, s.typingBubble]}>
                  <ActivityIndicator size="small" color="#000000" />
                </View>
              </View>
            )}
          </ScrollView>

          <View style={[s.inputContainer, { paddingBottom: keyboardOpen ? spacing.sm : Math.max(insets.bottom, spacing.sm) }]}>
            <TextInput
              style={s.input}
              placeholder="Ask your coach anything..."
              placeholderTextColor="#666666"
              value={chatMessage}
              onChangeText={setChatMessage}
              maxLength={500}
              multiline
            />
            <Pressable
              style={[s.sendCircle, (!chatMessage.trim() || isAiThinking) && s.sendCircleDisabled]}
              onPress={() => handleSend()}
              disabled={!chatMessage.trim() || isAiThinking}
            >
              <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  backButton: { padding: spacing.xs },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#000000' },
  placeholder: { width: 32 },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabContent: { flex: 1 },
  chatScroll: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  chatBubbleContainer: { flexDirection: 'row', marginBottom: spacing.md, alignItems: 'flex-end' },
  bubbleLeft: { justifyContent: 'flex-start' },
  bubbleRight: { justifyContent: 'flex-end' },
  avatarContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.xs,
  },
  avatarText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  chatBubble: {
    maxWidth: '75%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  chatBubbleUser: { backgroundColor: '#000000', borderBottomRightRadius: 2 },
  chatBubbleAssistant: { backgroundColor: '#F5F5F5', borderBottomLeftRadius: 2 },
  typingBubble: { paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  chatText: { fontSize: 14, lineHeight: 18 },
  chatTextUser: { color: '#FFFFFF' },
  chatTextAssistant: { color: '#000000' },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
    backgroundColor: '#FFFFFF',
  },
  input: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    maxHeight: 100,
    color: '#000000',
    fontSize: 14,
    marginRight: spacing.sm,
  },
  sendCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCircleDisabled: { backgroundColor: '#CCCCCC' },
  chatBubbleWide: { maxWidth: '88%' },
  actionCard: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  actionLine: { fontSize: 13, lineHeight: 18, color: '#000000', marginBottom: 4 },
  // The thumbs under an answer: 32 square to look at, 44 to hit (hitSlop), 8 apart.
  feedbackRow: { flexDirection: 'row', marginTop: spacing.sm, gap: spacing.sm },
  feedbackButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  actionButtons: { flexDirection: 'row', marginTop: spacing.sm },
  yesButton: {
    flex: 1,
    backgroundColor: '#000000',
    borderRadius: radius.xl,
    paddingVertical: 10,
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  yesButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  noButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: '#CCCCCC',
    paddingVertical: 10,
    alignItems: 'center',
  },
  noButtonText: { color: '#000000', fontSize: 14, fontWeight: '600' },
  upgradeButton: { marginTop: spacing.sm, backgroundColor: '#000000', borderRadius: radius.xl, paddingVertical: 10, alignItems: 'center' },
  upgradeButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  moreButton: { marginTop: spacing.sm, borderWidth: 1, borderColor: '#000000', borderRadius: radius.xl, paddingVertical: 10, alignItems: 'center' },
  moreButtonText: { color: '#000000', fontSize: 14, fontWeight: '700' },
  actionStatusRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs },
  actionStatusText: { fontSize: 12, color: '#666666', marginLeft: spacing.xs, marginTop: 2 },
  actionLinkRow: { marginTop: spacing.xs, paddingVertical: 4 },
  actionLink: { fontSize: 14, fontWeight: '700', color: '#000000' },
});
