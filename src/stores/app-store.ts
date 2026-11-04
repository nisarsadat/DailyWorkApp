import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupportedLocale, ThemeMode } from '@/models';

/**
 * Global application state.
 * Only stores small, non-financial preferences:
 * - theme, language, biometric lock, temporary UI flags
 */
interface AppState {
  /** Selected language locale */
  locale: SupportedLocale;
  /** Theme mode */
  themeMode: ThemeMode;
  /** Whether biometric lock is enabled */
  biometricLockEnabled: boolean;
  /** Whether the app has been unlocked this session */
  isUnlocked: boolean;
  /** Whether onboarding has been completed */
  onboardingCompleted: boolean;

  // Actions
  setLocale: (locale: SupportedLocale) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setBiometricLockEnabled: (enabled: boolean) => void;
  setIsUnlocked: (unlocked: boolean) => void;
  setOnboardingCompleted: (completed: boolean) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      locale: 'en',
      themeMode: 'system',
      biometricLockEnabled: false,
      isUnlocked: true,
      onboardingCompleted: false,

      setLocale: (locale) => set({ locale }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setBiometricLockEnabled: (biometricLockEnabled) => set({ biometricLockEnabled }),
      setIsUnlocked: (isUnlocked) => set({ isUnlocked }),
      setOnboardingCompleted: (onboardingCompleted) => set({ onboardingCompleted }),
    }),
    {
      name: 'app-store',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        locale: state.locale,
        themeMode: state.themeMode,
        biometricLockEnabled: state.biometricLockEnabled,
        onboardingCompleted: state.onboardingCompleted,
        // isUnlocked is deliberately NOT persisted — see below.
      }),
      onRehydrateStorage: () => (state) => {
        // Start every launch locked when the biometric lock is on. Without
        // this the lock would only ever engage on the very first launch,
        // because the un-persisted default of `isUnlocked` is true.
        if (state?.biometricLockEnabled) {
          state.setIsUnlocked(false);
        }
      },
    },
  ),
);
