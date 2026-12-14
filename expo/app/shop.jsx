import React from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, Platform, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import ZownLogo from '@/components/ZownLogo';



const { width: SCREEN_W } = Dimensions.get('window');
const GRID_CARD_W = (SCREEN_W - 52) / 2;

/* ââ Data ââ */

const CATEGORIES = ['All', 'Apparel', 'Footwear', 'Equipment', 'Accessories', 'Supplements', 'Tech'];

const NEW_ARRIVALS = [
  { id: 'p1', brand: 'ZOWN', name: 'Performance Tee', price: '$45', icon: 'shirt-outline' },
  { id: 'p2', brand: 'ZOWN', name: 'Training Shorts', price: '$55', icon: 'fitness-outline' },
  { id: 'p3', brand: 'Nike', name: 'Air Zoom Pegasus', price: '$130', icon: 'footsteps-outline' },
  { id: 'p4', brand: 'ZOWN', name: 'Gym Duffle Bag', price: '$80', icon: 'bag-outline' },
  { id: 'p5', brand: 'Under Armour', name: 'Compression Leggings', price: '$65', icon: 'body-outline' },
];

const LOOKS = [
  { id: 'l1', label: 'Gym Ready', icon: 'barbell-outline' },
  { id: 'l2', label: 'Street Style', icon: 'walk-outline' },
  { id: 'l3', label: 'Run Club', icon: 'fitness-outline' },
  { id: 'l4', label: 'Recovery', icon: 'bed-outline' },
];

const TRENDING = [
  { id: 't1', brand: 'Theragun', name: 'Mini Massage Gun', price: '$199', icon: 'pulse-outline' },
  { id: 't2', brand: 'WHOOP', name: '4.0 Band', price: '$30/mo', icon: 'watch-outline' },
  { id: 't3', brand: 'Hydro Flask', name: '32oz Water Bottle', price: '$45', icon: 'water-outline' },
  { id: 't4', brand: 'ZOWN', name: 'Resistance Bands Set', price: '$35', icon: 'barbell-outline' },
  { id: 't5', brand: 'Beats', name: 'Fit Pro Earbuds', price: '$200', icon: 'headset-outline' },
];

const RECENT = [
  { id: 'rv1', price: '$45', icon: 'shirt-outline' },
  { id: 'rv2', price: '$130', icon: 'footsteps-outline' },
  { id: 'rv3', price: '$199', icon: 'pulse-outline' },
  { id: 'rv4', price: '$55', icon: 'fitness-outline' },
];

/* ââ Section header ââ */

