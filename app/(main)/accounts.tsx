import React, { useMemo } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState, Button, ListCard, StatusBadge } from '@/components/ui';
import { SearchFilterBanner } from '@/components/search/search-filter-banner';
import { useTheme } from '@/hooks/use-theme';
import { useAccounts, useDeleteAccount } from '@/hooks/use-accounts';
import { useAllCurrencies } from '@/hooks/use-currencies';
import { useAuth } from '@/providers/auth-provider';
import { formatCurrency, createCurrencyContext } from '@/utils';
import type { Account } from '@/models';

/**
 * Accounts screen.
 * Shows all financial accounts with balances, totals, and navigation
 * to add/edit modals. Supports archive (deactivation) instead of deletion.
 */
export default function AccountsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.userId;

  const { data: currencies } = useAllCurrencies(userId);

  const {
    data: accounts,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useAccounts(userId);

  const deleteAccount = useDeleteAccount(userId ?? '');

  // Set by the global search when it routes here: the list arrives pre-filtered.
  const { q } = useLocalSearchParams<{ q?: string }>();
  const query = (q ?? '').trim();

  const visibleAccounts = useMemo(() => {
    if (!accounts) return [];
    if (!query) return accounts;
    const term = query.toLowerCase();
    return accounts.filter(
      (account) =>
        account.name.toLowerCase().includes(term) ||
        account.currency.toLowerCase().includes(term) ||
        account.type.toLowerCase().includes(term),
    );
  }, [accounts, query]);

  const clearSearchFilter = () => router.setParams({ q: undefined });

  // ── Handlers ──────────────────────────────────────────────

  const handleAddAccount = () => {
    router.push('/(modals)/add-account');
  };

  const handleAccountDetail = (account: Account) => {
    router.push({ pathname: '/(modals)/account-detail', params: { accountId: account.id } });
  };

  const handleArchiveAccount = (account: Account) => {
    Alert.alert(
      t('accounts.archiveConfirmTitle'),
      t('accounts.archiveConfirmMessage', { name: account.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('accounts.archive'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccount.mutateAsync(account.id);
            } catch {
              Alert.alert(t('common.error'), t('accounts.archiveError'));
            }
          },
        },
      ],
    );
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

  if (!accounts || accounts.length === 0) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.emptyContent}
      >
        <EmptyState
          icon="wallet-outline"
          title={t('accounts.noAccounts')}
          message={t('accounts.noAccountsMessage')}
          actionTitle={t('accounts.addAccount')}
          onAction={handleAddAccount}
        />
      </ScrollView>
    );
  }

  // ── Data Display ──────────────────────────────────────────

  // Every account balance is converted into the base currency before adding up.
  const currencyContext = createCurrencyContext(accounts, currencies ?? []);
  const totalBalance = accounts.reduce(
    (sum, acc) => sum + currencyContext.toBase(acc.balance_cents, acc.id),
    0,
  );
  const firstCurrency = currencyContext.baseCurrency;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[colors.primary]} />
      }
    >
      {/* Active search filter */}
      <SearchFilterBanner query={query} onClear={clearSearchFilter} />

      {/* Total Balance Card */}
      <Card variant="elevated" style={styles.balanceCard}>
        <Text variant="bodySmall" color={colors.textSecondary}>
          {t('accounts.totalBalance')}
        </Text>
        <Text variant="h2" style={styles.balanceAmount}>
          {formatCurrency(totalBalance, firstCurrency)}
        </Text>
        <Text variant="caption" color={colors.textDisabled}>
          {t('accounts.count', { count: visibleAccounts.length })}
        </Text>
      </Card>

      {/* Account List */}
      <View style={styles.section}>
        <Text variant="h4" style={styles.sectionTitle}>{t('accounts.allAccounts')}</Text>
        {visibleAccounts.length === 0 ? (
          <Text variant="bodySmall" color={colors.textSecondary} style={styles.noMatch}>
            {t('search.noMatch')}
          </Text>
        ) : (
          visibleAccounts.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              onEdit={handleAccountDetail}
              onArchive={handleArchiveAccount}
            />
          ))
        )}
      </View>

      {/* Add Account Button */}
      <Button
        title={t('accounts.addAccount')}
        onPress={handleAddAccount}
        variant="outline"
        fullWidth
        style={styles.addButton}
      />

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

// ── Account Card Sub-component ──────────────────────────────

interface AccountCardProps {
  account: Account;
  onEdit: (account: Account) => void;
  onArchive: (account: Account) => void;
}

function AccountCard({ account, onEdit, onArchive }: AccountCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const typeIcons: Record<string, keyof typeof Ionicons.glyphMap> = {
    cash: 'cash-outline',
    bank: 'business-outline',
    mobile_wallet: 'phone-portrait-outline',
    savings: 'wallet-outline',
    other: 'ellipsis-horizontal-outline',
  };

  const icon = typeIcons[account.type] ?? 'wallet-outline';

  return (
    <ListCard
      onPress={() => onEdit(account)}
      icon={icon}
      title={account.name}
      subtitle={t(`accounts.types.${account.type}`)}
      value={formatCurrency(account.balance_cents, account.currency)}
      showChevron
    />
  );
}

// ── Styles ──────────────────────────────────────────────────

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
  balanceCard: {
    marginBottom: 24,
  },
  balanceAmount: {
    marginTop: 8,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    marginBottom: 12,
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
