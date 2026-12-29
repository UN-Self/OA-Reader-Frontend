import React, { useCallback, useEffect, useRef, useState } from 'react';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  ActivityIndicator,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowClockwise } from '@/components/icons';

import { AmbientBackground } from '@/components/ambient-background';
import { ArticleDetailSheet } from '@/components/article-detail-sheet';
import { FeedCard } from '@/components/feed-card';
import { FeedList } from '@/components/feed-list';
import {
  FeedModeTransition,
  getFeedCardRect,
  type FeedCardRect,
} from '@/components/feed-mode-transition';
import { FeedSwipeBackdrop } from '@/components/feed-swipe-backdrop';
import { FeedSwipeBadges } from '@/components/feed-swipe-badges';
import { SwipeDeck } from '@/components/SwipeDeck';
import { TopBar } from '@/components/top-bar';
import { getTabContentBottomPadding } from '@/constants/layout-metrics';
import { useArticleDetail } from '@/hooks/use-article-detail';
import { useAuthToken } from '@/hooks/use-auth-token';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useFeed } from '@/hooks/useFeed';
import { useFeedMode, type FeedMode } from '@/hooks/use-feed-mode';
import { usePalette } from '@/hooks/use-palette';
import type { FeedItem } from '@/services/feed';
import { formatDateLabel } from '@/utils/date';

type FeedSwipeDirection = 'left' | 'right' | 'up';

const TRANSITION_DURATION = 380;
const OVERLAY_FADE_DELAY = 300;
const OVERLAY_FADE_DURATION = 160;
const MORPH_RADIUS = 20;

export default function HomeScreen() {
  const token = useAuthToken();
  if (!token) return null;
  return <FeedHome key={token} token={token} />;
}

