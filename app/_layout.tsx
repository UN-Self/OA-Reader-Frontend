import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { useAuthTokenState } from '@/hooks/use-auth-token';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { SilentReAuth } from '@/components/silent-re-auth';
import { shouldHoldRoute, subscribeReauth } from '@/services/reauth';
import { registerNotificationTaskIfEnabled } from '@/notifications/notification-task';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const segments = useSegments();
  const { token, isLoading } = useAuthTokenState();
  // 订阅续期/登出状态：ready 或 pending 变化时守卫需要重新判断。
  const [, setReauthTick] = useState(0);
  useEffect(() => subscribeReauth(() => setReauthTick((n) => n + 1)), []);

  useEffect(() => {
    registerNotificationTaskIfEnabled();
  }, []);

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
    <GestureHandlerRootView style={{ flex: 1 }}>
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
        <StatusBar style="auto" />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
