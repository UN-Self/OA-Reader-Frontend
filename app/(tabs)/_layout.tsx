import { Tabs, usePathname, useRouter } from 'expo-router';
import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomDock } from '@/components/bottom-dock';
import { HapticTab } from '@/components/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Colors } from '@/constants/theme';
import { FeedModeProvider, useFeedMode } from '@/hooks/use-feed-mode';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function TabLayout() {
  return (
    <FeedModeProvider>
      <TabsLayout />
    </FeedModeProvider>
  );
}

function TabsLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const pathname = usePathname();
  const { toggleMode } = useFeedMode();
  const isSettings = pathname.startsWith('/settings');

  const handleOA = useCallback(() => {
    if (isSettings) {
      router.navigate('/(tabs)');
      return;
    }
    toggleMode();
  }, [isSettings, router, toggleMode]);

  const handleSettings = useCallback(() => {
    if (pathname !== '/settings') {
      router.navigate('/(tabs)/settings');
    }
  }, [pathname, router]);

  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
          headerShown: false,
          tabBarButton: HapticTab,
          tabBarStyle: { display: 'none' },
          animation: 'shift',
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: '推荐',
            tabBarIcon: ({ color }) => <IconSymbol size={28} name="house.fill" color={color} />,
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Settings',
            tabBarIcon: ({ color }) => <IconSymbol size={28} name="gearshape.fill" color={color} />,
          }}
        />
      </Tabs>
      <BottomDock
        activeTab={isSettings ? 'settings' : 'oa'}
        onOA={handleOA}
        onSettings={handleSettings}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
