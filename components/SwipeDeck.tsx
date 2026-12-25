import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import type { SwipeDirection } from '@/hooks/useFeed';

const PAN_ACTIVATION_DISTANCE = 8;
const DIRECTION_DISTANCE = 20;
const SWIPE_COMMIT_DISTANCE = 56;
const REFRESH_DISTANCE = 70;

type SwipeDeckProps<T extends { id: number }> = {
  items: readonly T[];
  renderCard: (item: T) => React.ReactNode;
  onSwipe: (item: T, direction: SwipeDirection) => void;
  onDragStateChange: (direction: SwipeDirection | null) => void;
  onRefresh: () => void;
  disabled?: boolean;
};

function getDirection(dx: number, dy: number): SwipeDirection | null {
  'worklet';
  const up = -dy;
  if (up > DIRECTION_DISTANCE && up >= Math.abs(dx)) {
    return up >= SWIPE_COMMIT_DISTANCE ? 'up' : null;
  }
  if (dy > REFRESH_DISTANCE && dy > Math.abs(dx)) return null;
  if (Math.abs(dx) < SWIPE_COMMIT_DISTANCE) return null;
  return dx < 0 ? 'left' : 'right';
}

type ActiveCardProps = {
  children: React.ReactNode;
  disabled: boolean;
  onSwipe: (direction: SwipeDirection) => void;
  onDragStateChange: (direction: SwipeDirection | null) => void;
  onRefresh: () => void;
};

function ActiveCard({ children, disabled, onSwipe, onDragStateChange, onRefresh }: ActiveCardProps) {
  const { width, height } = useWindowDimensions();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const direction = useSharedValue<SwipeDirection | null>(null);
  const flying = useSharedValue(false);

  const finishSwipe = (next: SwipeDirection) => {
    onDragStateChange(null);
    onSwipe(next);
    // 如果反馈失败后同一卡片立即恢复，仍然需要回到初始位置。
    x.value = withSpring(0);
    y.value = withSpring(0);
    flying.value = false;
    direction.value = null;
  };

  const gesture = Gesture.Pan()
    .enabled(!disabled)
    .minDistance(PAN_ACTIVATION_DISTANCE)
    .onUpdate((event) => {
      if (flying.value) return;
      x.value = event.translationX;
      y.value = event.translationY;
      const next = getDirection(event.translationX, event.translationY);
      if (next !== direction.value) {
        direction.value = next;
        runOnJS(onDragStateChange)(next);
      }
    })
    .onEnd((event) => {
      if (flying.value) return;
      const dx = event.translationX;
      const dy = event.translationY;
      if (dy > REFRESH_DISTANCE && dy > Math.abs(dx)) {
        runOnJS(onRefresh)();
        return;
      }
      const next = getDirection(dx, dy);
      if (!next) return;
      flying.value = true;
      const targetX = next === 'up' ? 0 : next === 'left' ? -width * 1.5 : width * 1.5;
      const targetY = next === 'up' ? -height * 1.5 : dy;
      const complete = (finished?: boolean) => {
        if (finished) {
          runOnJS(finishSwipe)(next);
        } else {
          flying.value = false;
          direction.value = null;
          x.value = withSpring(0);
          y.value = withSpring(0);
          runOnJS(onDragStateChange)(null);
        }
      };
      if (next === 'up') {
        x.value = withTiming(targetX, { duration: 200 });
        y.value = withTiming(targetY, { duration: 200 }, complete);
      } else {
        y.value = withTiming(targetY, { duration: 200 });
        x.value = withTiming(targetX, { duration: 200 }, complete);
      }
    })
    .onFinalize(() => {
      if (flying.value) return;
      x.value = withSpring(0);
      y.value = withSpring(0);
      direction.value = null;
      runOnJS(onDragStateChange)(null);
    });

  const positionStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { rotate: `${Math.max(-12, Math.min(12, x.value / 24))}deg` },
    ],
  }));

  return (
    <GestureDetector gesture={gesture} touchAction="none" userSelect="none">
      <Animated.View style={[styles.frontCard, positionStyle]}>{children}</Animated.View>
    </GestureDetector>
  );
}

export function SwipeDeck<T extends { id: number }>({
  items, renderCard, onSwipe, onDragStateChange, onRefresh, disabled = false,
}: SwipeDeckProps<T>) {
  const [active, next] = items;
  if (!active) return null;

  // 根布局不再引入 gesture-handler（避免登录页/公共 chunk 加载）；只有这里用手势，直接在这里包根视图。
  return (
    <GestureHandlerRootView style={styles.deck}>
      {next && (
        <View pointerEvents="none" style={styles.backCard} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {renderCard(next)}
        </View>
      )}
      <ActiveCard
        key={active.id}
        disabled={disabled}
        onSwipe={(direction) => onSwipe(active, direction)}
        onDragStateChange={onDragStateChange}
        onRefresh={onRefresh}
      >
        {renderCard(active)}
      </ActiveCard>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  deck: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', minHeight: 0 },
  backCard: { ...StyleSheet.absoluteFillObject, top: 14, transform: [{ scale: 0.96 }], opacity: 0.75 },
  frontCard: { ...StyleSheet.absoluteFillObject, bottom: 14 },
});
