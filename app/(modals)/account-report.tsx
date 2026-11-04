import React, { useMemo, useState } from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState, DetailRow } from '@/components/ui';
import { ReportFilterBar, type FilterOption } from '@/components/report';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import { useAccounts } from '@/hooks/use-accounts';
import { useTransactions } from '@/hooks/use-transactions';
import { useReportExport } from '@/hooks/use-report-export';
import { ReportService, createDefaultFilters, type ReportFilters } from '@/services/report';
import { formatCurrency, type DateRangePreset } from '@/utils';
import { useAppStore } from '@/stores';
import type { Account, AccountType, SupportedLocale } from '@/models';

const ACCOUNT_TYPES: readonly AccountType[] = [
  'cash',
  'bank',
  'mobile_wallet',
  'savings',
  'other',
];

const TYPE_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  cash: 'cash-outline',
  bank: 'business-outline',
  mobile_wallet: 'phone-portrait-outline',
  savings: 'wallet-outline',
  other: 'ellipsis-horizontal-outline',
};

/**
 * Accounts report.
 *
 * Balances plus per-account activity for the selected period, filtered by
 * search / account / type / status / currency. The download button renders the
 * exact same filtered data as a PDF.
 */
export default function AccountReportScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ preset?: string; from?: string; to?: string }>();
  const { session } = useAuth();
  const locale = useAppStore((s) => s.locale) as SupportedLocale;
  const userId = session?.userId;

  const { data: accounts, isLoading } = useAccounts(userId);
  const { data: transactions } = useTransactions(userId);

  const [filters, setFilters] = useState<ReportFilters>(() => ({
    ...createDefaultFilters(),
    preset: (params.preset as DateRangePreset | undefined) ?? 'all',
    from: params.from || null,
    to: params.to || null,
  }));

  const report = useMemo(
    () => ReportService.accountReport(accounts ?? [], transactions ?? [], filters),
    [accounts, transactions, filters],
  );

  const { exporting, exportReport } = useReportExport();
  const handleExport = () =>
    exportReport(ReportService.accountReportDocument(report, locale));

  // ── Filter choices ────────────────────────────────────────

  const accountOptions: FilterOption[] = useMemo(
    () => (accounts ?? []).map((account) => ({ value: account.id, label: account.name })),
    [accounts],
  );

  const typeOptions: FilterOption[] = ACCOUNT_TYPES.map((type) => ({
    value: type,
    label: t(`accounts.types.${type}`),
  }));

  const statusOptions: FilterOption[] = [
    { value: 'active', label: t('reports.accountStatus.active') },
    { value: 'archived', label: t('reports.accountStatus.archived') },
  ];

  const currencyOptions: FilterOption[] = useMemo(() => {
    const codes = new Set((accounts ?? []).map((account) => account.currency));
    return [...codes].sort().map((code) => ({ value: code, label: code }));
  }, [accounts]);

  const openAccount = (account: Account) => {
    router.push({
      pathname: '/(modals)/account-report-detail',
      params: {
        accountId: account.id,
        preset: filters.preset,
        from: filters.from ?? '',
        to: filters.to ?? '',
      },
    });
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text variant="body" color={colors.textSecondary}>
          {t('common.loading')}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <ReportFilterBar
        filters={filters}
        onChange={setFilters}
        resultCount={report.rows.length}
        onExport={handleExport}
        exporting={exporting}
        searchPlaceholder={t('reports.searchAccounts')}
        accountOptions={accountOptions}
        typeOptions={typeOptions}
        statusOptions={statusOptions}
        currencyOptions={currencyOptions}
      />

      {/* Totals per currency */}
      {report.totals.map((totals) => (
        <Card key={totals.currency} variant="elevated" style={styles.summaryCard}>
          <View style={styles.summaryHeader}>
            <Text variant="caption" color={colors.primary} style={styles.summaryLabel}>
              {totals.currency}
            </Text>
            <Text variant="caption" color={colors.textDisabled}>
              {t('reports.accountCountValue', { count: totals.account_count })}
            </Text>
          </View>
          <DetailRow
            label={t('reports.columns.balance')}
            value={formatCurrency(totals.balance_cents, totals.currency, locale)}
          />
          <DetailRow
            label={t('reports.columns.income')}
            value={formatCurrency(totals.income_cents, totals.currency, locale)}
            valueColor={colors.success}
          />
          <DetailRow
            label={t('reports.columns.expense')}
            value={formatCurrency(totals.expense_cents, totals.currency, locale)}
            valueColor={colors.error}
          />
          <DetailRow
            label={t('reports.netMovement')}
            value={`${totals.net_cents >= 0 ? '+' : '−'}${formatCurrency(
              Math.abs(totals.net_cents),
              totals.currency,
              locale,
            )}`}
            valueColor={totals.net_cents >= 0 ? colors.success : colors.error}
          />
          <DetailRow
            label={t('reports.columns.records')}
            value={totals.transaction_count}
            isLast
          />
        </Card>
      ))}

      {/* Account rows */}
      <View style={styles.section}>
        <Text variant="h4" color={colors.text} style={styles.sectionTitle}>
          {t('reports.accountBreakdown')}
        </Text>

        {report.rows.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title={t('reports.noResults')}
            message={t('reports.noResultsMessage')}
          />
        ) : (
          report.rows.map((row) => {
            const account = row.account;
            const accent = account.is_active ? colors.primary : colors.textSecondary;
            return (
              <TouchableOpacity
                key={account.id}
                style={[
                  styles.row,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
                onPress={() => openAccount(account)}
                activeOpacity={0.7}
              >
                <View style={[styles.rowIcon, { backgroundColor: accent + '18' }]}>
                  <Ionicons
                    name={TYPE_ICONS[account.type] ?? 'wallet-outline'}
                    size={18}
                    color={accent}
                  />
                </View>

                <View style={styles.rowBody}>
                  <Text variant="bodySmall" color={colors.text} numberOfLines={1} style={styles.rowTitle}>
                    {account.name}
                  </Text>
                  <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    {t(`accounts.types.${account.type}`)}
                    {' · '}
                    {t('reports.recordsCount', { count: row.transaction_count })}
                  </Text>
                  <View style={styles.rowMeta}>
                    <Text variant="caption" color={colors.success}>
                      +{formatCurrency(row.income_cents, account.currency, locale)}
                    </Text>
                    <Text variant="caption" color={colors.error}>
                      −{formatCurrency(row.expense_cents, account.currency, locale)}
                    </Text>
                  </View>
                </View>

                <View style={styles.rowRight}>
                  <Text variant="bodySmall" color={colors.text} style={styles.rowAmount}>
                    {formatCurrency(account.balance_cents, account.currency, locale)}
                  </Text>
                  <Text
                    variant="caption"
                    color={row.net_cents >= 0 ? colors.success : colors.error}
                  >
                    {row.net_cents >= 0 ? '+' : '−'}
                    {formatCurrency(Math.abs(row.net_cents), account.currency, locale)}
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={colors.textDisabled} />
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </View>

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  summaryCard: { marginBottom: 12, paddingHorizontal: 0, paddingVertical: 4 },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  summaryLabel: { fontWeight: '700', letterSpacing: 0.5 },
  section: { marginTop: 12 },
  sectionTitle: { marginBottom: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontWeight: '600' },
  rowMeta: { flexDirection: 'row', gap: 10, marginTop: 2 },
  rowRight: { alignItems: 'flex-end', gap: 2 },
  rowAmount: { fontWeight: '700' },
  bottomSpacer: { height: 32 },
});
