import React, { useMemo, useState } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState, Button } from '@/components/ui';
import { SearchFilterBanner } from '@/components/search/search-filter-banner';
import { useTheme } from '@/hooks/use-theme';
import { useTransactions } from '@/hooks/use-transactions';
import { useAccounts } from '@/hooks/use-accounts';
import { useCategories } from '@/hooks/use-categories';
import { useAllCurrencies } from '@/hooks/use-currencies';
import { useAuth } from '@/providers/auth-provider';
import { formatCurrency, formatDate, createCurrencyContext } from '@/utils';
import type { Transaction, TransactionType } from '@/models';
import { useAppStore } from '@/stores';

type FilterType = 'all' | TransactionType;

/**
 * Transactions screen.
 * Shows all income/expense transactions with filters for type and account.
 */
export default function TransactionsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.userId;
  const locale = useAppStore((s) => s.locale);

  const { data: currencies } = useAllCurrencies(userId);

  const [filterType, setFilterType] = useState<FilterType>('all');
  const [filterAccountId, setFilterAccountId] = useState<string | null>(null);
  const [showAccountFilter, setShowAccountFilter] = useState(false);

  const {
    data: transactions,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useTransactions(userId);

  const { data: accounts } = useAccounts(userId);
  const { data: categories } = useCategories(userId);

  // ── Account name lookup ───────────────────────────────────

  const accountName = (id: string) => {
    const acc = accounts?.find((a) => a.id === id);
    return acc?.name ?? '';
  };

  const categoryName = (id: string | null) => {
    if (!id) return '';
    const cat = categories?.find((c) => c.id === id);
    return cat?.name ?? '';
  };

  // ── Route filters ─────────────────────────────────────────
  // The global search routes here with `q` (free text) and/or `categoryId`,
  // so a search result lands on this list already narrowed down.

  const { q, categoryId } = useLocalSearchParams<{ q?: string; categoryId?: string }>();
  const query = (q ?? '').trim();
  const activeCategoryName = categoryId ? categoryName(categoryId) : '';

  const clearSearchFilter = () => router.setParams({ q: undefined, categoryId: undefined });

  // ── Filtered Data ─────────────────────────────────────────

  const filteredTransactions = useMemo(() => {
    if (!transactions) return [];
    const term = query.toLowerCase();
    return transactions.filter((tx) => {
      if (filterType !== 'all' && tx.type !== filterType) return false;
      if (filterAccountId && tx.account_id !== filterAccountId) return false;
      if (categoryId && tx.category_id !== categoryId) return false;
      if (term) {
        const haystack = [
          tx.description ?? '',
          accountName(tx.account_id),
          categoryName(tx.category_id),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
    // accountName/categoryName read accounts/categories, hence the deps below.
  }, [transactions, filterType, filterAccountId, categoryId, query, accounts, categories]);

  // ── Handlers ──────────────────────────────────────────────

  const handleAddTransaction = () => {
    router.push('/(modals)/add-transaction');
  };

  const handleTransactionDetail = (tx: Transaction) => {
    router.push({
      pathname: '/(modals)/transaction-detail',
      params: { transactionId: tx.id },
    });
  };

  // ── Loading State ─────────────────────────────────────────

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text variant="body" color={colors.textSecondary}>{t('common.loading')}</Text>
      </View>
    );
  }

  // ── Error State ───────────────────────────────────────────

  if (isError) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="alert-circle-outline"
          title={t('common.error')}
          message={error?.message}
          actionTitle={t('common.retry')}
          onAction={() => refetch()}
        />
      </View>
    );
  }

  // ── Empty State ───────────────────────────────────────────

  if (!transactions || transactions.length === 0) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.emptyContent}
      >
        <EmptyState
          icon="swap-horizontal-outline"
          title={t('transactions.noTransactions')}
          message={t('transactions.noTransactionsMessage')}
          actionTitle={t('transactions.addTransaction')}
          onAction={handleAddTransaction}
        />
      </ScrollView>
    );
  }

  // ── Totals ────────────────────────────────────────────────
  // Each amount is converted out of its account's currency into the base one,
  // so a USD income and an AFN expense add up to a truthful total.

  const currencyContext = createCurrencyContext(accounts ?? [], currencies ?? []);

  const totalIncome = filteredTransactions
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + currencyContext.toBase(tx.amount_cents, tx.account_id), 0);

  const totalExpense = filteredTransactions
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + currencyContext.toBase(tx.amount_cents, tx.account_id), 0);

  const netAmount = totalIncome - totalExpense;
  const firstCurrency = currencyContext.baseCurrency;

  // ── Data Display ──────────────────────────────────────────

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[colors.primary]} />
      }
    >
      {/* Active search filter */}
      <SearchFilterBanner query={query} label={activeCategoryName} onClear={clearSearchFilter} />

      {/* Summary Card */}
      <Card variant="elevated" style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text variant="caption" color={colors.success}>{t('transactions.income')}</Text>
            <Text variant="body" color={colors.success}>{formatCurrency(totalIncome, firstCurrency)}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text variant="caption" color={colors.error}>{t('transactions.expense')}</Text>
            <Text variant="body" color={colors.error}>{formatCurrency(totalExpense, firstCurrency)}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text variant="caption" color={colors.textSecondary}>{t('transactions.net')}</Text>
            <Text
              variant="body"
              color={netAmount >= 0 ? colors.success : colors.error}
            >
              {formatCurrency(Math.abs(netAmount), firstCurrency)}
              {netAmount < 0 ? ' -' : ''}
            </Text>
          </View>
        </View>
      </Card>

      {/* Filters */}
      <View style={styles.filterRow}>
        {/* Type Filter */}
        <View style={styles.typeFilter}>
          {(['all', 'income', 'expense'] as const).map((type) => {
            const isActive = filterType === type;
            return (
              <TouchableOpacity
                key={type}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: isActive ? colors.primary : colors.surfaceVariant,
                    borderColor: isActive ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => setFilterType(type)}
              >
                <Text
                  variant="caption"
                  color={isActive ? colors.white : colors.textSecondary}
                >
                  {type === 'all' ? t('transactions.all') : t(`transactions.${type}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Account Filter */}
        <TouchableOpacity
          style={[
            styles.filterChip,
            {
              backgroundColor: filterAccountId ? colors.primary : colors.surfaceVariant,
              borderColor: filterAccountId ? colors.primary : colors.border,
            },
          ]}
          onPress={() => setShowAccountFilter(!showAccountFilter)}
        >
          <Ionicons
            name="wallet-outline"
            size={14}
            color={filterAccountId ? colors.white : colors.textSecondary}
          />
          <Text
            variant="caption"
            color={filterAccountId ? colors.white : colors.textSecondary}
            style={styles.filterChipText}
          >
            {filterAccountId
              ? accountName(filterAccountId)
              : t('transactions.allAccounts')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Account filter dropdown */}
      {showAccountFilter && (
        <View style={[styles.accountFilterList, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TouchableOpacity
            style={[styles.accountFilterItem, { borderBottomColor: colors.border }]}
            onPress={() => {
              setFilterAccountId(null);
              setShowAccountFilter(false);
            }}
          >
            <Text variant="body" color={!filterAccountId ? colors.primary : colors.text}>
              {t('transactions.allAccounts')}
            </Text>
          </TouchableOpacity>
          {accounts?.map((acc) => (
            <TouchableOpacity
              key={acc.id}
              style={[styles.accountFilterItem, { borderBottomColor: colors.border }]}
              onPress={() => {
                setFilterAccountId(acc.id);
                setShowAccountFilter(false);
              }}
            >
              <Text
                variant="body"
                color={filterAccountId === acc.id ? colors.primary : colors.text}
              >
                {acc.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Transaction List */}
      <View style={styles.section}>
        {filteredTransactions.length === 0 && (
          <Text variant="bodySmall" color={colors.textSecondary} style={styles.noMatch}>
            {t('search.noMatch')}
          </Text>
        )}
        {filteredTransactions.map((tx) => (
          <TransactionCard
            key={tx.id}
            transaction={tx}
            accountName={accountName(tx.account_id)}
            accountCurrency={accounts?.find((a) => a.id === tx.account_id)?.currency ?? 'USD'}
            categoryName={categoryName(tx.category_id)}
            locale={locale}
            onPress={() => handleTransactionDetail(tx)}
          />
        ))}
      </View>

      {/* Add Transaction Button */}
      <Button
        title={t('transactions.addTransaction')}
        onPress={handleAddTransaction}
        variant="outline"
        fullWidth
        style={styles.addButton}
      />

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

// ── Transaction Card ─────────────────────────────────────────

interface TransactionCardProps {
  transaction: Transaction;
  accountName: string;
  accountCurrency: string;
  categoryName: string;
  locale: string;
  onPress: () => void;
}

function TransactionCard({
  transaction,
  accountName,
  accountCurrency,
  categoryName,
  locale,
  onPress,
}: TransactionCardProps) {
  const { colors } = useTheme();

  const isIncome = transaction.type === 'income';
  const amountColor = isIncome ? colors.success : colors.error;
  const prefix = isIncome ? '+' : '-';

  return (
    <TouchableOpacity
      style={[styles.txCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.txLeft}>
        <View
          style={[
            styles.txIcon,
            { backgroundColor: isIncome ? colors.success + '15' : colors.error + '15' },
          ]}
        >
          <Ionicons
            name={isIncome ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'}
            size={20}
            color={amountColor}
          />
        </View>
        <View style={styles.txInfo}>
          <Text variant="body" color={colors.text} numberOfLines={1}>
            {transaction.description || categoryName || accountName}
          </Text>
          <Text variant="caption" color={colors.textSecondary}>
            {accountName}
            {categoryName ? ` · ${categoryName}` : ''}
          </Text>
        </View>
      </View>
      <View style={styles.txRight}>
        <Text variant="body" color={amountColor}>
          {prefix}{formatCurrency(transaction.amount_cents, accountCurrency)}
        </Text>
        <Text variant="caption" color={colors.textDisabled}>
          {formatDate(transaction.transaction_date, locale as 'en' | 'fa-AF' | 'ps-AF')}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  emptyContent: {
    flexGrow: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryCard: {
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 30,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  typeFilter: {
    flexDirection: 'row',
    gap: 6,
    flex: 1,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterChipText: {
    marginLeft: 4,
  },
  accountFilterList: {
    borderWidth: 1,
    borderRadius: 10,
    marginBottom: 12,
    overflow: 'hidden',
  },
  accountFilterItem: {
    padding: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  section: {
    marginBottom: 16,
  },
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  txLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  txIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  txInfo: {
    flex: 1,
  },
  txRight: {
    alignItems: 'flex-end',
    marginLeft: 8,
  },
  addButton: {
    marginBottom: 16,
  },
  bottomSpacer: {
    height: 24,
  },
  noMatch: {
    paddingVertical: 12,
  },
});
