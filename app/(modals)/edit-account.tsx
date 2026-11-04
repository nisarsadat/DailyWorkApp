import React, { useMemo } from 'react';
import { View, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { useAccount, useUpdateAccount } from '@/hooks/use-accounts';
import { useTransactions } from '@/hooks/use-transactions';
import { AccountForm, type AccountFormInput } from '@/components/forms/account-form';
import { EmptyState } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { getErrorMessage } from '@/utils';
import type { UpdatePayload } from '@/types';
import type { Account } from '@/models';

/**
 * Edit Account modal screen.
 * Loads an existing account by ID and allows editing its properties.
 */
export default function EditAccountScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { accountId } = useLocalSearchParams<{ accountId: string }>();
  const { session } = useAuth();
  const userId = session?.userId;

  const { data: account, isLoading, error } = useAccount(userId, accountId);
  const { data: allTransactions } = useTransactions(userId);
  const updateAccount = useUpdateAccount(userId ?? '');

  // Check if account has any transactions — currency cannot be changed if so
  const hasTransactions = useMemo(() => {
    if (!accountId || !allTransactions) return false;
    return allTransactions.some((tx) => tx.account_id === accountId || tx.to_account_id === accountId);
  }, [accountId, allTransactions]);

  const handleSubmit = async (data: AccountFormInput) => {
    if (!userId || !accountId || !account) return;

    // Block currency change if account has transaction history
    if (hasTransactions && data.currency !== account.currency) {
      Alert.alert(
        t('accounts.currencyChangeBlocked'),
        t('accounts.currencyChangeBlockedMessage'),
      );
      return;
    }

    const payload: UpdatePayload<Account> = {
      name: data.name,
      type: data.type,
      currency: data.currency,
      balance_cents: Math.round(data.balanceAfghani * 100),
      icon: account.icon,
      sort_order: account.sort_order,
      is_active: account.is_active,
    };

    try {
      await updateAccount.mutateAsync({ id: accountId, data: payload });
      router.back();
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    }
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
          actionTitle={t('common.retry')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  // Not found
  if (!account) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="wallet-outline"
          title={t('accounts.notFound')}
          actionTitle={t('common.close')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  return (
    <AccountForm
      initialValues={{
        name: account.name,
        type: account.type,
        currency: account.currency,
        balanceAfghani: account.balance_cents / 100,
      }}
      onSubmit={handleSubmit}
      isSaving={updateAccount.isPending}
      submitLabel={t('common.save')}
      lockCurrency={hasTransactions}
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
