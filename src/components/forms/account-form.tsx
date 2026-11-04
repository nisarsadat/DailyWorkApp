import React from 'react';
import {
  View,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { Text, Button, Select, type SelectOption } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';
import { useActiveCurrencies } from '@/hooks/use-currencies';
import { useAuth } from '@/providers/auth-provider';
import type { AccountType } from '@/models';
import { z } from 'zod';

// ── Schema ───────────────────────────────────────────────────

const accountFormSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(['cash', 'bank', 'mobile_wallet', 'savings', 'other']),
  currency: z.string().min(3).max(5),
  balanceAfghani: z.number().min(0),
});

export type AccountFormInput = z.infer<typeof accountFormSchema>;

// ── Props ────────────────────────────────────────────────────

interface AccountFormProps {
  /** Pre-filled values for edit mode */
  initialValues?: Partial<AccountFormInput>;
  /** Called on submit with validated data */
  onSubmit: (data: AccountFormInput) => void | Promise<void>;
  /** Whether a save is in progress */
  isSaving?: boolean;
  /** Submit button label */
  submitLabel?: string;
  /** Lock currency selector (e.g., when account has transaction history) */
  lockCurrency?: boolean;
}

// ── Constants ────────────────────────────────────────────────

const ACCOUNT_TYPES: { value: AccountType; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'cash', icon: 'cash-outline' },
  { value: 'bank', icon: 'business-outline' },
  { value: 'mobile_wallet', icon: 'phone-portrait-outline' },
  { value: 'savings', icon: 'wallet-outline' },
  { value: 'other', icon: 'ellipsis-horizontal-outline' },
];

// ── Component ────────────────────────────────────────────────

export function AccountForm({
  initialValues,
  onSubmit,
  isSaving = false,
  submitLabel,
  lockCurrency = false,
}: AccountFormProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();
  const { session } = useAuth();
  const userId = session?.userId;
  const { data: dbCurrencies } = useActiveCurrencies(userId);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<AccountFormInput>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: {
      name: initialValues?.name ?? '',
      type: initialValues?.type ?? 'cash',
      currency: initialValues?.currency ?? 'USD',
      balanceAfghani: initialValues?.balanceAfghani ?? 0,
    },
  });

  const selectedType = watch('type');
  const selectedCurrency = watch('currency');

  const inputStyle = (hasError: boolean) => [
    styles.input,
    {
      backgroundColor: colors.surfaceVariant,
      borderColor: hasError ? colors.error : colors.border,
      color: colors.text,
      fontFamily: fontFamily('400'),
    },
  ];

  const currencyOptions: SelectOption<string>[] = (dbCurrencies ?? []).map((currency) => ({
    value: currency.code,
    label: currency.symbol ? `${currency.code} · ${currency.symbol}` : currency.code,
    sublabel: currency.name,
    icon: 'cash-outline',
  }));

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Account Name */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('accounts.name')}
          </Text>
          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={inputStyle(!!errors.name)}
                placeholder={t('accounts.namePlaceholder')}
                placeholderTextColor={colors.textDisabled}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                autoCapitalize="words"
                editable={!isSaving}
              />
            )}
          />
          {errors.name && (
            <Text variant="caption" color={colors.error} style={styles.fieldError}>
              {errors.name.message}
            </Text>
          )}
        </View>

        {/* Account Type */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('accounts.type')}
          </Text>
          <View style={styles.typeGrid}>
            {ACCOUNT_TYPES.map(({ value, icon }) => {
              const isActive = selectedType === value;
              return (
                <TouchableOpacity
                  key={value}
                  style={[
                    styles.typeOption,
                    {
                      backgroundColor: isActive ? colors.primary + '15' : colors.surfaceVariant,
                      borderColor: isActive ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setValue('type', value, { shouldValidate: true })}
                  disabled={isSaving}
                >
                  <Ionicons
                    name={icon}
                    size={22}
                    color={isActive ? colors.primary : colors.textSecondary}
                  />
                  <Text
                    variant="caption"
                    color={isActive ? colors.primary : colors.textSecondary}
                    style={styles.typeLabel}
                  >
                    {t(`accounts.types.${value}`)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Currency */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('accounts.currency')}
          </Text>
          <Select
            value={selectedCurrency}
            options={currencyOptions}
            onChange={(code) => setValue('currency', code, { shouldValidate: true })}
            placeholder={t('accounts.currency')}
            title={t('accounts.currency')}
            icon="cash-outline"
            disabled={isSaving || lockCurrency}
            searchable
          />
          {lockCurrency && (
            <Text variant="caption" color={colors.textDisabled} style={styles.hint}>
              {t('accounts.currencyLocked')}
            </Text>
          )}
        </View>

        {/* Starting Balance */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('accounts.startingBalance')}
          </Text>
          <Controller
            control={control}
            name="balanceAfghani"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={inputStyle(!!errors.balanceAfghani)}
                placeholder="0"
                placeholderTextColor={colors.textDisabled}
                value={value === 0 ? '' : String(value)}
                onChangeText={(text) => {
                  const num = parseFloat(text.replace(/[^0-9.]/g, '')) || 0;
                  onChange(num);
                }}
                onBlur={onBlur}
                keyboardType="decimal-pad"
                editable={!isSaving}
              />
            )}
          />
          <Text variant="caption" color={colors.textDisabled} style={styles.hint}>
            {selectedCurrency}
          </Text>
        </View>

        {/* Submit Button */}
        <Button
          title={submitLabel ?? t('common.save')}
          onPress={handleSubmit(onSubmit)}
          variant="primary"
          fullWidth
          loading={isSaving}
          disabled={isSaving}
          style={styles.submitButton}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 16,
  },
  field: {
    marginBottom: 20,
  },
  label: {
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    minHeight: 48,
  },
  fieldError: {
    marginTop: 4,
  },
  hint: {
    marginTop: 4,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 90,
  },
  typeLabel: {
    marginLeft: 6,
  },
  currencyRow: {
    flexDirection: 'row',
    gap: 8,
  },
  currencyChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  submitButton: {
    marginTop: 8,
  },
});
