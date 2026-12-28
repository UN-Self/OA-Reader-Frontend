import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

const CARD_RADIUS = 28;
const PAN_ACTIVATION_DISTANCE = 8;
export const SWIPE_COMMIT_DISTANCE = 56;
const FLY_DURATION = 240;
const HINT_DELAY = 10_000;
const HINT_OFFSET = 18;
const SPRING_CONFIG = { damping: 18, stiffness: 220, mass: 0.8 };
const SWIPE_SPRING = { damping: 20, stiffness: 240, mass: 0.8 };
const MAX_VISIBLE_CARDS = 3;

type SwipeOutDirection = 'left' | 'right' | 'up';
type GestureDirection = SwipeOutDirection | 'down';

export type SwipeDeckProps<T extends { id: number }> = {
  items: readonly T[];
  renderCard: (item: T) => React.ReactNode;
  onSwipe: (item: T, direction: SwipeOutDirection) => void;
  onOpen: (item: T) => void;
  disabled?: boolean;
  feedbackX: SharedValue<number>;
  feedbackY: SharedValue<number>;
};

function getDirection(dx: number, dy: number): GestureDirection | null {
  'worklet';
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absY >= absX) {
    if (-dy >= SWIPE_COMMIT_DISTANCE) return 'up';
    if (dy >= SWIPE_COMMIT_DISTANCE) return 'down';
    return null;
  }
  if (absX >= SWIPE_COMMIT_DISTANCE) return dx < 0 ? 'left' : 'right';
  return null;
}

type CardLayerProps<T extends { id: number }> = {
  item: T;
  depthIndex: number;
  isActive: boolean;
  renderCard: (item: T) => React.ReactNode;
  disabled: boolean;
  feedbackX: SharedValue<number>;
  feedbackY: SharedValue<number>;
  onSwipe: (item: T, direction: SwipeOutDirection) => void;
  onOpen: (item: T) => void;
};

