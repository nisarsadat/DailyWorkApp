import React from 'react';
import { View, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { useLoan, useRecordRepayment } from '@/hooks/use-loans';
import { RepaymentForm, type RepaymentFormInput } from '@/components/forms/repayment-form';
import { EmptyState } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { getErrorMessage } from '@/utils';

/**
 * Repayment modal screen.
 * Records a repayment against an active loan.
 */
export default function RepayLoanScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { loanId } = useLocalSearchParams<{ loanId: string }>();
  const { session } = useAuth();
  const userId = session?.userId ?? '';

  const { data: loan, isLoading, error } = useLoan(userId, loanId);
  const recordRepayment = useRecordRepayment(userId);

  const handleSubmit = async (data: RepaymentFormInput) => {
    if (!userId || !loanId || !loan) return;

    try {
      await recordRepayment.mutateAsync({
        loanId,
        amountCents: Math.round(data.amountAfghani * 100),
        accountId: data.account_id,
        paymentDate: data.payment_date,
        description: data.description,
      });
      router.back();
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error || !loan) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="alert-circle-outline"
          title={t('common.error')}
          message={error?.message ?? t('loans.notFound')}
          actionTitle={t('common.close')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const remaining = loan.principal_cents - loan.paid_cents;

  return (
    <RepaymentForm
      remainingCents={remaining}
      currency={loan.currency}
      onSubmit={handleSubmit}
      isSaving={recordRepayment.isPending}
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
