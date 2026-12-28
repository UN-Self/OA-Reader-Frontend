import React from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { FeedCard } from '@/components/feed-card';
import type { FeedMode } from '@/hooks/use-feed-mode';
import type { FeedItem } from '@/services/feed';

export const FEED_CARD_MAX_WIDTH = 560;
export const FEED_CARD_RADIUS = 28;
const LIST_CARD_TOP = 4;
const LIST_CARD_HEIGHT = 360;
const DECK_CARD_BOTTOM = 14;

export type FeedCardRect = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
};

export function getFeedCardRect(
  mode: FeedMode,
  stageWidth: number,
  stageHeight: number
): FeedCardRect {
  const cardWidth = Math.min(FEED_CARD_MAX_WIDTH, Math.max(0, stageWidth));
  const x = Math.max(0, (stageWidth - cardWidth) / 2);

  if (mode === 'list') {
    return {
      x,
      y: LIST_CARD_TOP,
      width: cardWidth,
      height: LIST_CARD_HEIGHT,
      radius: FEED_CARD_RADIUS,
    };
  }

  return {
    x,
    y: 0,
    width: cardWidth,
    height: Math.max(0, stageHeight - DECK_CARD_BOTTOM),
    radius: FEED_CARD_RADIUS,
  };
}

type FeedModeTransitionProps = {
  item: FeedItem;
  x: SharedValue<number>;
  y: SharedValue<number>;
  width: SharedValue<number>;
  height: SharedValue<number>;
  radius: SharedValue<number>;
  opacity: SharedValue<number>;
};

export function FeedModeTransition({
  item,
  x,
  y,
  width,
  height,
  radius,
  opacity,
}: FeedModeTransitionProps) {
  const animatedStyle = useAnimatedStyle(() => ({
    left: x.value,
    top: y.value,
    width: width.value,
    height: height.value,
    borderRadius: radius.value,
    opacity: opacity.value,
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.overlay, animatedStyle]}>
      <FeedCard item={item} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    overflow: 'hidden',
    zIndex: 40,
  },
});
