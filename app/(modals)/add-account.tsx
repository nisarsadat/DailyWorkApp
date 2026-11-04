import React from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { useCreateAccount } from '@/hooks/use-accounts';
import { AccountForm, type AccountFormInput } from '@/components/forms/account-form';
import { getErrorMessage } from '@/utils';
import type { CreatePayload } from '@/types';
import type { Account } from '@/models';
import { DEFAULT_CURRENCY } from '@/constants';

/**
 * Add Account modal screen.
 * Presents a form to create a new financial account.
 */
export default function AddAccountScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.userId;

  const createAccount = useCreateAccount(userId ?? '');

  const handleSubmit = async (data: AccountFormInput) => {
    if (!userId) return;

    const payload: CreatePayload<Account> = {
      name: data.name,
      type: data.type,
      currency: data.currency ?? DEFAULT_CURRENCY,
      balance_cents: Math.round(data.balanceAfghani * 100),
      icon: null,
      sort_order: 0,
      is_active: true,
    };

    try {
      await createAccount.mutateAsync(payload);
      router.back();
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    }
  };

  return (
    <AccountForm
      onSubmit={handleSubmit}
      isSaving={createAccount.isPending}
      submitLabel={t('accounts.addAccount')}
    />
  );
}
