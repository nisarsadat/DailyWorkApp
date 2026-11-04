import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './text';
import { useTheme } from '@/hooks/use-theme';

type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'neutral';

interface StatusBadgeProps {
  label: string;
  variant?: BadgeVariant;
  size?: 'small' | 'medium';
}

const variantColors: Record<BadgeVariant, string> = {
  success: '#16A34A',
  warning: '#D97706',
  error: '#DC2626',
  info: '#0891B2',
  neutral: '#6B7280',
};

/**
 * Compact status badge with color coding.
 * Used for active/overdue/completed/income/expense statuses.
 */
export function StatusBadge({ label, variant = 'neutral', size = 'small' }: StatusBadgeProps) {
  const { isDark } = useTheme();
  const bgColor = variantColors[variant] ?? variantColors.neutral;
  // Slightly lighter for dark mode
  const bg = isDark ? bgColor + '30' : bgColor + '18';

  return (
    <View style={[styles.badge, { backgroundColor: bg }, size === 'medium' ? styles.medium : null]}>
      <Text
        variant="caption"
        color={bgColor}
        style={{ fontWeight: '600', fontSize: size === 'medium' ? 11 : 10 }}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  medium: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
});
