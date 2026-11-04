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
import { loginFormSchema, type LoginFormInput } from '@/validation';
import { getErrorMessage } from '@/utils';

/**
 * Login screen with email/password authentication.
 * Uses React Hook Form + Zod for validation.
 */
export default function LoginScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { signIn, isLoading, error: authError, clearError } = useAuth();
  const [showPassword, setShowPassword] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormInput>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginFormInput) => {
    try {
      await signIn(data.email, data.password);
      // Navigation handled by (auth)/_layout.tsx route guard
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
          {t('auth.login')}
        </Text>
        <Text variant="body" color={colors.textSecondary} style={styles.subtitle}>
          {t('auth.welcomeBack')}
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
                    autoComplete="password"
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

          {/* Sign In Button */}
          <Button
            title={t('auth.login')}
            onPress={handleSubmit(onSubmit)}
            variant="primary"
            fullWidth
            loading={isLoading}
            disabled={isLoading}
          />
        </View>

        {/* Footer */}
        <Button
          title={t('auth.noAccount')}
          onPress={() => {
            clearError();
            router.push('/(auth)/signup');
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
    minHeight: 48,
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
