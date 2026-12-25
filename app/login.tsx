import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { AmbientBackground } from '@/components/ambient-background';
import { CasWebView, type CasWebViewHandle } from '@/components/cas-webview';
import { colors } from '@/constants/palette';
import { shadows } from '@/constants/shadows';
import { resetFavorites } from '@/hooks/use-favorites';
import { setAuthToken } from '@/hooks/use-auth-token';
import { CasError, exchangeCasTicket } from '@/services/auth';
import { finishReauthSuccess } from '@/services/reauth';
import { setUserProfileRaw } from '@/storage/auth-storage';

type Phase = 'entry' | 'webview';

function describeAuthError(err: unknown): string {
  if (err instanceof CasError) {
    switch (err.code) {
      case 'user_not_allowed':
        // 身份有效但本地不允许建号。重试无用，不能让用户反复试。
        return '当前账号暂不可登录，请联系管理员';
      case 'service_mismatch':
        // 后端 CAMPUS_SERVICE_APP 与前端 service 不一致，配置问题。
        return '登录服务配置异常，请联系管理员';
      case 'cas_unavailable':
        return '学校认证服务暂不可用，请稍后重试';
      case 'ticket_invalid':
        // 自动重试一次后仍失败才走到这里。
        return '登录已失效，请重新登录';
      default:
        return '登录失败，请稍后重试';
    }
  }
  return '登录失败，请稍后重试';
}

export default function LoginScreen() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('entry');
  const [error, setError] = useState('');
  const [isExchanging, setIsExchanging] = useState(false);
  const webViewRef = useRef<CasWebViewHandle>(null);
  // ticket_invalid 自动重试过一次后置 true；用户手动点「登录」时重置。
  const retriedRef = useRef(false);

  // 拿到 ticket → 换 JWT → 存储 → 进首页。ticket 用完即丢，不落任何存储。
  const handleTicket = useCallback(async (ticket: string) => {
    if (isExchanging) {
      return;
    }
    setIsExchanging(true);
    setError('');

    try {
      const result = await exchangeCasTicket(ticket);
      await setUserProfileRaw(JSON.stringify(result.user || {}));
      resetFavorites();
      await setAuthToken(result.access_token);
      finishReauthSuccess();

      // TODO(#4): 这里不主动销毁 WebView —— #4 的画像同步要复用它续签 portal / edu ticket。
      router.replace('/(tabs)');
    } catch (err) {
      console.error('[Login] CAS ticket 换 JWT 失败:', err);

      // 票无效 / 过期 / 已用：自动重新取票一次。TGC 活着的话 CAS 会直接 302 带新票回来，用户无感。
      // 只重试一次，防止 CAS 与后端判断不一致时无限循环。
      if (err instanceof CasError && err.code === 'ticket_invalid' && !retriedRef.current) {
        retriedRef.current = true;
        setIsExchanging(false);
        webViewRef.current?.loadUrl('app');
        return;
      }

      setError(describeAuthError(err));
    } finally {
      setIsExchanging(false);
    }
  }, [isExchanging, router]);

  const openWebView = useCallback(() => {
    retriedRef.current = false;
    setError('');
    setPhase('webview');
  }, []);

  const closeWebView = useCallback(() => {
    setPhase('entry');
  }, []);

  if (phase === 'webview') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.flex}>
          <CasWebView
            ref={webViewRef}
            onTicket={(ticket) => void handleTicket(ticket)}
            onClose={closeWebView}
            style={styles.flex}
          />
          {isExchanging && (
            <View style={styles.exchangingOverlay}>
              <View style={styles.exchangingCard}>
                <ActivityIndicator size="small" color={colors.gold400} />
                <Text style={styles.exchangingText}>登录中...</Text>
              </View>
            </View>
          )}
          {!!error && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <AmbientBackground variant="login" />

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}>
        <View style={styles.brandBlock}>
          <View style={styles.logoBox}>
            <MaterialCommunityIcons name="shield-check" size={28} color={colors.gold50} />
          </View>
          <Text style={styles.title}>
            OA{'\n'}
            <Text style={styles.titleAccent}>Reader.</Text>
          </Text>
          <Text style={styles.subtitle}>每日摘要 · 尊享智能</Text>
        </View>

        <View style={styles.formBlock}>
          <Text style={styles.intro}>
            将跳转到学校统一认证页面，密码由学校处理，OA-Reader 无法看到。
          </Text>

          <Pressable onPress={openWebView} style={({ pressed }) => [
            styles.loginButton,
            pressed && styles.loginButtonPressed,
          ]}>
            <Text style={styles.loginButtonText}>使用校园账号登录</Text>
            <View style={styles.loginButtonIcon}>
              <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gold400} />
            </View>
          </Pressable>
          {!!error && <Text style={styles.errorText}>{error}</Text>}

          <View style={styles.secureRow}>
            <MaterialCommunityIcons name="shield-check" size={14} color={colors.gold500} />
            <Text style={styles.secureText}>ENTERPRISE SECURE</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  flex: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingTop: 44,
    paddingBottom: 72,
    justifyContent: 'flex-start',
  },
  brandBlock: {
    gap: 12,
    marginBottom: 36,
  },
  logoBox: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: colors.imperial600,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    ...shadows.logo,
  },
  title: {
    fontSize: 42,
    fontWeight: '800',
    color: colors.stone900,
    lineHeight: 46,
    letterSpacing: -1,
  },
  titleAccent: {
    color: colors.gold500,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.stone500,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  formBlock: {
    gap: 18,
    paddingBottom: 16,
  },
  intro: {
    color: colors.stone500,
    fontSize: 13,
    lineHeight: 20,
  },
  loginButton: {
    height: 64,
    backgroundColor: colors.stone900,
    borderRadius: 32,
    paddingLeft: 28,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.stone800,
    ...shadows.primary,
  },
  loginButtonPressed: {
    transform: [{ scale: 0.98 }],
  },
  loginButtonText: {
    color: colors.gold50,
    fontSize: 18,
    fontWeight: '700',
  },
  loginButtonIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secureRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    opacity: 0.7,
  },
  secureText: {
    fontSize: 10,
    letterSpacing: 2.5,
    fontWeight: '700',
    color: colors.stone500,
  },
  errorText: {
    color: colors.imperial600,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  exchangingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  exchangingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 20,
    backgroundColor: colors.stone900,
  },
  exchangingText: {
    color: colors.gold50,
    fontSize: 14,
    fontWeight: '700',
  },
  errorBanner: {
    position: 'absolute',
    top: 48,
    left: 16,
    right: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.imperial50,
    borderWidth: 1,
    borderColor: colors.imperial400,
  },
});
