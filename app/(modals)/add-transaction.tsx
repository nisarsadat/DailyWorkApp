import React from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { useCreateTransaction } from '@/hooks/use-transactions';
import { useEnsureDefaultCategories } from '@/hooks/use-categories';
import { TransactionForm, type TransactionFormInput } from '@/components/forms/transaction-form';
import { getErrorMessage } from '@/utils';
import type { CreatePayload } from '@/types';
import type { Transaction } from '@/models';

/**
 * Add Transaction modal screen.
 * Creates an income or expense transaction with automatic balance adjustment.
 */
export default function AddTransactionScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { type } = useLocalSearchParams<{ type?: string }>();
  const { session } = useAuth();
  const userId = session?.userId ?? '';

  // The dashboard quick actions can preselect income or expense.
  const initialType: 'income' | 'expense' = type === 'income' ? 'income' : 'expense';

  const createTransaction = useCreateTransaction(userId);
  const ensureDefaults = useEnsureDefaultCategories(userId);

  // Ensure default categories exist on first use
  React.useEffect(() => {
    if (userId) {
      ensureDefaults.mutate();
    }
  }, [userId]);

  // Guards against a double tap slipping a second copy of the same
  // transaction through before the button has re-rendered as pending.
  const submitting = React.useRef(false);

  const handleSubmit = async (data: TransactionFormInput) => {
    if (!userId || submitting.current) return;
    submitting.current = true;

    const payload: CreatePayload<Transaction> = {
      amount_cents: Math.round(data.amountAfghani * 100),
      type: data.type,
      account_id: data.account_id,
      category_id: data.category_id || null,
      description: data.description || null,
      transaction_date: data.transactionDate,
      to_account_id: null,
      loan_id: null,
      receipt_path: null,
    };

    try {
      await createTransaction.mutateAsync(payload);
      router.back();
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    } finally {
      submitting.current = false;
    }
  };

  return (
    <TransactionForm
      initialValues={{ type: initialType }}
      onSubmit={handleSubmit}
      isSaving={createTransaction.isPending}
      submitLabel={t('transactions.addTransaction')}
    />
  );
}
