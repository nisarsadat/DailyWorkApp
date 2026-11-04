import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '@/stores';
import { ExpoBiometricService, type BiometricCapability } from '@/services/security';
import { devLog } from '@/utils/dev-logger';

const biometricService = new ExpoBiometricService();

/** Re-lock after the app has been in the background for this long. */
const BACKGROUND_LOCK_AFTER_MS = 15_000;

/**
 * Owns everything about the biometric lock:
 * - what the device can do (`capability`),
 * - turning it on/off (which requires a successful biometric check first),
 * - unlocking, and auto-locking again after the app has been backgrounded.
 *
 * The screen that consumes this is `AppLock`, which blocks the UI while
 * `biometricLockEnabled && !isUnlocked`.
 */
export function useAppLock() {
  const { t } = useTranslation();
  const biometricLockEnabled = useAppStore((s) => s.biometricLockEnabled);
  const isUnlocked = useAppStore((s) => s.isUnlocked);
  const setBiometricLockEnabled = useAppStore((s) => s.setBiometricLockEnabled);
  const setIsUnlocked = useAppStore((s) => s.setIsUnlocked);

  const [capability, setCapability] = useState<BiometricCapability | null>(null);
  const [isPrompting, setIsPrompting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backgroundedAt = useRef<number | null>(null);

  useEffect(() => {
    let mounted = true;
    biometricService.checkAvailability().then((result) => {
      if (mounted) setCapability(result);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const promptMessage = t('lock.prompt');

  /** Show the biometric prompt. Returns true when the user was verified. */
  const authenticate = useCallback(async (): Promise<boolean> => {
    setIsPrompting(true);
    setError(null);
    try {
      const result = await biometricService.authenticate(promptMessage, {
        cancelLabel: t('common.cancel'),
      });
      if (result.success) return true;

      if (result.error === 'unavailable') {
        setError(t('lock.biometricUnavailable'));
      } else if (result.error === 'lockout') {
        setError(t('lock.lockout'));
      } else if (result.error === 'user_cancel') {
        setError(null);
      } else {
        setError(t('lock.failed'));
      }
      return false;
    } finally {
      setIsPrompting(false);
    }
  }, [promptMessage, t]);

  /** Verify biometrics and unlock the app. */
  const unlock = useCallback(async (): Promise<boolean> => {
    const verified = await authenticate();
    if (verified) setIsUnlocked(true);
    return verified;
  }, [authenticate, setIsUnlocked]);

  /**
   * Enable the lock.
   *
   * When the device has biometrics the user must pass a check first, otherwise
   * a forgotten sensor could lock them out of their own data. When it has none
   * (web, or a device with no enrolled fingerprint) the prompt can never
   * succeed, so the lock is enabled anyway and the account password becomes the
   * way in — refusing here would mean the lock simply could not be turned on.
   */
  const enableLock = useCallback(async (): Promise<boolean> => {
    const current = await biometricService.checkAvailability();
    setCapability(current);

    if (!current.available) {
      setError(null);
      setBiometricLockEnabled(true);
      setIsUnlocked(true);
      return true;
    }

    const verified = await authenticate();
    if (!verified) return false;
    setBiometricLockEnabled(true);
    setIsUnlocked(true);
    return true;
  }, [authenticate, setBiometricLockEnabled, setIsUnlocked]);

  const disableLock = useCallback(() => {
    // Leave `isUnlocked` true so turning the lock off never traps the user.
    setBiometricLockEnabled(false);
    setIsUnlocked(true);
    setError(null);
  }, [setBiometricLockEnabled, setIsUnlocked]);

  /** Lock immediately, e.g. from a "Lock now" row in Settings. */
  const lockNow = useCallback(() => {
    setIsUnlocked(false);
  }, [setIsUnlocked]);

  /**
   * Auto-lock when the app returns from a longer stint in the background, so
   * the lock actually protects the data after a phone is put down.
   */
  useEffect(() => {
    if (!biometricLockEnabled) return;

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        if (backgroundedAt.current === null) backgroundedAt.current = Date.now();
        return;
      }

      if (nextState === 'active' && backgroundedAt.current !== null) {
        const away = Date.now() - backgroundedAt.current;
        backgroundedAt.current = null;
        if (away >= BACKGROUND_LOCK_AFTER_MS) {
          devLog('lock', `Locking after ${Math.round(away / 1000)}s in background`);
          setIsUnlocked(false);
        }
      }
    });

    return () => subscription.remove();
  }, [biometricLockEnabled, setIsUnlocked]);

  return {
    capability,
    /** Biometrics can be used on this device right now. */
    biometricsAvailable: capability?.available ?? false,
    /** The platform has no biometric API at all (web). */
    platformSupported: capability?.supported ?? Platform.OS !== 'web',
    biometricLockEnabled,
    isUnlocked,
    isPrompting,
    error,
    clearError: () => setError(null),
    authenticate,
    unlock,
    enableLock,
    disableLock,
    lockNow,
  };
}