function SectionHeader({ title }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

/* ââ Product card ââ */

function ProductCard({ item }) {
  return (
    <View style={styles.productCard}>
      <View style={styles.productImage}>
        <Ionicons name={item.icon} size={32} color="#999" />
      </View>
      <Text style={styles.productBrand}>{item.brand}</Text>
      <Text style={styles.productName}>{item.name}</Text>
      <Text style={styles.productPrice}>{item.price}</Text>
    </View>
  );
}

/* ââ Look card ââ */

function LookCard({ item }) {
  return (
    <View style={[styles.lookCard, { width: GRID_CARD_W }]}>
      <View style={styles.lookImage}>
        <Ionicons name={item.icon} size={32} color="#999" />
        <View style={styles.lookOverlay}>
          <Text style={styles.lookLabel}>{item.label}</Text>
        </View>
      </View>
    </View>
  );
}

/* ââ Main screen ââ */

export default function ShopScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Logo */}
        <ZownLogo />

        {/* Header row */}
        <View style={styles.headerRow}>
          <Text style={styles.pageTitle}>Shop</Text>
          <View style={styles.soonPill}><Text style={styles.soonPillText}>Coming soon</Text></View>
        </View>

        {/* Nothing here can be bought or opened yet: the items are samples, so none of the cards or labels is a button. The one exception is the Digital Try-On banner below. */}
        <View style={styles.notice}>
          <Text style={styles.noticeText}>The Shop is coming soon. This is a preview of how it will look, with sample items. Nothing here can be bought yet.</Text>
        </View>

        {/* Digital try-on banner: the one thing on this screen that works. It opens the real Try-On (app/shop/try-on.jsx), which fits a garment to the person's own 3D body. */}
        <Pressable style={styles.tryOnBanner} onPress={() => router.push('/shop/try-on')} accessibilityRole="button" accessibilityLabel="Digital Try-On. See how gear fits your 3D body.">
          <View style={styles.tryOnLeft}>
            <Text style={styles.tryOnTitle}>Digital Try-On</Text>
            <Text style={styles.tryOnSub}>See how gear fits your 3D body</Text>
            <View style={styles.tryOnBtn}><Text style={styles.tryOnBtnText}>Try it on</Text></View>
          </View>
          <Ionicons name="body-outline" size={60} color="rgba(255,255,255,0.3)" />
        </Pressable>

        {/* Category scroll */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScroll}>
          {CATEGORIES.map((c) => (
            <View key={c} style={[styles.catPill, c === 'All' && styles.catPillActive]}>
              <Text style={[styles.catPillText, c === 'All' && styles.catPillTextActive]}>{c}</Text>
            </View>
          ))}
        </ScrollView>

        {/* New arrivals */}
        <SectionHeader title="New Arrivals" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
          {NEW_ARRIVALS.map((item) => <ProductCard key={item.id} item={item} />)}
        </ScrollView>

        {/* Shop by look */}
        <SectionHeader title="Shop by Look" />
        <View style={styles.lookGrid}>
          {LOOKS.map((item) => <LookCard key={item.id} item={item} />)}
        </View>

        {/* Trending now */}
        <SectionHeader title="Trending Now" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
          {TRENDING.map((item) => <ProductCard key={item.id} item={item} />)}
        </ScrollView>

        {/* Rewards banner */}
        <View style={styles.rewardsBanner}>
          <View style={styles.rewardsIcon}><Ionicons name="star" size={22} color="#FFD700" /></View>
          <View style={styles.rewardsText}>
            <Text style={styles.rewardsTitle}>ZOWN Rewards</Text>
            <Text style={styles.rewardsSub}>Coming soon: earn XP on purchases and unlock exclusive gear</Text>
          </View>
        </View>

        {/* Recently viewed */}
        <SectionHeader title="Recently Viewed" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
          {RECENT.map((item) => (
            <View key={item.id} style={styles.recentCard}>
              <View style={styles.recentImage}><Ionicons name={item.icon} size={22} color="#999" /></View>
              <Text style={styles.recentPrice}>{item.price}</Text>
            </View>
          ))}
        </ScrollView>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ââ Styles ââ */

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 100 },

  /* Header */
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 16 },
  pageTitle: { fontSize: 24, fontWeight: '800', color: '#000' },
  soonPill: { backgroundColor: '#000', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 },
  soonPillText: { fontSize: 12, fontWeight: '700', color: '#FFF' },
  notice: { marginHorizontal: 20, marginBottom: 20, borderRadius: 14, backgroundColor: '#F5F5F5', padding: 14 },
  noticeText: { fontSize: 13, color: '#444', lineHeight: 19 },

  /* Digital try-on */
  tryOnBanner: { marginHorizontal: 20, borderRadius: 16, overflow: 'hidden', marginBottom: 20, backgroundColor: '#111', padding: 20, height: 140, flexDirection: 'row', alignItems: 'center' },
  tryOnLeft: { flex: 1 },
  tryOnTitle: { fontSize: 18, fontWeight: '800', color: '#FFF' },
  tryOnSub: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 4 },
  tryOnBtn: { backgroundColor: '#FFF', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 16, marginTop: 12, alignSelf: 'flex-start' },
  tryOnBtnText: { fontSize: 12, fontWeight: '700', color: '#000' },

  /* Category */
  catScroll: { paddingLeft: 20, paddingRight: 6, marginBottom: 20 },
  catPill: { backgroundColor: '#F0F0F0', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 16, marginRight: 8 },
  catPillActive: { backgroundColor: '#000' },
  catPillText: { fontSize: 13, fontWeight: '700', color: '#333' },
  catPillTextActive: { color: '#FFF' },

  /* Section */
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#000' },

  /* Carousel */
  carousel: { paddingLeft: 20, paddingRight: 6, marginBottom: 24 },

  /* Product card */
  productCard: { width: 160, marginRight: 14 },
  productImage: {
    height: 200, borderRadius: 14, backgroundColor: '#F0F0F0',
    justifyContent: 'center', alignItems: 'center', position: 'relative',
  },
  productBrand: { fontSize: 11, color: '#999', marginTop: 8, textTransform: 'uppercase' },
  productName: { fontSize: 14, fontWeight: '600', color: '#000', marginTop: 2 },
  productPrice: { fontSize: 14, fontWeight: '700', color: '#000', marginTop: 2 },

  /* Look grid */
  lookGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20, marginBottom: 24 },
  lookCard: { marginBottom: 0 },
  lookImage: { height: 180, borderRadius: 14, backgroundColor: '#E8E8E8', justifyContent: 'center', alignItems: 'center', position: 'relative', overflow: 'hidden' },
  lookOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 10, backgroundColor: 'rgba(0,0,0,0.6)', borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  lookLabel: { fontSize: 13, fontWeight: '700', color: '#FFF' },

  /* Rewards */
  rewardsBanner: { marginHorizontal: 20, borderRadius: 16, backgroundColor: '#F5F5F5', padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 },
  rewardsIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
  rewardsText: { flex: 1 },
  rewardsTitle: { fontSize: 15, fontWeight: '700', color: '#000' },
  rewardsSub: { fontSize: 12, color: '#666', marginTop: 2 },

  /* Recent */
  recentCard: { width: 100, marginRight: 12 },
  recentImage: { height: 100, borderRadius: 10, backgroundColor: '#F0F0F0', justifyContent: 'center', alignItems: 'center' },
  recentPrice: { fontSize: 12, fontWeight: '600', color: '#000', marginTop: 4 },
});
