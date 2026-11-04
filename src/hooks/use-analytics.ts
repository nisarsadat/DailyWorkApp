import { useMemo } from 'react';
import { useAccounts } from './use-accounts';
import { useTransactions } from './use-transactions';
import { useLoans } from './use-loans';
import { useCategories } from './use-categories';
import { useAllCurrencies } from './use-currencies';
import { useAppStore } from '@/stores';
import {
  computeBusinessDashboard,
  DEFAULT_FLOW_DAYS,
  DEFAULT_TREND_MONTHS,
  type AnalyticsLocale,
  type BusinessDashboardData,
} from '@/services/analytics';
import type { UUID } from '@/types';

interface UseAnalyticsResult {
  data: BusinessDashboardData | null;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Business-dashboard analytics.
 *
 * Reuses the same cached queries the rest of the app already holds (accounts,
 * transactions, loans, categories, currencies), so opening the dashboard costs
 * no extra database work.
 */
export function useAnalytics(
  userId: UUID | undefined,
  months: number = DEFAULT_TREND_MONTHS,
  days: number = DEFAULT_FLOW_DAYS,
): UseAnalyticsResult {
  const locale = useAppStore((s) => s.locale) as AnalyticsLocale;

  const accountsQuery = useAccounts(userId);
  const transactionsQuery = useTransactions(userId);
  const loansQuery = useLoans(userId);
  const categoriesQuery = useCategories(userId);
  const currenciesQuery = useAllCurrencies(userId);

  const isLoading =
    accountsQuery.isLoading ||
    transactionsQuery.isLoading ||
    loansQuery.isLoading ||
    categoriesQuery.isLoading ||
    currenciesQuery.isLoading;

  const isError =
    accountsQuery.isError ||
    transactionsQuery.isError ||
    loansQuery.isError ||
    categoriesQuery.isError ||
    currenciesQuery.isError;

  const error =
    accountsQuery.error ??
    transactionsQuery.error ??
    loansQuery.error ??
    categoriesQuery.error ??
    currenciesQuery.error;

  const data = useMemo<BusinessDashboardData | null>(() => {
    if (!accountsQuery.data || !transactionsQuery.data || !loansQuery.data) return null;

    return computeBusinessDashboard(
      accountsQuery.data,
      transactionsQuery.data,
      loansQuery.data,
      categoriesQuery.data ?? [],
      currenciesQuery.data ?? [],
      locale,
      months,
      days,
    );
  }, [
    accountsQuery.data,
    transactionsQuery.data,
    loansQuery.data,
    categoriesQuery.data,
    currenciesQuery.data,
    locale,
    months,
    days,
  ]);

  const refetch = () => {
    accountsQuery.refetch();
    transactionsQuery.refetch();
    loansQuery.refetch();
    categoriesQuery.refetch();
    currenciesQuery.refetch();
  };

  return { data, isLoading, isError, error, refetch };
}
