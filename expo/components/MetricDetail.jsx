// components/MetricDetail.jsx
//
// The body of a detail page (Heart, Sleep, Resting HRV, Hydration; app/health/[metric].jsx): the person's reading, a few facts about it,
// the last 7 or 28 days as a chart, what their own numbers say together ("For you"), the age table with their row marked, and the pages
// the facts came from. It only draws the page it is given (lib/metricDetail.js); every number and every sentence is made there, and the
// chart's numbers come from lib/dailyReadings.js.
import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import TrendChart from './TrendChart';
import { TREND_RANGES } from './HealthTrends';
import { INK, MID, QUIET, TONE_COLOR, TRACK, h } from './healthStyles';
import { trendSeries } from '../lib/dailyReadings';
import { localDateKey } from '../lib/localDate';

const CARD_PADDING = 16;
const DEFAULT_WIDTH = 300;

function Facts({ facts }) {
  if (!facts.length) return null;
  return (
    <View testID="metric-facts" style={h.card}>
      {facts.map((fact, i) => (
        <View key={fact.id} testID={`metric-fact-${fact.id}`} style={[styles.factRow, i === facts.length - 1 && styles.factRowLast]}>
          <View style={styles.factName}>
            <Text style={styles.factLabel}>{fact.label}</Text>
            {fact.hint ? <Text style={styles.factHint}>{fact.hint}</Text> : null}
          </View>
          <Text testID={`metric-fact-${fact.id}-value`} style={[styles.factValue, fact.tone ? { color: TONE_COLOR[fact.tone] || INK } : null]}>{fact.value}</Text>
        </View>
      ))}
    </View>
  );
}

