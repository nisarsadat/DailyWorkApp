import React from 'react';
import {
  TextInput as RNTextInput,
  StyleSheet,
  type TextInputProps,
} from 'react-native';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';

/**
 * Theme-aware TextInput component.
 * Supports light/dark mode, RTL, and the language's font family.
 */
export function Input({ style, ...props }: TextInputProps) {
  const { colors } = useTheme();
  const fontFamily = useFontFamily();

  return (
    <RNTextInput
      style={[
        styles.input,
        {
          backgroundColor: colors.surfaceVariant,
          borderColor: colors.border,
          color: colors.text,
          fontFamily: fontFamily('400'),
        },
        style,
      ]}
      placeholderTextColor={colors.textDisabled}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    minHeight: 48,
  },
});
