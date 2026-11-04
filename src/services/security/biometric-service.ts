import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { devLog } from '@/utils/dev-logger';

/**
 * The kind of biometric security a device offers.
 * `iris` is reported by some Android devices; the UI treats it as "biometric".
 */
export type BiometricType = 'fingerprint' | 'face' | 'iris' | 'none';

/** What the device can actually do right now. */
export interface BiometricCapability {
  /** Hardware present AND at least one biometric enrolled. */
  available: boolean;
  /** The device has biometric hardware. */
  hardware: boolean;
  /** The user has enrolled at least one fingerprint/face. */
  enrolled: boolean;
  /** Preferred biometric type to name in the UI. */
  type: BiometricType;
  /** Whether the platform supports this at all (web does not). */
  supported: boolean;
}

/** Result of an authentication prompt. */
export interface BiometricAuthResult {
  success: boolean;
  /** Why it failed, when it did. 'user_cancel' and 'lockout' deserve different copy. */
  error?: 'user_cancel' | 'lockout' | 'unavailable' | 'failed' | 'error';
}

export interface BiometricService {
  /** Probe hardware + enrollment. Never throws. */
  checkAvailability(): Promise<BiometricCapability>;
  /** Backwards-compatible shorthand for the available biometric type. */
  isAvailable(): Promise<BiometricType>;
  /** Prompt the user for biometric authentication. Never throws. */
  authenticate(promptMessage: string, options?: { cancelLabel?: string }): Promise<BiometricAuthResult>;
  /** Whether the user has enrolled biometrics. */
  hasEnrolledBiometrics(): Promise<boolean>;
}

const UNSUPPORTED: BiometricCapability = {
  available: false,
  hardware: false,
  enrolled: false,
  type: 'none',
  supported: false,
};

/**
 * Biometric lock implementation backed by `expo-local-authentication`.
 *
 * Web has no biometric API, so it always reports unavailable — the lock screen
 * then falls back to verifying the account password, which keeps the feature
 * usable (and testable) in the web preview build.
 */
export class ExpoBiometricService implements BiometricService {
  async checkAvailability(): Promise<BiometricCapability> {
    if (Platform.OS === 'web') return UNSUPPORTED;

    try {
      const hardware = await LocalAuthentication.hasHardwareAsync();
      if (!hardware) {
        return { ...UNSUPPORTED, supported: true, hardware: false };
      }

      const enrolled = await LocalAuthentication.isEnrolledAsync();
      const types = await LocalAuthentication.supportedAuthenticationTypesAsync();

      let type: BiometricType = 'none';
      if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
        type = 'face';
      } else if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
        type = 'fingerprint';
      } else if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
        type = 'iris';
      } else if (enrolled) {
        // Hardware + enrollment but no typed support reported — still usable.
        type = 'fingerprint';
      }

      return { available: hardware && enrolled, hardware, enrolled, type, supported: true };
    } catch (err) {
      devLog('biometric', `Availability check failed: ${err}`);
      return UNSUPPORTED;
    }
  }

  async isAvailable(): Promise<BiometricType> {
    const capability = await this.checkAvailability();
    return capability.available ? capability.type : 'none';
  }

  async hasEnrolledBiometrics(): Promise<boolean> {
    if (Platform.OS === 'web') return false;
    try {
      return await LocalAuthentication.isEnrolledAsync();
    } catch {
      return false;
    }
  }

  async authenticate(
    promptMessage: string,
    options?: { cancelLabel?: string },
  ): Promise<BiometricAuthResult> {
    if (Platform.OS === 'web') return { success: false, error: 'unavailable' };

    try {
      const capability = await this.checkAvailability();
      if (!capability.available) return { success: false, error: 'unavailable' };

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage,
        cancelLabel: options?.cancelLabel,
        // Device PIN/pattern stays available as a fallback so a fingerprint
        // sensor failure never locks a user out of their own data.
        disableDeviceFallback: false,
        fallbackLabel: 'Use device passcode',
      });

      if (result.success) return { success: true };

      const code = 'error' in result ? result.error : undefined;
      if (code === 'user_cancel' || code === 'system_cancel' || code === 'app_cancel') {
        return { success: false, error: 'user_cancel' };
      }
      if (code === 'lockout') return { success: false, error: 'lockout' };
      return { success: false, error: 'failed' };
    } catch (err) {
      devLog('biometric', `Authentication error: ${err}`);
      return { success: false, error: 'error' };
    }
  }
}
