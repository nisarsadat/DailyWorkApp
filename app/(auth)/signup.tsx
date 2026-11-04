import React, { useState } from 'react';
import {
  View,
  TextInput,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, Button } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import { signupFormSchema, type SignupFormInput } from '@/validation';
import { getErrorMessage } from '@/utils';

/**
 * Signup screen with name, email, password, confirm password.
 * Uses React Hook Form + Zod for validation.
 */
export default function SignupScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { signUp, isLoading, error: authError, clearError } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupFormInput>({
    resolver: zodResolver(signupFormSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (data: SignupFormInput) => {
    try {
      await signUp(data.email, data.password, data.name);
      Alert.alert(
        t('common.success'),
        t('auth.accountCreated'),
      );
    } catch (err) {
      const message = getErrorMessage(err);
      Alert.alert(t('common.error'), message);
    }
  };

  const inputStyle = (hasError: boolean) => [
    styles.input,
    {
      backgroundColor: colors.surfaceVariant,
      borderColor: hasError ? colors.error : colors.border,
      color: colors.text,
    },
  ];

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <Text variant="h2" style={styles.title}>
          {t('auth.signup')}
        </Text>
        <Text variant="body" color={colors.textSecondary} style={styles.subtitle}>
          {t('auth.createAccount')}
        </Text>

        {/* Auth Error */}
        {authError && (
          <View style={[styles.errorBanner, { backgroundColor: colors.error + '15' }]}>
            <Text variant="bodySmall" color={colors.error}>
              {authError}
            </Text>
          </View>
        )}

        {/* Form */}
        <View style={styles.form}>
          {/* Name */}
          <View>
            <Text variant="label" color={colors.textSecondary} style={styles.inputLabel}>
              {t('auth.name')}
            </Text>
            <Controller
              control={control}
              name="name"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  style={inputStyle(!!errors.name)}
                  placeholder={t('auth.namePlaceholder')}
                  placeholderTextColor={colors.textDisabled}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  autoCapitalize="words"
                  autoCorrect={false}
                  autoComplete="name"
                  editable={!isLoading}
                />
              )}
            />
            {errors.name && (
              <Text variant="caption" color={colors.error} style={styles.fieldError}>
                {errors.name.message}
              </Text>
            )}
          </View>

          {/* Email */}
          <View>
            <Text variant="label" color={colors.textSecondary} style={styles.inputLabel}>
              {t('auth.email')}
            </Text>
            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  style={inputStyle(!!errors.email)}
                  placeholder={t('auth.emailPlaceholder')}
                  placeholderTextColor={colors.textDisabled}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  editable={!isLoading}
                />
              )}
            />
            {errors.email && (
              <Text variant="caption" color={colors.error} style={styles.fieldError}>
                {errors.email.message}
              </Text>
            )}
          </View>

          {/* Password */}
          <View>
            <Text variant="label" color={colors.textSecondary} style={styles.inputLabel}>
              {t('auth.password')}
            </Text>
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <View style={styles.passwordInputContainer}>
                  <TextInput
                    style={[inputStyle(!!errors.password), styles.passwordInput]}
                    placeholder={t('auth.passwordPlaceholder')}
                    placeholderTextColor={colors.textDisabled}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoComplete="new-password"
                    editable={!isLoading}
                  />
                  <TouchableOpacity
                    style={styles.passwordToggle}
                    onPress={() => setShowPassword((visible) => !visible)}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    hitSlop={8}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={22}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
              )}
            />
            {errors.password && (
              <Text variant="caption" color={colors.error} style={styles.fieldError}>
                {errors.password.message}
              </Text>
            )}
          </View>

          {/* Confirm Password */}
          <View>
            <Text variant="label" color={colors.textSecondary} style={styles.inputLabel}>
              {t('auth.confirmPassword')}
            </Text>
            <Controller
              control={control}
              name="confirmPassword"
              render={({ field: { onChange, onBlur, value } }) => (
                <View style={styles.passwordInputContainer}>
                  <TextInput
                    style={[inputStyle(!!errors.confirmPassword), styles.passwordInput]}
                    placeholder={t('auth.confirmPasswordPlaceholder')}
                    placeholderTextColor={colors.textDisabled}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    autoComplete="new-password"
                    editable={!isLoading}
                  />
                  <TouchableOpacity
                    style={styles.passwordToggle}
                    onPress={() => setShowConfirmPassword((visible) => !visible)}
                    accessibilityRole="button"
                    accessibilityLabel={showConfirmPassword ? 'Hide password' : 'Show password'}
                    hitSlop={8}
                  >
                    <Ionicons
                      name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={22}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
              )}
            />
            {errors.confirmPassword && (
              <Text variant="caption" color={colors.error} style={styles.fieldError}>
                {errors.confirmPassword.message}
              </Text>
            )}
          </View>

          {/* Sign Up Button */}
          <Button
            title={t('auth.signup')}
            onPress={handleSubmit(onSubmit)}
            variant="primary"
            fullWidth
            loading={isLoading}
            disabled={isLoading}
          />
        </View>

        {/* Footer */}
        <Button
          title={t('auth.hasAccount')}
          onPress={() => {
            clearError();
            router.back();
          }}
          variant="ghost"
          fullWidth
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    textAlign: 'center',
    marginBottom: 32,
  },
  errorBanner: {
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    alignItems: 'center',
  },
  form: {
    gap: 16,
    marginBottom: 24,
  },
  inputLabel: {
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    minHeight: 48
  },
  passwordInputContainer: {
    position: 'relative',
  },
  passwordInput: {
    paddingRight: 48,
  },
  passwordToggle: {
    position: 'absolute',
    right: 14,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  fieldError: {
    marginTop: 4,
  },
});
