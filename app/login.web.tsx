import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CaretRight, ShieldCheck } from '@/components/icons';
import { useRouter } from 'expo-router';

import { AmbientBackground } from '@/components/ambient-background';
import { LoginShellCard } from '@/components/web/login-shell-card';
import type { Palette } from '@/constants/palette';
import { shadows } from '@/constants/shadows';
import { resetFavorites } from '@/hooks/use-favorites';
import { setAuthToken } from '@/hooks/use-auth-token';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePalette } from '@/hooks/use-palette';
import { exchangeCasTicket } from '@/services/auth';
import { buildCasLoginUrl, CasError, type CasErrorCode } from '@/services/cas';
import { finishReauthSuccess } from '@/services/reauth';
import { setUserProfileRaw } from '@/storage/auth-storage';

/** 学校 CAS 登录地址。全部来自代码里写死的常量，不含任何用户输入（见 services/cas.ts）。 */
const CAS_LOGIN_URL = buildCasLoginUrl('app');

/**
 * 从 location.hash 里取 ticket 并立刻清掉 fragment。
 * ticket 一次性、TTL 约 10 秒：留在地址栏里会让刷新 / 回退再 POST 一次废票，也会进浏览器历史。
 */
function takeTicketFromHash(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash;
  if (!hash) return null;
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const ticket = params.get('ticket')?.trim() ?? '';
  // 不留 fragment；用 replaceState 避免在历史里多出一条带 ticket 的记录
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return ticket || null;
}

function describeAuthError(err: unknown): string {
  if (err instanceof CasError) {
    switch (err.code) {
      case 'user_not_allowed':
        return '当前账号暂不可登录，请联系管理员';
      case 'service_mismatch':
        return '登录服务配置异常，请联系管理员';
      case 'cas_unavailable':
        return '学校认证服务暂不可用，请稍后重试';
      case 'ticket_invalid':
        return '登录已失效，请重新登录';
      default:
        return '登录失败，请稍后重试';
    }
  }
  return '登录失败，请稍后重试';
}

