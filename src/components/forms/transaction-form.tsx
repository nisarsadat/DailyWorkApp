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
import { useAuth } from '@/providers/auth-provider';
import { useCategories } from '@/hooks/use-categories';
import { formatCurrency } from '@/utils';
import { z } from 'zod';

// ── Schema ───────────────────────────────────────────────────

const transactionFormSchema = z.object({
  amountAfghani: z.number().min(0.01, 'Amount must be greater than 0'),
  type: z.enum(['income', 'expense']),
  account_id: z.string().min(1, 'Account is required'),
  category_id: z.string().optional(),
  description: z.string().max(500).optional(),
  transactionDate: z.string().min(1, 'Date is required'),
});

export type TransactionFormInput = z.infer<typeof transactionFormSchema>;

// ── Props ────────────────────────────────────────────────────

interface TransactionFormProps {
  initialValues?: Partial<TransactionFormInput>;
  onSubmit: (data: TransactionFormInput) => void | Promise<void>;
  isSaving?: boolean;
  submitLabel?: string;
}

// ── Component ────────────────────────────────────────────────

export function TransactionForm({
  initialValues,
  onSubmit,
  isSaving = false,
  submitLabel,
}: TransactionFormProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();
  const { session } = useAuth();
  const userId = session?.userId;

  const { data: accounts } = useAccounts(userId);
  const { data: categories } = useCategories(userId);

  // Default date: today in YYYY-MM-DD format
  const today = new Date().toISOString().split('T')[0];

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<TransactionFormInput>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      amountAfghani: initialValues?.amountAfghani ?? 0,
      type: initialValues?.type ?? 'expense',
      account_id: initialValues?.account_id ?? '',
      category_id: initialValues?.category_id ?? '',
      description: initialValues?.description ?? '',
      transactionDate: initialValues?.transactionDate ?? today,
    },
  });

  const selectedType = watch('type');
  const selectedAccountId = watch('account_id');
  const selectedCategoryId = watch('category_id');

  /*
   * Only offer categories that match the type being entered — an income
   * transaction has no business listing "Food & Dining". The saved category
   * is kept in the list so editing an older transaction never silently drops
   * the category it already had.
   */
  const filteredCategories = categories?.filter(
    (c) => c.type === selectedType || c.id === initialValues?.category_id,
  );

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

  const categoryOptions: SelectOption<string>[] = [
    { value: '', label: t('transactions.none'), icon: 'close-circle-outline' },
    ...(filteredCategories ?? []).map((category) => ({
      value: category.id,
      label: category.name,
      icon: category.icon as keyof typeof Ionicons.glyphMap,
      color: category.color,
    })),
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
        {/* Type Toggle */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('transactions.type')}
          </Text>
          <View style={styles.typeToggle}>
            {(['expense', 'income'] as const).map((type) => {
              const isActive = selectedType === type;
              return (
                <TouchableOpacity
                  key={type}
                  style={[
                    styles.typeBtn,
                    {
                      backgroundColor: isActive
                        ? type === 'income'
                          ? colors.success
                          : colors.error
                        : colors.surfaceVariant,
                      borderColor: isActive
                        ? type === 'income'
                          ? colors.success
                          : colors.error
                        : colors.border,
                    },
                  ]}
                  onPress={() => setValue('type', type, { shouldValidate: true })}
                  disabled={isSaving}
                >
                  <Ionicons
                    name={
                      type === 'income'
                        ? 'arrow-down-circle-outline'
                        : 'arrow-up-circle-outline'
                    }
                    size={18}
                    color={isActive ? colors.white : colors.textSecondary}
                  />
                  <Text
                    variant="bodySmall"
                    color={isActive ? colors.white : colors.textSecondary}
                    style={styles.typeBtnLabel}
                  >
                    {t(`transactions.${type}`)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Amount */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('transactions.amount')}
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
                  onChange(num);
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
            {t('transactions.account')}
          </Text>
          <Select
            value={selectedAccountId || null}
            options={accountOptions}
            onChange={(id) => setValue('account_id', id, { shouldValidate: true })}
            placeholder={t('transactions.selectAccount')}
            title={t('transactions.selectAccount')}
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

        {/* Category (optional) */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('transactions.category')} ({t('common.optional')})
          </Text>
          <Select
            value={selectedCategoryId || null}
            options={categoryOptions}
            onChange={(id) => setValue('category_id', id, { shouldValidate: false })}
            placeholder={t('transactions.selectCategory')}
            title={t('transactions.selectCategory')}
            icon="pricetags-outline"
            disabled={isSaving}
            searchable
          />
        </View>

        {/* Date */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('transactions.date')}
          </Text>
          <Controller
            control={control}
            name="transactionDate"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={inputStyle(!!errors.transactionDate)}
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
          {errors.transactionDate && (
            <Text variant="caption" color={colors.error} style={styles.fieldError}>
              {errors.transactionDate.message}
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
  submitButton: {
    marginTop: 8,
  },
});
