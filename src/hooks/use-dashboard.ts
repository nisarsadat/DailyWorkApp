import { useMemo } from 'react';
import { useAccounts } from './use-accounts';
import { useTransactions } from './use-transactions';
import { useLoans } from './use-loans';
import { useReminders } from './use-reminders';
import { useAllCurrencies } from './use-currencies';
import { computeDashboardData, type DashboardData } from '@/services/dashboard';
import type { UUID } from '@/types';

interface UseDashboardResult {
  data: DashboardData | null;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Hook that provides all dashboard summary data.
 * Combines accounts, transactions, and loans queries,
 * then computes derived metrics using the dashboard service.
 */
export function useDashboard(userId: UUID | undefined): UseDashboardResult {
  const accountsQuery = useAccounts(userId);
  const transactionsQuery = useTransactions(userId);
  const loansQuery = useLoans(userId);
  const remindersQuery = useReminders();
  const currenciesQuery = useAllCurrencies(userId);

  const isLoading = accountsQuery.isLoading || transactionsQuery.isLoading || loansQuery.isLoading || remindersQuery.isLoading || currenciesQuery.isLoading;
  const isError = accountsQuery.isError || transactionsQuery.isError || loansQuery.isError || remindersQuery.isError || currenciesQuery.isError;
  const error = accountsQuery.error ?? transactionsQuery.error ?? loansQuery.error ?? remindersQuery.error ?? currenciesQuery.error;

  const data = useMemo<DashboardData | null>(() => {
    if (!accountsQuery.data || !transactionsQuery.data || !loansQuery.data) {
      return null;
    }
    return computeDashboardData(
      accountsQuery.data,
      transactionsQuery.data,
      loansQuery.data,
      remindersQuery.data,
      currenciesQuery.data,
    );
  }, [accountsQuery.data, transactionsQuery.data, loansQuery.data, remindersQuery.data, currenciesQuery.data]);

  const refetch = () => {
    accountsQuery.refetch();
    transactionsQuery.refetch();
    loansQuery.refetch();
    remindersQuery.refetch();
    currenciesQuery.refetch();
  };

  return { data, isLoading, isError, error, refetch };
}
