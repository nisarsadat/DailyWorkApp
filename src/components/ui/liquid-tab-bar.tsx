import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  I18nManager,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { CommonActions } from 'expo-router/build/react-navigation/core';
import { Text } from './text';
import { useTheme } from '@/hooks/use-theme';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export type LiquidTabBarProps = BottomTabBarProps;

/**
 * `emit`/`dispatch` exist on the bar-level navigation helper at runtime (the
 * stock tab bar calls both), but its public `emit` type is narrower than a
 * plain object, so we cast through this structural type at the call site.
 */
interface TabNavigation {
  emit: (event: {
    type: string;
    target?: string;
    canPreventDefault?: boolean;
  }) => unknown;
  dispatch: (action: unknown) => void;
}

const DOCK_HEIGHT = 60;
const DOCK_MARGIN = 12;
const FLOAT_GAP = 10;
const ICON_SIZE = 22;

/**
 * Liquid bottom tab bar.
 *
 * A floating rounded dock with a "blob" indicator that springs between tabs,
 * stretches while travelling (the liquid feel) and settles with a wobble.
 * The active icon pops slightly; labels tint with the theme.
 *
 * Renders the same destinations as the default bar (routes hidden with
 * `href: null` are skipped) and keeps tab state intact by navigating to the
 * route name, mirroring the default tab-press behaviour (emit → navigate).
 */
export function LiquidTabBar({ state, descriptors, navigation, insets }: LiquidTabBarProps) {
  const { colors } = useTheme();
  const isRTL = I18nManager.isRTL;

  // expo-router converts a screen's `href: null` option into
  // `tabBarItemStyle: { display: 'none' }` with a null tabBarButton, so skip
  // routes hidden that way (keeps e.g. reminders out of the dock).
  const routes = useMemo(
    () =>
      state.routes.filter((route) => {
        const itemStyle = descriptors[route.key]?.options.tabBarItemStyle;
        const style = Array.isArray(itemStyle)
          ? Object.assign({}, ...itemStyle)
          : itemStyle;
        return style?.display !== 'none';
      }),
    [state.routes, descriptors],
  );
  const count = routes.length;

  const [rowWidth, setRowWidth] = useState(0);
  const itemWidth = count > 0 && rowWidth > 0 ? rowWidth / count : 0;

  // Blob travel + travel stretch
  const indicatorX = useRef(new Animated.Value(0)).current;
  const stretch = useRef(new Animated.Value(1)).current;
  // Per-tab icon pop
  const scales = useRef<Animated.Value[]>([]).current;
  while (scales.length < count) scales.push(new Animated.Value(1));

  const activePos = isRTL ? count - 1 - state.index : state.index;

  // Slide the blob (with a liquid stretch) whenever the tab changes or the
  // dock is measured/rotated.
  useEffect(() => {
    if (itemWidth <= 0) return;
    Animated.spring(indicatorX, {
      toValue: activePos * itemWidth,
      friction: 6,
      tension: 170,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
    Animated.sequence([
      Animated.timing(stretch, {
        toValue: 1.25,
        duration: 130,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(stretch, {
        toValue: 1,
        friction: 3.5,
        tension: 140,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [activePos, itemWidth, indicatorX, stretch]);

  // Pop the active icon, relax the others.
  useEffect(() => {
    Animated.parallel(
      scales.slice(0, count).map((value, index) =>
        Animated.spring(value, {
          toValue: index === state.index ? 1.16 : 1,
          friction: 5,
          tension: 200,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ),
    ).start();
  }, [state.index, count, scales]);

  if (count === 0) return null;

  const blobWidth = Math.max(itemWidth - 14, 0);

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.root,
        { marginBottom: insets.bottom + FLOAT_GAP, paddingHorizontal: DOCK_MARGIN },
      ]}
    >
      <View
        style={[
          styles.dock,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            shadowColor: colors.shadow,
          },
        ]}
      >
        {/* Liquid blob */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.blob,
            {
              width: blobWidth,
              opacity: blobWidth > 0 ? 1 : 0,
              backgroundColor: colors.primary + '1A',
              transform: [{ translateX: indicatorX }, { scaleX: stretch }],
            },
          ]}
        />

        <View
          style={styles.row}
          onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
        >
          {routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const focused = index === state.index;
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name;
            const color = focused ? colors.primary : colors.textDisabled;

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                style={styles.item}
                onPress={() => {
                  const helper = navigation as unknown as TabNavigation;
                  const event = helper.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  }) as { defaultPrevented?: boolean } | void;
                  if (!focused && !event?.defaultPrevented) {
                    helper.dispatch({
                      ...CommonActions.navigate(route),
                      target: state.key,
                    });
                  }
                }}
                onPressIn={() => {
                  Animated.spring(scales[index], {
                    toValue: focused ? 1.24 : 0.94,
                    friction: 4,
                    tension: 220,
                    useNativeDriver: USE_NATIVE_DRIVER,
                  }).start();
                }}
                onPressOut={() => {
                  Animated.spring(scales[index], {
                    toValue: focused ? 1.16 : 1,
                    friction: 5,
                    tension: 200,
                    useNativeDriver: USE_NATIVE_DRIVER,
                  }).start();
                }}
              >
                <Animated.View
                  style={[styles.itemContent, { transform: [{ scale: scales[index] }] }]}
                >
                  {options.tabBarIcon?.({ focused, color, size: ICON_SIZE })}
                  <Text
                    variant="caption"
                    color={color}
                    style={[styles.label, focused && styles.labelActive]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </Animated.View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  dock: {
    height: DOCK_HEIGHT,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    overflow: 'hidden',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  blob: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    left: 7,
    borderRadius: 17,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemContent: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: DOCK_HEIGHT - 16,
    minWidth: '70%',
  },
  label: {
    marginTop: 2,
    fontSize: 10.5,
  },
  labelActive: {
    fontWeight: '700',
  },
});
