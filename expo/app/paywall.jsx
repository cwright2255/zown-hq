import React, { useEffect, useState } from 'react';
import { Alert, View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEntitlement } from '@/hooks/useEntitlement';
import { planCards } from '@/lib/plans';
import { FEATURE_NAMES, TIERS, TIER_NAMES, featureTier, tierAtLeast } from '@/lib/entitlements';
import {
  MESSAGE_PACKS_NOT_OPEN, MESSAGE_PACKS_TITLE, packTitle, packsFor, packsIntroFor,
} from '@/lib/messagePacks';
import { walletSummary } from '@/lib/premiumRewardText';
import { COIN_PACKS } from '@/lib/zownCoins';
import { COINS_INTRO, COINS_TITLE, coinBalanceLine, redeemAlert, coinButtonLabel } from '@/lib/zownCoinsText';
import {
  MESSAGE_PACKS_ENABLED, PURCHASES_ENABLED, purchaseMessagePack, purchasePlan,
} from '@/services/purchases';
import { usePremiumStore } from '@/store/premiumStore';
import { logPaywallViewed } from '@/src/services/analytics';

// The plans: Free, Pro and Legend, what each one includes, which one the person has, and a button to move up. The lists come from
// lib/plans.js, which builds them from the rules in lib/entitlements.js. Until purchases are connected (services/purchases.js) the
// buttons say so and do nothing, and a plan is set by hand on the person's entitlements document.
//
// Below the plans, "More messages": the packs a person can add to their AI messages (lib/messagePacks.js; Legend sees the member-price ones), with
// the bonus messages they have left. Their buttons say "Coming soon" until the packs are open (MESSAGE_PACKS_ENABLED in services/purchases.js).
// Under them, "Zown Coins": the coins the person has earned on the Battle Pass and the same packs to swap them for (lib/zownCoins.js). That
// swap is made on the server and needs no store purchase, so it works whether or not the packs are open.
//
//   ?feature=<key>      the feature the person was turned away from (lib/entitlements.js FEATURES); the screen says which plan it is on
//   ?section=messages   the person came from "Get more messages" (the Coach, when their messages are used up): the packs come first
export default function PaywallScreen() {
  const params = useLocalSearchParams();
  const { tier } = useEntitlement();
  const aiMessages = usePremiumStore((st) => st.aiMessages);
  const coins = usePremiumStore((st) => st.coins);
  const redeeming = usePremiumStore((st) => st.redeeming);
  const redeemCoins = usePremiumStore((st) => st.redeemCoins);
  // The plan, or the pack, whose purchase is under way. Only one purchase runs at a time, whichever it is.
  const [buying, setBuying] = useState(null);
  const [error, setError] = useState('');

  const wanted = typeof params.feature === 'string' && FEATURE_NAMES[params.feature] ? params.feature : null;
  const lockedOut = wanted && !tierAtLeast(tier, featureTier(wanted)) ? wanted : null;

  // Counted once each time the plans open, with the feature that sent the person here (a fixed key), or none if they came on
  // their own.
  useEffect(() => {
    logPaywallViewed(wanted || undefined);
  }, [wanted]);

  const packsFirst = params.section === 'messages';
  const left = walletSummary({ aiMessages, scanCredits: 0 })[0] || '';

  const run = async (what, start) => {
    if (buying) return;
    setBuying(what);
    setError('');
    try {
      const result = await start();
      if (!result.ok) setError(result.error || 'That did not go through.');
    } catch (e) {
      setError('That did not go through.');
    } finally {
      setBuying(null);
    }
  };
  const buy = (plan) => run(plan, () => purchasePlan(plan));
  const buyPack = (pack) => run(pack.id, () => purchaseMessagePack(pack.id));

  const swapCoins = async (pack) => {
    const said = redeemAlert(await redeemCoins(pack.id), pack);
    if (said) Alert.alert(said.title, said.message);
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile/settings'));

  // The price is not written here: when the packs open, the store gives it in the person's own currency (services/purchases.js).
  const packs = (
    <View testID="message-packs" style={styles.packs}>
      <Text style={styles.packsTitle}>{MESSAGE_PACKS_TITLE}</Text>
      <Text testID="message-packs-intro" style={styles.packsIntro}>{packsIntroFor(tier)}</Text>
      {left ? <Text testID="message-packs-left" style={styles.packsLeft}>{left}</Text> : null}
      {packsFor(tier).map((pack) => (
        <View key={pack.id} testID={`pack-${pack.id}`} style={styles.packRow}>
          <Text style={styles.packName}>{packTitle(pack)}</Text>
          <Pressable
            testID={`pack-${pack.id}-buy`}
            accessibilityRole="button"
            accessibilityLabel={`Add ${packTitle(pack)}`}
            disabled={!MESSAGE_PACKS_ENABLED || !!buying}
            style={[styles.packBuy, (!MESSAGE_PACKS_ENABLED || buying) && styles.buyOff]}
            onPress={() => buyPack(pack)}>
            <Text style={styles.buyText}>
              {!MESSAGE_PACKS_ENABLED ? 'Coming soon' : buying === pack.id ? 'One moment...' : 'Add'}
            </Text>
          </Pressable>
        </View>
      ))}
      {MESSAGE_PACKS_ENABLED ? null : <Text testID="message-packs-note" style={styles.note}>{MESSAGE_PACKS_NOT_OPEN}</Text>}
    </View>
  );

  // The coins a person has earned, and the packs they can swap them for. A pack they cannot afford yet is shown, and its button is off.
  const coinPacks = (
    <View testID="coin-packs" style={styles.packs}>
      <Text style={styles.packsTitle}>{COINS_TITLE}</Text>
      <Text testID="coin-packs-intro" style={styles.packsIntro}>{COINS_INTRO}</Text>
      <Text testID="coin-balance" style={styles.packsLeft}>{coinBalanceLine(coins)}</Text>
      {COIN_PACKS.map((pack) => {
        const off = coins < pack.coins || !!redeeming;
        return (
          <View key={pack.id} testID={`coin-pack-${pack.id}`} style={styles.packRow}>
            <Text style={styles.packName}>{packTitle(pack)}</Text>
            <Pressable
              testID={`coin-pack-${pack.id}-use`}
              accessibilityRole="button"
              accessibilityLabel={`${coinButtonLabel(pack.coins)} for ${packTitle(pack)}`}
              disabled={off}
              style={[styles.packBuy, off && styles.buyOff]}
              onPress={() => swapCoins(pack)}>
              <Text style={styles.buyText}>{redeeming === pack.id ? 'One moment...' : coinButtonLabel(pack.coins)}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable testID="paywall-back" accessibilityRole="button" accessibilityLabel="Go back" onPress={back} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color="#000000" />
        </Pressable>
        <Text style={styles.headerTitle}>Plans</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {lockedOut ? (
          <View testID="paywall-wanted" style={styles.wanted}>
            <Text style={styles.wantedText}>{FEATURE_NAMES[lockedOut]} is part of {TIER_NAMES[featureTier(lockedOut)]}.</Text>
          </View>
        ) : null}

        {packsFirst ? packs : null}
        {packsFirst ? coinPacks : null}

        {planCards().map((card) => {
          const mine = card.tier === tier;
          const higher = TIERS.indexOf(card.tier) > TIERS.indexOf(tier);
          return (
            <View key={card.tier} testID={`plan-${card.tier}`} style={[styles.card, mine && styles.cardMine]}>
              <View style={styles.cardTop}>
                <Text style={styles.cardName}>{card.name}</Text>
                {mine ? <Text testID={`plan-${card.tier}-current`} style={styles.current}>Your plan</Text> : null}
              </View>
              <Text style={styles.tagline}>{card.tagline}</Text>
              {card.features.map((line) => (
                <View key={line} style={styles.featureRow}>
                  <Ionicons name="checkmark" size={16} color="#000000" />
                  <Text style={styles.featureText}>{line}</Text>
                </View>
              ))}
              {higher ? (
                <Pressable
                  testID={`plan-${card.tier}-buy`}
                  accessibilityRole="button"
                  disabled={!PURCHASES_ENABLED || !!buying}
                  style={[styles.buy, (!PURCHASES_ENABLED || buying) && styles.buyOff]}
                  onPress={() => buy(card.tier)}>
                  <Text style={styles.buyText}>
                    {!PURCHASES_ENABLED ? 'Coming soon' : buying === card.tier ? 'One moment...' : `Upgrade to ${card.name}`}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}

        {packsFirst ? null : packs}
        {packsFirst ? null : coinPacks}

        {error ? <Text testID="paywall-error" accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {PURCHASES_ENABLED ? null : (
          <Text testID="paywall-note" style={styles.note}>
            Subscriptions are not open yet. Your plan will change here as soon as they are.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 8 },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#000000' },
  content: { padding: 16, paddingBottom: 40 },
  wanted: { backgroundColor: '#000000', borderRadius: 12, padding: 14, marginBottom: 16 },
  wantedText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  card: { borderWidth: 1, borderColor: '#E5E5E5', borderRadius: 16, padding: 18, marginBottom: 14, backgroundColor: '#FFFFFF' },
  cardMine: { borderColor: '#000000', borderWidth: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardName: { fontSize: 22, fontWeight: '800', color: '#000000' },
  current: { fontSize: 12, fontWeight: '700', color: '#FFFFFF', backgroundColor: '#000000', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  tagline: { fontSize: 14, color: '#666666', marginTop: 2, marginBottom: 12 },
  featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 4 },
  featureText: { flex: 1, fontSize: 15, color: '#000000' },
  buy: { marginTop: 14, paddingVertical: 13, borderRadius: 999, backgroundColor: '#000000', alignItems: 'center' },
  buyOff: { opacity: 0.4 },
  buyText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  packs: { borderWidth: 1, borderColor: '#E5E5E5', borderRadius: 16, padding: 18, marginBottom: 14, backgroundColor: '#FFFFFF' },
  packsTitle: { fontSize: 22, fontWeight: '800', color: '#000000' },
  packsIntro: { fontSize: 14, color: '#666666', marginTop: 2, marginBottom: 12 },
  packsLeft: { fontSize: 15, fontWeight: '700', color: '#000000', marginBottom: 8 },
  packRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8 },
  packName: { flex: 1, fontSize: 16, fontWeight: '600', color: '#000000' },
  packBuy: { minWidth: 120, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 999, backgroundColor: '#000000', alignItems: 'center' },
  error: { fontSize: 14, color: '#C62828', textAlign: 'center', marginTop: 4 },
  note: { fontSize: 13, color: '#888888', textAlign: 'center', marginTop: 8 },
});
