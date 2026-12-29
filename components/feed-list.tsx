import React, { useCallback, useMemo, useRef } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View, type ViewToken } from 'react-native';

import { FeedCard } from '@/components/feed-card';
import { Heart, X } from '@/components/icons';
import type { Palette } from '@/constants/palette';
import { usePalette } from '@/hooks/use-palette';
import type { FeedItem } from '@/services/feed';

type FeedSwipeDirection = 'left' | 'right' | 'up';

type FeedListProps = {
  items: readonly FeedItem[];
  onOpen: (item: FeedItem) => void;
  onSwipe: (item: FeedItem, direction: FeedSwipeDirection) => void;
  onLoadMore?: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  disabled?: boolean;
};

const PREFETCH_REMAINING = 15;

export function FeedList({
  items,
  onOpen,
  onSwipe,
  onLoadMore,
  hasMore = false,
  isLoadingMore = false,
  disabled = false,
}: FeedListProps) {
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const itemsCountRef = useRef(items.length);
  const hasMoreRef = useRef(hasMore);
  const onLoadMoreRef = useRef(onLoadMore);
  itemsCountRef.current = items.length;
  hasMoreRef.current = hasMore;
  onLoadMoreRef.current = onLoadMore;

  const triggerLoadMore = useCallback(() => {
    if (hasMoreRef.current) {
      onLoadMoreRef.current?.();
    }
  }, []);

  const handleViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (!hasMoreRef.current) return;
      let lastIndex = -1;
      for (const token of viewableItems) {
        if (typeof token.index === 'number' && token.index > lastIndex) {
          lastIndex = token.index;
        }
      }
      if (lastIndex >= Math.max(0, itemsCountRef.current - PREFETCH_REMAINING)) {
        onLoadMoreRef.current?.();
      }
    }
  ).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 }).current;

  const renderItem = useCallback(
    ({ item }: { item: FeedItem }) => (
      <View style={styles.item}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`查看原文：${item.title}`}
          onPress={() => onOpen(item)}
          style={({ pressed }) => [styles.cardFrame, pressed && styles.cardFramePressed]}
        >
          <FeedCard
            item={item}
            summaryLines={3}
            actions={
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="不感兴趣"
                  disabled={disabled}
                  onPress={(event) => {
                    event.stopPropagation();
                    onSwipe(item, 'left');
                  }}
                  style={({ pressed }) => [
                    styles.action,
                    { backgroundColor: palette.imperial50 },
                    (pressed || disabled) && styles.actionPressed,
                  ]}
                >
                  <X size={18} color={palette.imperial600} weight="bold" />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="感兴趣"
                  disabled={disabled}
                  onPress={(event) => {
                    event.stopPropagation();
                    onSwipe(item, 'right');
                  }}
                  style={({ pressed }) => [
                    styles.action,
                    { backgroundColor: palette.gold50 },
                    (pressed || disabled) && styles.actionPressed,
                  ]}
                >
                  <Heart size={18} color={palette.gold600} weight="bold" />
                </Pressable>
              </>
            }
          />
        </Pressable>
      </View>
    ),
    [disabled, onOpen, onSwipe, palette, styles]
  );

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderItem}
      showsVerticalScrollIndicator={false}
      style={styles.list}
      contentContainerStyle={styles.listContent}
      onViewableItemsChanged={handleViewableItemsChanged}
      viewabilityConfig={viewabilityConfig}
      onEndReached={triggerLoadMore}
      onEndReachedThreshold={0.3}
      ListFooterComponent={
        isLoadingMore ? (
          <View style={styles.footerLoading}>
            <ActivityIndicator size="small" color={palette.gold400} />
          </View>
        ) : null
      }
    />
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    list: {
      flex: 1,
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
    },
    listContent: {
      paddingTop: 4,
      paddingBottom: 4,
      gap: 18,
    },
    item: {},
    cardFrame: {
      height: 360,
    },
    cardFramePressed: {
      opacity: 0.92,
    },
    action: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionPressed: {
      opacity: 0.6,
      transform: [{ scale: 0.96 }],
    },
    footerLoading: {
      paddingVertical: 16,
      alignItems: 'center',
    },
  });
}
