import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Markdown from 'react-native-markdown-display';

import { X } from '@/components/icons';
import type { Palette } from '@/constants/palette';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/hooks/use-palette';
import { fetchLegalDocument, type LegalDocument } from '@/services/legal';

type LegalDocumentSheetProps = {
  visible: boolean;
  kind: string | null;
  onClose: () => void;
};

export function LegalDocumentSheet({ visible, kind, onClose }: LegalDocumentSheetProps) {
  const isWeb = Platform.OS === 'web';
  const colorScheme = useColorScheme() ?? 'light';
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette, colorScheme), [colorScheme, palette]);
  const mdStyles = useMemo(() => markdownStyles(palette, colorScheme), [palette, colorScheme]);

  const [doc, setDoc] = useState<LegalDocument | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!visible || !kind) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDoc(null);
    fetchLegalDocument(kind)
      .then((result) => {
        if (cancelled) {
          return;
        }
        setDoc(result);
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        setError(err instanceof Error ? err.message : '协议加载失败');
      })
      .finally(() => {
        if (cancelled) {
          return;
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, kind, reloadKey]);

  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay, isWeb && styles.overlayWeb]}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, isWeb && styles.sheetWeb]}>
          <View style={styles.handle} />
          <Pressable
            style={styles.closeButton}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="关闭"
          >
            <X size={16} color={palette.stone500} weight="bold" />
          </Pressable>
          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          >
            {loading ? (
              <View style={styles.center}>
                <ActivityIndicator size="large" color={palette.gold400} />
              </View>
            ) : error ? (
              <View style={styles.center}>
                <Text style={styles.errorText}>协议加载失败，请稍后重试。</Text>
                <Pressable
                  onPress={() => setReloadKey((key) => key + 1)}
                  style={({ pressed }) => [
                    styles.retryButton,
                    pressed && styles.buttonPressed,
                  ]}
                >
                  <Text style={styles.retryButtonText}>重试</Text>
                </Pressable>
              </View>
            ) : doc ? (
              <View>
                <Text style={styles.title}>{doc.title}</Text>
                <Text style={styles.version}>版本：{doc.version}</Text>
                <Markdown style={mdStyles as any}>{doc.body_md}</Markdown>
              </View>
            ) : (
              <View style={styles.center}>
                <Text style={styles.errorText}>暂无可显示的协议内容。</Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function markdownStyles(colors: Palette, colorScheme: 'light' | 'dark') {
  const isDark = colorScheme === 'dark';
  const bodyColor = colors.stone600;
  const headingColor = colors.stone900;
  const borderColor = colors.stone200;
  return {
    body: {
      color: bodyColor,
      fontSize: 14,
      lineHeight: 22,
    },
    heading1: {
      color: headingColor,
      fontSize: 22,
      fontWeight: '800' as const,
      lineHeight: 30,
      marginTop: 8,
      marginBottom: 12,
    },
    heading2: {
      color: headingColor,
      fontSize: 18,
      fontWeight: '700' as const,
      lineHeight: 26,
      marginTop: 16,
      marginBottom: 10,
    },
    heading3: {
      color: headingColor,
      fontSize: 15,
      fontWeight: '700' as const,
      lineHeight: 24,
      marginTop: 14,
      marginBottom: 8,
    },
    paragraph: {
      marginTop: 0,
      marginBottom: 12,
      color: bodyColor,
      fontSize: 14,
      lineHeight: 22,
    },
    list_item: {
      color: bodyColor,
      fontSize: 14,
      lineHeight: 22,
      marginBottom: 6,
    },
    bullet_list: {
      marginBottom: 12,
    },
    ordered_list: {
      marginBottom: 12,
    },
    link: {
      color: bodyColor,
      textDecorationLine: 'underline',
    },
    blockquote: {
      backgroundColor: colors.cardTint,
      borderLeftColor: colors.gold400,
      borderLeftWidth: 3,
      paddingHorizontal: 12,
      paddingVertical: 6,
      marginBottom: 12,
    },
    code_inline: {
      backgroundColor: colors.cardTint,
      color: isDark ? colors.gold300 : colors.imperial600,
      paddingHorizontal: 4,
      paddingVertical: 2,
      borderRadius: 4,
      fontSize: 13,
    },
    code_block: {
      backgroundColor: colors.cardTint,
      color: bodyColor,
      borderColor,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 10,
      padding: 12,
      fontSize: 13,
      lineHeight: 20,
    },
    fence: {
      backgroundColor: colors.cardTint,
      color: bodyColor,
      borderColor,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 10,
      padding: 12,
      fontSize: 13,
      lineHeight: 20,
    },
    hr: {
      backgroundColor: borderColor,
      height: StyleSheet.hairlineWidth,
      marginVertical: 16,
    },
  };
}

function createStyles(colors: Palette, colorScheme: 'light' | 'dark') {
  const isDark = colorScheme === 'dark';
  return StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    overlayWeb: {
      alignItems: 'center',
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: isDark ? 'rgba(0, 0, 0, 0.65)' : 'rgba(28, 25, 23, 0.4)',
    },
    sheet: {
      height: '90%',
      backgroundColor: colors.surface,
      borderTopLeftRadius: 40,
      borderTopRightRadius: 40,
      overflow: 'hidden',
    },
    sheetWeb: {
      width: '100%',
      maxWidth: 960,
    },
    handle: {
      position: 'absolute',
      top: 12,
      alignSelf: 'center',
      width: 44,
      height: 5,
      borderRadius: 99,
      backgroundColor: isDark ? colors.stone300 : colors.stone200,
      zIndex: 2,
    },
    closeButton: {
      position: 'absolute',
      top: 18,
      right: 18,
      zIndex: 2,
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.stone100,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      paddingTop: 48,
      paddingHorizontal: 26,
      paddingBottom: 40,
    },
    center: {
      paddingVertical: 60,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.stone900,
      lineHeight: 30,
      marginBottom: 8,
    },
    version: {
      fontSize: 12,
      color: colors.stone500,
      marginBottom: 20,
    },
    errorText: {
      fontSize: 13,
      color: colors.stone500,
      marginBottom: 16,
      textAlign: 'center',
    },
    retryButton: {
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: colors.stone900,
    },
    retryButtonText: {
      fontSize: 13,
      fontWeight: '700',
      color: isDark ? colors.white : colors.gold50,
    },
    buttonPressed: {
      opacity: 0.88,
      transform: [{ scale: 0.98 }],
    },
  });
}
