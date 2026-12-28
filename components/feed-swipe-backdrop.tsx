import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { SWIPE_COMMIT_DISTANCE } from '@/components/SwipeDeck';
import { usePalette } from '@/hooks/use-palette';

type FeedSwipeBackdropProps = {
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
};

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
        <LinearGradient
          colors={[palette.imperial500, palette.rose100]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>

      <Animated.View style={[styles.layer, rightStyle]}>
        <LinearGradient
          colors={[palette.gold300, palette.gold400]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>

      <Animated.View style={[styles.layer, upStyle, { backgroundColor: palette.stone300 }]} />

      <Animated.View style={[styles.layer, downStyle]}>
        <LinearGradient
          colors={[palette.warm100, palette.gold300]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject },
  layer: { ...StyleSheet.absoluteFillObject },
});
