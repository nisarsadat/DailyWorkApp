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
import { useAccounts } from '@/hooks/use-accounts';
import { useActiveCurrencies } from '@/hooks/use-currencies';
import { useAuth } from '@/providers/auth-provider';
import { formatCurrency } from '@/utils';
import { z } from 'zod';

// ── Schema ───────────────────────────────────────────────────

const loanFormSchema = z.object({
  contact_name: z.string().min(1).max(200),
  contact_phone: z.string().max(20).optional().nullable(),
  type: z.enum(['lent', 'borrowed']),
  principalAfghani: z.number().min(0.01, 'Amount must be greater than 0'),
  interest_rate: z.number().min(0).max(100),
  currency: z.string().min(3).max(5),
  loan_date: z.string().min(1, 'Date is required'),
  due_date: z.string().optional().nullable(),
  account_id: z.string().optional().nullable(),
  description: z.string().max(500).optional().nullable(),
});

export type LoanFormInput = z.infer<typeof loanFormSchema>;

// ── Props ────────────────────────────────────────────────────

interface LoanFormProps {
  initialValues?: Partial<LoanFormInput>;
  /** When set, the person is preselected and the name/phone fields are read-only. */
  lockedPersonName?: string;
  onSubmit: (data: LoanFormInput) => void | Promise<void>;
  isSaving?: boolean;
  submitLabel?: string;
}

// ── Component ────────────────────────────────────────────────

