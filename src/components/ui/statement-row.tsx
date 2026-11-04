import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './text';
import { useTheme } from '@/hooks/use-theme';

type Direction = 'in' | 'out';

interface StatementRowProps {
  /** Direction of money flow: 'in' = received, 'out' = paid */
  direction: Direction;
  /** Type label, e.g. "Received", "Paid", "Loan Given" */
  typeLabel: string;
  /** Amount with currency formatted */
  amount: string;
  /** Amount color */
  amountColor?: string;
  /** Related person/account, e.g. "Ahmad • Cash AFN" */
  relatedTo?: string;
  /** Date string */
  date: string;
  /** Optional note */
  note?: string;
  /** On press handler */
  onPress?: () => void;
}

/**
 * Compact statement row for history/activity displays.
 * Shows: direction icon + type, amount, related info, date.
 */
export function StatementRow({
  direction,
  typeLabel,
  amount,
  amountColor,
  relatedTo,
  date,
  note,
  onPress,
}: StatementRowProps) {
  const { colors } = useTheme();
  const isIn = direction === 'in';
  const accentColor = isIn ? colors.success : colors.error;
  const color = amountColor ?? accentColor;

  const content = (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      {/* Direction icon */}
      <View style={[styles.iconWrap, { backgroundColor: accentColor + '18' }]}>
        <Ionicons
          name={isIn ? 'arrow-down-outline' : 'arrow-up-outline'}
          size={14}
          color={accentColor}
        />
      </View>

      {/* Main info */}
      <View style={styles.info}>
        <Text variant="caption" color={colors.text} style={{ fontWeight: '600' }}>
          {typeLabel}
        </Text>
        {relatedTo && (
          <Text variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 1 }}>
            {relatedTo}
          </Text>
        )}
        {note && (
          <Text variant="caption" color={colors.textDisabled} numberOfLines={1} style={{ marginTop: 1 }}>
            {note}
          </Text>
        )}
      </View>

      {/* Right side: amount + date */}
      <View style={styles.right}>
        <Text variant="bodySmall" color={color} style={{ fontWeight: '600' }}>
          {amount}
        </Text>
        <Text variant="caption" color={colors.textDisabled} style={{ marginTop: 2 }}>
          {date}
        </Text>
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  info: {
    flex: 1,
  },
  right: {
    alignItems: 'flex-end',
    marginLeft: 8,
  },
});
