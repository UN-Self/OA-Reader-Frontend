import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { CAS_BASE_URL, buildCasLoginUrl, mightBeCasCallback, parseCasCallback } from '@/services/cas';
import type { CasService } from '@/types/cas';
import { usePalette } from '@/hooks/use-palette';
import type { Palette } from '@/constants/palette';

/** 暴露给父组件的命令句柄：#4 续签时用它多次切换 service 重新加载。 */
export type CasWebViewHandle = {
  loadUrl: (service: CasService, silent?: boolean) => void;
};

type CasWebViewProps = {
  /** 初始加载哪个 service，默认 'app'。 */
  service?: CasService;
  /** true = gateway=true 免密模式，不渲染地址栏；TGC 失效时自动切回可见模式重试。 */
  silent?: boolean;
  /** 拦截到 CAS 302 回 service 带 ticket 时触发；同一张 ticket 只回调一次。 */
  onTicket: (ticket: string, service: CasService) => void;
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

/**
 * CAS 登录 WebView。
 *
 * 职责仅三件事：加载 CAS 登录页、拦截 302 回 service 的导航（不真的加载 service 地址）、
 * 把 ticket / 无会话事件回调给父组件。不做注入、不读 cookie、不存 ticket、不调后端。
 */
export const CasWebView = forwardRef<CasWebViewHandle, CasWebViewProps>(function CasWebView(
  { service = 'app', silent = false, onTicket, onNoSession, onError, onClose, style },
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
  const onNoSessionRef = useRef(onNoSession);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onTicketRef.current = onTicket;
    onNoSessionRef.current = onNoSession;
    onErrorRef.current = onError;
  });
  const silentRef = useRef(silent);
  const navSilentRef = useRef(silent);
  useEffect(() => {
    silentRef.current = silent;
    if (silent) {
      navSilentRef.current = true;
    }
  }, [silent]);

  const [nav, setNav] = useState<Nav>(() => ({ uri: buildCasLoginUrl(service, silent), key: 0 }));
  // 同一张 ticket 只回调一次；同一次导航的失败回调也只触发一次。
  const lastTicketRef = useRef<string | null>(null);
  const failedInNavRef = useRef(false);

  const navigate = useCallback((nextService: CasService, nextSilent: boolean) => {
    navSilentRef.current = nextSilent;
    lastTicketRef.current = null;
    failedInNavRef.current = false;
    setError(null);
    setNav((prev) => ({ uri: buildCasLoginUrl(nextService, nextSilent), key: prev.key + 1 }));
  }, []);

  const evaluateRequest = useCallback((url: string): boolean => {
    // 先用字符串前缀快速排除（Android 拦截钩子有 250ms 超时，JS 慢了会默认放行），
    // 只有可能是 service 回调的 URL 才走严格的 URL 解析比对。
    if (!mightBeCasCallback(url)) {
      return true;
    }

    const result = parseCasCallback(url);
    if (!result) {
      return true;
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

    // 命令式静默加载（loadUrl(service, true)）：交给父组件决定跳过或收尾，不擅自切可见。
    if (navSilentRef.current) {
      if (!failedInNavRef.current) {
        failedInNavRef.current = true;
        onNoSessionRef.current?.();
      }
      return false;
    }

    console.error('[CasWebView] unexpected no-ticket callback in visible mode', url);
    return false;
  }, [navigate]);

  const onShouldStartLoadWithRequest = useCallback(
    // iOS 会带 isTopFrame；Android 的阻塞路径（shouldOverrideUrlLoading，直接事件不带包数据）
    // 只给 url / lockIdentifier，**没有 isTopFrame 字段**（undefined）。
    // 所以只在明确为 false（iOS 的 iframe）时跳过，不能写 req.isTopFrame ? ... : true
    // ——那会让 Android 每次都当成非顶层而放行。
    (req: { url: string; isTopFrame?: boolean }) =>
      req.isTopFrame === false ? true : evaluateRequest(req.url),
    [evaluateRequest]
  );

  const onNavigationStateChange = useCallback((e: WebViewNavigation) => {
    setCurrentHost(safeHostname(e.url));
    // 兜底：Android 的 onShouldStartLoadWithRequest 走异步桥，JS 超过 250ms 没回就默认放行，
    // WebView 会真的导航到 service 地址。导航完成时 URL 里 ticket 还在（后端 stub 不验票），
    // 这里再检查一次；evaluateRequest 对同一 ticket 去重，两条路径都命中也只回调一次。
    // Android 上本回调由 doUpdateVisitedHistory 触发，iframe 导航不会进来，不用过滤 isTopFrame。
    const result = parseCasCallback(e.url);
    if (result?.kind === 'ticket' && lastTicketRef.current !== result.ticket) {
      evaluateRequest(e.url);
    }
  }, [evaluateRequest]);

  // 内部错误状态 + 对外 onError 回调，两者都触发。
  // 命令式静默加载（loadUrl(service, true)）由父组件跳过，不切内部错误页。
  const handleLoadError = useCallback(() => {
    if (failedInNavRef.current) {
      return;
    }
    failedInNavRef.current = true;
    if (!(navSilentRef.current && !silentRef.current)) {
      setError({ status: null });
    }
    onErrorRef.current?.();
  }, []);
  const onHttpError = useCallback((e: { nativeEvent: { statusCode: number } }) => {
    if (e.nativeEvent.statusCode >= 400) {
      if (failedInNavRef.current) {
        return;
      }
      failedInNavRef.current = true;
      if (!(navSilentRef.current && !silentRef.current)) {
        setError({ status: e.nativeEvent.statusCode });
      }
      onErrorRef.current?.();
    }
  }, []);

  // 父组件命令式换 service 重新加载（#4 用它续签 portal / edu）。
  useImperativeHandle(ref, () => ({ loadUrl: (s, nextSilent = false) => navigate(s, nextSilent) }), [navigate]);

  const showChrome = visible && !error;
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
      {error ? (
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
          onError={handleLoadError}
          onHttpError={onHttpError}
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
