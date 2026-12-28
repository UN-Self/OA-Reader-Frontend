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
import { CaretRight } from '@/components/icons';
import { useRouter } from 'expo-router';

import { AmbientBackground } from '@/components/ambient-background';
import { LegalAgreeTip } from '@/components/legal-agree-tip';
import { LegalDocumentSheet } from '@/components/legal-document-sheet';
import { LoginShellCard } from '@/components/web/login-shell-card';
import type { Palette } from '@/constants/palette';
import { shadows } from '@/constants/shadows';
import { resetFavorites } from '@/hooks/use-favorites';
import { setAuthToken } from '@/hooks/use-auth-token';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useLegalGate } from '@/hooks/use-legal-gate';
import { usePalette } from '@/hooks/use-palette';
import { exchangeCasTicket } from '@/services/auth';
import { buildCasLoginUrl, CasError, type CasErrorCode } from '@/services/cas';
import { fetchLegalList, type LegalSummary } from '@/services/legal';
import { finishReauthSuccess } from '@/services/reauth';
import { setUserProfileRaw } from '@/storage/auth-storage';
import { normalizeLegalList } from '@/utils/legal-consent';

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

const PENDING_CAS_AUTH_KEY = 'pending_cas_auth';
const PENDING_CAS_AUTH_TTL_MS = 5 * 60 * 1000;
const PENDING_LEGAL_SNAPSHOT_KEY = 'pending_legal_snapshot';

type PendingCasAuth = {
  accessToken: string;
  user: unknown;
};

function clearPendingCasAuth(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_CAS_AUTH_KEY);
  } catch {
    // localStorage 不可用时忽略
  }
}

function clearInlineCasExchange(): void {
  if (typeof window === 'undefined') return;
  window.__oarCasExchange = undefined;
}

/**
 * 读取内联脚本暂存的 CAS 换票结果，并立即删除（无效数据也删除）。
 */
function takePendingCasAuth(): PendingCasAuth | null {
  if (typeof window === 'undefined') return null;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(PENDING_CAS_AUTH_KEY);
    window.localStorage.removeItem(PENDING_CAS_AUTH_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    const data = record.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const dataRecord = data as Record<string, unknown>;
    const accessToken = dataRecord.access_token;
    const ts = record.ts;
    if (typeof accessToken !== 'string' || !accessToken) return null;
    if (typeof ts !== 'number' || !Number.isFinite(ts)) return null;
    if (Date.now() - ts > PENDING_CAS_AUTH_TTL_MS) return null;
    return { accessToken, user: dataRecord.user };
  } catch {
    return null;
  }
}

function saveLegalSnapshot(snapshot: LegalSummary[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PENDING_LEGAL_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // sessionStorage 不可用时忽略
  }
}

function readLegalSnapshot(): LegalSummary[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_LEGAL_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const list = normalizeLegalList(parsed);
    return list.length > 0 ? list : null;
  } catch {
    return null;
  }
}

function clearLegalSnapshot(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_LEGAL_SNAPSHOT_KEY);
  } catch {
    // sessionStorage 不可用时忽略
  }
}