// 每张卡片按 item.id 持久挂载，用 depth 驱动后层到前层的平滑提升；
// 手势位移单独放在内层，避免飞出/拖动与 depth 形变互相覆盖。
function CardLayer<T extends { id: number }>({
  item,
  depthIndex,
  isActive,
  renderCard,
  disabled,
  feedbackX,
  feedbackY,
  onSwipe,
  onOpen,
}: CardLayerProps<T>) {
  const { width, height } = useWindowDimensions();
  const depth = useSharedValue(depthIndex);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const hintX = useSharedValue(0);
  const flying = useSharedValue(false);
  const mounted = useRef(true);
  const activeRef = useRef(isActive);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  activeRef.current = isActive;

  useEffect(() => {
    depth.value = withSpring(depthIndex, SPRING_CONFIG);
    return () => {
      cancelAnimation(depth);
    };
  }, [depth, depthIndex]);

  const clearHintTimer = useCallback(() => {
    if (hintTimer.current !== null) {
      clearTimeout(hintTimer.current);
      hintTimer.current = null;
    }
  }, []);

  const scheduleHint = useCallback(() => {
    clearHintTimer();
    if (disabled || !mounted.current) return;
    hintTimer.current = setTimeout(() => {
      hintTimer.current = null;
      if (disabled || !mounted.current) return;
      cancelAnimation(hintX);
      hintX.value = withSequence(
        withTiming(HINT_OFFSET, { duration: 260 }),
        withSpring(0, SPRING_CONFIG),
      );
    }, HINT_DELAY);
  }, [clearHintTimer, disabled, hintX]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearHintTimer();
      cancelAnimation(hintX);
      cancelAnimation(x);
      cancelAnimation(y);
      hintX.value = 0;
      if (activeRef.current) {
        feedbackX.value = withSpring(0, SWIPE_SPRING);
        feedbackY.value = withSpring(0, SWIPE_SPRING);
      }
    };
  }, [clearHintTimer, feedbackX, feedbackY, hintX, x, y]);

  useEffect(() => {
    if (!isActive) {
      clearHintTimer();
      cancelAnimation(hintX);
      cancelAnimation(x);
      cancelAnimation(y);
      hintX.value = 0;
      x.value = withSpring(0, SWIPE_SPRING);
      y.value = withSpring(0, SWIPE_SPRING);
      flying.value = false;
      return;
    }
    hintX.value = 0;
    scheduleHint();
    return () => {
      clearHintTimer();
      cancelAnimation(hintX);
      hintX.value = 0;
    };
  }, [clearHintTimer, flying, hintX, isActive, scheduleHint, x, y]);

  const startInteraction = useCallback(() => {
    clearHintTimer();
    cancelAnimation(hintX);
    hintX.value = withSpring(0, SPRING_CONFIG);
  }, [clearHintTimer, hintX]);

  const endInteraction = useCallback(() => {
    scheduleHint();
  }, [scheduleHint]);

  const finishSwipe = useCallback((next: SwipeOutDirection) => {
    onSwipe(item, next);
    // 如果反馈失败后同一卡片立即恢复，仍然需要回到初始位置。
    x.value = withSpring(0, SWIPE_SPRING);
    y.value = withSpring(0, SWIPE_SPRING);
    feedbackX.value = withSpring(0, SWIPE_SPRING);
    feedbackY.value = withSpring(0, SWIPE_SPRING);
    flying.value = false;
  }, [feedbackX, feedbackY, flying, item, onSwipe, x, y]);

  const openCard = useCallback(() => {
    onOpen(item);
  }, [item, onOpen]);

  const gesture = Gesture.Pan()
    .enabled(isActive && !disabled)
    .minDistance(PAN_ACTIVATION_DISTANCE)
    .onBegin(() => {
      runOnJS(startInteraction)();
    })
    .onUpdate((event) => {
      if (flying.value) return;
      x.value = event.translationX;
      y.value = event.translationY;
      feedbackX.value = event.translationX;
      feedbackY.value = event.translationY;
      cancelAnimation(hintX);
      hintX.value = 0;
    })
    .onEnd((event) => {
      if (flying.value) return;
      const dx = event.translationX;
      const dy = event.translationY;
      const next = getDirection(dx, dy);
      if (!next) return;
      if (next === 'down') {
        runOnJS(openCard)();
        x.value = withSpring(0, SWIPE_SPRING);
        y.value = withSpring(0, SWIPE_SPRING);
        feedbackX.value = withSpring(0, SWIPE_SPRING);
        feedbackY.value = withSpring(0, SWIPE_SPRING);
        return;
      }
      flying.value = true;
      feedbackX.value = withSpring(0, SWIPE_SPRING);
      feedbackY.value = withSpring(0, SWIPE_SPRING);
      const targetX = next === 'up' ? 0 : next === 'left' ? -width * 1.5 : width * 1.5;
      const targetY = next === 'up' ? -height * 1.5 : dy;
      const complete = (finished?: boolean) => {
        if (finished) {
          runOnJS(finishSwipe)(next);
        } else {
          flying.value = false;
          x.value = withSpring(0, SWIPE_SPRING);
          y.value = withSpring(0, SWIPE_SPRING);
        }
      };
      if (next === 'up') {
        x.value = withTiming(targetX, { duration: FLY_DURATION });
        y.value = withTiming(targetY, { duration: FLY_DURATION }, complete);
      } else {
        y.value = withTiming(targetY, { duration: FLY_DURATION });
        x.value = withTiming(targetX, { duration: FLY_DURATION }, complete);
      }
    })
    .onFinalize(() => {
      if (!flying.value) {
        x.value = withSpring(0, SWIPE_SPRING);
        y.value = withSpring(0, SWIPE_SPRING);
        feedbackX.value = withSpring(0, SWIPE_SPRING);
        feedbackY.value = withSpring(0, SWIPE_SPRING);
      }
      runOnJS(endInteraction)();
    });

  const depthStyle = useAnimatedStyle(() => {
    const d = depth.value;
    return {
      opacity: interpolate(d, [0, 1, 2], [1, 0.96, 0.9], 'clamp'),
      transform: [
        { translateY: interpolate(d, [0, 1, 2], [0, 8, 16], 'clamp') },
        { scale: interpolate(d, [0, 1, 2], [1, 0.96, 0.92], 'clamp') },
        { rotate: `${interpolate(d, [0, 1, 2], [0, 3, -4], 'clamp')}deg` },
      ],
    };
  });

  const positionStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value + hintX.value },
      { translateY: y.value },
      { rotate: `${Math.max(-12, Math.min(12, x.value / 24))}deg` },
    ],
  }));

  return (
    <Animated.View
      pointerEvents={isActive ? 'auto' : 'none'}
      accessibilityElementsHidden={!isActive}
      importantForAccessibility={isActive ? 'auto' : 'no-hide-descendants'}
      style={[styles.cardLayer, { zIndex: 30 - depthIndex * 10 }, depthStyle]}
    >
      <GestureDetector gesture={gesture} touchAction="none" userSelect="none">
        <Animated.View style={[styles.cardContent, positionStyle]}>
          {renderCard(item)}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

export function SwipeDeck<T extends { id: number }>({
  items, renderCard, onSwipe, onOpen, disabled = false, feedbackX, feedbackY,
}: SwipeDeckProps<T>) {
  const visibleItems = items.slice(0, MAX_VISIBLE_CARDS);
  if (!visibleItems.length) return null;

  // 根布局不再引入 gesture-handler（避免登录页/公共 chunk 加载）；只有这里用手势，直接在这里包根视图。
  return (
    <GestureHandlerRootView style={styles.deck}>
      {visibleItems.map((item, index) => (
        <CardLayer
          key={item.id}
          item={item}
          depthIndex={index}
          isActive={index === 0}
          renderCard={renderCard}
          disabled={disabled}
          feedbackX={feedbackX}
          feedbackY={feedbackY}
          onSwipe={onSwipe}
          onOpen={onOpen}
        />
      ))}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  deck: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', minHeight: 0 },
  cardLayer: { ...StyleSheet.absoluteFillObject, bottom: 14 },
  cardContent: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: CARD_RADIUS,
    overflow: 'hidden',
  },
});
