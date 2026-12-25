// 冷启动时 JWT 为空、正在等 gateway 续期结果的那几秒，用这个盖住首屏的空白壳。
// 续期成功 → 守卫放行，splash 卸载；失败 → 守卫送登录页，splash 也卸载。

import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/hooks/use-palette';
import type { Palette } from '@/constants/palette';
import { shadows } from '@/constants/shadows';

export function BootSplash() {
  const colorScheme = useColorScheme() ?? 'light';
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette, colorScheme === 'dark'), [palette, colorScheme]);

  return (
    <View style={styles.root}>
      <View style={styles.logoBox}>
        <MaterialCommunityIcons name="shield-check" size={28} color={palette.gold50} />
      </View>
      <Text style={styles.title}>
        OA<Text style={styles.titleAccent}>Reader.</Text>
      </Text>
    </View>
  );
}

function createStyles(palette: Palette, isDark: boolean) {
  return StyleSheet.create({
    root: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 14,
      backgroundColor: isDark ? palette.stone900 : palette.surface,
      // 盖在导航栈上面，但不拦触摸：续期完成后守卫会立刻跳走，不需要用户操作
      pointerEvents: 'none',
    },
    logoBox: {
      width: 64,
      height: 64,
      borderRadius: 18,
      backgroundColor: isDark ? palette.stone800 : palette.imperial600,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.3)',
      ...shadows.logo,
    },
    title: {
      fontSize: 28,
      fontWeight: '800',
      color: isDark ? palette.white : palette.stone900,
      letterSpacing: -0.5,
    },
    titleAccent: {
      color: palette.gold500,
    },
  });
}
