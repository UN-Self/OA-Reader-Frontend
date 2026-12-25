import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { Gear, House, ListBullets } from '@/components/icons';

import { shadows } from '@/constants/shadows';
import type { Palette } from '@/constants/palette';
import { BOTTOM_DOCK_LAYOUT } from '@/constants/layout-metrics';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/hooks/use-palette';

type DockTab = 'home' | 'all' | 'settings';

type BottomDockProps = {
  activeTab: DockTab;
  onHome: () => void;
  onAll: () => void;
  onSettings: () => void;
};

export function BottomDock({ activeTab, onHome, onAll, onSettings }: BottomDockProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);

  const activeStyle =
    activeTab === 'home'
      ? styles.dockButtonHome
      : activeTab === 'all'
        ? styles.dockButtonAll
        : styles.dockButtonSettings;

  return (
    <View style={styles.dockWrap}>
      <BlurView intensity={60} tint={colorScheme === 'dark' ? 'dark' : 'light'} style={styles.dock}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="推荐"
          accessibilityState={{ selected: activeTab === 'home' }}
          style={[styles.dockButton, activeTab === 'home' && activeStyle]}
          onPress={onHome}
        >
          <House
            size={22}
            color={activeTab === 'home' ? palette.imperial600 : palette.stone400}
            weight={activeTab === 'home' ? 'fill' : 'bold'}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="全部 OA"
          accessibilityState={{ selected: activeTab === 'all' }}
          style={[styles.dockButton, activeTab === 'all' && activeStyle]}
          onPress={onAll}
        >
          <ListBullets
            size={22}
            color={activeTab === 'all' ? palette.gold500 : palette.stone400}
            weight={activeTab === 'all' ? 'fill' : 'bold'}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="个人中心"
          accessibilityState={{ selected: activeTab === 'settings' }}
          style={[styles.dockButton, activeTab === 'settings' && activeStyle]}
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
    paddingHorizontal: 20,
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
  dockButton: {
    width: BOTTOM_DOCK_LAYOUT.buttonSize,
    height: BOTTOM_DOCK_LAYOUT.buttonSize,
    borderRadius: BOTTOM_DOCK_LAYOUT.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockButtonHome: {
    backgroundColor: colors.imperial50,
    ...shadows.glowImperial,
  },
  dockButtonAll: {
    backgroundColor: colors.gold50,
    ...shadows.glowGold,
  },
  dockButtonSettings: {
    backgroundColor: colors.stone100,
    ...shadows.glowStone,
  },
  });
}
