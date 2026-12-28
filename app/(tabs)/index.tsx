import React, { useCallback, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { ActivityIndicator, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowClockwise } from '@/components/icons';

import { AmbientBackground } from '@/components/ambient-background';
import { ArticleDetailSheet } from '@/components/article-detail-sheet';
import { BottomDock } from '@/components/bottom-dock';
import { FeedCard } from '@/components/feed-card';
import { FeedList } from '@/components/feed-list';
import { FeedSwipeBackdrop } from '@/components/feed-swipe-backdrop';
import { FeedSwipeBadges } from '@/components/feed-swipe-badges';
import { SwipeDeck } from '@/components/SwipeDeck';
import { TopBar } from '@/components/top-bar';
import { getTabContentBottomPadding } from '@/constants/layout-metrics';
import { useArticleDetail } from '@/hooks/use-article-detail';
import { useAuthToken } from '@/hooks/use-auth-token';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useFeed } from '@/hooks/useFeed';
import { usePalette } from '@/hooks/use-palette';
import type { FeedItem } from '@/services/feed';
import { formatDateLabel } from '@/utils/date';

type FeedMode = 'cards' | 'list';
type FeedSwipeDirection = 'left' | 'right' | 'up';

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
  const [mode, setMode] = useState<FeedMode>('cards');
  const feedbackX = useSharedValue(0);
  const feedbackY = useSharedValue(0);
  const hasItems = feed.items.length > 0;
  const feedbackDisabled = feed.isReacting || feed.loading === 'refresh';
  const deckDisabled = feedbackDisabled || detail.sheetVisible;

  const handleSwipe = useCallback(
    (item: FeedItem, direction: FeedSwipeDirection) => {
      if (deckDisabled) return;
      void swipe(item, direction);
    },
    [deckDisabled, swipe]
  );

  const handleListSwipe = useCallback(
    (item: FeedItem, direction: FeedSwipeDirection) => {
      if (feedbackDisabled) return;
      void swipe(item, direction);
    },
    [feedbackDisabled, swipe]
  );

  const handleOpen = useCallback(
    (item: FeedItem) => {
      void openArticle(item);
    },
    [openArticle]
  );

  const renderCard = useCallback((item: FeedItem) => <FeedCard item={item} />, []);

  const refresh = useCallback(() => {
    refreshFeed();
  }, [refreshFeed]);

  const toggleMode = useCallback(() => {
    setMode((previous) => (previous === 'cards' ? 'list' : 'cards'));
  }, []);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.surface }]}>
      <StatusBar barStyle={colorScheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AmbientBackground variant="home" />
      <FeedSwipeBackdrop dragX={feedbackX} dragY={feedbackY} />
      <TopBar
        variant="explore"
        title="为你推荐"
        dateText={formatDateLabel()}
        actions={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="刷新推荐"
            disabled={deckDisabled}
            onPress={refresh}
            style={[styles.refreshButton, { backgroundColor: palette.white, borderColor: palette.stone100 }]}
          >
            <ArrowClockwise size={20} color={palette.stone600} weight="bold" />
          </Pressable>
        }
      />

      <View style={styles.content}>
        {hasItems ? (
          mode === 'cards' ? (
            <SwipeDeck
              items={feed.items}
              renderCard={renderCard}
              onSwipe={handleSwipe}
              onOpen={handleOpen}
              disabled={deckDisabled}
              feedbackX={feedbackX}
              feedbackY={feedbackY}
            />
          ) : (
            <FeedList
              items={feed.items}
              onOpen={handleOpen}
              onSwipe={handleListSwipe}
              disabled={feedbackDisabled}
            />
          )
        ) : (
          <View style={styles.empty}>
            {feed.loading || feed.isReacting || (feed.hasMore && !feed.error) ? (
              <>
                <ActivityIndicator color={palette.gold500} />
                <Text style={[styles.hint, { color: palette.stone500 }]}>正在加载推荐</Text>
              </>
            ) : (
              <>
                <Text style={[styles.emptyTitle, { color: palette.stone900 }]}>
                  {feed.error ? '推荐暂时不可用' : '你已看完当前推荐'}
                </Text>
                <Pressable
                  onPress={refresh}
                  accessibilityRole="button"
                  style={[styles.retry, { backgroundColor: palette.white }]}
                >
                  <Text style={{ color: palette.stone700 }}>
                    {feed.error ? '重新加载' : '刷新推荐'}
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        )}
        {!!feed.error && (
          <Text accessibilityRole="alert" style={[styles.hint, { color: palette.imperial600 }]}>
            {feed.error}
          </Text>
        )}
      </View>

      <FeedSwipeBadges dragX={feedbackX} dragY={feedbackY} />

      <BottomDock
        activeTab="oa"
        onOA={toggleMode}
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
  content: {
    flex: 1,
    minHeight: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: getTabContentBottomPadding(8),
    gap: 10,
  },
  hint: { fontSize: 12, textAlign: 'center' },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  retry: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 16 },
});
