import React from 'react';
import { View, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { useTransaction, useUpdateTransaction, useDeleteTransaction } from '@/hooks/use-transactions';
import { TransactionForm, type TransactionFormInput } from '@/components/forms/transaction-form';
import { EmptyState, Button } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { getErrorMessage } from '@/utils';

/**
 * Edit Transaction modal screen.
 * Loads an existing transaction, allows editing, and handles balance reversal.
 */
export default function EditTransactionScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { transactionId } = useLocalSearchParams<{ transactionId: string }>();
  const { session } = useAuth();
  const userId = session?.userId ?? '';

  const { data: transaction, isLoading, error } = useTransaction(userId, transactionId);
  const updateTransaction = useUpdateTransaction(userId);
  const deleteTransaction = useDeleteTransaction(userId);

  const handleSubmit = async (data: TransactionFormInput) => {
    if (!userId || !transactionId || !transaction) return;

    try {
      await updateTransaction.mutateAsync({
        id: transactionId,
        data: {
          amount_cents: Math.round(data.amountAfghani * 100),
          type: data.type,
          account_id: data.account_id,
          category_id: data.category_id || null,
          description: data.description || null,
          transaction_date: data.transactionDate,
        },
      });
      router.back();
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    }
  };

  const handleDelete = () => {
    Alert.alert(
      t('transactions.deleteConfirmTitle'),
      t('transactions.deleteConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTransaction.mutateAsync(transactionId!);
              router.back();
            } catch (err) {
              Alert.alert(t('common.error'), getErrorMessage(err));
            }
          },
        },
      ],
    );
  };

  // Loading state
  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // Error state
  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="alert-circle-outline"
          title={t('common.error')}
          message={getErrorMessage(error)}
          actionTitle={t('common.close')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  // Not found
  if (!transaction) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="swap-horizontal-outline"
          title={t('transactions.notFound')}
          actionTitle={t('common.close')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <TransactionForm
        initialValues={{
          amountAfghani: transaction.amount_cents / 100,
          type: transaction.type as 'income' | 'expense',
          account_id: transaction.account_id,
          category_id: transaction.category_id ?? '',
          description: transaction.description ?? '',
          transactionDate: transaction.transaction_date.split('T')[0],
        }}
        onSubmit={handleSubmit}
        isSaving={updateTransaction.isPending}
        submitLabel={t('common.save')}
      />
      <View style={styles.deleteContainer}>
        <Button
          title={t('transactions.delete')}
          onPress={handleDelete}
          variant="danger"
          fullWidth
          loading={deleteTransaction.isPending}
          disabled={deleteTransaction.isPending}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteContainer: {
    padding: 16,
    paddingBottom: 32,
  },
});
