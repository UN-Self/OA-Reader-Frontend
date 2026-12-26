import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { CAS_BASE_URL, buildCasLoginUrl, mightBeCasCallback, parseCasCallback } from '@/services/cas';
import type { CasService } from '@/types/cas';
import { usePalette } from '@/hooks/use-palette';
import type { Palette } from '@/constants/palette';

/** 暴露给父组件的命令句柄：#4 续签时用它多次切换 service 重新加载。 */
export type CasWebViewHandle = {
  loadUrl: (service: CasService) => void;
};

/** 多站点静默续签结果：成功拿到票的站点写入 ticket，失败/超时站点缺省。 */
export type CasTicketMap = Partial<Record<CasService, string>>;

/** 多站点静默续签单站超时：短于 CAS 约 10s 的 ST TTL，避免某站异常拖过期其他票。 */
const DEFAULT_SERVICE_TIMEOUT_MS = 4_000;

type CasWebViewProps = {
  /** 初始加载哪个 service，默认 'app'。 */
  service?: CasService;
  /** true = gateway=true 免密模式，不渲染地址栏；TGC 失效时自动切回可见模式重试。 */
  silent?: boolean;
  /**
   * #4 多站点静默续签列表：非空时按顺序对每个 service 走 gateway=true 静默导航取票。
   * 单站超时 / 无会话 / 加载失败均自动跳过且不切可见，全部结束后通过 onServicesComplete 返回。
   */
  services?: readonly CasService[];
  /** 多站点静默续签单站超时毫秒数，默认 4000ms。 */
  serviceTimeoutMs?: number;
  /** 拦截到 CAS 302 回 service 带 ticket 时触发；同一张 ticket 只回调一次。 */
  onTicket: (ticket: string, service: CasService) => void;
  /** services 队列全部完成后触发，返回拿到的 { [service]: ticket }（失败站点缺省）。 */
  onServicesComplete?: (tickets: CasTicketMap) => void;
  /** silent 模式下 gateway 回落无 ticket（TGC 失效）时触发。 */
  onNoSession?: () => void;
  /** WebView 加载失败（DNS / TLS / HTTP 错误页）时触发。silent 续期方用它收尾，避免白屏。 */
  onError?: () => void;
  /** 用户点地址栏右侧关闭按钮时触发。 */
  onClose?: () => void;
  /** 父组件决定显示/隐藏。 */
  style?: StyleProp<ViewStyle>;
};

const CAS_HOST = (() => {
  try {
    return new URL(CAS_BASE_URL).hostname;
  } catch {
    return CAS_BASE_URL;
  }
})();

/** 一次导航目标：uri 变化不一定触发 WebView 重载，所以带 key 强制重挂载。 */
type Nav = { uri: string; key: number };

type ServiceQueueState = {
  services: CasService[];
  index: number;
  tickets: CasTicketMap;
  finished: boolean;
  runId: number;
  navKey: number;
};

/**
 * CAS 登录 WebView。
 *
 * 职责仅三件事：加载 CAS 登录页、拦截 302 回 service 的导航（不真的加载 service 地址）、
 * 把 ticket / 无会话事件回调给父组件。不做注入、不读 cookie、不存 ticket、不调后端。
 */
