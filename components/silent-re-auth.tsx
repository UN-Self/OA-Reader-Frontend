// 根布局常驻的静默续期：JWT 为空且不在登录页时，挂一个 1px 的 CasWebView 走 gateway=true。
// TGC 活着就无感换到新 JWT；TGC 死了才把用户送去可见登录页。
// 渲染由 services/reauth.ts 的 pending 状态驱动，不用 ref。

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

import { CasWebView } from '@/components/cas-webview';
import { setAuthToken, useAuthTokenState } from '@/hooks/use-auth-token';
import {
  beginReauth,
  hydrateReauth,
  finishReauthFailure,
  finishReauthSuccess,
  getReauthState,
  subscribeReauth,
} from '@/services/reauth';
import { exchangeCasTicket } from '@/services/auth';
import { setUserProfileRaw } from '@/storage/auth-storage';

export function SilentReAuth() {
  const router = useRouter();
  const { token, isLoading } = useAuthTokenState();
  const pending = useSyncExternalStore(subscribeReauth, () => getReauthState().pending, () => false);

  // 必须先等持久化的登出标记就位，否则冷启动会把「用户登出过」误判成「JWT 过期」自动登回去。
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    void hydrateReauth().then(() => setHydrated(true));
  }, []);

  // Web 没有 WebView 也就没有 TGC，gateway 续期无从谈起。不 beginReauth，ready 后守卫直接送登录页。
  const canReauth = Platform.OS !== 'web';

  // token 变空时发起一次续期；冷却期 / 已登出 / 进行中时 beginReauth 返回 false。
  useEffect(() => {
    if (canReauth && hydrated && !isLoading && !token) {
      beginReauth();
    }
  }, [canReauth, hydrated, isLoading, token]);

  const handleTicket = useCallback(async (ticket: string) => {
    try {
      const result = await exchangeCasTicket(ticket);
      await setUserProfileRaw(JSON.stringify(result.user || {}));
      await setAuthToken(result.access_token);
      finishReauthSuccess();
    } catch (err) {
      console.error('[SilentReAuth] gateway 续期失败:', err);
      // 不区分 code：ticket_invalid / user_not_allowed / cas_unavailable / unknown 都必须收尾并让用户看见登录页，
      // 登录页会根据 code 给出文案和重试。不收尾的话 pending 清了但 token 仍为空，
      // 下一个请求又 401 触发续期，形成循环。
      finishReauthFailure();
      router.replace('/login');
    }
  }, [router]);

  const handleNoSession = useCallback(() => {
    // TGC 已死：确定性地知道要让用户看见登录页。
    finishReauthFailure();
    router.replace('/login');
  }, [router]);

  // WebView 自身加载失败（DNS / TLS / 5xx）：续期不可能成功，必须收尾，
  // 否则 pending 永远为 true，路由守卫永远 hold，用户白屏。
  const handleLoadError = useCallback(() => {
    finishReauthFailure();
    router.replace('/login');
  }, [router]);

  if (!pending) {
    return null;
  }

  return (
    <CasWebView
      silent
      onTicket={(ticket) => void handleTicket(ticket)}
      onNoSession={handleNoSession}
      onError={handleLoadError}
      style={styles.hidden}
    />
  );
}

const styles = StyleSheet.create({
  hidden: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 1,
    height: 1,
    opacity: 0,
  },
});
