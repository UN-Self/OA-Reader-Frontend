import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { X } from '@/components/icons';
import type { Palette } from '@/constants/palette';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/hooks/use-palette';

const screenHeight = Dimensions.get('window').height;

type SlideUpSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
};

export function SlideUpSheet({ visible, onClose, children }: SlideUpSheetProps) {
  const isWeb = Platform.OS === 'web';
  const colorScheme = useColorScheme() ?? 'light';
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette, colorScheme), [colorScheme, palette]);

  const sheetAnim = useRef(new Animated.Value(screenHeight)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(sheetAnim, {
        toValue: 0,
        duration: 450,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(sheetAnim, {
        toValue: screenHeight,
        duration: 320,
        useNativeDriver: true,
      }).start(() => {
        setMounted(false);
      });
    }
  }, [sheetAnim, visible]);

  if (!mounted) {
    return null;
  }

  return (
    <Modal transparent visible={mounted} animationType="none">
      <View style={[styles.sheetOverlay, isWeb && styles.sheetOverlayWeb]}>
        <Pressable style={styles.sheetBackdrop} onPress={onClose} />
        <Animated.View
          style={[
            styles.sheetContainer,
            isWeb && styles.sheetContainerWeb,
            { transform: [{ translateY: sheetAnim }] },
          ]}
        >
          <View style={styles.sheetHandle} />
          <Pressable style={styles.sheetClose} onPress={onClose}>
            <X size={16} color={palette.stone500} weight="bold" />
          </Pressable>
          <ScrollView
            contentContainerStyle={styles.sheetContent}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

function createStyles(colors: Palette, colorScheme: 'light' | 'dark') {
  const isDark = colorScheme === 'dark';
  return StyleSheet.create({
    sheetOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    sheetOverlayWeb: {
      alignItems: 'center',
    },
    sheetBackdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: isDark ? 'rgba(0, 0, 0, 0.65)' : 'rgba(28, 25, 23, 0.4)',
    },
    sheetContainer: {
      height: screenHeight * 0.9,
      backgroundColor: colors.surface,
      borderTopLeftRadius: 40,
      borderTopRightRadius: 40,
      overflow: 'hidden',
    },
    sheetContainerWeb: {
      width: '100%',
      maxWidth: 960,
    },
    sheetHandle: {
      position: 'absolute',
      top: 12,
      alignSelf: 'center',
      width: 44,
      height: 5,
      borderRadius: 99,
      backgroundColor: isDark ? colors.stone300 : colors.stone200,
      zIndex: 2,
    },
    sheetClose: {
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
    sheetContent: {
      paddingTop: 48,
      paddingHorizontal: 26,
      paddingBottom: 40,
    },
  });
}
