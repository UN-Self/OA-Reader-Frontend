import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CaretRight, ShieldCheck } from '@/components/icons';
import { useRouter } from 'expo-router';

import { AmbientBackground } from '@/components/ambient-background';
import { CasWebView, type CasWebViewHandle } from '@/components/cas-webview';
import { LegalAgreeTip } from '@/components/legal-agree-tip';
import { LegalDocumentSheet } from '@/components/legal-document-sheet';
import { colors } from '@/constants/palette';
import { shadows } from '@/constants/shadows';
import { resetFavorites } from '@/hooks/use-favorites';
import { setAuthToken } from '@/hooks/use-auth-token';
import { useLegalGate } from '@/hooks/use-legal-gate';
import { CasError, exchangeCasTicket, type CasLoginResult } from '@/services/auth';
import type { LegalSummary } from '@/services/legal';
import { createTicketCollector, type TicketMap } from '@/services/login-ticket-collector';
import { syncUserProfile } from '@/services/profile';
import { finishReauthSuccess } from '@/services/reauth';
import { setUserProfileRaw } from '@/storage/auth-storage';
import type { CasService } from '@/types/cas';

type Phase = 'entry' | 'webview';

/**
 * 登录后要静默取票的站点（#4 画像/课表同步）。每站各挂一个隐藏 WebView 并行去要，谁先回来记谁。
 * portal 是必填项（没它就不发同步请求），edu 可选。
 */
