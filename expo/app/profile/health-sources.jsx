// The Health information sources screen, reached from Settings (About). The Heart, Sleep, Resting HRV and Hydration detail pages do not show
// where their general information came from; this lists it, by page, with a link to each. The list is SOURCE_PAGES in lib/metricInfo.js.
import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { tokens } from '../../../theme/tokens';
import { INFO, SOURCES, SOURCE_PAGES } from '@/lib/metricInfo';

export default function HealthSources() {
  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/profile');
    }
  };

  // A phone with no browser to open the page in is not a reason to crash.
  const handleOpen = (url) => {
    Linking.openURL(url).catch(() => {});
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable testID="health-sources-back" style={styles.backButton} onPress={handleBack} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color="#000000" />
        </Pressable>
        <Text accessibilityRole="header" style={styles.headerTitle}>Health information sources</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        <Text testID="health-sources-intro" style={styles.subtitle}>
          The general information on the Heart, Sleep, Resting HRV and Hydration pages comes from the pages below. What those pages say about you
          comes from your own readings. None of it is medical advice.
        </Text>

        {SOURCE_PAGES.map((page) => (
          <View key={page.key} testID={`health-sources-${page.key}`} style={styles.pageBlock}>
            <Text style={styles.pageTitle}>{INFO[page.key].title}</Text>
            {page.sources.map((entry, i) => {
              const source = SOURCES[entry.id];
              return (
                <Pressable
                  key={entry.id}
                  testID={`health-source-${entry.id}`}
                  onPress={() => handleOpen(source.url)}
                  accessibilityRole="link"
                  accessibilityLabel={`${source.name}: ${source.title}. Opens in your browser`}
                  style={[styles.source, i === page.sources.length - 1 && styles.sourceLast]}
                >
                  <View style={styles.sourceText}>
                    <Text style={styles.sourceName}>{source.name}</Text>
                    <Text style={styles.sourceTitle}>{source.title}</Text>
                    <Text style={styles.sourceUse}>{entry.use}</Text>
                  </View>
                  <Ionicons name="open-outline" size={18} color="#666666" />
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 56,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F5F5',
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: tokens.typography?.fontBold || 'System',
    fontSize: 18,
    fontWeight: '800',
    color: '#000000',
  },
  placeholder: {
    width: 40,
  },
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
  },
  subtitle: {
    fontFamily: tokens.typography?.fontRegular || 'System',
    fontSize: 14,
    lineHeight: 20,
    color: '#666666',
    marginBottom: 24,
  },
  pageBlock: {
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#EEEEEE',
    borderRadius: 8,
    overflow: 'hidden',
  },
  pageTitle: {
    fontFamily: tokens.typography?.fontBold || 'System',
    fontSize: 15,
    fontWeight: '700',
    color: '#000000',
    padding: 16,
    backgroundColor: '#FAFAFA',
  },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  sourceLast: {
    borderBottomWidth: 0,
  },
  sourceText: {
    flex: 1,
    paddingRight: 12,
  },
  sourceName: {
    fontFamily: tokens.typography?.fontBold || 'System',
    fontSize: 14,
    fontWeight: '700',
    color: '#000000',
  },
  sourceTitle: {
    fontFamily: tokens.typography?.fontRegular || 'System',
    fontSize: 13,
    color: '#444444',
    marginTop: 2,
  },
  sourceUse: {
    fontFamily: tokens.typography?.fontRegular || 'System',
    fontSize: 12,
    lineHeight: 17,
    color: '#666666',
    marginTop: 4,
  },
});
