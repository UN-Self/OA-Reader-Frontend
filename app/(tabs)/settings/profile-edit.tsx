import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { CaretLeft } from '@/components/icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AmbientBackground } from '@/components/ambient-background';
import { TopBar } from '@/components/top-bar';
import type { Palette } from '@/constants/palette';
import { shadows } from '@/constants/shadows';
import { usePalette } from '@/hooks/use-palette';
import { useUserProfile } from '@/hooks/use-user-profile';
import { updateProfile } from '@/services/profile';
import { getDisplayName, PROFILE_LIMITS, sanitizeDisplayName } from '@/utils/profile';
import { formatDateLabel } from '@/utils/date';

function showDiscardChangesPrompt(onConfirm: () => void) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.confirm('你有未保存的资料修改，确定离开吗？')) {
      onConfirm();
    }
    return;
  }

  Alert.alert('离开编辑', '你有未保存的资料修改，确定离开吗？', [
    { text: '继续编辑', style: 'cancel' },
    { text: '离开', style: 'destructive', onPress: onConfirm },
  ]);
}

export default function ProfileEditScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { profile, isProfileLoaded } = useUserProfile();

  const [displayNameInput, setDisplayNameInput] = useState('');
  const [initialDisplayName, setInitialDisplayName] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isProfileLoaded || initialDisplayName !== null) {
      return;
    }

    const nextDisplayName = getDisplayName(profile, '');
    setDisplayNameInput(nextDisplayName);
    setInitialDisplayName(nextDisplayName);
  }, [initialDisplayName, isProfileLoaded, profile]);

  const displayName = sanitizeDisplayName(displayNameInput);
  const hasUnsavedChanges = initialDisplayName !== null && displayName !== initialDisplayName;

  const handleConfirmedBack = useCallback(() => {
    router.back();
  }, [router]);

  const handleBack = useCallback(() => {
    if (!hasUnsavedChanges || isSaving) {
      handleConfirmedBack();
      return;
    }

    showDiscardChangesPrompt(handleConfirmedBack);
  }, [handleConfirmedBack, hasUnsavedChanges, isSaving]);

  usePreventRemove(hasUnsavedChanges && !isSaving, ({ data }) => {
    showDiscardChangesPrompt(() => {
      navigation.dispatch(data.action);
    });
  });

  const handleSave = useCallback(async () => {
    const nextDisplayName = sanitizeDisplayName(displayNameInput);
    if (
      nextDisplayName.length < PROFILE_LIMITS.nameMinLength ||
      nextDisplayName.length > PROFILE_LIMITS.nameMaxLength
    ) {
      setNameError(
        `昵称长度需在 ${PROFILE_LIMITS.nameMinLength}-${PROFILE_LIMITS.nameMaxLength} 个字之间`
      );
      return;
    }

    const nextUpdatedAt = new Date().toISOString();

    setIsSaving(true);
    setNameError(null);

    try {
      await updateProfile({
        display_name: nextDisplayName,
        profile_updated_at: nextUpdatedAt,
      });

      setInitialDisplayName(nextDisplayName);

      router.back();
    } catch (error) {
      const message = error instanceof Error ? error.message : '资料保存失败，请稍后重试。';
      Alert.alert('保存失败', message);
    } finally {
      setIsSaving(false);
    }
  }, [displayNameInput, router]);

  if (initialDisplayName === null) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <AmbientBackground variant="explore" />
        <TopBar variant="explore" title="编辑资料" dateText={formatDateLabel()} />
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={palette.gold400} />
          <Text style={styles.loadingText}>正在加载资料...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <AmbientBackground variant="explore" />
      <KeyboardAvoidingView
        style={styles.safeArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar variant="explore" title="编辑资料" dateText={formatDateLabel()} />

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.headerActions}>
            <Pressable onPress={handleBack} style={styles.backButton}>
              <CaretLeft size={16} color={palette.stone500} weight="bold" />
              <Text style={styles.backButtonText}>返回</Text>
            </Pressable>
            <Text style={styles.headerHint}>保存后将直接更新服务器资料</Text>
          </View>

          <View style={styles.formCard}>
            <Text style={styles.fieldLabel}>昵称</Text>
            <TextInput
              value={displayNameInput}
              onChangeText={(value) => {
                setDisplayNameInput(value);
                setNameError(null);
              }}
              placeholder="请输入你的名字"
              placeholderTextColor={palette.stone400}
              maxLength={PROFILE_LIMITS.nameMaxLength}
              style={styles.input}
            />
            <Text style={styles.fieldHint}>
              {displayName.length || 0} / {PROFILE_LIMITS.nameMaxLength}
            </Text>
            {nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}
          </View>

          <Pressable
            onPress={() => void handleSave()}
            disabled={isSaving}
            style={({ pressed }) => [
              styles.saveButton,
              (pressed || isSaving) && styles.saveButtonPressed,
            ]}
          >
            {isSaving ? (
              <ActivityIndicator color={palette.stone900} />
            ) : (
              <Text style={styles.saveButtonText}>保存资料</Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.surface,
    },
    loadingWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
    },
    loadingText: {
      fontSize: 13,
      color: colors.stone600,
    },
    content: {
      paddingTop: 16,
      paddingHorizontal: 20,
      paddingBottom: 48,
      gap: 16,
    },
    headerActions: {
      gap: 10,
    },
    backButton: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 999,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.stone100,
      ...shadows.cardSoft,
    },
    backButtonText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.stone500,
    },
    headerHint: {
      fontSize: 12,
      color: colors.stone500,
    },
    formCard: {
      gap: 12,
      padding: 18,
      borderRadius: 28,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.stone100,
      ...shadows.cardSoft,
    },
    fieldLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.stone900,
    },
    input: {
      minHeight: 48,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.stone200,
      backgroundColor: colors.stone100,
      paddingHorizontal: 16,
      fontSize: 14,
      color: colors.stone900,
    },
    fieldHint: {
      fontSize: 11,
      color: colors.stone500,
    },
    errorText: {
      fontSize: 12,
      color: colors.imperial600,
    },
    saveButton: {
      minHeight: 48,
      borderRadius: 18,
      backgroundColor: colors.gold300,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.glowGoldSoft,
    },
    saveButtonPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.99 }],
    },
    saveButtonText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.stone900,
    },
  });
}
