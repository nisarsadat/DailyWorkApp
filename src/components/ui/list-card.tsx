import React from 'react';
import { View, StyleSheet, TouchableOpacity, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './text';
import { useTheme } from '@/hooks/use-theme';

interface ListCardProps {
  onPress?: () => void;
  style?: ViewStyle;
  children?: React.ReactNode;
  /** Icon for the left side */
  icon?: keyof typeof Ionicons.glyphMap;
  /** Icon background color (defaults to primary with opacity) */
  iconColor?: string;
  /** Main title */
  title: string;
  /** Subtitle below title */
  subtitle?: string;
  /** Right-side value text */
  value?: string;
  /** Value color override */
  valueColor?: string;
  /** Badge text shown on the right */
  badge?: string;
  /** Badge color */
  badgeColor?: string;
  /** Chevron arrow on the right */
  showChevron?: boolean;
  /** Disable the press effect */
  disabled?: boolean;
}

/**
 * Reusable list card with consistent styling.
 * Used for accounts, transactions, people, etc.
 */
export function ListCard({
  onPress,
  style,
  children,
  icon,
  iconColor,
  title,
  subtitle,
  value,
  valueColor,
  badge,
  badgeColor,
  showChevron = true,
  disabled = false,
}: ListCardProps) {
  const { colors } = useTheme();

  const content = (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      {/* Icon + Text */}
      <View style={styles.left}>
        {icon && (
          <View style={[styles.iconWrap, { backgroundColor: (iconColor ?? colors.primary) + '18' }]}>
            <Ionicons name={icon} size={20} color={iconColor ?? colors.primary} />
          </View>
        )}
        <View style={[styles.textWrap, icon ? { marginLeft: 12 } : null]}>
          <Text variant="body" color={colors.text} numberOfLines={1} style={{ fontWeight: '500' }}>
            {title}
          </Text>
          {subtitle && (
            <Text variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 2 }}>
              {subtitle}
            </Text>
          )}
        </View>
      </View>

      {/* Right side */}
      <View style={styles.right}>
        {badge && (
          <View style={[styles.badge, { backgroundColor: (badgeColor ?? colors.primary) + '20' }]}>
            <Text variant="caption" color={badgeColor ?? colors.primary} style={{ fontWeight: '600' }}>
              {badge}
            </Text>
          </View>
        )}
        {value && (
          <Text variant="body" color={valueColor ?? colors.text} style={{ fontWeight: '600' }}>
            {value}
          </Text>
        )}
        {showChevron && (
          <Ionicons name="chevron-forward" size={16} color={colors.textDisabled} style={{ marginLeft: 6 }} />
        )}
      </View>

      {/* Optional children below the main row */}
      {children}
    </View>
  );

  if (onPress && !disabled) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textWrap: {
    flex: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
});