export function LoanForm({
  initialValues,
  lockedPersonName,
  onSubmit,
  isSaving = false,
  submitLabel,
}: LoanFormProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();
  const { session } = useAuth();
  const userId = session?.userId;

  const { data: accounts } = useAccounts(userId);
  const { data: dbCurrencies } = useActiveCurrencies(userId);

  const today = new Date().toISOString().split('T')[0];

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<LoanFormInput>({
    resolver: zodResolver(loanFormSchema),
    defaultValues: {
      contact_name: initialValues?.contact_name ?? '',
      contact_phone: initialValues?.contact_phone ?? '',
      type: initialValues?.type ?? 'lent',
      principalAfghani: initialValues?.principalAfghani ?? 0,
      interest_rate: initialValues?.interest_rate ?? 0,
      currency: initialValues?.currency ?? 'AFN',
      loan_date: initialValues?.loan_date ?? today,
      due_date: initialValues?.due_date ?? '',
      account_id: initialValues?.account_id ?? '',
      description: initialValues?.description ?? '',
    },
  });

  const selectedType = watch('type');
  const selectedAccountId = watch('account_id');
  const selectedCurrency = watch('currency');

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
        {/* Type Toggle */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('loans.type')}
          </Text>
          <View style={styles.typeToggle}>
            {(['lent', 'borrowed'] as const).map((type) => {
              const isActive = selectedType === type;
              return (
                <TouchableOpacity
                  key={type}
                  style={[
                    styles.typeBtn,
                    {
                      backgroundColor: isActive
                        ? type === 'lent'
                          ? colors.primary
                          : colors.warning
                        : colors.surfaceVariant,
                      borderColor: isActive
                        ? type === 'lent'
                          ? colors.primary
                          : colors.warning
                        : colors.border,
                    },
                  ]}
                  onPress={() => setValue('type', type, { shouldValidate: true })}
                  disabled={isSaving}
                >
                  <Ionicons
                    name={type === 'lent' ? 'arrow-up-outline' : 'arrow-down-outline'}
                    size={18}
                    color={isActive ? colors.white : colors.textSecondary}
                  />
                  <Text
                    variant="bodySmall"
                    color={isActive ? colors.white : colors.textSecondary}
                    style={styles.typeBtnLabel}
                  >
                    {t(`loans.${type}`)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Contact Name */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('loans.personName')}
          </Text>
          {lockedPersonName ? (
            <View
              style={[
                styles.lockedPerson,
                { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
              ]}
            >
              <View style={[styles.lockedPersonIcon, { backgroundColor: colors.primary + '1A' }]}>
                <Ionicons name="person" size={16} color={colors.primary} />
              </View>
              <Text variant="body" color={colors.text} style={styles.lockedPersonName}>
                {lockedPersonName}
              </Text>
              <Ionicons name="lock-closed" size={14} color={colors.textDisabled} />
            </View>
          ) : (
            <Controller
              control={control}
              name="contact_name"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  style={inputStyle(!!errors.contact_name)}
                  placeholder={t('loans.personNamePlaceholder')}
                  placeholderTextColor={colors.textDisabled}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  editable={!isSaving}
                />
              )}
            />
          )}
          {errors.contact_name && (
            <Text variant="caption" color={colors.error} style={styles.fieldError}>
              {errors.contact_name.message}
            </Text>
          )}
        </View>

        {/* Phone (optional, hidden when person is locked) */}
        {!lockedPersonName && (
          <View style={styles.field}>
            <Text variant="label" color={colors.textSecondary} style={styles.label}>
              {t('loans.phone')} ({t('common.optional')})
            </Text>
            <Controller
              control={control}
              name="contact_phone"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  style={inputStyle(false)}
                  placeholder={t('loans.phonePlaceholder')}
                  placeholderTextColor={colors.textDisabled}
                  value={value ?? ''}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="phone-pad"
                  editable={!isSaving}
                />
              )}
            />
          </View>
        )}

        {/* Amount */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('loans.amount')}
          </Text>
          <Controller
            control={control}
            name="principalAfghani"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={inputStyle(!!errors.principalAfghani)}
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
          {errors.principalAfghani && (
            <Text variant="caption" color={colors.error} style={styles.fieldError}>
              {errors.principalAfghani.message}
            </Text>
          )}
        </View>

        {/* Currency */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('accounts.currency')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(dbCurrencies ?? []).map((c) => {
              const isActive = selectedCurrency === c.code;
              return (
                <TouchableOpacity
                  key={c.code}
                  style={[
                    {
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      borderRadius: 20,
                      borderWidth: 1,
                      backgroundColor: isActive ? colors.primary : colors.surfaceVariant,
                      borderColor: isActive ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setValue('currency', c.code, { shouldValidate: true })}
                  disabled={isSaving}
                >
                  <Text
                    variant="bodySmall"
                    color={isActive ? colors.white : colors.text}
                  >
                    {c.symbol ? `${c.symbol} ` : ''}{c.code}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Account (optional) */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('loans.account')} ({t('common.optional')})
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
        </View>

        {/* Loan Date */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('loans.loanDate')}
          </Text>
          <Controller
            control={control}
            name="loan_date"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={inputStyle(!!errors.loan_date)}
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
          {errors.loan_date && (
            <Text variant="caption" color={colors.error} style={styles.fieldError}>
              {errors.loan_date.message}
            </Text>
          )}
        </View>

        {/* Due Date (optional) */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('loans.dueDate')} ({t('common.optional')})
          </Text>
          <Controller
            control={control}
            name="due_date"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={inputStyle(false)}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textDisabled}
                value={value ?? ''}
                onChangeText={onChange}
                onBlur={onBlur}
                keyboardType="numbers-and-punctuation"
                editable={!isSaving}
              />
            )}
          />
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
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  fieldError: {
    marginTop: 4,
  },
  typeToggle: {
    flexDirection: 'row',
    gap: 10,
  },
  typeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  typeBtnLabel: {
    marginLeft: 6,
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
  lockedPerson: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  lockedPersonIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lockedPersonName: {
    flex: 1,
    fontWeight: '600',
  },
  submitButton: {
    marginTop: 8,
  },
  inlineDropdown: {
    borderWidth: 1,
    borderRadius: 12,
    marginTop: 8,
    overflow: 'hidden',
  },
  inlineDropdownItem: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
});
