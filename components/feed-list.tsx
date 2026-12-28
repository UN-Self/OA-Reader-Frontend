import React, { useCallback, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { FeedCard } from '@/components/feed-card';
import { ArrowUp, Heart, X } from '@/components/icons';
import type { Palette } from '@/constants/palette';
import { usePalette } from '@/hooks/use-palette';
import type { FeedItem } from '@/services/feed';

type FeedSwipeDirection = 'left' | 'right' | 'up';

type FeedListProps = {
  items: readonly FeedItem[];
  onOpen: (item: FeedItem) => void;
  onSwipe: (item: FeedItem, direction: FeedSwipeDirection) => void;
  disabled?: boolean;
};

export function FeedList({ items, onOpen, onSwipe, disabled = false }: FeedListProps) {
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);

  const renderItem = useCallback(
    ({ item }: { item: FeedItem }) => (
      <View style={styles.item}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`查看原文：${item.title}`}
          onPress={() => onOpen(item)}
          style={({ pressed }) => [styles.cardFrame, pressed && styles.cardFramePressed]}
        >
          <FeedCard item={item} />
        </Pressable>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="不感兴趣"
            disabled={disabled}
            onPress={() => onSwipe(item, 'left')}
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
            accessibilityLabel="跳过"
            disabled={disabled}
            onPress={() => onSwipe(item, 'up')}
            style={({ pressed }) => [
              styles.action,
              { backgroundColor: palette.stone100 },
              (pressed || disabled) && styles.actionPressed,
            ]}
          >
            <ArrowUp size={18} color={palette.stone600} weight="bold" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="感兴趣"
            disabled={disabled}
            onPress={() => onSwipe(item, 'right')}
            style={({ pressed }) => [
              styles.action,
              { backgroundColor: palette.gold50 },
              (pressed || disabled) && styles.actionPressed,
            ]}
          >
            <Heart size={18} color={palette.gold600} weight="bold" />
          </Pressable>
        </View>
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
    item: {
      gap: 10,
    },
    cardFrame: {
      height: 360,
    },
    cardFramePressed: {
      opacity: 0.92,
    },
    actions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 6,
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
  });
}
