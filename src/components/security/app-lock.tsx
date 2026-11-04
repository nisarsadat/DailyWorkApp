import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text, Button } from '@/components/ui';
import { Avatar } from '@/components/ui/avatar';
import { useTheme } from '@/hooks/use-theme';
import { useAppLock } from '@/hooks/use-app-lock';
import { useFontFamily } from '@/hooks/use-app-fonts';
import { useProfile } from '@/hooks/use-profile';
import { useAuth } from '@/providers/auth-provider';
import { CloudAuthService } from '@/services/auth';
import { isWrongPasswordError } from '@/services/reset';
import { devLog } from '@/utils/dev-logger';

const authService = new CloudAuthService();

interface AppLockProps {
  children: React.ReactNode;
}

/**
 * Biometric app lock.
 *
 * The app stays mounted underneath; while locked an opaque overlay sits on top
 * of it and swallows every touch, so nothing behind it can be read or used.
 *
 * Unlocking works two ways:
 * - the device biometric prompt (auto-triggered once on lock),
 * - the account password, which is the honest fallback for web, for devices
 *   with no enrolled biometrics, and for a fingerprint sensor that gives up.
 */
export function AppLock({ children }: AppLockProps) {
  const { biometricLockEnabled, isUnlocked } = useAppLock();
  const locked = biometricLockEnabled && !isUnlocked;

  return (
    <View style={styles.host}>
      {children}
      {locked && <LockOverlay />}
    </View>
  );
}