function Trend({ trend, today }) {
  const [days, setDays] = useState(7);
  const [outer, setOuter] = useState(0);
  const width = outer > 0 ? Math.max(160, outer - CARD_PADDING * 2) : DEFAULT_WIDTH;
  return (
    <View testID="metric-trend-wrap" style={styles.trendWrap} onLayout={(e) => setOuter(Math.round(e.nativeEvent.layout.width))}>
      <View style={styles.switch}>
        {TREND_RANGES.map((range) => {
          const selected = range.days === days;
          return (
            <Pressable
              key={range.days}
              testID={`metric-range-${range.days}`}
              onPress={() => setDays(range.days)}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`Show the last ${range.label}`}
              accessibilityState={{ selected }}
              style={[styles.segment, selected ? styles.segmentOn : null]}
            >
              <Text style={[styles.segmentText, selected ? styles.segmentTextOn : null]}>{range.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <TrendChart
        testID="metric-trend"
        title={trend.title}
        series={trendSeries(trend.values, today, days)}
        unit={trend.unit}
        decimals={trend.decimals}
        emptyNoun={trend.emptyNoun}
        width={width}
      />
    </View>
  );
}

function Table({ section }) {
  const [first, ...rest] = section.columns;
  return (
    <View testID={`metric-table-${section.id}`} style={styles.table}>
      <View style={styles.tableRow}>
        <Text style={[styles.tableHead, styles.tableFirst]}>{first}</Text>
        {rest.map((column) => <Text key={column} style={[styles.tableHead, styles.tableCell]}>{column}</Text>)}
      </View>
      {section.rows.map((row, i) => (
        <View
          key={row.cells[0]}
          testID={`metric-${section.id}-row-${i}`}
          accessibilityState={{ selected: row.current }}
          style={[styles.tableRow, row.current ? styles.tableRowCurrent : null]}
        >
          <Text style={[styles.tableText, styles.tableFirst, row.current ? styles.tableTextCurrent : null]}>{row.cells[0]}</Text>
          {row.cells.slice(1).map((cell, j) => (
            <Text key={`${cell}-${j}`} style={[styles.tableText, styles.tableCell, row.current ? styles.tableTextCurrent : null]}>{cell}</Text>
          ))}
        </View>
      ))}
      {section.rows.some((row) => row.current) ? <Text style={styles.youNote}>The highlighted row is you.</Text> : null}
      {section.note ? <Text style={styles.sectionNote}>{section.note}</Text> : null}
    </View>
  );
}

function Section({ section }) {
  return (
    <View testID={`metric-section-${section.id}`} style={h.card}>
      <Text style={styles.sectionTitle}>{section.title}</Text>
      {section.by ? <Text style={styles.by}>{`From ${section.by.join(' and ')}`}</Text> : null}
      {section.intro ? <Text style={styles.body}>{section.intro}</Text> : null}
      <Table section={section} />
    </View>
  );
}

/** What the person's own numbers say together: a sentence each, with the sourced sentence that explains it underneath. */
function ForYou({ insights, emptyNote }) {
  return (
    <View testID="metric-for-you" style={h.card}>
      <Text style={styles.sectionTitle}>For you</Text>
      {insights.length === 0 ? <Text testID="metric-for-you-empty" style={styles.body}>{emptyNote}</Text> : null}
      {insights.map((item, i) => (
        <View key={item.id} testID={`metric-insight-${item.id}`} style={[styles.insight, i === insights.length - 1 && styles.insightLast]}>
          <View testID={`metric-insight-${item.id}-bar`} style={[styles.insightBar, { backgroundColor: TONE_COLOR[item.tone] || TRACK }]} />
          <View style={styles.insightBody}>
            <Text style={styles.insightText}>{item.text}</Text>
            {item.contexts.map((c) => (
              <Text key={c.text} testID={`metric-insight-${item.id}-context`} style={styles.insightContext}>{`${c.by}: ${c.text}`}</Text>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export default function MetricDetail({ page, today, onOpenSource }) {
  const day = today ?? localDateKey(new Date());
  return (
    <View testID={`metric-detail-${page.key}`}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title}>{page.title}</Text>
        {page.subtitle ? <Text testID="metric-subtitle" style={styles.subtitle}>{page.subtitle}</Text> : null}
      </View>

      <View testID="metric-hero" style={h.card}>
        <View style={styles.heroRow}>
          <Text testID="metric-hero-value" style={styles.heroValue}>{page.hero.value}</Text>
          {page.hero.unit ? <Text testID="metric-hero-unit" style={styles.heroUnit}>{page.hero.unit}</Text> : null}
        </View>
        <Text testID="metric-hero-caption" style={styles.heroCaption}>{page.hero.caption}</Text>
      </View>

      {page.notes.length ? (
        <View testID="metric-notes" style={styles.notes}>
          {page.notes.map((note) => <Text key={note} style={styles.note}>{note}</Text>)}
        </View>
      ) : null}

      <Facts facts={page.facts} />

      {page.trend ? <Trend trend={page.trend} today={day} /> : null}

      <ForYou insights={page.insights} emptyNote={page.insightsNote} />

      {page.sections.map((section) => <Section key={section.id} section={section} />)}

      {page.sources.length ? (
        <View testID="metric-sources" style={h.card}>
          <Text style={styles.sectionTitle}>Sources</Text>
          {page.sources.map((source) => (
            <Pressable
              key={source.key}
              testID={`metric-source-${source.key}`}
              onPress={() => onOpenSource?.(source.url)}
              accessibilityRole="link"
              accessibilityLabel={`${source.name}: ${source.title}. Opens in your browser`}
              hitSlop={4}
              style={styles.source}
            >
              <View style={styles.sourceText}>
                <Text style={styles.sourceName}>{source.name}</Text>
                <Text style={styles.sourceTitle}>{source.title}</Text>
              </View>
              <Ionicons name="open-outline" size={18} color={MID} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text testID="metric-disclaimer" style={styles.disclaimer}>{page.disclaimer}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 20, marginBottom: 12 },
  title: { fontSize: 24, fontWeight: '800', color: INK },
  subtitle: { fontSize: 13, fontWeight: '700', color: MID },
  heroRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  heroValue: { fontSize: 44, fontWeight: '800', color: INK },
  heroUnit: { fontSize: 16, fontWeight: '600', color: MID },
  heroCaption: { fontSize: 13, color: MID, marginTop: 4 },
  notes: { marginHorizontal: 20, marginBottom: 12, gap: 6 },
  note: { fontSize: 12, color: MID, lineHeight: 17 },
  factRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  factRowLast: { borderBottomWidth: 0 },
  factName: { flex: 1, paddingRight: 12 },
  factLabel: { fontSize: 14, fontWeight: '600', color: INK },
  factHint: { fontSize: 11, color: QUIET, marginTop: 2, lineHeight: 15 },
  factValue: { fontSize: 14, fontWeight: '700', color: INK, textAlign: 'right', maxWidth: '50%' },
  trendWrap: { marginHorizontal: 20, marginBottom: 0 },
  switch: { flexDirection: 'row', backgroundColor: '#F0F0F0', borderRadius: 12, padding: 3, marginBottom: 12 },
  segment: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: INK },
  segmentText: { fontSize: 14, fontWeight: '700', color: '#444444' },
  segmentTextOn: { color: '#FFFFFF' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: INK, marginBottom: 4 },
  by: { fontSize: 11, color: QUIET, marginBottom: 8 },
  body: { fontSize: 13, color: '#444444', lineHeight: 19, marginBottom: 8 },
  insight: { flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  insightLast: { borderBottomWidth: 0, paddingBottom: 0 },
  insightBar: { width: 4, borderRadius: 2 },
  insightBody: { flex: 1 },
  insightText: { fontSize: 14, color: INK, lineHeight: 20 },
  insightContext: { fontSize: 12, color: MID, lineHeight: 17, marginTop: 6 },
  table: { marginTop: 4 },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  tableRowCurrent: { backgroundColor: '#F2F2F2', borderRadius: 8 },
  tableHead: { fontSize: 11, fontWeight: '700', color: QUIET },
  tableFirst: { flex: 1.3 },
  tableCell: { flex: 1 },
  tableText: { fontSize: 13, color: '#444444' },
  tableTextCurrent: { fontWeight: '800', color: INK },
  youNote: { fontSize: 11, color: QUIET, marginTop: 8 },
  sectionNote: { fontSize: 11, color: QUIET, marginTop: 8 },
  source: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  sourceText: { flex: 1, paddingRight: 12 },
  sourceName: { fontSize: 14, fontWeight: '600', color: INK },
  sourceTitle: { fontSize: 12, color: MID, marginTop: 1 },
  disclaimer: { fontSize: 11, color: QUIET, lineHeight: 16, paddingHorizontal: 20, marginBottom: 8 },
});