const SYNC_SERVICES: readonly CasService[] = ['portal', 'edu'];
/** 单站取票超时。各站独立计时，总等待 ≈ 最慢的一站。 */
const TICKET_TIMEOUT_MS = 4_000;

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
  const [statusText, setStatusText] = useState('');
  const webViewRef = useRef<CasWebViewHandle>(null);
  // ticket_invalid 自动重试过一次后置 true；用户手动点「登录」时重置。
  const retriedRef = useRef(false);
  // 换 JWT 的防重入锁。
  const busyRef = useRef(false);
  // 换票拿到的 JWT/user：取完票前不落盘 token，避免 _layout.tsx 提前卸载 WebView。非空即处于并行取票阶段。
  const pendingAuthRef = useRef<CasLoginResult | null>(null);
  // 取票阶段的收集器：每站一个超时，全部有结果后回调一次。
  const collectorRef = useRef<{ resolve: (s: CasService, t?: string) => void; cancel: () => void } | null>(null);
  // 取票结果要让 React 知道何时结束，所以把 pendingAuth 同步一份到 state 驱动渲染隐藏 WebView。
  const [syncing, setSyncing] = useState(false);
  const gate = useLegalGate();
  const { reportLoginConsents } = gate;
  const [sheetKind, setSheetKind] = useState<string | null>(null);
  // 登录前已就绪且用户已同意的协议列表，登录成功后按此列表上报。
  const agreedLegalRef = useRef<LegalSummary[]>([]);

  // 卸载时清掉还在跑的取票超时。
  useEffect(() => () => collectorRef.current?.cancel(), []);

  // 上报同意后发出画像/课表同步请求，随后落盘 token 跳转首页。
  const finishLogin = useCallback(
    async (auth: CasLoginResult, tickets: TicketMap) => {
      collectorRef.current = null;
      pendingAuthRef.current = null;
      setSyncing(false);

      try {
        await reportLoginConsents(auth.access_token, agreedLegalRef.current);
      } catch (err) {
        console.error('[Login] 同意协议上报失败:', err);
        setError('同意协议上报失败，请重试');
        setPhase('entry');
        busyRef.current = false;
        setStatusText('');
        return;
      }

      if (tickets.portal) {
        void syncUserProfile(auth.access_token, {
          portalTicket: tickets.portal,
          eduTicket: tickets.edu,
        });
      }

      try {
        await setUserProfileRaw(JSON.stringify(auth.user || {}));
        resetFavorites();
        await setAuthToken(auth.access_token);
        finishReauthSuccess();
        router.replace('/(tabs)');
      } catch (err) {
        console.error('[Login] 保存登录状态失败:', err);
        setError('保存登录状态失败，请重试');
        setPhase('entry');
      } finally {
        busyRef.current = false;
        setStatusText('');
      }
    },
    [reportLoginConsents, router]
  );

  // 拿到 JWT 后：为每个站点各挂一个隐藏 CasWebView 并行取票，全部有结果后发同步请求、进首页。
  const startTicketSync = useCallback(
    (auth: CasLoginResult) => {
      pendingAuthRef.current = auth;
      collectorRef.current = createTicketCollector(SYNC_SERVICES, TICKET_TIMEOUT_MS, (tickets) => {
        void finishLogin(auth, tickets as TicketMap);
      });
      setSyncing(true);
    },
    [finishLogin]
  );

  // 隐藏 WebView 的回调：拿到票 / 无会话 / 加载失败 都算该站有结果，直接 resolve（失败传空即跳过）。
  const handleSyncTicket = useCallback((ticket: string, service: CasService) => {
    collectorRef.current?.resolve(service, ticket);
  }, []);
  const handleSyncSkip = useCallback((service: CasService) => {
    collectorRef.current?.resolve(service);
  }, []);

  // 拿到 app ticket → 换 JWT → 并行取 portal/edu 票。ticket 用完即丢，不落任何存储。
  const handleTicket = useCallback(
    async (ticket: string, service: CasService) => {
      if (service !== 'app' || busyRef.current || pendingAuthRef.current) {
        return;
      }
      busyRef.current = true;
      setStatusText('登录中...');
      setError('');

      try {
        const result = await exchangeCasTicket(ticket);
        setStatusText('正在同步校园信息...');
        startTicketSync(result);
      } catch (err) {
        console.error('[Login] CAS ticket 换 JWT 失败:', err);
        busyRef.current = false;
        setStatusText('');

        // 票无效 / 过期 / 已用：自动重新取票一次。TGC 活着的话 CAS 会直接 302 带新票回来，用户无感。
        // 只重试一次，防止 CAS 与后端判断不一致时无限循环。
        if (err instanceof CasError && err.code === 'ticket_invalid' && !retriedRef.current) {
          retriedRef.current = true;
          webViewRef.current?.loadUrl('app');
          return;
        }

        setError(describeAuthError(err));
      }
    },
    [startTicketSync]
  );

  const openWebView = useCallback(() => {
    retriedRef.current = false;
    busyRef.current = false;
    collectorRef.current?.cancel();
    collectorRef.current = null;
    pendingAuthRef.current = null;
    setSyncing(false);
    setStatusText('');
    setError('');
    setPhase('webview');
  }, []);

  const closeWebView = useCallback(() => {
    if (busyRef.current) {
      return;
    }
    collectorRef.current?.cancel();
    collectorRef.current = null;
    pendingAuthRef.current = null;
    setSyncing(false);
    setPhase('entry');
  }, []);

  const handleLoginPress = useCallback(() => {
    if (gate.status !== 'ready') {
      return;
    }
    gate.requestLogin(() => {
      agreedLegalRef.current = gate.getLegalSnapshot();
      openWebView();
    });
  }, [gate, openWebView]);

  if (phase === 'webview') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.flex}>
          {/* 可见的主 WebView：负责 app 票换 JWT。取票阶段它被遮罩盖住，但保持挂载。 */}
          <CasWebView
            ref={webViewRef}
            onTicket={(ticket, service) => void handleTicket(ticket, service)}
            onClose={closeWebView}
            style={styles.flex}
          />
          {/* 并行取票：每站一个 1px 隐藏 WebView，各自去 CAS 走 gateway=true 换票。 */}
          {syncing
            ? SYNC_SERVICES.map((service) => (
                <CasWebView
                  key={service}
                  service={service}
                  silent
                  onTicket={handleSyncTicket}
                  onNoSession={() => handleSyncSkip(service)}
                  onError={() => handleSyncSkip(service)}
                  style={styles.hidden}
                />
              ))
            : null}
          {!!statusText && (
            <View style={styles.exchangingOverlay}>
              <View style={styles.exchangingCard}>
                <ActivityIndicator size="small" color={colors.gold400} />
                <Text style={styles.exchangingText}>{statusText}</Text>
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
            <ShieldCheck size={28} color={colors.gold50} />
          </View>
          <Text style={styles.title}>
            OA{'\n'}
            <Text style={styles.titleAccent}>Reader.</Text>
          </Text>
          <Text style={styles.subtitle}>每日摘要 · 尊享智能</Text>
        </View>

        <View style={styles.formBlock}>
          <Pressable
            onPress={handleLoginPress}
            disabled={gate.status !== 'ready'}
            style={({ pressed }) => [
              styles.loginButton,
              pressed && styles.loginButtonPressed,
              gate.status !== 'ready' && styles.loginButtonDisabled,
            ]}>
            <Text style={styles.loginButtonText}>使用校园账号登录</Text>
            <View style={styles.loginButtonIcon}>
              <CaretRight size={22} color={colors.gold400} />
            </View>
          </Pressable>

          <View style={styles.agreeSection}>
            {gate.status === 'loading' ? (
              <View style={styles.legalStatusRow}>
                <ActivityIndicator size="small" color={colors.gold500} />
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
                  hitSlop={8}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: gate.agreed }}
                  style={[styles.checkbox, gate.agreed && styles.checkboxChecked]}>
                  {gate.agreed ? <Text style={styles.checkboxMark}>✓</Text> : null}
                </Pressable>
                <Text style={styles.agreeText}>
                  我已阅读并同意{' '}
                  {gate.legal.map((item, index) => (
                    <React.Fragment key={item.kind}>
                      {index > 0 ? '、' : ''}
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
      </ScrollView>

      <LegalDocumentSheet
        visible={!!sheetKind}
        kind={sheetKind}
        onClose={() => setSheetKind(null)}
      />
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
  // 隐藏取票 WebView：与 SilentReAuth 同样做法，不可见但正常加载。
  hidden: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 1,
    height: 1,
    opacity: 0,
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
  loginButtonDisabled: {
    opacity: 0.5,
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
  agreeSection: {
    position: 'relative',
    overflow: 'visible',
    zIndex: 20,
  },
  agreeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  agreeTip: {
    top: '100%',
    bottom: undefined,
    left: 0,
    marginTop: 8,
    marginBottom: 0,
  },
  legalStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 20,
  },
  legalStatusText: {
    color: colors.stone500,
    fontSize: 13,
  },
  legalErrorText: {
    flexShrink: 1,
    color: colors.imperial600,
    fontSize: 13,
    fontWeight: '600',
  },
  retryButton: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.stone900,
  },
  retryButtonPressed: {
    opacity: 0.88,
  },
  retryButtonText: {
    color: colors.gold50,
    fontSize: 12,
    fontWeight: '700',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.stone400,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: colors.imperial600,
    borderColor: colors.imperial600,
  },
  checkboxMark: {
    color: colors.gold50,
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 16,
  },
  agreeText: {
    flex: 1,
    color: colors.stone500,
    fontSize: 13,
    lineHeight: 20,
  },
  agreeLink: {
    textDecorationLine: 'underline',
    fontWeight: '600',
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
