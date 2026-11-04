import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '@/stores';
import '@/i18n';

interface I18nProviderProps {
  children: React.ReactNode;
}

/**
 * i18n provider that syncs the app's locale preference with i18next.
 */
export function I18nProvider({ children }: I18nProviderProps) {
  const { i18n } = useTranslation();
  const locale = useAppStore((state) => state.locale);

  useEffect(() => {
    if (i18n.language !== locale) {
      i18n.changeLanguage(locale);
    }
  }, [locale, i18n]);

  return <>{children}</>;
}
