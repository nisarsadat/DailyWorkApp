import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import type { ThemeColors } from '@/theme';

export interface ShareBarItem {
  id: string;
  label: string;
  /** Value the bar length represents (cents). */
  valueCents: number;
  color: string;
  /** Optional trailing note, e.g. a currency code. */
  hint?: string;
}

interface ShareBarsProps {
  items: ShareBarItem[];
  colors: ThemeColors;
  /** Formats every amount shown on the right. */
  formatValue: (valueCents: number) => string;
  /** Show at most this many rows (largest first). */
  limit?: number;
  emptyLabel?: string;
}

/**
 * Horizontal share bars — each row's bar is proportionally as long as its
 * share of the largest row. Used for category breakdowns and account
 * standings. Plain Views only, so it behaves identically on web.
 */
export function ShareBars({
  items,
  colors,
  formatValue,
  limit = 6,
  emptyLabel,
}: ShareBarsProps) {
  const progress = useRef(new Animated.Value(0)).current;

  const visible = useMemo(
    () => [...items].sort((a, b) => b.valueCents - a.valueCents).slice(0, limit),
    [items, limit],
  );

  const max = useMemo(
    () => visible.reduce((highest, item) => Math.max(highest, item.valueCents), 0),
    [visible],
  );

  const signature = useMemo(
    () => visible.map((item) => `${item.id}:${item.valueCents}`).join('|'),
    [visible],
  );

  useEffect(() => {
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 680,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [signature, progress]);

  if (visible.length === 0) {
    return (
      <Text variant="caption" color={colors.textDisabled} align="center">
        {emptyLabel ?? '—'}
      </Text>
    );
  }

  return (
    <View style={styles.root}>
      {visible.map((item) => {
        const share = max > 0 ? Math.max(0.02, item.valueCents / max) : 0;
        const width = progress.interpolate({
          inputRange: [0, 1],
          outputRange: ['0%', `${share * 100}%`],
        });

        return (
          <View key={item.id} style={styles.row}>
            <View style={styles.headerRow}>
              <Text variant="bodySmall" color={colors.text} numberOfLines={1} style={styles.label}>
                {item.label}
              </Text>
              <Text variant="caption" color={colors.textSecondary}>
                {formatValue(item.valueCents)}
                {item.hint ? ` ${item.hint}` : ''}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.surfaceVariant }]}>
              <Animated.View style={[styles.fill, { width, backgroundColor: item.color }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 12,
  },
  row: {
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    flex: 1,
    fontWeight: '600',
  },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
});