function FeedHome({ token }: { token: string }) {
  const palette = usePalette();
  const colorScheme = useColorScheme() ?? 'light';
  const feed = useFeed(token);
  const detail = useArticleDetail(token);
  const { swipe, refresh: refreshFeed } = feed;
  const { openArticle } = detail;
  const { mode, setMode, registerToggleHandler } = useFeedMode();
  const feedbackX = useSharedValue(0);
  const feedbackY = useSharedValue(0);
  const hasItems = feed.items.length > 0;
  const feedbackDisabled = feed.isReacting || feed.loading === 'refresh';
  const deckDisabled = feedbackDisabled || detail.sheetVisible;

  const [overlayItem, setOverlayItem] = useState<FeedItem | null>(null);
  const overlayX = useSharedValue(0);
  const overlayY = useSharedValue(0);
  const overlayWidth = useSharedValue(0);
  const overlayHeight = useSharedValue(0);
  const overlayRadius = useSharedValue(0);
  const overlayOpacity = useSharedValue(0);
  const contentOpacity = useSharedValue(1);
  const stageSizeRef = useRef({ width: 0, height: 0 });
  const modeRef = useRef<FeedMode>(mode);
  const topItemRef = useRef<FeedItem | undefined>(feed.items[0]);
  const transitioningRef = useRef(false);
  const mountedRef = useRef(true);

  modeRef.current = mode;
  topItemRef.current = feed.items[0];

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      transitioningRef.current = false;
      cancelAnimation(overlayX);
      cancelAnimation(overlayY);
      cancelAnimation(overlayWidth);
      cancelAnimation(overlayHeight);
      cancelAnimation(overlayRadius);
      cancelAnimation(overlayOpacity);
      cancelAnimation(contentOpacity);
    };
  }, [
    contentOpacity,
    overlayHeight,
    overlayOpacity,
    overlayRadius,
    overlayWidth,
    overlayX,
    overlayY,
  ]);

  const contentStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
  }));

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

  const handleStageLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    stageSizeRef.current = { width, height };
  }, []);

  const finishTransition = useCallback(() => {
    transitioningRef.current = false;
    if (mountedRef.current) {
      setOverlayItem(null);
    }
  }, []);

  const handleToggleMode = useCallback(() => {
    if (transitioningRef.current) return;

    const fromMode = modeRef.current;
    const nextMode: FeedMode = fromMode === 'cards' ? 'list' : 'cards';
    const item = topItemRef.current;
    const stage = stageSizeRef.current;

    if (!item || stage.width <= 0 || stage.height <= 0) {
      contentOpacity.value = 1;
      setMode(nextMode);
      return;
    }

    const fromRect: FeedCardRect = getFeedCardRect(fromMode, stage.width, stage.height);
    const toRect: FeedCardRect = getFeedCardRect(nextMode, stage.width, stage.height);
    const timingConfig = {
      duration: TRANSITION_DURATION,
      easing: Easing.out(Easing.cubic),
    };

    transitioningRef.current = true;
    overlayX.value = fromRect.x;
    overlayY.value = fromRect.y;
    overlayWidth.value = fromRect.width;
    overlayHeight.value = fromRect.height;
    overlayRadius.value = fromRect.radius;
    overlayOpacity.value = 1;
    contentOpacity.value = 0;

    setOverlayItem(item);
    setMode(nextMode);

    overlayX.value = withTiming(toRect.x, timingConfig);
    overlayY.value = withTiming(toRect.y, timingConfig);
    overlayWidth.value = withTiming(toRect.width, timingConfig);
    overlayHeight.value = withTiming(toRect.height, timingConfig);
    overlayRadius.value = withSequence(
      withTiming(MORPH_RADIUS, {
        duration: TRANSITION_DURATION / 2,
        easing: Easing.inOut(Easing.quad),
      }),
      withTiming(toRect.radius, {
        duration: TRANSITION_DURATION / 2,
        easing: Easing.out(Easing.quad),
      })
    );
    contentOpacity.value = withTiming(1, {
      duration: 320,
      easing: Easing.out(Easing.quad),
    });
    overlayOpacity.value = withDelay(
      OVERLAY_FADE_DELAY,
      withTiming(
        0,
        { duration: OVERLAY_FADE_DURATION, easing: Easing.in(Easing.quad) },
        () => {
          runOnJS(finishTransition)();
        }
      )
    );
  }, [
    contentOpacity,
    finishTransition,
    overlayHeight,
    overlayOpacity,
    overlayRadius,
    overlayWidth,
    overlayX,
    overlayY,
    setMode,
  ]);

  useEffect(
    () => registerToggleHandler(handleToggleMode),
    [handleToggleMode, registerToggleHandler]
  );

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
        <View style={styles.stage} onLayout={handleStageLayout}>
          {hasItems ? (
            <Animated.View
              pointerEvents={overlayItem ? 'none' : 'auto'}
              style={[styles.modeLayer, contentStyle]}
            >
              {mode === 'cards' ? (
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
                  onLoadMore={feed.loadMore}
                  hasMore={feed.hasMore}
                  isLoadingMore={feed.loading === 'more'}
                  disabled={feedbackDisabled}
                />
              )}
            </Animated.View>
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
          {overlayItem ? (
            <FeedModeTransition
              item={overlayItem}
              x={overlayX}
              y={overlayY}
              width={overlayWidth}
              height={overlayHeight}
              radius={overlayRadius}
              opacity={overlayOpacity}
            />
          ) : null}
        </View>
        {!!feed.error && (
          <Text accessibilityRole="alert" style={[styles.hint, { color: palette.imperial600 }]}>
            {feed.error}
          </Text>
        )}
      </View>

      <FeedSwipeBadges dragX={feedbackX} dragY={feedbackY} />

      <ArticleDetailSheet
        visible={detail.sheetVisible}
        article={detail.activeArticle}
        detail={detail.activeDetail}
        isLoading={detail.isLoading}
        error={detail.error}
        onRetry={detail.retryDetail}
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
  stage: {
    flex: 1,
    minHeight: 0,
    position: 'relative',
  },
  modeLayer: {
    flex: 1,
    minHeight: 0,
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
