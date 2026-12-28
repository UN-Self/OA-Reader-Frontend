import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { Gear, StackSimple } from '@/components/icons';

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

export function BottomDock({ activeTab, onOA, onSettings }: BottomDockProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const indicator = useRef(new Animated.Value(activeTab === 'oa' ? 0 : 1)).current;

  useEffect(() => {
    Animated.spring(indicator, {
      toValue: activeTab === 'oa' ? 0 : 1,
      useNativeDriver: false,
      friction: 8,
      tension: 80,
    }).start();
  }, [activeTab, indicator]);

  const indicatorTranslateX = indicator.interpolate({
    inputRange: [0, 1],
    outputRange: [0, INDICATOR_TRAVEL],
  });
  const indicatorBackgroundColor = indicator.interpolate({
    inputRange: [0, 1],
    outputRange: [palette.gold50, palette.stone100],
  });

  return (
    <View style={styles.dockWrap}>
      <BlurView intensity={60} tint={colorScheme === 'dark' ? 'dark' : 'light'} style={styles.dock}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            {
              backgroundColor: indicatorBackgroundColor,
              transform: [{ translateX: indicatorTranslateX }],
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="OA"
          accessibilityState={{ selected: activeTab === 'oa' }}
          style={styles.dockButton}
          onPress={onOA}
        >
          <StackSimple
            size={22}
            color={activeTab === 'oa' ? palette.gold600 : palette.stone400}
            weight={activeTab === 'oa' ? 'fill' : 'bold'}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="个人中心"
          accessibilityState={{ selected: activeTab === 'settings' }}
          style={styles.dockButton}
          onPress={onSettings}
        >
          <Gear
            size={22}
            color={activeTab === 'settings' ? palette.stone800 : palette.stone400}
            weight={activeTab === 'settings' ? 'fill' : 'bold'}
          />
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
  });
}