function LockOverlay() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();
  const { session, signOut } = useAuth();
  const { data: profile } = useProfile(session?.userId, session?.email, session?.displayName);
  const {
    biometricsAvailable,
    platformSupported,
    isPrompting,
    error,
    clearError,
    unlock,
  } = useAppLock();

  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [checkingPassword, setCheckingPassword] = useState(false);

  // Entrance + a calm breathing pulse on the ring.
  const entrance = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const autoPrompted = useRef(false);

  useEffect(() => {
    Animated.timing(entrance, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [entrance, pulse]);

  const runShake = useCallback(() => {
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0.6, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }, [shake]);

  const handleUnlock = useCallback(async () => {
    const ok = await unlock();
    if (!ok) runShake();
  }, [unlock, runShake]);

  // Ask for the fingerprint/face as soon as the lock appears, but only once —
  // a cancelled prompt should not immediately re-open itself.
  useEffect(() => {
    if (!biometricsAvailable || autoPrompted.current) return;
    autoPrompted.current = true;
    void handleUnlock();
  }, [biometricsAvailable, handleUnlock]);

  const handlePasswordUnlock = useCallback(async () => {
    if (!session?.email) return;
    setCheckingPassword(true);
    setPasswordError(null);
    try {
      await authService.reauthenticate(session.email, password);
      setPassword('');
      await unlock();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      devLog('lock', `Password unlock failed: ${message}`);
      setPasswordError(
        isWrongPasswordError(message) ? t('lock.wrongPassword') : t('lock.verifyFailed'),
      );
      runShake();
    } finally {
      setCheckingPassword(false);
    }
  }, [password, runShake, session?.email, t, unlock]);

  const displayName =
    profile?.displayName ||
    session?.displayName ||
    (session?.email ? session.email.split('@')[0] : '');

  const rotate = shake.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-6deg', '0deg', '6deg'],
  });
  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.08] });

  const biometricLabel = t('lock.unlockButton');
  const message =
    error ??
    (biometricsAvailable ? t('lock.subtitle') : t('lock.passwordOnlySubtitle'));

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.overlay,
        { backgroundColor: colors.background, opacity: entrance },
      ]}
      accessibilityViewIsModal
      accessibilityRole="none"
      accessibilityLabel={t('lock.title')}
    >
      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={{ transform: [{ rotate }] }}>
          <View style={styles.avatarWrap}>
            <Animated.View
              style={[
                styles.pulseRing,
                {
                  borderColor: colors.primary,
                  transform: [{ scale: ringScale }],
                  opacity: ringOpacity,
                },
              ]}
            />
            <Avatar
              uri={profile?.avatar}
              name={displayName || session?.email || 'U'}
              size={96}
            />
            <View
              style={[styles.lockBadge, { backgroundColor: colors.primary, borderColor: colors.background }]}
            >
              <Ionicons name="lock-closed" size={16} color={colors.white} />
            </View>
          </View>
        </Animated.View>

        <Text variant="h3" color={colors.text} style={styles.title}>
          {t('lock.title')}
        </Text>
        {!!displayName && (
          <Text variant="body" color={colors.textSecondary} numberOfLines={1} style={styles.name}>
            {displayName}
          </Text>
        )}
        <Text variant="bodySmall" color={error ? colors.error : colors.textSecondary} style={styles.message}>
          {message}
        </Text>

        {showPassword ? (
          <View style={styles.passwordBlock}>
            <View
              style={[
                styles.passwordInputWrap,
                { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
              ]}
            >
              <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} />
              <TextInput
                style={[styles.passwordInput, { color: colors.text, fontFamily: fontFamily('400') }]}
                value={password}
                onChangeText={setPassword}
                placeholder={t('lock.passwordPlaceholder')}
                placeholderTextColor={colors.textDisabled}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="go"
                onSubmitEditing={handlePasswordUnlock}
                accessibilityLabel={t('lock.passwordPlaceholder')}
              />
            </View>
            {!!passwordError && (
              <Text variant="caption" color={colors.error} style={styles.passwordHint}>
                {passwordError}
              </Text>
            )}
            <Button
              title={t('lock.unlockWithPassword')}
              onPress={handlePasswordUnlock}
              variant="primary"
              fullWidth
              loading={checkingPassword}
              disabled={password.length === 0 || checkingPassword}
              style={styles.button}
            />
            {biometricsAvailable && (
              <Pressable onPress={() => setShowPassword(false)} style={styles.linkRow}>
                <Text variant="bodySmall" color={colors.primary}>
                  {biometricLabel}
                </Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.passwordBlock}>
            {biometricsAvailable ? (
              <Button
                title={biometricLabel}
                onPress={handleUnlock}
                variant="primary"
                fullWidth
                loading={isPrompting}
                style={styles.button}
              />
            ) : (
              <Button
                title={t('lock.usePassword')}
                onPress={() => {
                  clearError();
                  setShowPassword(true);
                }}
                variant="primary"
                fullWidth
                style={styles.button}
              />
            )}
            {biometricsAvailable && session?.email && (
              <Pressable
                onPress={() => {
                  clearError();
                  setShowPassword(true);
                }}
                style={styles.linkRow}
              >
                <Text variant="bodySmall" color={colors.primary}>
                  {t('lock.usePassword')}
                </Text>
              </Pressable>
            )}
            {!platformSupported && (
              <Text variant="caption" color={colors.textDisabled} style={styles.hint}>
                {t('lock.noBiometricHardware')}
              </Text>
            )}
          </View>
        )}

        <Pressable onPress={() => void signOut()} style={styles.signOutRow} accessibilityRole="button">
          <Ionicons name="log-out-outline" size={16} color={colors.textSecondary} />
          <Text variant="bodySmall" color={colors.textSecondary} style={styles.signOutLabel}>
            {t('auth.logout')}
          </Text>
        </Pressable>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1 },
  overlay: { zIndex: 1000, elevation: 1000 },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: 40,
  },
  avatarWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 26,
  },
  pulseRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
  },
  lockBadge: {
    position: 'absolute',
    end: -2,
    bottom: -2,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { marginBottom: 6, textAlign: 'center' },
  name: { marginBottom: 8, textAlign: 'center' },
  message: { textAlign: 'center', marginBottom: 24, paddingHorizontal: 8 },
  passwordBlock: { width: '100%', maxWidth: 360, alignItems: 'center' },
  passwordInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 52,
    width: '100%',
  },
  passwordInput: { flex: 1, fontSize: 16, paddingVertical: 0 },
  passwordHint: { marginTop: 8, alignSelf: 'flex-start' },
  button: { marginTop: 16 },
  linkRow: { paddingVertical: 14 },
  hint: { marginTop: 4, textAlign: 'center' },
  signOutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 32,
    padding: 8,
  },
  signOutLabel: {},
});