export const CasWebView = forwardRef<CasWebViewHandle, CasWebViewProps>(function CasWebView(
  {
    service = 'app',
    silent = false,
    services,
    serviceTimeoutMs = DEFAULT_SERVICE_TIMEOUT_MS,
    onTicket,
    onServicesComplete,
    onNoSession,
    onError,
    onClose,
    style,
  },
  ref
) {
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);

  // 可见性由父组件的 silent prop 决定，但 silent 失败后组件内部要切到可见，所以本地也持一份。
  const [visible, setVisible] = useState(!silent);
  useEffect(() => {
    if (silent) {
      setVisible(false);
    }
  }, [silent]);

  const [currentHost, setCurrentHost] = useState('');
  const [error, setError] = useState<{ status: number | null } | null>(null);

  // 回调用 ref 装住：父组件每次渲染传新函数时，不会让 WebView 的 props 变化。
  const onTicketRef = useRef(onTicket);
  const onServicesCompleteRef = useRef(onServicesComplete);
  const onNoSessionRef = useRef(onNoSession);
  const onErrorRef = useRef(onError);
  const serviceTimeoutMsRef = useRef(serviceTimeoutMs);
  useEffect(() => {
    onTicketRef.current = onTicket;
    onServicesCompleteRef.current = onServicesComplete;
    onNoSessionRef.current = onNoSession;
    onErrorRef.current = onError;
    serviceTimeoutMsRef.current = serviceTimeoutMs;
  });
  const silentRef = useRef(silent);
  useEffect(() => {
    silentRef.current = silent;
  }, [silent]);

  const navKeyRef = useRef(0);
  const [nav, setNav] = useState<Nav>(() => ({ uri: buildCasLoginUrl(service, silent), key: 0 }));
  // 同一张 ticket 只回调一次。
  const lastTicketRef = useRef<string | null>(null);

  // 多站点静默续签状态。
  const queueRef = useRef<ServiceQueueState | null>(null);
  const runIdRef = useRef(0);
  const serviceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearServiceTimer = useCallback(() => {
    if (serviceTimerRef.current !== null) {
      clearTimeout(serviceTimerRef.current);
      serviceTimerRef.current = null;
    }
  }, []);

  const navigate = useCallback((nextService: CasService, nextSilent: boolean) => {
    const nextKey = navKeyRef.current + 1;
    navKeyRef.current = nextKey;
    lastTicketRef.current = null;
    setError(null);
    setNav({ uri: buildCasLoginUrl(nextService, nextSilent), key: nextKey });
    return nextKey;
  }, []);

  const startQueuedService = useCallback(
    (queue: ServiceQueueState) => {
      clearServiceTimer();
      const target = queue.services[queue.index];
      if (!target) {
        queue.finished = true;
        onServicesCompleteRef.current?.({ ...queue.tickets });
        return;
      }

      const expectedRunId = queue.runId;
      const expectedIndex = queue.index;
      queue.navKey = navigate(target, true);
      serviceTimerRef.current = setTimeout(() => {
        const current = queueRef.current;
        if (
          !current ||
          current.finished ||
          current.runId !== expectedRunId ||
          current.index !== expectedIndex
        ) {
          return;
        }
        current.index += 1;
        startQueuedService(current);
      }, serviceTimeoutMsRef.current);
    },
    [clearServiceTimer, navigate]
  );

  const settleQueuedService = useCallback(
    (expectedService: CasService | null, ticket?: string, sourceNavKey?: number) => {
      const current = queueRef.current;
      if (!current || current.finished) {
        return false;
      }
      if (sourceNavKey !== undefined && current.navKey !== sourceNavKey) {
        return false;
      }
      const activeService = current.services[current.index];
      if (expectedService !== null && activeService !== expectedService) {
        return false;
      }
      clearServiceTimer();
      if (activeService && ticket) {
        current.tickets[activeService] = ticket;
      }
      current.index += 1;
      startQueuedService(current);
      return true;
    },
    [clearServiceTimer, startQueuedService]
  );

  // 用稳定字符串签名驱动队列，防止父组件每次渲染传入新数组引用导致死循环重启。
  const servicesKey = services && services.length > 0 ? services.join(',') : '';
  useEffect(() => {
    if (!servicesKey) {
      clearServiceTimer();
      queueRef.current = null;
      return;
    }

    const list = servicesKey.split(',') as CasService[];
    const queue: ServiceQueueState = {
      services: list,
      index: 0,
      tickets: {},
      finished: false,
      runId: ++runIdRef.current,
      navKey: navKeyRef.current,
    };
    queueRef.current = queue;
    startQueuedService(queue);

    return () => {
      clearServiceTimer();
      if (queueRef.current?.runId === queue.runId) {
        queueRef.current.finished = true;
      }
    };
  }, [servicesKey, clearServiceTimer, startQueuedService]);

  const evaluateRequest = useCallback(
    (url: string): boolean => {
      // 先用字符串前缀快速排除（Android 拦截钩子有 250ms 超时，JS 慢了会默认放行），
      // 只有可能是 service 回调的 URL 才走严格的 URL 解析比对。
      if (!mightBeCasCallback(url)) {
        return true;
      }

      const result = parseCasCallback(url);
      if (!result) {
        return true;
      }

      // 多站点静默续签模式：只认当前队列目标；成功记票、无会话直接跳过，绝不切回可见登录页。
      const activeQueue = queueRef.current;
      if (activeQueue) {
        if (activeQueue.finished) {
          return false;
        }
        const activeService = activeQueue.services[activeQueue.index];
        if (result.service !== activeService) {
          return false;
        }
        if (result.kind === 'ticket') {
          settleQueuedService(result.service, result.ticket);
        } else {
          settleQueuedService(result.service);
        }
        return false;
      }

      if (result.kind === 'ticket') {
        if (lastTicketRef.current !== result.ticket) {
          lastTicketRef.current = result.ticket;
          onTicketRef.current(result.ticket, result.service);
        }
        return false;
      }

      // kind === 'no-ticket'：只会出现在 gateway=true 且 TGC 已死时。
      if (silentRef.current) {
        onNoSessionRef.current?.();
        // 组件内部切到可见模式，重新加载不带 gateway 的登录页。
        setVisible(true);
        navigate(result.service, false);
        return false;
      }

      console.error('[CasWebView] unexpected no-ticket callback in visible mode', url);
      return false;
    },
    [navigate, settleQueuedService]
  );

  const onShouldStartLoadWithRequest = useCallback(
    // iOS 会带 isTopFrame；Android 的阻塞路径（shouldOverrideUrlLoading，直接事件不带包数据）
    // 只给 url / lockIdentifier，**没有 isTopFrame 字段**（undefined）。
    // 所以只在明确为 false（iOS 的 iframe）时跳过，不能写 req.isTopFrame ? ... : true
    // ——那会让 Android 每次都当成非顶层而放行。
    (req: { url: string; isTopFrame?: boolean }) =>
      req.isTopFrame === false ? true : evaluateRequest(req.url),
    [evaluateRequest]
  );

  const onNavigationStateChange = useCallback(
    (e: WebViewNavigation) => {
      setCurrentHost(safeHostname(e.url));
      // 兜底：Android 的 onShouldStartLoadWithRequest 走异步桥，JS 超过 250ms 没回就默认放行，
      // WebView 会真的导航到 service 地址。导航完成时 URL 里 ticket 还在（后端 stub 不验票），
      // 这里再检查一次；evaluateRequest 对同一 ticket 去重，两条路径都命中也只回调一次。
      // Android 上本回调由 doUpdateVisitedHistory 触发，iframe 导航不会进来，不用过滤 isTopFrame。
      const result = parseCasCallback(e.url);
      if (!result) {
        return;
      }
      if (queueRef.current && !queueRef.current.finished) {
        evaluateRequest(e.url);
        return;
      }
      if (result.kind === 'ticket' && lastTicketRef.current !== result.ticket) {
        evaluateRequest(e.url);
      }
    },
    [evaluateRequest]
  );

  // 内部错误状态 + 对外 onError 回调，两者都触发。
  // 多站点静默续签期间不展示错误页，直接跳过当前站点继续下一站。
  const handleLoadError = useCallback(
    (sourceNavKey: number) => {
      if (queueRef.current) {
        settleQueuedService(null, undefined, sourceNavKey);
        return;
      }
      setError({ status: null });
      onErrorRef.current?.();
    },
    [settleQueuedService]
  );
  const onHttpError = useCallback(
    (e: { nativeEvent: { statusCode: number } }, sourceNavKey: number) => {
      if (e.nativeEvent.statusCode >= 400) {
        if (queueRef.current) {
          settleQueuedService(null, undefined, sourceNavKey);
          return;
        }
        setError({ status: e.nativeEvent.statusCode });
        onErrorRef.current?.();
      }
    },
    [settleQueuedService]
  );

  // 父组件命令式换 service 重新加载（#4 用它续签 portal / edu）。
  useImperativeHandle(
    ref,
    () => ({
      loadUrl: (s) => {
        navigate(s, false);
      },
    }),
    [navigate]
  );

  const isBatchSilent = servicesKey.length > 0;
  const showChrome = visible && !error && !isBatchSilent;
  const hostIsCas = currentHost === CAS_HOST;
  const hostColor = hostIsCas ? palette.stone600 : palette.imperial600;

  return (
    <View style={[styles.root, style]}>
      {showChrome ? (
        <View style={styles.chrome}>
          <View style={styles.addressBar}>
            <Text style={[styles.lockIcon, { color: hostColor }]}>🔒</Text>
            <Text numberOfLines={1} style={[styles.hostText, { color: hostColor }]}>
              {currentHost || CAS_HOST}
            </Text>
            <Pressable hitSlop={8} onPress={onClose} style={styles.closeButton}>
              <Text style={[styles.closeText, { color: palette.stone600 }]}>✕</Text>
            </Pressable>
          </View>
          <Text style={[styles.notice, { color: palette.stone500 }]}>
            本页面由学校提供，OA-Reader 无法看到您的密码
          </Text>
        </View>
      ) : null}
      {error && !isBatchSilent ? (
        <View style={styles.errorWrap}>
          <Text style={[styles.errorTitle, { color: palette.stone700 }]}>加载失败</Text>
          <Text style={[styles.errorDetail, { color: palette.stone500 }]}>
            {error.status ? `服务器返回 ${error.status}` : '网络异常，请稍后重试'}
          </Text>
          {/* 失败态也要能退出去，否则 WebView 已经不在了，系统返回键直接退出 App。 */}
          <Pressable onPress={onClose} style={styles.backButton}>
            <Text style={styles.backButtonText}>返回登录页</Text>
          </Pressable>
        </View>
      ) : (
        <WebView
          key={nav.key}
          source={{ uri: nav.uri }}
          incognito={false}
          sharedCookiesEnabled
          javaScriptEnabled
          domStorageEnabled
          onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
          onNavigationStateChange={onNavigationStateChange}
          onError={() => handleLoadError(nav.key)}
          onHttpError={(e) => onHttpError(e, nav.key)}
          style={styles.webView}
        />
      )}
    </View>
  );
});

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function createStyles(palette: Palette) {
  return StyleSheet.create({
    root: {
      flex: 1,
      overflow: 'hidden',
      backgroundColor: palette.white,
    },
    chrome: {
      backgroundColor: palette.stone100,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: palette.stone200,
    },
    addressBar: {
      height: 32,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      gap: 8,
    },
    lockIcon: {
      fontSize: 13,
    },
    hostText: {
      flex: 1,
      fontSize: 12,
    },
    closeButton: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: palette.stone200,
    },
    closeText: {
      fontSize: 12,
      lineHeight: 14,
    },
    notice: {
      fontSize: 11,
      lineHeight: 14,
      paddingHorizontal: 10,
      paddingBottom: 4,
    },
    webView: {
      flex: 1,
      backgroundColor: palette.white,
    },
    errorWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: palette.white,
    },
    errorTitle: {
      fontSize: 16,
      fontWeight: '600',
    },
    errorDetail: {
      fontSize: 13,
    },
    backButton: {
      marginTop: 18,
      paddingVertical: 10,
      paddingHorizontal: 24,
      borderRadius: 22,
      backgroundColor: palette.stone900,
    },
    backButtonText: {
      color: palette.gold50,
      fontSize: 14,
      fontWeight: '700',
    },
  });
}
