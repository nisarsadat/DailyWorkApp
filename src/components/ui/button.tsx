import React from 'react';
import { TouchableOpacity, ActivityIndicator, type ViewStyle } from 'react-native';
import { Text } from './text';
import { useTheme } from '@/hooks/use-theme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'small' | 'medium' | 'large';
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
}

/**
 * Reusable Button component.
 * Uses theme colors — never hard-codes colors.
 */
export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'medium',
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
}: ButtonProps) {
  const { colors } = useTheme();

  const containerStyle: ViewStyle = {
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    opacity: disabled ? 0.5 : 1,
    width: fullWidth ? '100%' : undefined,
    ...(size === 'small'
      ? { paddingVertical: 6, paddingHorizontal: 12, minHeight: 32 }
      : size === 'large'
        ? { paddingVertical: 14, paddingHorizontal: 28, minHeight: 52 }
        : { paddingVertical: 10, paddingHorizontal: 20, minHeight: 44 }),
    ...(variant === 'primary'
      ? { backgroundColor: colors.primary }
      : variant === 'secondary'
        ? { backgroundColor: colors.surfaceVariant }
        : variant === 'outline'
          ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.primary }
          : variant === 'danger'
            ? { backgroundColor: colors.error }
            : { backgroundColor: 'transparent' }),
  };

  const textColor =
    variant === 'primary' || variant === 'danger'
      ? colors.white
      : variant === 'outline' || variant === 'ghost'
        ? colors.primary
        : colors.text;

  const fontSize = size === 'small' ? 12 : size === 'large' ? 16 : 14;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[containerStyle, style]}
      activeOpacity={0.7}
    >
      {loading ? (
        <ActivityIndicator
          color={textColor}
          size={size === 'small' ? 'small' : 'large'}
        />
      ) : (
        <Text
          variant="button"
          color={textColor}
          align="center"
          style={{ fontSize }}
        >
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
}
