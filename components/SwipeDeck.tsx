import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { ArrowDown, ArrowUp, CaretLeft, CaretRight } from '@/components/icons';
import { usePalette } from '@/hooks/use-palette';
import { shadows } from '@/constants/shadows';
import type { Palette } from '@/constants/palette';

const CARD_RADIUS = 28;
const PAN_ACTIVATION_DISTANCE = 8;
const SWIPE_COMMIT_DISTANCE = 56;
const FLY_DURATION = 240;
const HINT_DELAY = 10_000;
const HINT_OFFSET = 18;
const SPRING_CONFIG = { damping: 18, stiffness: 220, mass: 0.8 };
const SWIPE_SPRING = { damping: 20, stiffness: 240, mass: 0.8 };

type SwipeOutDirection = 'left' | 'right' | 'up';
type GestureDirection = SwipeOutDirection | 'down';

export type SwipeDeckProps<T extends { id: number }> = {
  items: readonly T[];
  renderCard: (item: T) => React.ReactNode;
  onSwipe: (item: T, direction: SwipeOutDirection) => void;
  onOpen: (item: T) => void;
  disabled?: boolean;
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

function transparent(hex: string) {
  return `${hex}00`;
}

type ActiveCardProps = {
  children: React.ReactNode;
  palette: Palette;
  disabled: boolean;
  onSwipe: (direction: SwipeOutDirection) => void;
  onOpen: () => void;
};

function ActiveCard({ children, palette, disabled, onSwipe, onOpen }: ActiveCardProps) {
  const { width, height } = useWindowDimensions();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const hintX = useSharedValue(0);
  const flying = useSharedValue(false);
  const mounted = useRef(true);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    hintX.value = 0;
    scheduleHint();
    return () => {
      mounted.current = false;
      clearHintTimer();
      cancelAnimation(hintX);
      hintX.value = 0;
    };
  }, [clearHintTimer, hintX, scheduleHint]);

  const startInteraction = useCallback(() => {
    clearHintTimer();
    cancelAnimation(hintX);
    hintX.value = withSpring(0, SPRING_CONFIG);
  }, [clearHintTimer, hintX]);

  const endInteraction = useCallback(() => {
    scheduleHint();
  }, [scheduleHint]);

  const finishSwipe = useCallback((next: SwipeOutDirection) => {
    onSwipe(next);
    // 如果反馈失败后同一卡片立即恢复，仍然需要回到初始位置。
    x.value = withSpring(0, SWIPE_SPRING);
    y.value = withSpring(0, SWIPE_SPRING);
    flying.value = false;
  }, [flying, onSwipe, x, y]);

  const openCard = useCallback(() => {
    onOpen();
  }, [onOpen]);

  const gesture = Gesture.Pan()
    .enabled(!disabled)
    .minDistance(PAN_ACTIVATION_DISTANCE)
    .onBegin(() => {
      runOnJS(startInteraction)();
    })
    .onUpdate((event) => {
      if (flying.value) return;
      x.value = event.translationX;
      y.value = event.translationY;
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
        return;
      }
      flying.value = true;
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
      }
      runOnJS(endInteraction)();
    });

  const positionStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value + hintX.value },
      { translateY: y.value },
      { rotate: `${Math.max(-12, Math.min(12, x.value / 24))}deg` },
    ],
  }));

  const leftFeedbackStyle = useAnimatedStyle(() => {
    const dominance = Math.max(0, Math.min(1, (Math.abs(x.value) - Math.abs(y.value)) / 16));
    const progress = Math.max(0, Math.min(1, -x.value / SWIPE_COMMIT_DISTANCE));
    return { opacity: progress * dominance };
  });

  const rightFeedbackStyle = useAnimatedStyle(() => {
    const dominance = Math.max(0, Math.min(1, (Math.abs(x.value) - Math.abs(y.value)) / 16));
    const progress = Math.max(0, Math.min(1, x.value / SWIPE_COMMIT_DISTANCE));
    return { opacity: progress * dominance };
  });

  const upFeedbackStyle = useAnimatedStyle(() => {
    const dominance = Math.max(0, Math.min(1, (Math.abs(y.value) - Math.abs(x.value)) / 16));
    const progress = Math.max(0, Math.min(1, -y.value / SWIPE_COMMIT_DISTANCE));
    return { opacity: progress * dominance };
  });

  const downFeedbackStyle = useAnimatedStyle(() => {
    const dominance = Math.max(0, Math.min(1, (Math.abs(y.value) - Math.abs(x.value)) / 16));
    const progress = Math.max(0, Math.min(1, y.value / SWIPE_COMMIT_DISTANCE));
    return { opacity: progress * dominance };
  });

  return (
    <GestureDetector gesture={gesture} touchAction="none" userSelect="none">
      <Animated.View style={[styles.frontCard, positionStyle]}>
        {children}

        <Animated.View pointerEvents="none" style={[styles.overlay, leftFeedbackStyle]}>
          <LinearGradient
            colors={[palette.rose100, transparent(palette.rose100)]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.leftBand]}
          />
          <View style={[styles.edgeLineLeft, { backgroundColor: palette.imperial500 }]} />
          <View style={[styles.leftArrowWrap]}>
            <View style={[styles.arrowBadge, { backgroundColor: palette.imperial500 }]}>
              <CaretLeft size={26} color={palette.white} weight="bold" />
            </View>
          </View>
        </Animated.View>

        <Animated.View pointerEvents="none" style={[styles.overlay, rightFeedbackStyle]}>
          <LinearGradient
            colors={[transparent(palette.gold300), palette.gold300]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.rightBand]}
          />
          <View style={[styles.edgeLineRight, { backgroundColor: palette.gold400 }]} />
          <View style={[styles.rightArrowWrap]}>
            <View style={[styles.arrowBadge, { backgroundColor: palette.gold400 }]}>
              <CaretRight size={26} color={palette.stone900} weight="bold" />
            </View>
          </View>
        </Animated.View>

        <Animated.View pointerEvents="none" style={[styles.overlay, upFeedbackStyle]}>
          <LinearGradient
            colors={[palette.stone300, transparent(palette.stone300)]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[styles.topBand]}
          />
          <View style={[styles.edgeLineTop, { backgroundColor: palette.stone300 }]} />
          <View style={[styles.topArrowWrap]}>
            <View style={[styles.arrowBadge, { backgroundColor: palette.stone300 }]}>
              <ArrowUp size={24} color={palette.stone700} weight="bold" />
            </View>
          </View>
        </Animated.View>

        <Animated.View pointerEvents="none" style={[styles.overlay, downFeedbackStyle]}>
          <LinearGradient
            colors={[transparent(palette.warm100), palette.warm100, palette.gold300]}
            locations={[0, 0.55, 1]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[styles.bottomBand]}
          />
          <View style={[styles.edgeLineBottom, { backgroundColor: palette.gold300 }]} />
          <View style={[styles.bottomArrowWrap]}>
            <View style={[styles.arrowBadge, { backgroundColor: palette.gold300 }]}>
              <ArrowDown size={24} color={palette.stone900} weight="bold" />
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

