import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { usePalette } from '@/hooks/use-palette';
import { shadows } from '@/constants/shadows';
import type { FeedItem } from '@/services/feed';

export function FeedCard({
  item,
  actions,
  summaryLines,
}: {
  item: FeedItem;
  actions?: React.ReactNode;
  summaryLines?: number;
}) {
  const palette = usePalette();

  return (
    <LinearGradient colors={[palette.white, palette.cardTint]} style={[styles.card, { borderColor: palette.stone100 }]}>
      <View style={styles.meta}>
        <View style={[styles.unit, { backgroundColor: palette.gold50 }]}>
          <Text numberOfLines={1} style={[styles.unitText, { color: palette.gold600 }]}>{item.unit || '公告'}</Text>
        </View>
        <Text style={[styles.date, { color: palette.stone500 }]}>{item.published_on?.slice(0, 10) || '日期未知'}</Text>
      </View>
      <Text numberOfLines={3} style={[styles.title, { color: palette.stone900 }]}>{item.title}</Text>
      <View style={[styles.divider, { backgroundColor: palette.stone100 }]} />
      <Text numberOfLines={summaryLines} style={[styles.summary, { color: palette.stone700 }]}>{item.summary || '暂无摘要'}</Text>
      <View style={styles.footer}>
        {!!item.reason && <Text numberOfLines={1} style={[styles.reason, { color: palette.gold600 }]}>{item.reason}</Text>}
        {!!actions && <View style={styles.actions}>{actions}</View>}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, padding: 24, gap: 16, borderRadius: 28, borderWidth: 1, overflow: 'hidden', ...shadows.card },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  unit: { flexShrink: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  unitText: { fontSize: 12, fontWeight: '700' },
  date: { fontSize: 12, flexShrink: 0 },
  title: { fontSize: 23, lineHeight: 31, fontWeight: '800' },
  divider: { height: 1 },
  summary: { fontSize: 15, lineHeight: 24, flexShrink: 1 },
  footer: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12 },
  reason: { fontSize: 13, fontWeight: '700', flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 0 },
});
