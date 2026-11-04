import React, { useEffect } from 'react';
import { I18nManager } from 'react-native';
import { useAppStore } from '@/stores';
import { isRTL } from '@/i18n';

interface RTLProviderProps {
  children: React.ReactNode;
}

/**
 * RTL provider that applies right-to-left layout for Dari and Pashto.
 * Uses React Native's I18nManager to set the global RTL state.
 */
export function RTLProvider({ children }: RTLProviderProps) {
  const locale = useAppStore((state) => state.locale);

  useEffect(() => {
    const shouldBeRTL = isRTL(locale);

    if (I18nManager.isRTL !== shouldBeRTL) {
      I18nManager.forceRTL(shouldBeRTL);
      I18nManager.allowRTL(shouldBeRTL);
    }
  }, [locale]);

  return <>{children}</>;
}
