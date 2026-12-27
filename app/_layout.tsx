import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useAuthTokenState } from '@/hooks/use-auth-token';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useConsentUpdateGate } from '@/hooks/use-consent-update-gate';
import { resetFavorites } from '@/hooks/use-favorites';
import { SilentReAuth } from '@/components/silent-re-auth';
import { BootSplash } from '@/components/boot-splash';
import { ConsentDialog } from '@/components/consent-dialog';
import { LegalDocumentSheet } from '@/components/legal-document-sheet';
import { markLoggedOut, shouldHoldRoute, subscribeReauth } from '@/services/reauth';
import { clearAuthStorage } from '@/storage/auth-storage';
import { registerNotificationTaskIfEnabled } from '@/notifications/notification-task';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const segments = useSegments();
  const { token, isLoading, setAuthToken } = useAuthTokenState();
  const { legalToConfirm, busy, error, agree, dismiss } = useConsentUpdateGate(token);
  const [sheetKind, setSheetKind] = useState<string | null>(null);
  // 订阅续期/登出状态：ready 或 pending 变化时守卫需要重新判断。
  const [, setReauthTick] = useState(0);
  useEffect(() => subscribeReauth(() => setReauthTick((n) => n + 1)), []);
  // 订阅回调只是触发重渲染；真正的判断在渲染时读。
  // hold 只在冷启动时需要盖 splash（首屏是 (tabs)/index 的空白壳）；
  // 使用中 JWT 过期导致的续期不遮页面，用户正在看的页面保持可见，请求靠 waitForReauth 等结果。
  const [hadTokenInSession, setHadTokenInSession] = useState(false);
  useEffect(() => {
    if (token) setHadTokenInSession(true);
  }, [token]);
  const holding = !isLoading && !token && segments[0] !== 'login' && shouldHoldRoute();
  const showSplash = holding && !hadTokenInSession;

  useEffect(() => {
    registerNotificationTaskIfEnabled();
  }, []);

  const handleLogout = async () => {
    await markLoggedOut();
    await clearAuthStorage();
    resetFavorites();
    dismiss();
    setSheetKind(null);
    await setAuthToken(null);
    router.replace('/login');
  };

  useEffect(() => {
    if (isLoading) return;

    const first = segments[0];
    const inLogin = first === 'login';

    // 登出标记未读完、或 gateway 续期进行中，都先不跳：
    // 成了就留在当前页，败了 SilentReAuth 自己会 replace('/login')。
    if (!token && !inLogin && !shouldHoldRoute()) {
      router.replace('/login');
      return;
    }

    if (token && inLogin) {
      router.replace('/(tabs)');
    }
  }, [isLoading, router, segments, token]);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <SilentReAuth />
      <Stack initialRouteName="login">
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="modal"
          options={{
            presentation: 'modal',
            title: 'Modal',
            headerShown: true
          }}
        />
      </Stack>
      <ConsentDialog
        mode="update"
        visible={!!legalToConfirm}
        legal={legalToConfirm ?? []}
        busy={busy}
        error={error}
        onAgree={() => void agree()}
        onLogout={() => void handleLogout()}
        onOpenDocument={setSheetKind}
      />
      <LegalDocumentSheet
        visible={!!sheetKind}
        kind={sheetKind}
        onClose={() => setSheetKind(null)}
      />
      {showSplash ? <BootSplash /> : null}
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
