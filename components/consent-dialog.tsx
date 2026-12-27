import React, { Fragment, useMemo } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Palette } from '@/constants/palette';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/hooks/use-palette';
import type { LegalSummary } from '@/services/legal';

export type ConsentDialogProps =
  | {
      visible: boolean;
      mode: 'login';
      legal: readonly LegalSummary[];
      onAgree: () => void;
      onCancel: () => void;
      onOpenDocument: (kind: string) => void;
    }
  | {
      visible: boolean;
      mode: 'update';
      legal: readonly LegalSummary[];
      busy?: boolean;
      error?: string;
      onAgree: () => void;
      onLogout: () => void;
      onOpenDocument: (kind: string) => void;
    };

export function ConsentDialog(props: ConsentDialogProps) {
  const { visible, legal, onOpenDocument } = props;
  const isWeb = Platform.OS === 'web';
  const colorScheme = useColorScheme() ?? 'light';
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette, colorScheme), [colorScheme, palette]);

  const handleRequestClose = () => {
    if (props.mode === 'login') {
      props.onCancel();
    }
  };
  const handleBackdropPress = () => {
    if (props.mode === 'login') {
      props.onCancel();
    }
  };

  const allSameVersion =
    legal.length > 0 && legal.every((item) => item.version === legal[0].version);
  const commonVersion = legal.length > 0 ? legal[0].version : '';

  const renderNames = (withVersion: boolean) =>
    legal.map((item, index) => (
      <Fragment key={item.kind}>
        {index > 0 ? <Text>、</Text> : null}
        <Text
          style={styles.linkText}
          onPress={() => onOpenDocument(item.kind)}
          suppressHighlighting
        >
          {withVersion ? `《${item.title}》（版本 ${item.version}）` : `《${item.title}》`}
        </Text>
      </Fragment>
    ));

  const renderBody = () => {
    if (legal.length === 0) {
      return (
        <Text style={styles.bodyText}>
          {props.mode === 'login'
            ? '请阅读并同意 OA-Reader 相关协议'
            : '请阅读并同意 OA-Reader 的相关协议'}
        </Text>
      );
    }
    if (props.mode === 'login') {
      return (
        <Text style={styles.bodyText}>
          请阅读并同意 OA-Reader {renderNames(false)}
        </Text>
      );
    }
    if (allSameVersion) {
      return (
        <Text style={styles.bodyText}>
          请阅读并同意 OA-Reader 的
          {renderNames(false)}
          {`，版本 ${commonVersion}`}
        </Text>
      );
    }
    return (
      <Text style={styles.bodyText}>
        请阅读并同意 OA-Reader 的
        {renderNames(true)}
      </Text>
    );
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={handleRequestClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={handleBackdropPress} />
        <View style={[styles.card, isWeb && styles.cardWeb]}>
          {props.mode === 'update' ? <Text style={styles.title}>政策更新</Text> : null}
          <View style={styles.body}>{renderBody()}</View>
          {props.mode === 'update' && props.error ? (
            <Text style={styles.errorText}>{props.error}</Text>
          ) : null}
          <View style={styles.actions}>
            {props.mode === 'login' ? (
              <Pressable
                onPress={props.onCancel}
                style={({ pressed }) => [
                  styles.button,
                  styles.cancelButton,
                  pressed && styles.buttonPressed,
                ]}
              >
                <Text style={styles.cancelButtonText}>取消</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={props.onLogout}
                disabled={props.busy}
                style={({ pressed }) => [
                  styles.button,
                  styles.cancelButton,
                  pressed && styles.buttonPressed,
                  props.busy && styles.buttonDisabled,
                ]}
              >
                <Text style={styles.cancelButtonText}>取消并退出登录</Text>
              </Pressable>
            )}
            <Pressable
              onPress={props.onAgree}
              disabled={props.mode === 'update' && props.busy}
              style={({ pressed }) => [
                styles.button,
                styles.agreeButton,
                pressed && styles.buttonPressed,
                props.mode === 'update' && props.busy && styles.buttonDisabled,
              ]}
            >
              <Text style={styles.agreeButtonText}>同意</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(colors: Palette, colorScheme: 'light' | 'dark') {
  const isDark = colorScheme === 'dark';
  return StyleSheet.create({
    overlay: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: isDark ? 'rgba(0, 0, 0, 0.65)' : 'rgba(28, 25, 23, 0.4)',
    },
    card: {
      width: '100%',
      borderRadius: 24,
      backgroundColor: isDark ? colors.cardTint : colors.surface,
      padding: 24,
      borderWidth: 1,
      borderColor: colors.stone200,
    },
    cardWeb: {
      maxWidth: 420,
    },
    title: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.stone900,
      marginBottom: 12,
    },
    body: {
      marginBottom: 18,
    },
    bodyText: {
      fontSize: 14,
      lineHeight: 22,
      color: colors.stone600,
    },
    linkText: {
      fontSize: 14,
      lineHeight: 22,
      textDecorationLine: 'underline',
      fontWeight: '600',
    },
    errorText: {
      fontSize: 12,
      lineHeight: 18,
      color: isDark ? colors.imperial400 : colors.imperial500,
      marginBottom: 12,
    },
    actions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 10,
    },
    button: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelButton: {
      backgroundColor: colors.stone100,
      borderWidth: 1,
      borderColor: isDark ? colors.stone300 : colors.stone200,
    },
    cancelButtonText: {
      fontSize: 13,
      fontWeight: '700',
      color: isDark ? colors.stone700 : colors.stone600,
    },
    agreeButton: {
      backgroundColor: isDark ? colors.gold500 : colors.stone900,
    },
    agreeButtonText: {
      fontSize: 13,
      fontWeight: '700',
      color: isDark ? colors.white : colors.gold50,
    },
    buttonPressed: {
      opacity: 0.88,
      transform: [{ scale: 0.98 }],
    },
    buttonDisabled: {
      opacity: 0.5,
    },
  });
}
