import React, { useMemo, useState } from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState, DetailRow, StatementRow } from '@/components/ui';
import { ReportFilterBar } from '@/components/report';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import { useAccounts } from '@/hooks/use-accounts';
import { useTransactions } from '@/hooks/use-transactions';
import { useReportExport } from '@/hooks/use-report-export';
import { ReportService, createDefaultFilters, type ReportFilters } from '@/services/report';
import { formatCurrency, formatDate, type DateRangePreset } from '@/utils';
import { useAppStore } from '@/stores';
import type { SupportedLocale } from '@/models';

const TYPE_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  cash: 'cash-outline',
  bank: 'business-outline',
  mobile_wallet: 'phone-portrait-outline',
  savings: 'wallet-outline',
  other: 'ellipsis-horizontal-outline',
};

/**
 * Account report detail — the statement of one account.
 *
 * Carries the date range it was opened with so the list → detail hand-off keeps
 * the same period, and exports a PDF of exactly these filtered movements.
 */
export default function AccountReportDetailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { accountId, preset, from, to } = useLocalSearchParams<{
    accountId: string;
    preset?: string;
    from?: string;
    to?: string;
  }>();
  const { session } = useAuth();
  const locale = useAppStore((s) => s.locale) as SupportedLocale;
  const userId = session?.userId;

  const { data: accounts, isLoading } = useAccounts(userId);
  const { data: transactions } = useTransactions(userId);

  const [filters, setFilters] = useState<ReportFilters>(() => ({
    ...createDefaultFilters(),
    preset: (preset as DateRangePreset | undefined) ?? 'all',
    from: from || null,
    to: to || null,
  }));

  const account = accounts?.find((item) => item.id === accountId);

  const statement = useMemo(
    () =>
      account
        ? ReportService.accountStatement(account, transactions ?? [], filters)
        : null,
    [account, transactions, filters],
  );

  const { exporting, exportReport } = useReportExport();
  const handleExport = () => {
    if (!statement) return;
    exportReport(ReportService.accountStatementDocument(statement, locale));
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

  if (!account || !statement) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="wallet-outline"
          title={t('accounts.notFound')}
          message={t('accounts.notFound')}
          actionTitle={t('common.close')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const accent = account.is_active ? colors.primary : colors.textSecondary;
  const localeCode = locale;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Account header */}
      <Card variant="elevated" style={styles.headerCard}>
        <View style={styles.headerRow}>
          <View style={[styles.iconLarge, { backgroundColor: accent + '18' }]}>
            <Ionicons
              name={TYPE_ICONS[account.type] ?? 'wallet-outline'}
              size={24}
              color={accent}
            />
          </View>
          <View style={styles.headerInfo}>
            <Text variant="h4" color={colors.text}>
              {account.name}
            </Text>
            <Text variant="caption" color={colors.textSecondary}>
              {t(`accounts.types.${account.type}`)}
              {' · '}
              {account.currency}
              {' · '}
              {account.is_active
                ? t('reports.accountStatus.active')
                : t('reports.accountStatus.archived')}
            </Text>
          </View>
        </View>

        <View style={[styles.balanceBox, { borderTopColor: colors.border }]}>
          <Text variant="caption" color={colors.textSecondary}>
            {t('accounts.balance')}
          </Text>
          <Text variant="h3" color={colors.text} style={styles.balanceValue}>
            {formatCurrency(account.balance_cents, account.currency, locale)}
          </Text>
        </View>
      </Card>

      {/* Date filter + PDF */}
      <ReportFilterBar
        filters={filters}
        onChange={setFilters}
        resultCount={statement.entries.length}
        onExport={handleExport}
        exporting={exporting}
        exportWhenEmpty
        showSearch={false}
      />

      {/* Period totals */}
      <Card variant="elevated" style={styles.summaryCard}>
        <Text variant="caption" color={colors.primary} style={styles.summaryLabel}>
          {t('reports.periodTotals')}
        </Text>
        <DetailRow
          label={t('reports.inflow')}
          value={formatCurrency(statement.inflow_cents, account.currency, locale)}
          valueColor={colors.success}
        />
        <DetailRow
          label={t('reports.outflow')}
          value={formatCurrency(statement.outflow_cents, account.currency, locale)}
          valueColor={colors.error}
        />
        <DetailRow
          label={t('reports.netMovement')}
          value={`${statement.net_cents >= 0 ? '+' : '−'}${formatCurrency(
            Math.abs(statement.net_cents),
            account.currency,
            locale,
          )}`}
          valueColor={statement.net_cents >= 0 ? colors.success : colors.error}
        />
        <DetailRow
          label={t('reports.columns.records')}
          value={statement.entries.length}
          isLast
        />
      </Card>

      {/* Movements */}
      <View style={styles.section}>
        <Text variant="h4" color={colors.text} style={styles.sectionTitle}>
          {t('reports.movements')}
        </Text>

        {statement.entries.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title={t('reports.noResults')}
            message={t('reports.noResultsMessage')}
          />
        ) : (
          statement.entries.map((entry) => (
            <StatementRow
              key={entry.id}
              direction={entry.direction}
              typeLabel={t(`reports.txKind.${entry.kind}`)}
              amount={`${entry.direction === 'in' ? '+' : '−'}${formatCurrency(
                entry.amount_cents,
                account.currency,
                localeCode,
              )}`}
              date={formatDate(entry.date, localeCode)}
              note={entry.description || undefined}
            />
          ))
        )}
      </View>

      {/* Bottom export */}
      <TouchableOpacity
        style={[styles.exportRow, { borderColor: colors.primary }]}
        onPress={handleExport}
        activeOpacity={0.8}
        disabled={exporting}
      >
        <Ionicons name="download-outline" size={18} color={colors.primary} />
        <Text variant="bodySmall" color={colors.primary}>
          {t('reports.downloadPdf')}
        </Text>
      </TouchableOpacity>

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerCard: { marginBottom: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconLarge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: { flex: 1, gap: 2 },
  balanceBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  balanceValue: { marginTop: 2 },
  summaryCard: { marginBottom: 14, paddingHorizontal: 0, paddingVertical: 4 },
  summaryLabel: {
    fontWeight: '700',
    letterSpacing: 0.5,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  section: { marginBottom: 16 },
  sectionTitle: { marginBottom: 10 },
  exportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
  },
  bottomSpacer: { height: 32 },
});
