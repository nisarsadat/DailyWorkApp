import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Dimensions,
  Easing,
  I18nManager,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './text';
import { Avatar } from './avatar';
import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/hooks/use-profile';
import { useAuth } from '@/providers/auth-provider';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
/** Drawer never takes more than ~82% of the screen so the dashboard stays visible. */
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.82, 360);
/** Matches the reference feel: quick, but never abrupt. */
const ANIMATION_DURATION = 260;
/** Extra time for the drawer to slide away before we navigate. */
const NAVIGATION_DELAY = 180;

interface SideMenuProps {
  visible: boolean;
  onClose: () => void;
}

interface MenuItem {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  route: string;
  isTab: boolean;
}

/**
 * Mobile drawer navigation.
 *
 * Behaviour contract:
 * - Hamburger opens it (`visible`).
 * - The X button closes it.
 * - Tapping the dark overlay (anywhere outside the drawer) closes it.
 * - Tapping *inside* the drawer never closes it — the drawer is a sibling of the
 *   overlay, so touches can never bubble from one to the other.
 * - Android hardware back closes it before leaving the screen.
 */
export function SideMenu({ visible, onClose }: SideMenuProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const { session, signOut } = useAuth();
  const { data: profile } = useProfile(session?.userId, session?.email, session?.displayName);

  // In RTL the drawer is anchored to the right edge (the "start" side).
  const isRTL = I18nManager.isRTL;

  // Mounted a moment longer than `visible` so the exit animation can play.
  const [mounted, setMounted] = useState(visible);
  // 0 = fully closed/off-screen, 1 = fully open.
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;
  // Lets the exit callback know whether a newer open request has arrived, so a
  // fast close → open → close never leaves the drawer half-rendered.
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(progress, {
        toValue: 1,
        duration: ANIMATION_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      return;
    }

    Animated.timing(progress, {
      toValue: 0,
      duration: ANIMATION_DURATION,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !visibleRef.current) setMounted(false);
    });
  }, [visible, progress]);

  // The Android back button should dismiss the drawer, not navigate away.
  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [visible, onClose]);

  const handleNavigate = useCallback(
    (route: string, isTab: boolean) => {
      onClose();
      if (route === pathname) return;
      setTimeout(() => {
        if (isTab) {
          router.navigate(route as never);
        } else {
          router.push(route as never);
        }
      }, NAVIGATION_DELAY);
    },
    [onClose, pathname, router],
  );

  const handleSignOut = useCallback(() => {
    onClose();
    setTimeout(() => signOut(), NAVIGATION_DELAY);
  }, [onClose, signOut]);

  if (!mounted) return null;

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [isRTL ? DRAWER_WIDTH : -DRAWER_WIDTH, 0],
  });

  const sections: { title?: string; items: MenuItem[] }[] = [
    {
      items: [
        { icon: 'home-outline', label: t('tabs.home'), route: '/(main)', isTab: true },
        { icon: 'wallet-outline', label: t('tabs.accounts'), route: '/(main)/accounts', isTab: true },
        {
          icon: 'swap-horizontal-outline',
          label: t('tabs.transactions'),
          route: '/(main)/transactions',
          isTab: true,
        },
      ],
    },
    {
      items: [
        { icon: 'cash-outline', label: t('tabs.loans'), route: '/(main)/loans', isTab: true },
        {
          icon: 'document-text-outline',
          label: t('tabs.report'),
          route: '/(main)/reports',
          isTab: true,
        },
      ],
    },
    {
      items: [
        {
          icon: 'notifications-outline',
          label: t('tabs.reminders'),
          route: '/(main)/reminders',
          isTab: true,
        },
        { icon: 'settings-outline', label: t('settings.title'), route: '/(settings)', isTab: false },
      ],
    },
  ];

  const isActive = (item: MenuItem) =>
    pathname === item.route ||
    (item.route === '/(main)' && (pathname === '/(main)' || pathname === '/(main)/index'));

  const displayName =
    profile?.displayName ||
    session?.displayName ||
    (session?.email ? session.email.split('@')[0] : t('common.noData'));

  return (
    <View style={styles.host} pointerEvents="box-none">
      {/* ── Overlay: sits above the dashboard, below the drawer ──────── */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('common.closeMenu')}
        accessibilityHint={t('common.closeMenu')}
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.overlay, { opacity: progress }]}
        />
      </Pressable>

      {/* ── Drawer: always above the overlay ────────────────────────── */}
      <Animated.View
        accessibilityViewIsModal
        style={[
          styles.drawer,
          {
            width: DRAWER_WIDTH,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            transform: [{ translateX }],
          },
        ]}
      >
        {/* Header — the close button lives in normal flow so it is always hittable */}
        <View style={[styles.drawerHeader, { borderBottomColor: colors.border }]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.closeMenu')}
            hitSlop={12}
            style={({ pressed }) => [
              styles.closeButton,
              { backgroundColor: pressed ? colors.surfaceVariant : colors.background },
            ]}
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.drawerScroll}
          contentContainerStyle={styles.drawerScrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Profile */}
          <View style={styles.profileSection}>
            <View style={styles.avatar}>
              <Avatar uri={profile?.avatar} name={displayName} size={68} ring />
            </View>
            <Text variant="h4" color={colors.text} style={styles.userName} numberOfLines={1}>
              {displayName}
            </Text>
            {!!session?.email && (
              <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
                {session.email}
              </Text>
            )}
          </View>

          {/* Navigation */}
          {sections.map((section, index) => (
            <View key={index} style={styles.menuSection}>
              {!!section.title && (
                <Text variant="caption" color={colors.textDisabled} style={styles.sectionTitle}>
                  {section.title}
                </Text>
              )}
              {section.items.map((item) => {
                const active = isActive(item);
                const tint = active ? colors.primary : colors.textSecondary;
                return (
                  <Pressable
                    key={item.route}
                    onPress={() => handleNavigate(item.route, item.isTab)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => [
                      styles.menuItem,
                      active && { backgroundColor: colors.primary + '14' },
                      pressed && !active && { backgroundColor: colors.surfaceVariant },
                    ]}
                  >
                    <Ionicons name={item.icon} size={22} color={tint} />
                    <Text
                      variant="body"
                      color={active ? colors.primary : colors.text}
                      style={styles.menuLabel}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                    {active && (
                      <View style={[styles.activeDot, { backgroundColor: colors.primary }]} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}

          {/* Sign out */}
          <View style={styles.menuSection}>
            <Pressable
              onPress={handleSignOut}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.menuItem,
                pressed && { backgroundColor: colors.error + '14' },
              ]}
            >
              <Ionicons name="log-out-outline" size={22} color={colors.error} />
              <Text variant="body" color={colors.error} style={styles.menuLabel}>
                {t('auth.logout')}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
    zIndex: 100,
    elevation: Platform.OS === 'android' ? 100 : undefined,
  },
  overlay: {
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    borderTopEndRadius: 24,
    borderBottomEndRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    elevation: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerScroll: {
    flex: 1,
  },
  drawerScrollContent: {
    paddingBottom: 32,
  },
  profileSection: {
    paddingTop: 20,
    paddingBottom: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  avatar: {
    marginBottom: 12,
  },
  userName: {
    marginBottom: 4,
  },
  menuSection: {
    paddingHorizontal: 10,
    paddingTop: 10,
  },
  sectionTitle: {
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginBottom: 2,
  },
  menuLabel: {
    flex: 1,
    marginStart: 14,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
