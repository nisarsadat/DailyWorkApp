import React from 'react';
import { View, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { useLoan, useUpdateLoan, useDeleteLoan } from '@/hooks/use-loans';
import { LoanForm, type LoanFormInput } from '@/components/forms/loan-form';
import { EmptyState, Button } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { getErrorMessage } from '@/utils';

/**
 * Edit Loan modal screen.
 * Loads an existing loan, allows editing, and handles balance reversal.
 */
export default function EditLoanScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { loanId } = useLocalSearchParams<{ loanId: string }>();
  const { session } = useAuth();
  const userId = session?.userId ?? '';

  const { data: loan, isLoading, error } = useLoan(userId, loanId);
  const updateLoan = useUpdateLoan(userId);
  const deleteLoan = useDeleteLoan(userId);

  const handleSubmit = async (data: LoanFormInput) => {
    if (!userId || !loanId || !loan) return;

    try {
      await updateLoan.mutateAsync({
        id: loanId,
        data: {
          contact_name: data.contact_name,
          contact_phone: data.contact_phone || null,
          type: data.type,
          principal_cents: Math.round(data.principalAfghani * 100),
          interest_rate: data.interest_rate ?? 0,
          currency: data.currency,
          description: data.description || null,
          loan_date: data.loan_date,
          due_date: data.due_date || null,
          account_id: data.account_id || null,
        },
      });
      router.back();
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    }
  };

  const handleDelete = () => {
    Alert.alert(
      t('loans.deleteConfirmTitle'),
      t('loans.deleteConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLoan.mutateAsync(loanId!);
              router.back();
            } catch (err) {
              Alert.alert(t('common.error'), getErrorMessage(err));
            }
          },
        },
      ],
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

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

  if (!loan) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="cash-outline"
          title={t('loans.notFound')}
          actionTitle={t('common.close')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LoanForm
        initialValues={{
          contact_name: loan.contact_name,
          contact_phone: loan.contact_phone,
          type: loan.type,
          principalAfghani: loan.principal_cents / 100,
          interest_rate: loan.interest_rate,
          currency: loan.currency,
          loan_date: loan.loan_date.split('T')[0],
          due_date: loan.due_date?.split('T')[0] ?? '',
          account_id: loan.account_id,
          description: loan.description,
        }}
        onSubmit={handleSubmit}
        isSaving={updateLoan.isPending}
        submitLabel={t('common.save')}
      />
      <View style={styles.deleteContainer}>
        <Button
          title={t('common.delete')}
          onPress={handleDelete}
          variant="danger"
          fullWidth
          loading={deleteLoan.isPending}
          disabled={deleteLoan.isPending}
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
