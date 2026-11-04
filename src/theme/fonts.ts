import type { TextStyle } from 'react-native';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  NotoSansArabic_400Regular,
  NotoSansArabic_500Medium,
  NotoSansArabic_600SemiBold,
  NotoSansArabic_700Bold,
} from '@expo-google-fonts/noto-sans-arabic';

/**
 * Font families per script.
 *
 * The app ships two type families and picks between them by locale:
 * - `latin`  → Inter, for English (and any Latin text).
 * - `arabic` → Noto Sans Arabic, for Dari and Pashto. It is a proper Arabic
 *   type design (correct letter joining, heights and punctuation) instead of
 *   whatever the platform happens to substitute, and it carries Latin glyphs
 *   too so numbers and mixed strings stay consistent.
 *
 * Both families are loaded in `app/_layout.tsx` with `expo-font`, and each
 * weight is a separate family name — that is how react-native-web and Android
 * resolve a specific weight reliably.
 */
export const FONT_FAMILIES = {
  latin: {
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semibold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
  },
  arabic: {
    regular: 'NotoSansArabic_400Regular',
    medium: 'NotoSansArabic_500Medium',
    semibold: 'NotoSansArabic_600SemiBold',
    bold: 'NotoSansArabic_700Bold',
  },
} as const;

export type FontScript = keyof typeof FONT_FAMILIES;
export type FontWeightToken = keyof (typeof FONT_FAMILIES)['latin'];

/**
 * The `useFonts()` map for the root layout.
 */
export const APP_FONT_MAP = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  NotoSansArabic_400Regular,
  NotoSansArabic_500Medium,
  NotoSansArabic_600SemiBold,
  NotoSansArabic_700Bold,
} as const;

/**
 * Map any react-native font weight value onto one of our four tokens.
 */
export function fontWeightToken(weight?: TextStyle['fontWeight']): FontWeightToken {
  if (weight === undefined || weight === null) return 'regular';
  if (typeof weight === 'string' && weight.endsWith('00') === false) {
    // Named weights, e.g. 'bold' / 'normal'.
    if (weight === 'bold') return 'bold';
    if (weight === 'normal') return 'regular';
    return 'regular';
  }
  const numeric = Number(weight);
  if (Number.isNaN(numeric)) return 'regular';
  if (numeric >= 700) return 'bold';
  if (numeric >= 600) return 'semibold';
  if (numeric >= 500) return 'medium';
  return 'regular';
}

/**
 * Resolve a font family name for a script + weight, with a safe fallback.
 */
export function fontFamilyFor(
  script: FontScript,
  weight?: TextStyle['fontWeight'],
): string {
  const family = FONT_FAMILIES[script] ?? FONT_FAMILIES.latin;
  return family[fontWeightToken(weight)] ?? family.regular;
}
