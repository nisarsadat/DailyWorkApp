/**
 * Centralized color palette.
 * Never hard-code colors in components — always reference this palette.
 */

export const palette = {
  // Brand colors
  primary: '#2563EB',
  primaryLight: '#60A5FA',
  primaryDark: '#1D4ED8',

  // Semantic colors
  success: '#16A34A',
  successLight: '#4ADE80',
  warning: '#D97706',
  warningLight: '#FBBF24',
  error: '#DC2626',
  errorLight: '#F87171',
  info: '#0891B2',
  infoLight: '#22D3EE',

  // Neutral palette
  white: '#FFFFFF',
  black: '#000000',
  gray: {
    50: '#F9FAFB',
    100: '#F3F4F6',
    200: '#E5E7EB',
    300: '#D1D5DB',
    400: '#9CA3AF',
    500: '#6B7280',
    600: '#4B5563',
    700: '#374151',
    800: '#1F2937',
    900: '#111827',
    950: '#030712',
  },
} as const;

/**
 * Theme colors interface — shared by light and dark themes.
 */
export interface ThemeColors {
  background: string;
  surface: string;
  surfaceVariant: string;
  border: string;
  text: string;
  textSecondary: string;
  textDisabled: string;
  primary: string;
  primaryLight: string;
  primaryDark: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  shadow: string;
  white: string;
}

/**
 * Light theme colors.
 */
export const lightTheme: ThemeColors = {
  background: palette.white,
  surface: palette.gray[50],
  surfaceVariant: palette.gray[100],
  border: palette.gray[200],
  text: palette.gray[900],
  textSecondary: palette.gray[600],
  textDisabled: palette.gray[400],
  primary: palette.primary,
  primaryLight: palette.primaryLight,
  primaryDark: palette.primaryDark,
  success: palette.success,
  warning: palette.warning,
  error: palette.error,
  info: palette.info,
  shadow: palette.black,
  white: palette.white,
};

/**
 * Dark theme colors — a deliberate dark fintech palette.
 * Deep neutral surfaces, quiet borders, one confident blue accent.
 */
export const darkTheme: ThemeColors = {
  background: '#0D0F14',
  surface: '#1A1D23',
  surfaceVariant: '#1D2026',
  border: 'rgba(255,255,255,0.06)',
  text: '#F5F5F5',
  textSecondary: '#8D929C',
  textDisabled: '#5C6270',
  primary: '#5797ED',
  primaryLight: '#3D7FD9',
  primaryDark: '#7AB5FF',
  success: '#31C875',
  warning: '#F4BD35',
  error: '#FF6268',
  info: '#22D3EE',
  shadow: '#000000',
  white: '#FFFFFF',
};
