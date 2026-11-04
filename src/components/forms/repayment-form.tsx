import React from 'react';
import {
  View,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, Button, Select, type SelectOption } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';
import { useAccounts } from '@/hooks/use-accounts';
import { useAuth } from '@/providers/auth-provider';
import { formatCurrency } from '@/utils';
import { z } from 'zod';

// ── Schema ───────────────────────────────────────────────────

const repaymentFormSchema = z.object({
  amountAfghani: z.number().min(0.01, 'Amount must be greater than 0'),
  account_id: z.string().min(1, 'Account is required'),
  payment_date: z.string().min(1, 'Date is required'),
  description: z.string().max(500).optional(),
});

export type RepaymentFormInput = z.infer<typeof repaymentFormSchema>;

// ── Props ────────────────────────────────────────────────────

interface RepaymentFormProps {
  /** Remaining amount to validate against */
  remainingCents: number;
  /** Currency code */
  currency: string;
  onSubmit: (data: RepaymentFormInput) => void | Promise<void>;
  isSaving?: boolean;
}

// ── Component ────────────────────────────────────────────────

export function RepaymentForm({
  remainingCents,
  currency,
  onSubmit,
  isSaving = false,
}: RepaymentFormProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();
  const { session } = useAuth();
  const userId = session?.userId;

  const { data: accounts } = useAccounts(userId);
  const today = new Date().toISOString().split('T')[0];

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<RepaymentFormInput>({
    resolver: zodResolver(repaymentFormSchema),
    defaultValues: {
      amountAfghani: 0,
      account_id: '',
      payment_date: today,
      description: '',
    },
  });

  const selectedAccountId = watch('account_id');
  const selectedAccount = accounts?.find((a) => a.id === selectedAccountId);

  const inputStyle = (hasError: boolean) => [
    styles.input,
    {
      backgroundColor: colors.surfaceVariant,
      borderColor: hasError ? colors.error : colors.border,
      color: colors.text,
      fontFamily: fontFamily('400'),
    },
  ];

  const accountOptions: SelectOption<string>[] = (accounts ?? []).map((account) => ({
    value: account.id,
    label: account.name,
    sublabel: formatCurrency(account.balance_cents, account.currency),
    icon: 'wallet-outline',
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
        {/* Remaining Balance Info */}
        <View style={[styles.infoCard, { backgroundColor: colors.primary + '10', borderColor: colors.primary + '30' }]}>
          <Text variant="caption" color={colors.textSecondary}>{t('loans.remaining')}</Text>
          <Text variant="h4" color={colors.primary}>
            {formatCurrency(remainingCents, currency)}
          </Text>
        </View>

        {/* Amount */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('loans.repaymentAmount')}
          </Text>
          <Controller
            control={control}
            name="amountAfghani"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={inputStyle(!!errors.amountAfghani)}
                placeholder="0"
                placeholderTextColor={colors.textDisabled}
                value={value === 0 ? '' : String(value)}
                onChangeText={(text) => {
                  const num = parseFloat(text.replace(/[^0-9.]/g, '')) || 0;
                  onChange(Math.min(num, remainingCents / 100));
                }}
                onBlur={onBlur}
                keyboardType="decimal-pad"
                editable={!isSaving}
              />
            )}
          />
          {errors.amountAfghani && (
            <Text variant="caption" color={colors.error} style={styles.fieldError}>
              {errors.amountAfghani.message}
            </Text>
          )}
        </View>

        {/* Account */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('loans.account')}
          </Text>
          <Select
            value={selectedAccount?.id ?? null}
            options={accountOptions}
            onChange={(id) => setValue('account_id', id, { shouldValidate: true })}
            placeholder={t('loans.selectAccount')}
            title={t('loans.selectAccount')}
            icon="wallet-outline"
            disabled={isSaving}
            searchable
          />
          {errors.account_id && (
            <Text variant="caption" color={colors.error} style={styles.fieldError}>
              {errors.account_id.message}
            </Text>
          )}
        </View>

        {/* Date */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('transactions.date')}
          </Text>
          <Controller
            control={control}
            name="payment_date"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={inputStyle(!!errors.payment_date)}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textDisabled}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                keyboardType="numbers-and-punctuation"
                editable={!isSaving}
              />
            )}
          />
          {errors.payment_date && (
            <Text variant="caption" color={colors.error} style={styles.fieldError}>
              {errors.payment_date.message}
            </Text>
          )}
        </View>

        {/* Description (optional) */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('transactions.description')} ({t('common.optional')})
          </Text>
          <Controller
            control={control}
            name="description"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={[inputStyle(false), styles.textArea]}
                placeholder={t('transactions.descriptionPlaceholder')}
                placeholderTextColor={colors.textDisabled}
                value={value ?? ''}
                onChangeText={onChange}
                onBlur={onBlur}
                multiline
                numberOfLines={3}
                editable={!isSaving}
              />
            )}
          />
        </View>

        {/* Submit Button */}
        <Button
          title={t('loans.recordRepayment')}
          onPress={handleSubmit(onSubmit)}
          variant="primary"
          fullWidth
          loading={isSaving}
          disabled={isSaving}
          style={styles.submitButton}
        />

        {/* Quick amount buttons */}
        <View style={styles.quickRow}>
          {[0.25, 0.5, 1].map((fraction) => {
            const amount = Math.round(remainingCents * fraction / 100);
            const label = fraction === 1
              ? t('loans.payFull')
              : `${Math.round(fraction * 100)}%`;
            return (
              <Button
                key={fraction}
                title={label}
                onPress={() => setValue('amountAfghani', amount, { shouldValidate: true })}
                variant="outline"
                size="small"
                disabled={isSaving}
              />
            );
          })}
        </View>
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
  infoCard: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 20,
    alignItems: 'center',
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
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  fieldError: {
    marginTop: 4,
  },
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    minHeight: 48,
  },
  submitButton: {
    marginTop: 8,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '60%',
    paddingBottom: 32,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
});
