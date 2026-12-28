import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { ArrowUp, ArrowUpRight, Check, X } from '@/components/icons';
import { SWIPE_COMMIT_DISTANCE } from '@/components/SwipeDeck';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/hooks/use-palette';

type FeedSwipeBadgesProps = {
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
};

const BADGE_SIZE = 48;
const BADGE_RADIUS = BADGE_SIZE / 2;
const ICON_SIZE = 24;
const WHITE = '#FFFFFF';
const GOLD_INK = '#2B211E';

function getReveal(value: number, otherAxis: number) {
  'worklet';
  const dominance = Math.max(0, Math.min(1, (Math.abs(value) - Math.abs(otherAxis)) / 16));
  const progress = Math.max(0, Math.min(1, value / SWIPE_COMMIT_DISTANCE));
  return progress * dominance;
}

// 贴页面边缘的圆形方向徽章：只跟拖动进度渐显，不拦截手势，也不进入卡片内部。
export function FeedSwipeBadges({ dragX, dragY }: FeedSwipeBadgesProps) {
  const palette = usePalette();
  const colorScheme = useColorScheme() ?? 'light';

  const leftStyle = useAnimatedStyle(() => {
    const reveal = getReveal(-dragX.value, dragY.value);
    return { opacity: reveal, transform: [{ scale: 0.72 + reveal * 0.28 }] };
  });

  const rightStyle = useAnimatedStyle(() => {
    const reveal = getReveal(dragX.value, dragY.value);
    return { opacity: reveal, transform: [{ scale: 0.72 + reveal * 0.28 }] };
  });

  const upStyle = useAnimatedStyle(() => {
    const reveal = getReveal(-dragY.value, dragX.value);
    return { opacity: reveal, transform: [{ scale: 0.72 + reveal * 0.28 }] };
  });

  const downStyle = useAnimatedStyle(() => {
    const reveal = getReveal(dragY.value, dragX.value);
    return { opacity: reveal, transform: [{ scale: 0.72 + reveal * 0.28 }] };
  });

  const badgeBase = {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_RADIUS,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  const upBackground = colorScheme === 'dark' ? palette.stone400 : palette.stone500;

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.root}
    >
      <View style={[styles.edge, styles.leftEdge]}>
        <Animated.View
          style={[
            badgeBase,
            { backgroundColor: palette.imperial500, shadowColor: palette.imperial500 },
            styles.badgeShadow,
            leftStyle,
          ]}
        >
          <X size={ICON_SIZE} color={WHITE} weight="bold" />
        </Animated.View>
      </View>

      <View style={[styles.edge, styles.rightEdge]}>
        <Animated.View
          style={[
            badgeBase,
            { backgroundColor: palette.gold400, shadowColor: palette.gold400 },
            styles.badgeShadow,
            rightStyle,
          ]}
        >
          <Check size={ICON_SIZE} color={GOLD_INK} weight="bold" />
        </Animated.View>
      </View>

      <View style={[styles.edge, styles.topEdge]}>
        <Animated.View
          style={[
            badgeBase,
            { backgroundColor: upBackground, shadowColor: upBackground },
            styles.badgeShadow,
            upStyle,
          ]}
        >
          <ArrowUp size={ICON_SIZE} color={WHITE} weight="bold" />
        </Animated.View>
      </View>

      <View style={[styles.edge, styles.bottomEdge]}>
        <Animated.View
          style={[
            badgeBase,
            { backgroundColor: palette.sky500, shadowColor: palette.sky500 },
            styles.badgeShadow,
            downStyle,
          ]}
        >
          <ArrowUpRight size={ICON_SIZE} color={WHITE} weight="bold" />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 5 },
  edge: { position: 'absolute' },
  leftEdge: { left: 10, top: 0, bottom: 0, justifyContent: 'center' },
  rightEdge: { right: 10, top: 0, bottom: 0, justifyContent: 'center' },
  topEdge: { top: 88, left: 0, right: 0, alignItems: 'center' },
  bottomEdge: { bottom: 88, left: 0, right: 0, alignItems: 'center' },
  badgeShadow: {
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