export default function LoginScreenWeb() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const palette = usePalette();
  const { width } = useWindowDimensions();
  const isCompact = width < 768;
  const styles = useMemo(() => createStyles(palette, colorScheme, isCompact), [palette, colorScheme, isCompact]);
  const isDark = colorScheme === 'dark';

  const [error, setError] = useState('');
  const [isExchanging, setIsExchanging] = useState(false);
  // 严格模式下 effect 会跑两次，保证一张 ticket 只换一次
  const exchangingRef = useRef(false);

  // CAS 回调落地：后端把 ticket 放在 fragment 里 302 回来，这里换成 JWT。
  // 内联脚本已在 HTML 到达时发起换票并写入 localStorage，这里等待同一个 Promise；
  // 只有在没有内联脚本结果时，才走旧的 hash ticket POST 兜底。
  useEffect(() => {
    if (exchangingRef.current) {
      return;
    }
    const inlineExchange = typeof window !== 'undefined' ? window.__oarCasExchange : undefined;
    const ticket = inlineExchange ? null : takeTicketFromHash();
    if (!inlineExchange && !ticket) {
      return;
    }
    exchangingRef.current = true;
    setIsExchanging(true);

    void (async () => {
      try {
        let accessToken: string;
        let user: unknown;
        if (inlineExchange) {
          const result = await inlineExchange;
          if (!result.ok) {
            throw new CasError(result.code as CasErrorCode, 'inline CAS ticket exchange failed');
          }
          accessToken = result.data.access_token;
          user = result.data.user;
        } else {
          const result = await exchangeCasTicket(ticket!);
          accessToken = result.access_token;
          user = result.user;
        }
        await setUserProfileRaw(JSON.stringify(user || {}));
        resetFavorites();
        await setAuthToken(accessToken);
        finishReauthSuccess();
        router.replace('/(tabs)');
      } catch (err) {
        console.error('[Login Web] CAS ticket 换 JWT 失败:', err);
        setError(describeAuthError(err));
      } finally {
        setIsExchanging(false);
      }
    })();
  }, [router]);

  // 整页跳转到学校 CAS。密码在学校页面输入，不经过我们。
  const goToCas = () => {
    window.location.assign(CAS_LOGIN_URL);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AmbientBackground variant="login" />

      <KeyboardAvoidingView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          <LoginShellCard
            left={
              <View style={styles.brandBlock}>
                <View style={styles.logoBox}>
                  <View style={styles.logoInner}>
                    <Image
                      source={require('../assets/images/icon-web.webp')}
                      style={styles.logoImage}
                      resizeMode="contain"
                    />
                  </View>
                </View>
                <Text style={styles.title}>
                  OA{`\n`}
                  <Text style={styles.titleAccent}>Reader.</Text>
                </Text>
                <Text style={styles.subtitle}>每日摘要 · 尊享智能</Text>
              </View>
            }
            right={
              <View style={styles.formBlock}>
                <Text style={styles.noticeTitle}>使用校园账号登录</Text>
                <Text style={styles.noticeBody}>
                  将跳转到学校统一认证页面，密码由学校处理，OA-Reader 无法看到。
                </Text>

                {isExchanging ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={isDark ? palette.white : palette.gold400} />
                    <Text style={styles.loadingText}>登录中...</Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={goToCas}
                    style={({ pressed }) => [
                      styles.loginButton,
                      pressed && styles.loginButtonPressed,
                    ]}>
                    <Text style={styles.loginButtonText}>前往学校认证</Text>
                    <View style={styles.loginButtonIcon}>
                      <CaretRight size={22} color={palette.gold400} />
                    </View>
                  </Pressable>
                )}

                {!!error && <Text style={styles.errorText}>{error}</Text>}

                <View style={styles.secureRow}>
                  <ShieldCheck size={14} color={palette.gold500} />
                  <Text style={styles.secureText}>ENTERPRISE SECURE</Text>
                </View>
              </View>
            }
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(colors: Palette, colorScheme: 'light' | 'dark', isCompact: boolean) {
  const isDark = colorScheme === 'dark';

  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.surface,
    },
    flex: {
      flex: 1,
    },
    page: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: isCompact ? 16 : 20,
      paddingVertical: isCompact ? 16 : 24,
    },
    brandBlock: {
      gap: isCompact ? 8 : 12,
      alignItems: isCompact ? 'center' : 'flex-start',
    },
    logoBox: {
      width: isCompact ? 72 : 96,
      height: isCompact ? 72 : 96,
      borderRadius: isCompact ? 20 : 28,
      backgroundColor: colors.stone900,
      padding: 2,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadows.logo,
    },
    logoInner: {
      width: '100%',
      height: '100%',
      borderRadius: isCompact ? 18 : 26,
      backgroundColor: colors.white,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    logoImage: {
      width: '100%',
      height: '100%',
    },
    title: {
      fontSize: isCompact ? 48 : 64,
      fontWeight: '800',
      color: colors.stone900,
      lineHeight: isCompact ? 48 : 64,
      letterSpacing: -1,
      textAlign: isCompact ? 'center' : 'left',
    },
    titleAccent: {
      color: colors.gold500,
      fontWeight: '800',
    },
    subtitle: {
      color: colors.stone500,
      fontSize: isCompact ? 14 : 16,
      fontWeight: '700',
      letterSpacing: 0.5,
      textAlign: isCompact ? 'center' : 'left',
    },
    formBlock: {
      gap: 14,
    },
    noticeTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.stone900,
    },
    noticeBody: {
      fontSize: 14,
      lineHeight: 22,
      color: colors.stone600,
    },
    loginButton: {
      marginTop: 4,
      height: 64,
      backgroundColor: colors.stone900,
      borderRadius: 32,
      paddingLeft: 28,
      paddingRight: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(255,255,255,0.08)' : colors.stone800,
      ...shadows.primary,
    },
    loginButtonPressed: {
      transform: [{ scale: 0.98 }],
    },
    loginButtonText: {
      color: isDark ? colors.white : colors.gold50,
      fontSize: 18,
      fontWeight: '700',
    },
    loginButtonIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.08)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    loadingRow: {
      marginTop: 4,
      height: 64,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    loadingText: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.stone700,
    },
    secureRow: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      opacity: 0.7,
    },
    secureText: {
      fontSize: 12,
      letterSpacing: 4,
      fontWeight: '700',
      color: isDark ? colors.stone700 : colors.stone500,
    },
    errorText: {
      color: colors.imperial600,
      fontSize: 12,
      fontWeight: '600',
      textAlign: 'center',
    },
  });
}
