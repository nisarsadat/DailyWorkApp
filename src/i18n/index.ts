import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en/translation.json';
import faAF from './locales/fa-AF/translation.json';
import psAF from './locales/ps-AF/translation.json';

/**
 * RTL locales — Dari and Pashto use right-to-left script.
 */
export const RTL_LOCALES = ['fa-AF', 'ps-AF'] as const;

/**
 * Available locale configurations.
 */
export const LOCALE_CONFIG = {
  en: { label: 'English', nativeLabel: 'English', isRTL: false },
  'fa-AF': { label: 'Dari', nativeLabel: 'دری', isRTL: true },
  'ps-AF': { label: 'Pashto', nativeLabel: 'پښتو', isRTL: true },
} as const;

/**
 * Initialize i18next with all supported languages.
 */
i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    'fa-AF': { translation: faAF },
    'ps-AF': { translation: psAF },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false, // React already escapes
  },
  react: {
    useSuspense: false,
  },
});

/**
 * Check if a locale is RTL.
 */
export function isRTL(locale: string): boolean {
  return RTL_LOCALES.includes(locale as (typeof RTL_LOCALES)[number]);
}

export default i18n;