export function SwipeDeck<T extends { id: number }>({
  items, renderCard, onSwipe, onOpen, disabled = false,
}: SwipeDeckProps<T>) {
  const palette = usePalette();
  const [active, second, third] = items;
  if (!active) return null;

  // 根布局不再引入 gesture-handler（避免登录页/公共 chunk 加载）；只有这里用手势，直接在这里包根视图。
  return (
    <GestureHandlerRootView style={styles.deck}>
      {third && (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.backCard,
            styles.backCardFar,
            { backgroundColor: palette.white, borderColor: palette.stone100 },
          ]}
        />
      )}
      {second && (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.backCard,
            styles.backCardNear,
            { backgroundColor: palette.white, borderColor: palette.stone100 },
          ]}
        />
      )}
      <ActiveCard
        key={active.id}
        palette={palette}
        disabled={disabled}
        onSwipe={(direction) => onSwipe(active, direction)}
        onOpen={() => onOpen(active)}
      >
        {renderCard(active)}
      </ActiveCard>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  deck: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', minHeight: 0 },
  backCard: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: CARD_RADIUS,
    borderWidth: 1,
    ...shadows.softSubtle,
  },
  backCardNear: { top: 8, transform: [{ rotate: '3deg' }, { scale: 0.96 }] },
  backCardFar: { top: 16, transform: [{ rotate: '-4deg' }, { scale: 0.92 }] },
  frontCard: { ...StyleSheet.absoluteFillObject, bottom: 14 },
  overlay: { ...StyleSheet.absoluteFillObject, borderRadius: CARD_RADIUS, overflow: 'hidden' },
  leftBand: { position: 'absolute', left: 0, top: 0, bottom: 0, width: '38%' },
  rightBand: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '38%' },
  topBand: { position: 'absolute', left: 0, right: 0, top: 0, height: '32%' },
  bottomBand: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '38%' },
  edgeLineLeft: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  edgeLineRight: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 4 },
  edgeLineTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 4 },
  edgeLineBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4 },
  arrowBadge: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  leftArrowWrap: { position: 'absolute', left: 16, top: 0, bottom: 0, justifyContent: 'center' },
  rightArrowWrap: { position: 'absolute', right: 16, top: 0, bottom: 0, justifyContent: 'center' },
  topArrowWrap: { position: 'absolute', top: 16, left: 0, right: 0, alignItems: 'center' },
  bottomArrowWrap: { position: 'absolute', bottom: 16, left: 0, right: 0, alignItems: 'center' },
});