function isSameLegalVersions(
  a: readonly LegalSummary[],
  b: readonly LegalSummary[]
): boolean {
  if (a.length !== b.length) return false;
  const versionsByKind = new Map(b.map((item) => [item.kind, item.version]));
  return a.every((item) => versionsByKind.get(item.kind) === item.version);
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
  const [sheetKind, setSheetKind] = useState<string | null>(null);
  const gate = useLegalGate();
  const gateRef = useRef(gate);
  gateRef.current = gate;
  // 严格模式下 effect 会跑两次，保证一张 ticket 只换一次
  const exchangingRef = useRef(false);

  // CAS 回调落地：后端把 ticket 放在 fragment 里 302 回来，这里换成 JWT。
  // 内联脚本已在 HTML 到达时发起换票并暂存结果，这里等待同一个 Promise；
  // 其次才走旧的 hash ticket POST 兜底，最后是内联脚本写入的 pending_cas_auth。
  useEffect(() => {
    if (exchangingRef.current) {
      return;
    }
    const inlineExchange = typeof window !== 'undefined' ? window.__oarCasExchange : undefined;
    const ticket = inlineExchange ? null : takeTicketFromHash();
    const pending = !inlineExchange && !ticket ? takePendingCasAuth() : null;
    if (!inlineExchange && !ticket && !pending) {
      return;
    }
    exchangingRef.current = true;
    setIsExchanging(true);
    setError('');

    void (async () => {
      try {
        let accessToken: string;
        let user: unknown;
        if (inlineExchange) {
          try {
            const result = await inlineExchange;
            if (!result.ok) {
              throw new CasError(result.code as CasErrorCode, 'inline CAS ticket exchange failed');
            }
            accessToken = result.data.access_token;
            user = result.data.user;
          } finally {
            clearPendingCasAuth();
            clearInlineCasExchange();
          }
        } else if (ticket) {
          const result = await exchangeCasTicket(ticket);
          accessToken = result.access_token;
          user = result.user;
        } else {
          accessToken = pending!.accessToken;
          user = pending!.user;
        }

        const rawSnapshot = readLegalSnapshot();
        const latestLegal = await fetchLegalList();
        const restoredSnapshot =
          rawSnapshot !== null ? gateRef.current.restoreLegalSnapshot(rawSnapshot) : null;

        let targetLegal: LegalSummary[];
        if (restoredSnapshot) {
          if (!isSameLegalVersions(latestLegal, restoredSnapshot)) {
            clearLegalSnapshot();
            gateRef.current.restoreLegalSnapshot(latestLegal);
            gateRef.current.setAgreed(false);
            setError('协议已更新，请重新确认');
            return;
          }
          targetLegal = restoredSnapshot;
        } else {
          const currentLegal = gateRef.current.getLegalSnapshot();
          targetLegal = currentLegal.length > 0 ? currentLegal : latestLegal;
        }

        await gateRef.current.reportLoginConsents(accessToken, targetLegal);
        clearLegalSnapshot();

        await setUserProfileRaw(JSON.stringify(user || {}));
        resetFavorites();
        await setAuthToken(accessToken);
        finishReauthSuccess();
        router.replace('/(tabs)');
      } catch (err) {
        console.error('[Login Web] CAS ticket 换 JWT 失败:', err);
        setError(
          err instanceof CasError ? describeAuthError(err) : '同意协议上报失败，请重试'
        );
      } finally {
        setIsExchanging(false);
      }
    })();
  }, [router]);

  // 整页跳转到学校 CAS。密码在学校页面输入，不经过我们。
  const handleLoginPress = () => {
    if (gate.status !== 'ready') return;
    gate.requestLogin(() => {
      saveLegalSnapshot(gate.getLegalSnapshot());
      window.location.assign(CAS_LOGIN_URL);
    });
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

                {isExchanging ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={isDark ? palette.white : palette.gold400} />
                    <Text style={styles.loadingText}>登录中...</Text>
                  </View>
                ) : (
                  <Pressable
                    onPress={handleLoginPress}
                    disabled={gate.status !== 'ready'}
                    style={({ pressed }) => [
                      styles.loginButton,
                      pressed && styles.loginButtonPressed,
                      gate.status !== 'ready' && styles.loginButtonDisabled,
                    ]}>
                    <Text style={styles.loginButtonText}>前往学校认证</Text>
                    <View style={styles.loginButtonIcon}>
                      <CaretRight size={22} color={palette.gold400} />
                    </View>
                  </Pressable>
                )}

                <View style={styles.agreeSection}>
                  {gate.status === 'loading' ? (
                    <View style={styles.legalStatusRow}>
                      <ActivityIndicator
                        size="small"
                        color={isDark ? palette.white : palette.gold400}
                      />
                      <Text style={styles.legalStatusText}>协议加载中...</Text>
                    </View>
                  ) : gate.status === 'error' ? (
                    <View style={styles.legalStatusRow}>
                      <Text style={styles.legalErrorText}>协议加载失败，请重试</Text>
                      <Pressable
                        onPress={gate.retry}
                        style={({ pressed }) => [
                          styles.retryButton,
                          pressed && styles.retryButtonPressed,
                        ]}>
                        <Text style={styles.retryButtonText}>重试</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.agreeRow}>
                      <Pressable
                        onPress={gate.toggleAgreed}
                        style={[styles.checkbox, gate.agreed && styles.checkboxChecked]}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: gate.agreed }}>
                        {gate.agreed ? <Text style={styles.checkboxMark}>✓</Text> : null}
                      </Pressable>
                      <Text style={styles.agreeText}>
                        我已阅读并同意{' '}
                        {gate.legal.map((item, index) => (
                          <React.Fragment key={item.kind}>
                            {index > 0 ? '、' : null}
                            <Text
                              style={styles.agreeLink}
                              onPress={() => setSheetKind(item.kind)}
                              suppressHighlighting>
                              {`《${item.title}》`}
                            </Text>
                          </React.Fragment>
                        ))}
                      </Text>
                    </View>
                  )}
                  {gate.status === 'ready' ? (
                    <LegalAgreeTip
                      trigger={gate.tipTrigger}
                      hidden={gate.agreed}
                      style={styles.agreeTip}
                    />
                  ) : null}
                </View>

                {!!error && <Text style={styles.errorText}>{error}</Text>}
              </View>
            }
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <LegalDocumentSheet
        visible={sheetKind !== null}
        kind={sheetKind}
        onClose={() => setSheetKind(null)}
      />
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
    loginButtonDisabled: {
      opacity: 0.5,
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
    errorText: {
      color: colors.imperial600,
      fontSize: 12,
      fontWeight: '600',
      textAlign: 'center',
    },
    agreeSection: {
      position: 'relative',
      overflow: 'visible',
      zIndex: 20,
      marginTop: 2,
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
      alignItems: 'center',
      gap: 8,
    },
    legalStatusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
      minHeight: 18,
    },
    legalStatusText: {
      fontSize: 12,
      color: isDark ? colors.stone400 : colors.stone500,
    },
    legalErrorText: {
      flexShrink: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.imperial600,
    },
    retryButton: {
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: isDark ? colors.gold500 : colors.stone900,
    },
    retryButtonPressed: {
      opacity: 0.88,
    },
    retryButtonText: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? colors.white : colors.gold50,
    },
    checkbox: {
      width: 18,
      height: 18,
      borderRadius: 4,
      borderWidth: 1.5,
      borderColor: isDark ? colors.stone600 : colors.stone400,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxChecked: {
      backgroundColor: colors.gold500,
      borderColor: colors.gold500,
    },
    checkboxMark: {
      color: colors.white,
      fontSize: 12,
      fontWeight: '700',
      lineHeight: 14,
    },
    agreeText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 18,
      color: isDark ? colors.stone400 : colors.stone500,
    },
    agreeLink: {
      textDecorationLine: 'underline',
      fontWeight: '600',
    },
  });
}
