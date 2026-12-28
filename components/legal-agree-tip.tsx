import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/hooks/use-palette';

const TIP_TEXT = '请先阅读协议并勾选同意后再登录';
const DEFAULT_DURATION_MS = 3000;

export type LegalAgreeTipProps = {
  /** 递增触发标记：变化时重新展示并重置自动隐藏计时 */
  trigger?: number;
  /** 立即隐藏（例如用户勾选同意后传 true） */
  hidden?: boolean;
  /** 自动隐藏时长（毫秒），默认 3000 */
  duration?: number;
  /** 定位/间距微调；默认绝对定位在父容器上方 */
  style?: StyleProp<ViewStyle>;
};

export function LegalAgreeTip({
  trigger = 0,
  hidden = false,
  duration = DEFAULT_DURATION_MS,
  style,
}: LegalAgreeTipProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette, colorScheme), [palette, colorScheme]);
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTriggerRef = useRef(trigger);
  const hiddenRef = useRef(hidden);

  hiddenRef.current = hidden;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const show = useCallback(() => {
    clearTimer();
    setVisible(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setVisible(false);
    }, duration);
  }, [clearTimer, duration]);

  // 进入页面自动展示一次
  useEffect(() => {
    if (!hiddenRef.current) {
      show();
    }
    return clearTimer;
  }, [clearTimer, show]);

  // 外部再次触发：重新展示并重新计时
  useEffect(() => {
    if (trigger === lastTriggerRef.current) {
      return;
    }
    lastTriggerRef.current = trigger;
    if (hiddenRef.current) {
      return;
    }
    show();
  }, [trigger, show]);

  // 勾选后通过 hidden prop 立即隐藏
  useEffect(() => {
    if (!hidden) {
      return;
    }
    clearTimer();
    setVisible(false);
  }, [clearTimer, hidden]);

  if (!visible) {
    return null;
  }

  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.anchor, style]}>
      <View style={styles.bubble}>
        <Text style={styles.text}>{TIP_TEXT}</Text>
      </View>
      <View style={styles.arrow} />
    </View>
  );
}

function createStyles(colors: ReturnType<typeof usePalette>, colorScheme: 'light' | 'dark') {
  const bubbleColor = colorScheme === 'dark' ? colors.stone800 : colors.stone600;
  const textColor = colorScheme === 'dark' ? '#1C1917' : colors.white;

  return StyleSheet.create({
    anchor: {
      position: 'absolute',
      left: 0,
      bottom: '100%',
      marginBottom: 8,
      zIndex: 20,
    },
    bubble: {
      backgroundColor: bubbleColor,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      maxWidth: 280,
    },
    text: {
      color: textColor,
      fontSize: 12,
      lineHeight: 18,
      fontWeight: '600',
    },
    arrow: {
      position: 'absolute',
      left: 5,
      top: -5,
      width: 0,
      height: 0,
      borderLeftWidth: 5,
      borderRightWidth: 5,
      borderBottomWidth: 6,
      borderLeftColor: 'transparent',
      borderRightColor: 'transparent',
      borderBottomColor: bubbleColor,
    },
  });
}
