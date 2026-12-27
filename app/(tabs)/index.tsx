import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowClockwise, ArrowUp, Heart, X } from '@/components/icons';

import { AmbientBackground } from '@/components/ambient-background';
import { ArticleDetailSheet } from '@/components/article-detail-sheet';
import { BottomDock } from '@/components/bottom-dock';
import { FeedCard } from '@/components/feed-card';
import { SwipeDeck } from '@/components/SwipeDeck';
import { TopBar } from '@/components/top-bar';
import { getTabContentBottomPadding } from '@/constants/layout-metrics';
import { useArticleDetail } from '@/hooks/use-article-detail';
import { useAuthToken } from '@/hooks/use-auth-token';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useFeed, type SwipeDirection } from '@/hooks/useFeed';
import { usePalette } from '@/hooks/use-palette';
import type { FeedItem } from '@/services/feed';
import { formatDateLabel } from '@/utils/date';

export default function HomeScreen() {
  const token = useAuthToken();
  if (!token) return null;
  return <FeedHome key={token} token={token} />;
}

function FeedHome({ token }: { token: string }) {
  const router = useRouter();
  const palette = usePalette();
  const colorScheme = useColorScheme() ?? 'light';
  const feed = useFeed(token);
  const detail = useArticleDetail(token);
  const { swipe, refresh: refreshFeed } = feed;
  const { openArticle } = detail;
  const [dragDirection, setDragDirection] = useState<SwipeDirection | null>(null);
  const activeItem = feed.items[0];
  const disabled = feed.isReacting || feed.loading === 'refresh' || detail.sheetVisible;

  const handleSwipe = useCallback((item: FeedItem, direction: SwipeDirection) => {
    if (disabled || activeItem?.id !== item.id) return;
    if (direction === 'up') void openArticle(item);
    void swipe(item, direction);
  }, [activeItem, disabled, openArticle, swipe]);

  const refresh = useCallback(() => {
    setDragDirection(null);
    refreshFeed();
  }, [refreshFeed]);

  const action = (direction: SwipeDirection) => {
    if (activeItem) handleSwipe(activeItem, direction);
  };

  const directionLabel = dragDirection === 'left' ? '不感兴趣'
    : dragDirection === 'right' ? '感兴趣'
    : dragDirection === 'up' ? '查看原文'
    : '';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.surface }]}>
      <StatusBar barStyle={colorScheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AmbientBackground variant="home" />
      <TopBar
        variant="explore"
        title="为你推荐"
        dateText={formatDateLabel()}
        actions={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="刷新推荐"
            disabled={disabled || dragDirection !== null}
            onPress={refresh}
            style={[styles.refreshButton, { backgroundColor: palette.white, borderColor: palette.stone100 }]}
          >
            <ArrowClockwise size={20} color={palette.stone600} weight="bold" />
          </Pressable>
        }
      />

      <View style={styles.content}>
        {activeItem ? (
          <>
            {dragDirection !== null && (
              <Text style={[styles.hint, { color: palette.stone500 }]}>{directionLabel}</Text>
            )}
            <SwipeDeck
              items={feed.items}
              renderCard={(item) => <FeedCard item={item} />}
              onSwipe={handleSwipe}
              onDragStateChange={setDragDirection}
              onRefresh={refresh}
              disabled={disabled}
            />
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="不感兴趣"
                disabled={disabled || dragDirection !== null}
                onPress={() => action('left')}
                style={[styles.action, { backgroundColor: palette.imperial50 }]}
              >
                <X size={24} color={palette.imperial600} weight="bold" />
                <Text style={[styles.actionText, { color: palette.imperial600 }]}>不感兴趣</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="查看原文"
                disabled={disabled || dragDirection !== null}
                onPress={() => action('up')}
                style={[styles.action, { backgroundColor: palette.stone100 }]}
              >
                <ArrowUp size={24} color={palette.stone600} weight="bold" />
                <Text style={[styles.actionText, { color: palette.stone600 }]}>查看原文</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="感兴趣"
                disabled={disabled || dragDirection !== null}
                onPress={() => action('right')}
                style={[styles.action, { backgroundColor: palette.gold50 }]}
              >
                <Heart size={24} color={palette.gold600} weight="bold" />
                <Text style={[styles.actionText, { color: palette.gold600 }]}>感兴趣</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={styles.empty}>
            {feed.loading || feed.isReacting || (feed.hasMore && !feed.error) ? (
              <>
                <ActivityIndicator color={palette.gold500} />
                <Text style={[styles.hint, { color: palette.stone500 }]}>正在加载推荐</Text>
              </>
            ) : (
              <>
                <Text style={[styles.emptyTitle, { color: palette.stone900 }]}>{feed.error ? '推荐暂时不可用' : '你已看完当前推荐'}</Text>
                <Pressable onPress={refresh} accessibilityRole="button" style={[styles.retry, { backgroundColor: palette.white }]}>
                  <Text style={{ color: palette.stone700 }}>{feed.error ? '重新加载' : '刷新推荐'}</Text>
                </Pressable>
              </>
            )}
          </View>
        )}
        {!!feed.error && <Text accessibilityRole="alert" style={[styles.hint, { color: palette.imperial600 }]}>{feed.error}</Text>}
      </View>

      <BottomDock
        activeTab="home"
        onHome={() => undefined}
        onAll={() => router.navigate('/(tabs)/all')}
        onSettings={() => router.navigate('/(tabs)/settings')}
      />
      <ArticleDetailSheet
        visible={detail.sheetVisible}
        article={detail.activeArticle}
        detail={detail.activeDetail}
        onClose={detail.closeArticle}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flex: 1, minHeight: 0, paddingHorizontal: 20, paddingTop: 12, paddingBottom: getTabContentBottomPadding(8), gap: 10 },
  hint: { fontSize: 12, textAlign: 'center' },
  refreshButton: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  action: { flex: 1, maxWidth: 130, borderRadius: 16, paddingVertical: 10, alignItems: 'center', gap: 4 },
  actionText: { fontSize: 12, fontWeight: '700' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  retry: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 16 },
});
