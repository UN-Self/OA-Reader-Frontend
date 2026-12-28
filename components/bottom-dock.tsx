import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Gear, StackSimple } from '@/components/icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { shadows } from '@/constants/shadows';
import type { Palette } from '@/constants/palette';
import { BOTTOM_DOCK_LAYOUT } from '@/constants/layout-metrics';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/hooks/use-palette';

type DockTab = 'oa' | 'settings';

type BottomDockProps = {
  activeTab: DockTab;
  onOA: () => void;
  onSettings: () => void;
};

const DOCK_SIDE_PADDING = 20;
const INDICATOR_TRAVEL = BOTTOM_DOCK_LAYOUT.buttonSize + BOTTOM_DOCK_LAYOUT.innerGap;
const INDICATOR_SPRING = { damping: 18, stiffness: 180, mass: 0.8 };

export function BottomDock({ activeTab, onOA, onSettings }: BottomDockProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const progress = useSharedValue(activeTab === 'oa' ? 0 : 1);

  useEffect(() => {
    progress.value = withSpring(activeTab === 'oa' ? 0 : 1, INDICATOR_SPRING);
  }, [activeTab, progress]);

  const indicatorStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [palette.gold50, palette.stone100]
    ),
    transform: [
      { translateX: progress.value * INDICATOR_TRAVEL },
      { scale: interpolate(progress.value, [0, 0.5, 1], [1, 0.88, 1], 'clamp') },
    ],
  }));

  const oaActiveIconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [1, 0], 'clamp'),
    transform: [{ scale: interpolate(progress.value, [0, 1], [1.05, 0.9], 'clamp') }],
  }));
  const oaInactiveIconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.9, 1.05], 'clamp') }],
  }));
  const settingsActiveIconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.9, 1.05], 'clamp') }],
  }));
  const settingsInactiveIconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [1, 0], 'clamp'),
    transform: [{ scale: interpolate(progress.value, [0, 1], [1.05, 0.9], 'clamp') }],
  }));

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dockWrap,
        { bottom: BOTTOM_DOCK_LAYOUT.bottomOffset + insets.bottom },
      ]}
    >
      <BlurView intensity={60} tint={colorScheme === 'dark' ? 'dark' : 'light'} style={styles.dock}>
        <Animated.View pointerEvents="none" style={[styles.indicator, indicatorStyle]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="OA"
          accessibilityState={{ selected: activeTab === 'oa' }}
          style={styles.dockButton}
          onPress={onOA}
        >
          <Animated.View style={[styles.iconLayer, oaActiveIconStyle]}>
            <StackSimple size={22} color={palette.gold600} weight="fill" />
          </Animated.View>
          <Animated.View style={[styles.iconLayer, oaInactiveIconStyle]}>
            <StackSimple size={22} color={palette.stone400} weight="bold" />
          </Animated.View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="个人中心"
          accessibilityState={{ selected: activeTab === 'settings' }}
          style={styles.dockButton}
          onPress={onSettings}
        >
          <Animated.View style={[styles.iconLayer, settingsActiveIconStyle]}>
            <Gear size={22} color={palette.stone800} weight="fill" />
          </Animated.View>
          <Animated.View style={[styles.iconLayer, settingsInactiveIconStyle]}>
            <Gear size={22} color={palette.stone400} weight="bold" />
          </Animated.View>
        </Pressable>
      </BlurView>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    dockWrap: {
      position: 'absolute',
      bottom: BOTTOM_DOCK_LAYOUT.bottomOffset,
      left: 0,
      right: 0,
      zIndex: 50,
      alignItems: 'center',
      paddingHorizontal: BOTTOM_DOCK_LAYOUT.horizontalPadding,
    },
    dock: {
      paddingHorizontal: DOCK_SIDE_PADDING,
      paddingVertical: BOTTOM_DOCK_LAYOUT.verticalPadding,
      borderRadius: 999,
      flexDirection: 'row',
      gap: BOTTOM_DOCK_LAYOUT.innerGap,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.stone100,
      overflow: 'hidden',
      ...shadows.dock,
    },
    indicator: {
      position: 'absolute',
      top: BOTTOM_DOCK_LAYOUT.verticalPadding,
      left: DOCK_SIDE_PADDING,
      width: BOTTOM_DOCK_LAYOUT.buttonSize,
      height: BOTTOM_DOCK_LAYOUT.buttonSize,
      borderRadius: BOTTOM_DOCK_LAYOUT.buttonRadius,
    },
    dockButton: {
      width: BOTTOM_DOCK_LAYOUT.buttonSize,
      height: BOTTOM_DOCK_LAYOUT.buttonSize,
      borderRadius: BOTTOM_DOCK_LAYOUT.buttonRadius,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1,
    },
    iconLayer: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
