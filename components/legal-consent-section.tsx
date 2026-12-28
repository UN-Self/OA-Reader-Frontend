import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { LegalAgreeTip } from '@/components/legal-agree-tip';
import { colors as lightColors } from '@/constants/palette';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/hooks/use-palette';
import type { LegalGateStatus } from '@/hooks/use-legal-gate';
import type { LegalSummary } from '@/services/legal';

type LegalConsentSectionProps = {
  status: LegalGateStatus;
  legal: readonly LegalSummary[];
  agreed: boolean;
  tipTrigger: number;
  onToggleAgreed: () => void;
  onRetry: () => void;
  onOpenDocument: (kind: string) => void;
};

export function LegalConsentSection({
  status,
  legal,
  agreed,
  tipTrigger,
  onToggleAgreed,
  onRetry,
  onOpenDocument,
}: LegalConsentSectionProps) {
  const isWeb = Platform.OS === 'web';
  const colorScheme = useColorScheme() ?? 'light';
  const dynamicPalette = usePalette();
  const colors = isWeb ? dynamicPalette : lightColors;
  const isDark = isWeb && colorScheme === 'dark';
  const styles = React.useMemo(
    () => createStyles(colors, isDark, isWeb),
    [colors, isDark, isWeb]
  );

  return (
    <View style={styles.section}>
      {status === 'loading' ? (
        <View style={styles.statusRow}>
          <ActivityIndicator
            size="small"
            color={isWeb ? (isDark ? colors.white : colors.gold400) : colors.gold500}
          />
          <Text style={styles.statusText}>协议加载中...</Text>
        </View>
      ) : status === 'error' ? (
        <View style={styles.statusRow}>
          <Text style={styles.errorText}>协议加载失败，请重试</Text>
          <Pressable
            onPress={onRetry}
            style={({ pressed }) => [styles.retryButton, pressed && styles.buttonPressed]}
          >
            <Text style={styles.retryButtonText}>重试</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.agreeRow}>
          <Pressable
            onPress={onToggleAgreed}
            hitSlop={isWeb ? undefined : 8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreed }}
            style={[styles.checkbox, agreed && styles.checkboxChecked]}
          >
            {agreed ? <Text style={styles.checkboxMark}>✓</Text> : null}
          </Pressable>
          <Text style={styles.agreeText}>
            我已阅读并同意{' '}
            {legal.map((item, index) => (
              <React.Fragment key={item.kind}>
                {index > 0 ? '、' : ''}
                <Text
                  style={styles.agreeLink}
                  onPress={() => onOpenDocument(item.kind)}
                  suppressHighlighting
                >
                  {`《${item.title}》`}
                </Text>
              </React.Fragment>
            ))}
          </Text>
        </View>
      )}
      {status === 'ready' ? (
        <LegalAgreeTip trigger={tipTrigger} hidden={agreed} style={styles.agreeTip} />
      ) : null}
    </View>
  );
}

function createStyles(
  colors: typeof lightColors,
  isDark: boolean,
  isWeb: boolean
) {
  return StyleSheet.create({
    section: {
      position: 'relative',
      overflow: 'visible',
      zIndex: 20,
      ...(isWeb ? { marginTop: 2 } : null),
    },
    agreeTip: {
      top: '100%',
      bottom: undefined,
      left: 0,
      marginTop: 8,
      marginBottom: 0,
    },
    agreeRow: {
      flexDirection: 'row',
      alignItems: isWeb ? 'center' : 'flex-start',
      gap: isWeb ? 8 : 10,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: isWeb ? 'wrap' : 'nowrap',
      gap: 8,
      minHeight: isWeb ? 18 : 20,
    },
    statusText: {
      fontSize: isWeb ? 12 : 13,
      color: isDark ? colors.stone400 : colors.stone500,
    },
    errorText: {
      flexShrink: 1,
      fontSize: isWeb ? 12 : 13,
      fontWeight: '600',
      color: colors.imperial600,
    },
    retryButton: {
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: isDark ? colors.gold500 : colors.stone900,
    },
    buttonPressed: {
      opacity: 0.88,
    },
    retryButtonText: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? colors.white : colors.gold50,
    },
    checkbox: {
      width: isWeb ? 18 : 20,
      height: isWeb ? 18 : 20,
      borderRadius: isWeb ? 4 : 6,
      borderWidth: 1.5,
      borderColor: isDark ? colors.stone600 : colors.stone400,
      alignItems: 'center',
      justifyContent: 'center',
      ...(isWeb ? null : { marginTop: 1 }),
    },
    checkboxChecked: {
      backgroundColor: isWeb ? colors.gold500 : colors.imperial600,
      borderColor: isWeb ? colors.gold500 : colors.imperial600,
    },
    checkboxMark: {
      color: isWeb ? colors.white : colors.gold50,
      fontSize: isWeb ? 12 : 13,
      fontWeight: isWeb ? '700' : '800',
      lineHeight: isWeb ? 14 : 16,
    },
    agreeText: {
      flex: 1,
      fontSize: isWeb ? 12 : 13,
      lineHeight: isWeb ? 18 : 20,
      color: isDark ? colors.stone400 : colors.stone500,
    },
    agreeLink: {
      textDecorationLine: 'underline',
      fontWeight: '600',
    },
  });
}
