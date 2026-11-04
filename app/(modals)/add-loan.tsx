import React from 'react';
import { Alert, StyleSheet, View, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/hooks/use-theme';
import { useCreateLoan } from '@/hooks/use-loans';
import { usePerson } from '@/hooks/use-people';
import { LoanForm, type LoanFormInput } from '@/components/forms/loan-form';
import { getErrorMessage } from '@/utils';
import type { CreatePayload } from '@/types';
import type { Loan } from '@/models';

/**
 * Add Loan modal screen.
 * Creates a new loan (given or received) with automatic account balance adjustment.
 * When opened from a person profile, the person is locked and the loan is linked to them.
 */
export default function AddLoanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const {
    contactName,
    contactPhone,
    personId,
    type,
    currency,
  } = useLocalSearchParams<{
    contactName?: string;
    contactPhone?: string;
    personId?: string;
    type?: 'lent' | 'borrowed';
    currency?: string;
  }>();
  const { session } = useAuth();
  const { colors } = useTheme();
  const userId = session?.userId ?? '';

  const { data: person, isLoading: personLoading } = usePerson(userId || undefined, personId);
  const createLoan = useCreateLoan(userId);

  // Wait for the person to load so the locked name is captured in form defaults.
  if (personId && (personLoading || !person)) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const lockedPersonName = person?.name;
  const initialContactName = person?.name ?? contactName ?? '';
  const initialContactPhone = person?.phone ?? contactPhone ?? '';

  const handleSubmit = async (data: LoanFormInput) => {
    if (!userId) return;

    const payload: CreatePayload<Loan> & { account_id?: string | null } = {
      contact_name: data.contact_name,
      contact_phone: data.contact_phone || null,
      person_id: personId ?? null,
      type: data.type,
      principal_cents: Math.round(data.principalAfghani * 100),
      paid_cents: 0,
      interest_rate: data.interest_rate ?? 0,
      currency: data.currency,
      description: data.description || null,
      loan_date: data.loan_date,
      due_date: data.due_date || null,
      completed_at: null,
      account_id: data.account_id || null,
    };

    try {
      await createLoan.mutateAsync(payload);
      router.back();
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    }
  };

  return (
    <View style={[styles.container]}>
      <LoanForm
        initialValues={{
          contact_name: initialContactName,
          contact_phone: initialContactPhone,
          type: type ?? 'lent',
          currency: currency ?? 'AFN',
        }}
        lockedPersonName={lockedPersonName}
        onSubmit={handleSubmit}
        isSaving={createLoan.isPending}
        submitLabel={t('loans.addLoan')}
      />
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
});
