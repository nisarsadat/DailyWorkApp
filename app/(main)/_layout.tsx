import React, { useEffect, useRef, useState } from 'react';
import { Dimensions, Pressable, StyleSheet, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';
import { Text } from '@/components/ui';
import { useAuth } from '@/providers/auth-provider';
import { SideMenu } from '@/components/ui/side-menu';
import { LiquidTabBar } from '@/components/ui/liquid-tab-bar';
import { GlobalSearchOverlay } from '@/components/search/global-search-overlay';
import { devLog } from '@/utils/dev-logger';

/** Below this width the header search control collapses to just its icon. */
const COMPACT_HEADER_WIDTH = 420;

/**
 * Main group layout: bottom tab bar + slide-out drawer.
 *
 * Route guard: unauthenticated users cannot access main screens.
 */
export default function MainLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const fontFamily = useFontFamily();
  const navigatedRef = useRef(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [searchVisible, setSearchVisible] = useState(false);
  const [headerCompact, setHeaderCompact] = useState(
    Dimensions.get('window').width < COMPACT_HEADER_WIDTH,
  );

  // The search control is a real field on wide screens and an icon on phones.
  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setHeaderCompact(window.width < COMPACT_HEADER_WIDTH);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!isAuthenticated && !navigatedRef.current) {
      navigatedRef.current = true;
      devLog('auth', 'MainLayout: user not authenticated, redirecting to login');
      router.replace('/(auth)/login');
    }
  }, [isAuthenticated, router]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <Tabs
        tabBar={(props) => <LiquidTabBar {...props} />}
        screenOptions={{
          headerShown: true,
          headerStyle: {
            backgroundColor: colors.background,
            elevation: 0,
            shadowOpacity: 0,
          },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: {
            fontWeight: '700',
            fontSize: 18,
            fontFamily: fontFamily('700'),
          },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textDisabled,
          tabBarHideOnKeyboard: true,
          headerLeft: () => (
            <Pressable
              onPress={() => setMenuVisible(true)}
              accessibilityRole="button"
              accessibilityLabel={t('common.openMenu')}
              hitSlop={12}
              style={({ pressed }) => [styles.menuButton, pressed && styles.menuButtonPressed]}
            >
              <Ionicons name="menu" size={26} color={colors.text} />
            </Pressable>
          ),
          headerRight: () => (
            <View style={styles.headerRight}>
              <Pressable
                onPress={() => setSearchVisible(true)}
                accessibilityRole="search"
                accessibilityLabel={t('search.open')}
                accessibilityHint={t('search.scopeHint')}
                style={({ pressed }) => [
                  styles.searchBar,
                  headerCompact && styles.searchBarCompact,
                  {
                    backgroundColor: colors.surfaceVariant,
                    borderColor: colors.border,
                  },
                  pressed && styles.menuButtonPressed,
                ]}
              >
                <Ionicons name="search" size={16} color={colors.textSecondary} />
                {!headerCompact && (
                  <Text
                    variant="bodySmall"
                    color={colors.textDisabled}
                    numberOfLines={1}
                    style={styles.searchBarLabel}
                  >
                    {t('search.placeholder')}
                  </Text>
                )}
              </Pressable>

              <Pressable
                onPress={() => router.push('/(modals)/currency-rates')}
                accessibilityRole="button"
                accessibilityLabel={t('settings.currencyRates.title')}
                hitSlop={12}
                style={({ pressed }) => [
                  styles.rateButton,
                  { backgroundColor: colors.primary + '1A' },
                  pressed && styles.menuButtonPressed,
                ]}
              >
                <Ionicons name="logo-usd" size={15} color={colors.primary} />
              </Pressable>
            </View>
          ),
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t('tabs.home'),
            tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="accounts"
          options={{
            title: t('tabs.accounts'),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="wallet-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="transactions"
          options={{
            title: t('tabs.transactions'),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="swap-horizontal-outline" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="loans"
          options={{
            title: t('tabs.loans'),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="cash-outline" size={size} color={color} />
            ),
          }}
        />
        {/*
         * Reminders stays a real route but is reached from the drawer, so the
         * bottom bar keeps the four primary destinations from the design.
         */}
        <Tabs.Screen name="reminders" options={{ href: null, title: t('tabs.reminders') }} />
        {/*
         * Reports (accounts + loans) is also reached from the drawer; it stays a
         * real route so its screens keep the standard header.
         */}
        <Tabs.Screen name="reports" options={{ href: null, title: t('tabs.report') }} />
      </Tabs>

      <SideMenu visible={menuVisible} onClose={() => setMenuVisible(false)} />

      <GlobalSearchOverlay
        visible={searchVisible}
        onClose={() => setSearchVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  menuButton: {
    paddingStart: 14,
    paddingEnd: 8,
    paddingVertical: 8,
    borderRadius: 10,
  },
  menuButtonPressed: {
    opacity: 0.6,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginEnd: 4,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 11,
    width: 168,
  },
  searchBarCompact: {
    width: 34,
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  searchBarLabel: { flex: 1 },
  rateButton: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
