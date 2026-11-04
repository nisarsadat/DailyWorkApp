import React, { useMemo, useState } from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState, DetailRow, StatementRow, StatusBadge } from '@/components/ui';
import { ReportFilterBar } from '@/components/report';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import { useLoan, useLoanPayments } from '@/hooks/use-loans';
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

const STATUS_LABEL_KEY: Record<LoanStatus, string> = {
  active: 'Active',
  partially_paid: 'PartiallyPaid',
  completed: 'Completed',
  overdue: 'Overdue',
};

/**
 * Loan report detail — one loan with the repayments of the selected period.
 * Keeps the period it was opened with and exports a PDF of the same window.
 */
export default function LoanReportDetailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { loanId, preset, from, to } = useLocalSearchParams<{
    loanId: string;
    preset?: string;
    from?: string;
    to?: string;
  }>();
  const { session } = useAuth();
  const locale = useAppStore((s) => s.locale) as SupportedLocale;
  const userId = session?.userId ?? '';

  const { data: loan, isLoading } = useLoan(userId, loanId);
  const { data: payments } = useLoanPayments(userId, loanId);
  const { data: accounts } = useAccounts(userId);

  const [filters, setFilters] = useState<ReportFilters>(() => ({
    ...createDefaultFilters(),
    preset: (preset as DateRangePreset | undefined) ?? 'all',
    from: from || null,
    to: to || null,
  }));

  const statement = useMemo(
    () => (loan ? ReportService.loanStatement(loan, payments ?? [], filters) : null),
    [loan, payments, filters],
  );

  const { exporting, exportReport } = useReportExport();
  const handleExport = () => {
    if (!statement) return;
    exportReport(ReportService.loanStatementDocument(statement, locale));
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

  if (!loan || !statement) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="cash-outline"
          title={t('loans.notFound')}
          message={t('loans.notFound')}
          actionTitle={t('common.close')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const isLent = loan.type === 'lent';
  const accent = isLent ? colors.primary : colors.warning;
  const accountName = accounts?.find((account) => account.id === loan.account_id)?.name;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Loan header */}
      <Card variant="elevated" style={styles.headerCard}>
        <View style={styles.headerRow}>
          <View style={[styles.iconLarge, { backgroundColor: accent + '18' }]}>
            <Ionicons
              name={isLent ? 'arrow-up-outline' : 'arrow-down-outline'}
              size={22}
              color={accent}
            />
          </View>
          <View style={styles.headerInfo}>
            <Text variant="h4" color={colors.text}>
              {loan.contact_name}
            </Text>
            <Text variant="caption" color={colors.textSecondary}>
              {isLent ? t('loans.lent') : t('loans.borrowed')}
              {' · '}
              {loan.currency}
              {loan.contact_phone ? ` · ${loan.contact_phone}` : ''}
            </Text>
          </View>
          <StatusBadge
            label={t(`loans.status${STATUS_LABEL_KEY[statement.status]}`)}
            variant={STATUS_VARIANT[statement.status]}
            size="medium"
          />
        </View>

        {loan.description ? (
          <Text variant="bodySmall" color={colors.textSecondary} style={styles.description}>
            {loan.description}
          </Text>
        ) : null}
      </Card>

      {/* Date filter + PDF */}
      <ReportFilterBar
        filters={filters}
        onChange={setFilters}
        resultCount={statement.repayments.length}
        onExport={handleExport}
        exporting={exporting}
        exportWhenEmpty
        showSearch={false}
      />

      {/* Loan summary */}
      <Card variant="elevated" style={styles.summaryCard}>
        <Text variant="caption" color={colors.primary} style={styles.summaryLabel}>
          {t('reports.loanSummary')}
        </Text>
        <DetailRow
          label={t('loans.principal')}
          value={formatCurrency(loan.principal_cents, loan.currency, locale)}
        />
        <DetailRow
          label={t('loans.paid')}
          value={formatCurrency(loan.paid_cents, loan.currency, locale)}
          valueColor={colors.success}
        />
        <DetailRow
          label={t('loans.remaining')}
          value={formatCurrency(statement.remaining_cents, loan.currency, locale)}
          valueColor={statement.remaining_cents > 0 ? colors.error : colors.success}
        />
        <DetailRow label={t('reports.columns.progress')} value={`${Math.round(statement.progress * 100)}%`} />
        <DetailRow
          label={t('loans.loanDate')}
          value={formatDate(loan.loan_date, locale)}
        />
        <DetailRow
          label={t('loans.dueDate')}
          value={loan.due_date ? formatDate(loan.due_date, locale) : t('reports.noDueDate')}
        />
        {accountName ? (
          <DetailRow label={t('loans.account')} value={accountName} />
        ) : null}
        <DetailRow label={t('reports.columns.status')} value={t(`loans.status${STATUS_LABEL_KEY[statement.status]}`)} isLast />
      </Card>

      {/* Period repayments */}
      <Card variant="elevated" style={styles.summaryCard}>
        <Text variant="caption" color={colors.primary} style={styles.summaryLabel}>
          {t('reports.periodTotals')}
        </Text>
        <DetailRow
          label={t('reports.paidInPeriod')}
          value={formatCurrency(statement.paid_in_range_cents, loan.currency, locale)}
          valueColor={colors.success}
        />
        <DetailRow
          label={t('reports.repaymentsLabel')}
          value={statement.repayments.length}
          isLast
        />
      </Card>

      {/* Repayment list */}
      <View style={styles.section}>
        <Text variant="h4" color={colors.text} style={styles.sectionTitle}>
          {t('loans.repaymentHistory')}
        </Text>

        {statement.repayments.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title={t('loans.noPayments')}
            message={t('reports.noResultsMessage')}
          />
        ) : (
          statement.repayments.map((payment) => (
            <StatementRow
              key={payment.id}
              direction={isLent ? 'in' : 'out'}
              typeLabel={isLent ? t('people.entryType.repayment_received') : t('people.entryType.repayment_paid')}
              amount={`${isLent ? '+' : '−'}${formatCurrency(
                payment.amount_cents,
                loan.currency,
                locale,
              )}`}
              date={formatDate(payment.payment_date, locale)}
              note={payment.description ?? undefined}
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
  headerCard: { marginBottom: 14, gap: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconLarge: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: { flex: 1, gap: 2 },
  description: { fontStyle: 'italic' },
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
