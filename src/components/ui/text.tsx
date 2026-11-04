import React from 'react';
import { Text as RNText, StyleSheet, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';
import { textStyles, type textStyles as TextStylesType } from '@/theme/typography';

type TextVariant = keyof typeof TextStylesType;

interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: string;
  align?: 'left' | 'center' | 'right';
  children: React.ReactNode;
}

/**
 * Theme-aware Text component.
 * Use this instead of raw <Text> to ensure consistent styling.
 *
 * The font family follows the app language: Inter for Latin scripts, Noto Sans
 * Arabic for Dari/Pashto. The weight is taken from the variant, unless a style
 * prop overrides `fontWeight`, so "bold" body text still maps to a real bold
 * face rather than a synthetic one.
 */
export function Text({
  variant = 'body',
  color,
  align,
  style,
  children,
  ...props
}: AppTextProps) {
  const { colors } = useTheme();
  const fontFamily = useFontFamily();

  const styleOverride = StyleSheet.flatten(style) as TextStyle | undefined;
  const variantStyle = StyleSheet.flatten(textStyles[variant]) as TextStyle;
  const weight = styleOverride?.fontWeight ?? variantStyle.fontWeight;

  return (
    <RNText
      style={[
        textStyles[variant],
        { color: color ?? colors.text, fontFamily: fontFamily(weight) },
        align && { textAlign: align },
        style,
      ]}
      {...props}
    >
      {children}
    </RNText>
  );
}
