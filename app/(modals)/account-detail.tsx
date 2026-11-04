import React from 'react';
import { View, ScrollView, StyleSheet, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState, Button, DetailRow } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import { useAccounts } from '@/hooks/use-accounts';
import { useTransactions } from '@/hooks/use-transactions';
import { formatCurrency, formatDate } from '@/utils';
import { useAppStore } from '@/stores';
import type { Account } from '@/models';

/**
 * Account Detail modal.
 * Shows account info, balance, and recent transactions for this account.
 */
export default function AccountDetailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { accountId } = useLocalSearchParams<{ accountId: string }>();
  const { session } = useAuth();
  const locale = useAppStore((s) => s.locale);
  const userId = session?.userId;

  const { data: accounts, isLoading: accountsLoading } = useAccounts(userId);
  const { data: transactions, isLoading: txLoading } = useTransactions(userId);

  const account = accounts?.find((a) => a.id === accountId);

  // Loading
  if (accountsLoading || txLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text variant="body" color={colors.textSecondary}>{t('common.loading')}</Text>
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
          message={t('accounts.notFound')}
        />
      </View>
    );
  }

  const typeIcons: Record<string, keyof typeof Ionicons.glyphMap> = {
    cash: 'cash-outline',
    bank: 'business-outline',
    mobile_wallet: 'phone-portrait-outline',
    savings: 'wallet-outline',
    other: 'ellipsis-horizontal-outline',
  };

  // Recent transactions for this account
  const accountTransactions = (transactions ?? [])
    .filter((tx) => tx.account_id === account.id)
    .slice(0, 10);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Account Header */}
      <Card variant="elevated" style={styles.headerCard}>
        <View style={styles.headerRow}>
          <View style={[styles.iconLarge, { backgroundColor: colors.primary + '18' }]}>
            <Ionicons
              name={typeIcons[account.type] ?? 'wallet-outline'}
              size={28}
              color={colors.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="h3" color={colors.text}>{account.name}</Text>
            <Text variant="bodySmall" color={colors.textSecondary}>
              {t(`accounts.types.${account.type}`)}
            </Text>
          </View>
          {!account.is_active && (
            <View style={[styles.inactiveBadge, { backgroundColor: colors.warning + '18' }]}>
              <Text variant="caption" color={colors.warning}>
                {t('accounts.archive')}
              </Text>
            </View>
          )}
        </View>

        <View style={[styles.balanceSection, { borderTopColor: colors.border }]}>
          <Text variant="caption" color={colors.textSecondary}>{t('accounts.balance')}</Text>
          <Text variant="h1" color={colors.text} style={{ marginTop: 4 }}>
            {formatCurrency(account.balance_cents, account.currency)}
          </Text>
        </View>
      </Card>

      {/* Details */}
      <Card variant="elevated" style={styles.detailsCard}>
        <Text variant="h4" color={colors.text} style={styles.sectionTitle}>
          {t('common.details', { defaultValue: 'Details' })}
        </Text>
        <DetailRow label={t('accounts.currency')} value={account.currency} />
        <DetailRow label={t('accounts.type')} value={t(`accounts.types.${account.type}`)} />
        <DetailRow
          label={t('accounts.balance')}
          value={formatCurrency(account.balance_cents, account.currency)}
          isLast
        />
      </Card>

      {/* Recent Transactions */}
      <View style={styles.section}>
        <Text variant="h4" color={colors.text} style={styles.sectionTitle}>
          {t('home.recentTransactions')}
        </Text>
        {accountTransactions.length === 0 ? (
          <Card variant="elevated">
            <Text variant="bodySmall" color={colors.textSecondary} style={{ textAlign: 'center', padding: 12 }}>
              {t('transactions.noTransactions')}
            </Text>
          </Card>
        ) : (
          accountTransactions.map((tx) => {
            const isIncome = tx.type === 'income';
            return (
              <View
                key={tx.id}
                style={[styles.txRow, { borderBottomColor: colors.border }]}
              >
                <View style={[styles.txIcon, { backgroundColor: (isIncome ? colors.success : colors.error) + '18' }]}>
                  <Ionicons
                    name={isIncome ? 'arrow-down-outline' : 'arrow-up-outline'}
                    size={14}
                    color={isIncome ? colors.success : colors.error}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="bodySmall" color={colors.text} numberOfLines={1}>
                    {tx.description || t(`transactions.${tx.type}`)}
                  </Text>
                  <Text variant="caption" color={colors.textDisabled}>
                    {formatDate(tx.transaction_date, locale as 'en' | 'fa-AF' | 'ps-AF')}
                  </Text>
                </View>
                <Text
                  variant="bodySmall"
                  color={isIncome ? colors.success : colors.error}
                  style={{ fontWeight: '600' }}
                >
                  {isIncome ? '+' : '-'}{formatCurrency(tx.amount_cents, account.currency)}
                </Text>
              </View>
            );
          })
        )}
      </View>

      {/* Edit Button */}
      <Button
        title={t('common.edit')}
        onPress={() => {
          router.push({ pathname: '/(modals)/edit-account', params: { accountId: account.id } });
        }}
        variant="primary"
        fullWidth
      />

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerCard: { marginBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  iconLarge: {
    width: 56, height: 56, borderRadius: 28,
    justifyContent: 'center', alignItems: 'center',
  },
  inactiveBadge: {
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
  },
  balanceSection: {
    marginTop: 16, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth,
  },
  detailsCard: { marginBottom: 16 },
  sectionTitle: { marginBottom: 12, fontWeight: '600' },
  section: { marginBottom: 16 },
  txRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  txIcon: {
    width: 28, height: 28, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center', marginRight: 10,
  },
  bottomSpacer: { height: 24 },
});
