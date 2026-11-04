import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Modal,
  View,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
  Animated,
  Easing,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text, Button } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/**
 * The three confirmation steps the user must walk through before the
 * password step unlocks.
 */
type Step = 'intro' | 'understand' | 'final';

interface ResetDataFlowProps {
  visible: boolean;
  email: string;
  onClose: () => void;
  /**
   * Verify the account password. Return true when the password is correct.
   * The actual wipe happens inside this callback once it returns true.
   */
  onConfirmWithPassword: (password: string) => Promise<boolean>;
}

/**
 * Animated "Reset all data" flow.
 *
 * Step 1 (intro): the button shakes in and the danger is explained.
 * Step 2 (understand): three fact cards flip/slide in one by one; the user
 *   must check a box acknowledging permanent deletion.
 * Step 3 (final): the reset icon pulses like a heartbeat and the user types
 *   the account password — the third and last confirmation. Nothing is ever
 *   disabled behind a gesture here: if a hold-to-confirm control misbehaves,
 *   the user is locked out of their own reset.
 */
export function ResetDataFlow({ visible, email, onClose, onConfirmWithPassword }: ResetDataFlowProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const [step, setStep] = useState<Step>('intro');
  const [acknowledged, setAcknowledged] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── Animations ──────────────────────────────────────────────
  // Backdrop fade
  const backdrop = useRef(new Animated.Value(0)).current;
  // Card entrance (slide up + settle)
  const cardSlide = useRef(new Animated.Value(-40)).current;
  // Step 1: warning icon shake
  const shake = useRef(new Animated.Value(0)).current;
  // Step 2: staggered fact cards
  const facts = useRef(
    [0, 1, 2].map(() => new Animated.Value(0)),
  ).current;
  // Step 3: heartbeat pulse of the reset icon
  const pulse = useRef(new Animated.Value(1)).current;
  // Wrong password: horizontal shake of the password field
  const errorShake = useRef(new Animated.Value(0)).current;
  // Step 3: lock icon pops when a password has been typed
  const passwordReady = useRef(new Animated.Value(0)).current;
  // Success: checkmark pop + expanding ring
  const successScale = useRef(new Animated.Value(0)).current;
  const successRing = useRef(new Animated.Value(0)).current;
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    if (visible) {
      backdrop.setValue(0);
      cardSlide.setValue(-40);
      Animated.parallel([
        Animated.timing(backdrop, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.spring(cardSlide, {
          toValue: 0,
          friction: 7,
          tension: 60,
          useNativeDriver: true,
        }),
      ]).start();
      // Step 1 icon shake, twice for emphasis
      Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 420, easing: Easing.elastic(1.4), useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: 420, easing: Easing.elastic(1.4), useNativeDriver: true }),
      ]).start();
    }
  }, [visible, backdrop, cardSlide, shake]);

  // Staggered fact cards when entering step 2
  useEffect(() => {
    if (step !== 'understand') return;
    facts.forEach((value, index) => {
      Animated.sequence([
        Animated.delay(index * 160),
        Animated.spring(value, {
          toValue: 1,
          friction: 6,
          tension: 80,
          useNativeDriver: true,
        }),
      ]).start();
    });
  }, [step, facts]);

  // Heartbeat loop while on the final step
  useEffect(() => {
    if (step !== 'final' || !visible) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 380, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 380, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(450),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [step, visible, pulse]);

  // Pop the confirmation dot the moment the password (third confirmation) is typed
  useEffect(() => {
    Animated.spring(passwordReady, {
      toValue: password.length > 0 ? 1 : 0,
      friction: 5,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [password, passwordReady]);

  const runShake = useCallback(() => {
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 420, easing: Easing.elastic(1.4), useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 420, easing: Easing.elastic(1.4), useNativeDriver: true }),
    ]).start();

    // The intro icon is not mounted on the password step, so shake the field.
    errorShake.setValue(0);
    Animated.sequence([
      Animated.timing(errorShake, { toValue: -1, duration: 55, useNativeDriver: true }),
      Animated.timing(errorShake, { toValue: 1, duration: 55, useNativeDriver: true }),
      Animated.timing(errorShake, { toValue: -1, duration: 55, useNativeDriver: true }),
      Animated.timing(errorShake, { toValue: 1, duration: 55, useNativeDriver: true }),
      Animated.timing(errorShake, { toValue: 0, duration: 55, useNativeDriver: true }),
    ]).start();
  }, [shake, errorShake]);

  const resetState = useCallback(() => {
    setStep('intro');
    setAcknowledged(false);
    setPassword('');
    setShowPassword(false);
    setVerifying(false);
    setError(null);
    setShowSuccess(false);
    passwordReady.setValue(0);
    successScale.setValue(0);
    successRing.setValue(0);
    errorShake.setValue(0);
  }, [passwordReady, successScale, successRing, errorShake]);

  const handleClose = useCallback(() => {
    if (verifying) return;
    Animated.timing(backdrop, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      resetState();
      onClose();
    });
  }, [backdrop, verifying, resetState, onClose]);

  const showSuccessAnimation = useCallback(() => {
    setShowSuccess(true);
    successScale.setValue(0);
    successRing.setValue(0);
    Animated.parallel([
      Animated.spring(successScale, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }),
      Animated.timing(successRing, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [successScale, successRing]);

  const handleVerifyAndReset = useCallback(async () => {
    if (!password || verifying) return;
    setVerifying(true);
    setError(null);
    try {
      const ok = await onConfirmWithPassword(password);
      if (ok) {
        showSuccessAnimation();
      } else {
        setError(t('settings.reset.wrongPassword'));
        runShake();
      }
    } catch (err) {
      // The password was accepted but the wipe itself failed — surface why.
      const message = err instanceof Error && err.message
        ? err.message
        : t('settings.reset.verifyFailed');
      setError(message);
      runShake();
    } finally {
      setVerifying(false);
    }
  }, [password, verifying, onConfirmWithPassword, showSuccessAnimation, t, runShake]);

  if (!visible) return null;

  const shakeTranslate = errorShake.interpolate({
    inputRange: [-1, 1],
    outputRange: [-10, 10],
  });

  const shakeRotate = shake.interpolate({
    inputRange: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1],
    outputRange: ['0deg', '-12deg', '10deg', '-8deg', '6deg', '-4deg', '2deg', '0deg'],
  });

  const canContinueFromUnderstand = acknowledged;
  const canConfirm = password.length > 0;

  const stepIndex = step === 'intro' ? 0 : step === 'understand' ? 1 : 2;

  return (
    <Modal transparent visible={visible} animationType="none" onRequestClose={handleClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View style={styles.flex}>
          {/* Backdrop */}
          <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdrop }]} />
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} accessibilityLabel={t('common.close')} />

          {/* Card */}
          <Animated.View
            style={[
              styles.card,
              { backgroundColor: colors.surface },
              { transform: [{ translateY: cardSlide }] },
            ]}
          >
            {/* Step dots */}
            {!showSuccess && (
              <View style={styles.dotsRow}>
                {[0, 1, 2].map((index) => (
                  <View
                    key={index}
                    style={[
                      styles.dot,
                      {
                        backgroundColor:
                          index === stepIndex
                            ? colors.error
                            : index < stepIndex
                              ? colors.success
                              : colors.border,
                      },
                    ]}
                  />
                ))}
              </View>
            )}

            {/*
             * Everything below scrolls: on short screens the step 3 action
             * buttons and password field must always stay reachable.
             */}
            <ScrollView
              style={styles.cardScroll}
              contentContainerStyle={styles.cardScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
            {showSuccess ? (
              /* ── Success animation ─────────────────────────── */
              <View style={styles.successWrap}>
                <View style={styles.successIconWrap}>
                  <Animated.View
                    style={[
                      styles.successRing,
                      {
                        borderColor: colors.success,
                        transform: [{ scale: successRing }],
                        opacity: successRing.interpolate({
                          inputRange: [0, 0.7, 1],
                          outputRange: [1, 0.4, 0],
                        }),
                      },
                    ]}
                  />
                  <Animated.View
                    style={[
                      styles.successIcon,
                      { backgroundColor: colors.success, transform: [{ scale: successScale }] },
                    ]}
                  >
                    <Ionicons name="checkmark" size={44} color={colors.white} />
                  </Animated.View>
                </View>
                <Text variant="h4" align="center">
                  {t('settings.reset.doneTitle')}
                </Text>
                <Text variant="body" color={colors.textSecondary} align="center" style={styles.successText}>
                  {t('settings.reset.doneMessage')}
                </Text>
                <Button title={t('common.close')} onPress={handleClose} variant="primary" fullWidth />
              </View>
            ) : step === 'intro' ? (
              /* ── Step 1: Warning ───────────────────────────── */
              <View style={styles.stepWrap}>
                <Animated.View style={{ transform: [{ rotate: shakeRotate }], alignSelf: 'center' }}>
                  <View style={[styles.warnIcon, { backgroundColor: colors.error + '1A' }]}>
                    <Ionicons name="warning" size={40} color={colors.error} />
                  </View>
                </Animated.View>
                <Text variant="h4" align="center" style={styles.stepTitle}>
                  {t('settings.reset.introTitle')}
                </Text>
                <Text variant="body" color={colors.textSecondary} align="center" style={styles.stepText}>
                  {t('settings.reset.introMessage')}
                </Text>
                <View style={styles.stepActions}>
                  <Button title={t('common.cancel')} onPress={handleClose} variant="secondary" style={styles.halfBtn} />
                  <Button
                    title={t('settings.reset.continue')}
                    onPress={() => setStep('understand')}
                    variant="danger"
                    style={styles.halfBtn}
                  />
                </View>
              </View>
            ) : step === 'understand' ? (
              /* ── Step 2: What will be deleted ──────────────── */
              <View style={styles.stepWrap}>
                <Text variant="h4" align="center" style={styles.stepTitle}>
                  {t('settings.reset.understandTitle')}
                </Text>
                {[
                  { icon: 'swap-horizontal-outline' as const, key: 'transactions' },
                  { icon: 'wallet-outline' as const, key: 'accounts' },
                  { icon: 'cash-outline' as const, key: 'loans' },
                ].map((item, index) => {
                  const anim = facts[index];
                  return (
                    <Animated.View
                      key={item.key}
                      style={[
                        styles.factCard,
                        {
                          backgroundColor: colors.surfaceVariant,
                          borderColor: colors.border,
                          opacity: anim,
                          transform: [
                            {
                              translateX: anim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [40, 0],
                              }),
                            },
                          ],
                        },
                      ]}
                    >
                      <Ionicons name={item.icon} size={20} color={colors.error} />
                      <Text variant="bodySmall" color={colors.text} style={styles.factText}>
                        {t(`settings.reset.facts.${item.key}`)}
                      </Text>
                    </Animated.View>
                  );
                })}
                <Pressable
                  onPress={() => setAcknowledged((v) => !v)}
                  style={styles.ackRow}
                  accessibilityRole="checkbox"
                  // react-native-web does not translate accessibilityState to
                  // aria-checked, so screen readers never hear the state.
                  aria-checked={acknowledged}
                  accessibilityState={{ checked: acknowledged }}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: acknowledged ? colors.success : colors.border,
                        backgroundColor: acknowledged ? colors.success : 'transparent',
                      },
                    ]}
                  >
                    {acknowledged && <Ionicons name="checkmark" size={16} color={colors.white} />}
                  </View>
                  <Text variant="bodySmall" color={colors.text} style={styles.ackText}>
                    {t('settings.reset.acknowledge')}
                  </Text>
                </Pressable>
                <View style={styles.stepActions}>
                  <Button title={t('common.back')} onPress={() => setStep('intro')} variant="secondary" style={styles.halfBtn} />
                  <Button
                    title={t('settings.reset.continue')}
                    onPress={() => setStep('final')}
                    variant="danger"
                    disabled={!canContinueFromUnderstand}
                    style={styles.halfBtn}
                  />
                </View>
              </View>
            ) : (
              /* ── Step 3: Hold to arm + password ────────────── */
              <View style={styles.stepWrap}>
                <Animated.View style={{ transform: [{ scale: pulse }], alignSelf: 'center' }}>
                  <View style={[styles.warnIcon, { backgroundColor: colors.error + '1A' }]}>
                    <Ionicons name="refresh" size={40} color={colors.error} />
                  </View>
                </Animated.View>
                <Text variant="h4" align="center" style={styles.stepTitle}>
                  {t('settings.reset.finalTitle')}
                </Text>

                {/* Third confirmation: the account password */}
                <View style={styles.confirmRow}>
                  <Animated.View
                    style={[
                      styles.confirmDot,
                      {
                        backgroundColor: password.length > 0 ? colors.success : colors.surfaceVariant,
                        borderColor: password.length > 0 ? colors.success : colors.border,
                        transform: [
                          {
                            scale: passwordReady.interpolate({
                              inputRange: [0, 1],
                              outputRange: [1, 1.15],
                            }),
                          },
                        ],
                      },
                    ]}
                  >
                    <Ionicons
                      name={password.length > 0 ? 'checkmark' : 'lock-closed'}
                      size={12}
                      color={password.length > 0 ? colors.white : colors.textSecondary}
                    />
                  </Animated.View>
                  <Text variant="caption" color={colors.textSecondary} style={styles.confirmText}>
                    {t('settings.reset.passwordHint', { email })}
                  </Text>
                </View>

                <Animated.View
                  style={[styles.passwordWrap, { transform: [{ translateX: shakeTranslate }] }]}
                >
                  <View
                    style={[
                      styles.passwordInput,
                      {
                        backgroundColor: colors.surfaceVariant,
                        borderColor: error
                          ? colors.error
                          : password.length > 0
                            ? colors.success
                            : colors.border,
                      },
                    ]}
                  >
                    <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} />
                    <TextInput
                      style={[styles.passwordText, { color: colors.text }]}
                      value={password}
                      onChangeText={(text) => {
                        setPassword(text);
                        setError(null);
                      }}
                      placeholder={t('settings.reset.passwordPlaceholder', { email })}
                      placeholderTextColor={colors.textDisabled}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      editable={!verifying}
                    />
                    <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                  </View>
                  {!!error && (
                    <Text variant="caption" color={colors.error} style={styles.errorText}>
                      {error}
                    </Text>
                  )}
                </Animated.View>

                <View style={styles.stepActions}>
                  <Button title={t('common.back')} onPress={() => setStep('understand')} variant="secondary" style={styles.halfBtn} />
                  <Button
                    title={verifying ? t('settings.reset.resetting') : t('settings.reset.resetNow')}
                    onPress={handleVerifyAndReset}
                    variant="danger"
                    disabled={!canConfirm || verifying}
                    loading={verifying}
                    style={styles.halfBtn}
                  />
                </View>
              </View>
            )}
            </ScrollView>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  card: {
    position: 'absolute',
    alignSelf: 'center',
    top: '14%',
    width: SCREEN_WIDTH - 48,
    maxWidth: 400,
    maxHeight: '78%',
    borderRadius: 20,
    padding: 24,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
  },
  cardScroll: {
    // Shrinks inside the card's maxHeight so the content scrolls instead of
    // running off the bottom of the screen.
    flexShrink: 1,
  },
  cardScrollContent: {
    paddingBottom: 4,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 16,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stepWrap: {
    gap: 14,
  },
  stepTitle: {
    marginTop: 4,
  },
  stepText: {
    marginBottom: 4,
  },
  warnIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  factCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  factText: {
    flex: 1,
  },
  ackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ackText: {
    flex: 1,
  },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  confirmDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: {
    flex: 1,
  },
  passwordWrap: {
    gap: 6,
  },
  passwordInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 50,
  },
  passwordText: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  errorText: {
    marginTop: 2,
  },
  stepActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  halfBtn: {
    flex: 1,
  },
  successWrap: {
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
  },
  successIconWrap: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
  },
  successText: {
    marginBottom: 8,
  },
});
