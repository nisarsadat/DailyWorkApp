import { useCallback } from 'react';
import type { TextStyle } from 'react-native';
import { useAppStore } from '@/stores';
import { isRTL } from '@/i18n';
import { fontFamilyFor, type FontScript } from '@/theme/fonts';

/**
 * The script the current UI language is written in.
 * Dari and Pashto are Arabic-script, everything else is Latin.
 */
export function useFontScript(): FontScript {
  const locale = useAppStore((state) => state.locale);
  return isRTL(locale) ? 'arabic' : 'latin';
}

/**
 * Resolve the font family to use for a weight in the current language.
 *
 * Screens that render text through <Text> get this automatically; this hook
 * exists for the few places that build their own styles (TextInputs, header
 * options, chart labels).
 */
export function useFontFamily(): (weight?: TextStyle['fontWeight']) => string {
  const script = useFontScript();
  return useCallback((weight?: TextStyle['fontWeight']) => fontFamilyFor(script, weight), [script]);
}
