import { useColorScheme } from 'react-native';
import { useAppStore } from '@/stores';
import { lightTheme, darkTheme, type ThemeColors } from '@/theme';

/**
 * Hook that provides theme colors based on the current mode.
 * Supports light, dark, and system (auto-detect) modes.
 */
export function useTheme(): {
  colors: ThemeColors;
  isDark: boolean;
  mode: 'light' | 'dark';
} {
  const systemColorScheme = useColorScheme();
  const themeMode = useAppStore((state) => state.themeMode);

  const isDark =
    themeMode === 'dark' || (themeMode === 'system' && systemColorScheme === 'dark');

  return {
    colors: isDark ? darkTheme : lightTheme,
    isDark,
    mode: isDark ? 'dark' : 'light',
  };
}
