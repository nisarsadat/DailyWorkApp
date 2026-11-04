import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './text';
import { useTheme } from '@/hooks/use-theme';

interface DetailRowProps {
  label: string;
  value: string | number | React.ReactNode;
  valueColor?: string;
  /** Whether this row is the last in its group (no bottom border) */
  isLast?: boolean;
  /** Optional icon */
  icon?: React.ReactNode;
}

/**
 * Consistent detail row for showing label: value pairs.
 * Used in detail/profile screens for accounts, people, loans, etc.
 */
export function DetailRow({ label, value, valueColor, isLast = false, icon }: DetailRowProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.row, !isLast && { borderBottomColor: colors.border }]}>
      {icon && <View style={styles.iconWrap}>{icon}</View>}
      <Text variant="bodySmall" color={colors.textSecondary} style={styles.label}>
        {label}
      </Text>
      <View style={styles.valueWrap}>
        {typeof value === 'string' || typeof value === 'number' ? (
          <Text variant="body" color={valueColor ?? colors.text} style={{ fontWeight: '500' }}>
            {value}
          </Text>
        ) : (
          value
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconWrap: {
    marginRight: 10,
  },
  label: {
    flex: 1,
  },
  valueWrap: {
    alignItems: 'flex-end',
    maxWidth: '55%',
  },
});
