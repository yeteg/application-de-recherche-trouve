import { HankenGrotesk_400Regular, HankenGrotesk_500Medium, HankenGrotesk_700Bold, useFonts } from '@expo-google-fonts/hanken-grotesk';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastHost } from '../components/Toast';
import { loadStore, useStore } from '../store';
import { useTheme } from '../theme';

SplashScreen.preventAutoHideAsync();
loadStore();

export default function Layout() {
  const [loaded, fontError] = useFonts({ HankenGrotesk_400Regular, HankenGrotesk_500Medium, HankenGrotesk_700Bold });
  const { ready } = useStore();
  const { c, dark } = useTheme();
  const go = ready && (loaded || Boolean(fontError));
  useEffect(() => { if (go) SplashScreen.hideAsync(); }, [go]);
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.bg).catch(() => {}); }, [c.bg]);
  if (!go) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right', animationDuration: 220 }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
      <ToastHost />
    </SafeAreaProvider>
  );
}
