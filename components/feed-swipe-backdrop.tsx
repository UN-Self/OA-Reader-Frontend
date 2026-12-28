import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { SWIPE_COMMIT_DISTANCE } from '@/components/SwipeDeck';
import { usePalette } from '@/hooks/use-palette';

type FeedSwipeBackdropProps = {
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
};

// 反馈色只贴着触发方向的页面边缘铺开，短距离内椭圆弧渐隐到透明。
const EDGE_SPAN = 168;

export function FeedSwipeBackdrop({ dragX, dragY }: FeedSwipeBackdropProps) {
  const palette = usePalette();

  const leftStyle = useAnimatedStyle(() => {
    const dominance = Math.max(0, Math.min(1, (Math.abs(dragX.value) - Math.abs(dragY.value)) / 16));
    const progress = Math.max(0, Math.min(1, -dragX.value / SWIPE_COMMIT_DISTANCE));
    return { opacity: progress * dominance };
  });

  const rightStyle = useAnimatedStyle(() => {
    const dominance = Math.max(0, Math.min(1, (Math.abs(dragX.value) - Math.abs(dragY.value)) / 16));
    const progress = Math.max(0, Math.min(1, dragX.value / SWIPE_COMMIT_DISTANCE));
    return { opacity: progress * dominance };
  });

  const upStyle = useAnimatedStyle(() => {
    const dominance = Math.max(0, Math.min(1, (Math.abs(dragY.value) - Math.abs(dragX.value)) / 16));
    const progress = Math.max(0, Math.min(1, -dragY.value / SWIPE_COMMIT_DISTANCE));
    return { opacity: progress * dominance };
  });

  const downStyle = useAnimatedStyle(() => {
    const dominance = Math.max(0, Math.min(1, (Math.abs(dragY.value) - Math.abs(dragX.value)) / 16));
    const progress = Math.max(0, Math.min(1, dragY.value / SWIPE_COMMIT_DISTANCE));
    return { opacity: progress * dominance };
  });

  return (
    <View pointerEvents="none" style={styles.root}>
      <Animated.View style={[styles.layer, leftStyle]}>
        <Svg width={EDGE_SPAN} height="100%" style={styles.left}>
          <Defs>
            {/* 圆形基底半径 1，经矩阵映射为贴左边缘的椭圆：横向 168px，纵向覆盖页面并带弧度收束 */}
            <RadialGradient
              id="feedSwipeLeft"
              gradientUnits="objectBoundingBox"
              cx="0"
              cy="0"
              r="1"
              gradientTransform="matrix(1 0 0 0.85 0 0.5)"
            >
              <Stop offset="0" stopColor={palette.imperial500} stopOpacity={0.9} />
              <Stop offset="0.45" stopColor={palette.rose100} stopOpacity={0.55} />
              <Stop offset="1" stopColor={palette.rose100} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#feedSwipeLeft)" />
        </Svg>
      </Animated.View>

      <Animated.View style={[styles.layer, rightStyle]}>
        <Svg width={EDGE_SPAN} height="100%" style={styles.right}>
          <Defs>
            <RadialGradient
              id="feedSwipeRight"
              gradientUnits="objectBoundingBox"
              cx="0"
              cy="0"
              r="1"
              gradientTransform="matrix(1 0 0 0.85 1 0.5)"
            >
              <Stop offset="0" stopColor={palette.gold300} stopOpacity={0.9} />
              <Stop offset="0.45" stopColor={palette.gold400} stopOpacity={0.55} />
              <Stop offset="1" stopColor={palette.gold400} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#feedSwipeRight)" />
        </Svg>
      </Animated.View>

      <Animated.View style={[styles.layer, upStyle]}>
        <Svg width="100%" height={EDGE_SPAN} style={styles.top}>
          <Defs>
            <RadialGradient
              id="feedSwipeUp"
              gradientUnits="objectBoundingBox"
              cx="0"
              cy="0"
              r="1"
              gradientTransform="matrix(0.7 0 0 1 0.5 0)"
            >
              <Stop offset="0" stopColor={palette.stone300} stopOpacity={0.85} />
              <Stop offset="0.5" stopColor={palette.stone300} stopOpacity={0.45} />
              <Stop offset="1" stopColor={palette.stone300} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#feedSwipeUp)" />
        </Svg>
      </Animated.View>

      <Animated.View style={[styles.layer, downStyle]}>
        <Svg width="100%" height={EDGE_SPAN} style={styles.bottom}>
          <Defs>
            <RadialGradient
              id="feedSwipeDown"
              gradientUnits="objectBoundingBox"
              cx="0"
              cy="0"
              r="1"
              gradientTransform="matrix(0.7 0 0 1 0.5 1)"
            >
              <Stop offset="0" stopColor={palette.warm100} stopOpacity={0.9} />
              <Stop offset="0.5" stopColor={palette.gold300} stopOpacity={0.55} />
              <Stop offset="1" stopColor={palette.gold300} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#feedSwipeDown)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject },
  layer: { ...StyleSheet.absoluteFillObject },
  left: { position: 'absolute', left: 0, top: 0 },
  right: { position: 'absolute', right: 0, top: 0 },
  top: { position: 'absolute', left: 0, top: 0 },
  bottom: { position: 'absolute', left: 0, bottom: 0 },
});
