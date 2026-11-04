import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { QueryProvider } from '@/providers/query-provider';
import { I18nProvider } from '@/providers/i18n-provider';
import { RTLProvider } from '@/providers/rtl-provider';
import { AuthProvider } from '@/providers/auth-provider';
import { SyncProvider } from '@/providers/sync-provider';
import { useTheme } from '@/hooks/use-theme';
import { AppLock } from '@/components/security/app-lock';
import { APP_FONT_MAP } from '@/theme';
import { connectivityService } from '@/services/connectivity';
import { getDatabase } from '@/database';
import { devLog } from '@/utils/dev-logger';

// Keep the splash screen visible while loading
SplashScreen.preventAutoHideAsync();

/**
 * Root layout — wraps the entire app with providers.
 */
export default function RootLayout() {
  const { mode } = useTheme();

  // Inter (Latin) + Noto Sans Arabic (Dari/Pashto) — which one a piece of text
  // uses is decided per-language in <Text> / useFontFamily().
  const [fontsLoaded] = useFonts(APP_FONT_MAP);

  /*
   * On web the exported HTML is prerendered before any font has loaded, so
   * holding the first paint on `fontsLoaded` there would make the client
   * hydrate into an empty tree and React would throw a hydration mismatch.
   * The browser paints with the fallback face and swaps to Inter / Noto Sans
   * Arabic as soon as the @font-face rules resolve, so web is always "ready";
   * native still waits, which is what keeps the launch flash-free.
   */
  const fontsReady = fontsLoaded || Platform.OS === 'web';

  useEffect(() => {
    // Initialize SQLite database at startup
    getDatabase()
      .then(() => devLog('db', 'Database initialized'))
      .catch((err) => devLog('db', `Database init error: ${err}`));

    // Start the connectivity service
    connectivityService.start();
    devLog('connectivity', 'Connectivity service started');

    return () => {
      connectivityService.stop();
    };
  }, []);

  useEffect(() => {
    if (fontsReady) {
      SplashScreen.hideAsync();
    }
  }, [fontsReady]);

  if (!fontsReady) {
    return null;
  }

  return (
    <QueryProvider>
      <AuthProvider>
        <SyncProvider>
          <I18nProvider>
            <RTLProvider>
              <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
              {/* The lock sits above every route: when it is on, nothing in
                  the app can be read or touched until the user unlocks. */}
              <AppLock>
                <Stack screenOptions={{ headerShown: false }} />
              </AppLock>
            </RTLProvider>
          </I18nProvider>
        </SyncProvider>
      </AuthProvider>
    </QueryProvider>
  );
}
