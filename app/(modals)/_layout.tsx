import React from 'react';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';

/**
 * Modal group layout.
 * Used for overlay screens like add-account, add-transaction, etc.
 */
export default function ModalsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();

  return (
    <Stack
      screenOptions={{
        presentation: 'modal',
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle: {
          color: colors.text,
          fontFamily: fontFamily('600'),
          fontWeight: '600',
        },
      }}
    >
      <Stack.Screen
        name="add-account"
        options={{
          title: t('accounts.addAccount'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="edit-account"
        options={{
          title: t('accounts.editAccount'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="add-transaction"
        options={{
          title: t('transactions.addTransaction'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="edit-transaction"
        options={{
          title: t('transactions.editTransaction'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="add-loan"
        options={{
          title: t('loans.addLoan'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="edit-loan"
        options={{
          title: t('loans.editLoan'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="repay-loan"
        options={{
          title: t('loans.recordRepayment'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="loan-detail"
        options={{
          title: t('loans.loanDetails'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="person-profile"
        options={{
          title: t('people.profile'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="add-person"
        options={{
          title: t('people.addPerson'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="edit-person"
        options={{
          title: t('people.editPerson'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="edit-profile"
        options={{
          title: t('settings.profileEdit.title'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="add-reminder"
        options={{
          title: t('reminders.addReminder'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="edit-reminder"
        options={{
          title: t('reminders.editReminder'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="account-detail"
        options={{
          title: t('accounts.title'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="transaction-detail"
        options={{
          title: t('transactions.title'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="currency-rates"
        options={{
          title: t('settings.currencyRates.title'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="account-report"
        options={{
          title: t('reports.accountsReport'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="account-report-detail"
        options={{
          title: t('reports.accountStatement'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="loan-report"
        options={{
          title: t('reports.loansReport'),
          headerShown: true,
        }}
      />
      <Stack.Screen
        name="loan-report-detail"
        options={{
          title: t('reports.loanStatement'),
          headerShown: true,
        }}
      />
    </Stack>
  );
}
