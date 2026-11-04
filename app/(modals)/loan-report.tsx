import React, { useMemo, useState } from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState, DetailRow, StatusBadge } from '@/components/ui';
import { ReportFilterBar, type FilterOption } from '@/components/report';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import { useLoans, useAllLoanPayments } from '@/hooks/use-loans';
import { useAccounts } from '@/hooks/use-accounts';
import { useReportExport } from '@/hooks/use-report-export';
import { ReportService, createDefaultFilters, type ReportFilters } from '@/services/report';
import { formatCurrency, formatDate, type DateRangePreset } from '@/utils';
import { useAppStore } from '@/stores';
import type { LoanStatus, SupportedLocale } from '@/models';

const STATUS_VARIANT: Record<LoanStatus, 'info' | 'warning' | 'success' | 'error'> = {
  active: 'info',
  partially_paid: 'warning',
  completed: 'success',
  overdue: 'error',
};

/**
 * Loans report.
 *
 * Loans inside the selected period (by loan date) with the repayments received
 * during that same period, filtered by search / account / type / status /
 * currency. Downloading produces a PDF of exactly the filtered rows.
 */
export default function LoanReportScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ preset?: string; from?: string; to?: string }>();
  const { session } = useAuth();
  const locale = useAppStore((s) => s.locale) as SupportedLocale;
  const userId = session?.userId;

  const { data: loans, isLoading } = useLoans(userId);
  const { data: payments } = useAllLoanPayments(userId);
  const { data: accounts } = useAccounts(userId);

  const [filters, setFilters] = useState<ReportFilters>(() => ({
    ...createDefaultFilters(),
    preset: (params.preset as DateRangePreset | undefined) ?? 'all',
    from: params.from || null,
    to: params.to || null,
  }));

  const report = useMemo(
    () => ReportService.loanReport(loans ?? [], payments ?? [], filters),
    [loans, payments, filters],
  );

  const { exporting, exportReport } = useReportExport();
  const handleExport = () => exportReport(ReportService.loanReportDocument(report, locale));

  // ── Filter choices ────────────────────────────────────────

  const accountOptions: FilterOption[] = useMemo(
    () => (accounts ?? []).map((account) => ({ value: account.id, label: account.name })),
    [accounts],
  );

  const typeOptions: FilterOption[] = [
    { value: 'lent', label: t('loans.lent') },
    { value: 'borrowed', label: t('loans.borrowed') },
  ];

  const statusOptions: FilterOption[] = [
    { value: 'active', label: t('loans.statusActive') },
    { value: 'partially_paid', label: t('loans.statusPartiallyPaid') },
    { value: 'completed', label: t('loans.statusCompleted') },
    { value: 'overdue', label: t('loans.statusOverdue') },
  ];

  const currencyOptions: FilterOption[] = useMemo(() => {
    const codes = new Set((loans ?? []).map((loan) => loan.currency));
    return [...codes].sort().map((code) => ({ value: code, label: code }));
  }, [loans]);

  const openLoan = (loanId: string) => {
    router.push({
      pathname: '/(modals)/loan-report-detail',
      params: {
        loanId,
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

  const statusChips: { status: LoanStatus; count: number }[] = [
    { status: 'active', count: report.statusCounts.active },
    { status: 'partially_paid', count: report.statusCounts.partially_paid },
    { status: 'completed', count: report.statusCounts.completed },
    { status: 'overdue', count: report.statusCounts.overdue },
  ];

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
        searchPlaceholder={t('reports.searchLoans')}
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
              {t('reports.loanCountValue', { count: totals.count })}
            </Text>
          </View>
          <DetailRow
            label={t('reports.lentPrincipal')}
            value={formatCurrency(totals.lent_cents, totals.currency, locale)}
            valueColor={colors.primary}
          />
          <DetailRow
            label={t('reports.borrowedPrincipal')}
            value={formatCurrency(totals.borrowed_cents, totals.currency, locale)}
            valueColor={colors.warning}
          />
          <DetailRow
            label={t('reports.totalPaid')}
            value={formatCurrency(totals.paid_cents, totals.currency, locale)}
            valueColor={colors.success}
          />
          <DetailRow
            label={t('reports.totalReturned')}
            value={formatCurrency(totals.returned_cents, totals.currency, locale)}
            valueColor={colors.error}
          />
          <DetailRow
            label={t('reports.netBalance')}
            value={`${totals.remaining_cents >= 0 ? '+' : '−'}${formatCurrency(
              Math.abs(totals.remaining_cents),
              totals.currency,
              locale,
            )}`}
            valueColor={totals.remaining_cents >= 0 ? colors.success : colors.error}
            isLast
          />
        </Card>
      ))}

      {/* Status breakdown */}
      <View style={styles.statusRow}>
        {statusChips.map(({ status, count }) => (
          <View
            key={status}
            style={[styles.statusChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text variant="caption" color={colors.textSecondary}>
              {t(`loans.status${STATUS_LABEL_KEY[status]}`)}
            </Text>
            <Text variant="bodySmall" color={colors.text} style={styles.statusCount}>
              {count}
            </Text>
          </View>
        ))}
      </View>

      {/* Loan rows */}
      <View style={styles.section}>
        <Text variant="h4" color={colors.text} style={styles.sectionTitle}>
          {t('reports.loanBreakdown')}
        </Text>

        {report.rows.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title={t('reports.noResults')}
            message={t('reports.noResultsMessage')}
          />
        ) : (
          report.rows.map((row) => {
            const loan = row.loan;
            const isLent = loan.type === 'lent';
            const accent = isLent ? colors.primary : colors.warning;
            return (
              <TouchableOpacity
                key={loan.id}
                style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => openLoan(loan.id)}
                activeOpacity={0.7}
              >
                <View style={styles.rowTop}>
                  <View style={[styles.rowIcon, { backgroundColor: accent + '18' }]}>
                    <Ionicons
                      name={isLent ? 'arrow-up-outline' : 'arrow-down-outline'}
                      size={16}
                      color={accent}
                    />
                  </View>
                  <View style={styles.rowBody}>
                    <Text variant="bodySmall" color={colors.text} numberOfLines={1} style={styles.rowTitle}>
                      {loan.contact_name}
                    </Text>
                    <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
                      {isLent ? t('loans.lent') : t('loans.borrowed')}
                      {' · '}
                      {formatDate(loan.loan_date, locale)}
                      {' · '}
                      {t('reports.repaymentCount', { count: row.repayment_count })}
                    </Text>
                  </View>
                  <StatusBadge
                    label={t(`loans.status${STATUS_LABEL_KEY[row.status]}`)}
                    variant={STATUS_VARIANT[row.status]}
                  />
                </View>

                <View style={styles.amountRow}>
                  <View style={styles.amountItem}>
                    <Text variant="caption" color={colors.textSecondary}>
                      {t('loans.principal')}
                    </Text>
                    <Text variant="bodySmall" color={colors.text}>
                      {formatCurrency(loan.principal_cents, loan.currency, locale)}
                    </Text>
                  </View>
                  <View style={styles.amountItem}>
                    <Text variant="caption" color={colors.textSecondary}>
                      {t('reports.paidInPeriod')}
                    </Text>
                    <Text variant="bodySmall" color={colors.success}>
                      {formatCurrency(row.paid_in_range_cents, loan.currency, locale)}
                    </Text>
                  </View>
                  <View style={styles.amountItem}>
                    <Text variant="caption" color={colors.textSecondary}>
                      {t('loans.remaining')}
                    </Text>
                    <Text
                      variant="bodySmall"
                      color={row.remaining_cents > 0 ? colors.error : colors.success}
                    >
                      {formatCurrency(row.remaining_cents, loan.currency, locale)}
                    </Text>
                  </View>
                </View>

                <View style={styles.progressRow}>
                  <View style={[styles.progressBg, { backgroundColor: colors.surfaceVariant }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(row.progress * 100, 100)}%`,
                          backgroundColor: row.status === 'completed' ? colors.success : accent,
                        },
                      ]}
                    />
                  </View>
                  <Text variant="caption" color={colors.textDisabled}>
                    {Math.round(row.progress * 100)}%
                  </Text>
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

/** `active` → `Active`, `partially_paid` → `PartiallyPaid`, … for i18n lookup. */
const STATUS_LABEL_KEY: Record<LoanStatus, string> = {
  active: 'Active',
  partially_paid: 'PartiallyPaid',
  completed: 'Completed',
  overdue: 'Overdue',
};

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
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusCount: { fontWeight: '700' },
  section: { marginBottom: 16 },
  sectionTitle: { marginBottom: 10 },
  row: {
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
    gap: 10,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontWeight: '600' },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between' },
  amountItem: { gap: 2 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progressBg: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  bottomSpacer: { height: 32 },
});
