import React from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState, Button } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import { useLoan, useLoanPayments, useDeleteLoan, useDeleteRepayment, useLoans } from '@/hooks/use-loans';
import { LoanService } from '@/services/loan';
import { formatCurrency, formatDate } from '@/utils';
import { useAppStore } from '@/stores';

/**
 * Loan Detail modal screen.
 * Shows loan info, progress bar, repayment history, and action buttons.
 */
export default function LoanDetailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { loanId } = useLocalSearchParams<{ loanId: string }>();
  const { session } = useAuth();
  const locale = useAppStore((s) => s.locale);
  const userId = session?.userId ?? '';

  const { data: loan, isLoading, error } = useLoan(userId, loanId);
  const { data: payments } = useLoanPayments(userId, loanId);
  const { data: allLoans } = useLoans(userId);
  const deleteLoan = useDeleteLoan(userId);
  const deleteRepayment = useDeleteRepayment(userId);

  const customerBalance = React.useMemo(() => {
    if (!loan || !allLoans) {
      return 0;
    }

    return LoanService.getCustomerBalance(
      allLoans,
      loan.contact_name,
      loan.contact_phone,
    );
  }, [allLoans, loan]);

  const handleRecordRepayment = () => {
    router.push({ pathname: '/(modals)/repay-loan', params: { loanId: loanId! } });
  };

  const handleOpenPerson = () => {
    if (!loan?.person_id) return;
    router.push({ pathname: '/(modals)/person-profile', params: { personId: loan.person_id } });
  };

  const handleEdit = () => {
    router.push({ pathname: '/(modals)/edit-loan', params: { loanId: loanId! } });
  };

  const handleDelete = () => {
    Alert.alert(
      t('loans.deleteConfirmTitle'),
      t('loans.deleteConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLoan.mutateAsync(loanId!);
              router.back();
            } catch (err) {
              Alert.alert(t('common.error'), err instanceof Error ? err.message : String(err));
            }
          },
        },
      ],
    );
  };

  const handleDeletePayment = (paymentId: string) => {
    Alert.alert(
      t('loans.deletePaymentTitle'),
      t('loans.deletePaymentMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteRepayment.mutateAsync(paymentId);
            } catch (err) {
              Alert.alert(t('common.error'), err instanceof Error ? err.message : String(err));
            }
          },
        },
      ],
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text variant="body" color={colors.textSecondary}>{t('common.loading')}</Text>
      </View>
    );
  }

  if (error || !loan) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="alert-circle-outline"
          title={t('common.error')}
          message={error?.message ?? t('loans.notFound')}
          actionTitle={t('common.close')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const status = LoanService.getLoanStatus(loan);
  const remaining = loan.principal_cents - loan.paid_cents;
  const progress = loan.principal_cents > 0 ? loan.paid_cents / loan.principal_cents : 0;
  const isLent = loan.type === 'lent';
  const localeCode = locale as 'en' | 'fa-AF' | 'ps-AF';
  const balanceDisplay = `${customerBalance >= 0 ? '+' : '-'}${formatCurrency(Math.abs(customerBalance), loan.currency)}`;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Header Card */}
      <Card variant="elevated" style={styles.headerCard}>
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View
              style={[
                styles.typeIcon,
                { backgroundColor: isLent ? colors.primary + '15' : colors.warning + '15' },
              ]}
            >
              <Ionicons
                name={isLent ? 'arrow-up-outline' : 'arrow-down-outline'}
                size={24}
                color={isLent ? colors.primary : colors.warning}
              />
            </View>
            <View>
              <Text variant="h4" color={colors.text}>{loan.contact_name}</Text>
              <Text variant="caption" color={colors.textSecondary}>
                {isLent ? t('loans.lent') : t('loans.borrowed')}
              </Text>
            </View>
          </View>
          <StatusBadge status={status} />
        </View>

        {/* Amounts */}
        <View style={styles.amountRow}>
          <View style={styles.amountItem}>
            <Text variant="caption" color={colors.textSecondary}>{t('loans.principal')}</Text>
            <Text variant="body" color={colors.text}>{formatCurrency(loan.principal_cents, loan.currency)}</Text>
          </View>
          <View style={styles.amountItem}>
            <Text variant="caption" color={colors.textSecondary}>{t('loans.paid')}</Text>
            <Text variant="body" color={colors.success}>{formatCurrency(loan.paid_cents, loan.currency)}</Text>
          </View>
          <View style={styles.amountItem}>
            <Text variant="caption" color={colors.textSecondary}>{t('loans.remaining')}</Text>
            <Text variant="body" color={remaining > 0 ? colors.error : colors.success}>
              {formatCurrency(remaining, loan.currency)}
            </Text>
          </View>
        </View>

        {/* Progress Bar */}
        <View style={styles.progressContainer}>
          <View style={[styles.progressBg, { backgroundColor: colors.surfaceVariant }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.min(progress * 100, 100)}%`,
                  backgroundColor: status === 'completed' ? colors.success : colors.primary,
                },
              ]}
            />
          </View>
          <Text variant="caption" color={colors.textSecondary}>
            {Math.round(progress * 100)}%
          </Text>
        </View>

        {/* Dates */}
        <View style={styles.dateRow}>
          <View style={styles.dateItem}>
            <Text variant="caption" color={colors.textSecondary}>{t('loans.loanDate')}</Text>
            <Text variant="bodySmall" color={colors.text}>
              {formatDate(loan.loan_date, localeCode)}
            </Text>
          </View>
          {loan.due_date && (
            <View style={styles.dateItem}>
              <Text variant="caption" color={colors.textSecondary}>{t('loans.dueDate')}</Text>
              <Text variant="bodySmall" color={colors.text}>
                {formatDate(loan.due_date, localeCode)}
              </Text>
            </View>
          )}
        </View>

        {loan.description && (
          <Text variant="bodySmall" color={colors.textSecondary} style={styles.description}>
            {loan.description}
          </Text>
        )}
      </Card>

      <TouchableOpacity
        activeOpacity={loan?.person_id ? 0.7 : 1}
        onPress={handleOpenPerson}
        disabled={!loan?.person_id}
      >
        <Card variant="elevated" style={styles.balanceCard}>
          <View style={styles.balanceHeader}>
            <Text variant="caption" color={colors.textSecondary}>
              {t('people.balance')}
            </Text>
            {loan?.person_id && (
              <View style={styles.balanceLink}>
                <Text variant="caption" color={colors.primary}>{t('people.viewProfile')}</Text>
                <Ionicons name="chevron-forward" size={12} color={colors.primary} />
              </View>
            )}
          </View>
          <Text
            variant="h3"
            color={customerBalance >= 0 ? colors.success : colors.error}
            style={styles.balanceValue}
          >
            {balanceDisplay}
          </Text>
          <Text variant="bodySmall" color={colors.textSecondary}>
            {customerBalance >= 0
              ? t('people.theyOweMe', { amount: formatCurrency(Math.abs(customerBalance), loan.currency) })
              : t('people.iOweThem', { amount: formatCurrency(Math.abs(customerBalance), loan.currency) })}
          </Text>
        </Card>
      </TouchableOpacity>

      {/* Action Buttons */}
      {status !== 'completed' && (
        <Button
          title={t('loans.recordRepayment')}
          onPress={handleRecordRepayment}
          variant="primary"
          fullWidth
          style={styles.actionButton}
        />
      )}

      <Button
        title={t('common.edit')}
        onPress={handleEdit}
        variant="outline"
        fullWidth
        style={styles.actionButton}
      />

      <Button
        title={t('loans.addAnotherLoan')}
        onPress={() =>
          router.push({
            pathname: '/(modals)/add-loan',
            params: {
              contactName: loan.contact_name,
              contactPhone: loan.contact_phone ?? '',
              type: loan.type,
              currency: loan.currency,
            },
          })
        }
        variant="outline"
        fullWidth
        style={styles.actionButton}
      />

      {/* Repayment History */}
      <View style={styles.section}>
        <Text variant="h4" style={styles.sectionTitle}>
          {t('loans.repaymentHistory')}
        </Text>

        {!payments || payments.length === 0 ? (
          <Text variant="bodySmall" color={colors.textSecondary} style={styles.noPayments}>
            {t('loans.noPayments')}
          </Text>
        ) : (
          payments.map((payment) => (
            <View
              key={payment.id}
              style={[styles.paymentRow, { borderBottomColor: colors.border }]}
            >
              <View style={styles.paymentLeft}>
                <Ionicons name="checkmark-circle-outline" size={18} color={colors.success} />
                <View style={styles.paymentInfo}>
                  <Text variant="body" color={colors.text}>
                    {formatCurrency(payment.amount_cents, loan.currency)}
                  </Text>
                  <Text variant="caption" color={colors.textSecondary}>
                    {formatDate(payment.payment_date, localeCode)}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                hitSlop={8}
                onPress={() => handleDeletePayment(payment.id)}
              >
                <Ionicons name="trash-outline" size={16} color={colors.error} />
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      {/* Delete Loan */}
      <View style={styles.deleteSection}>
        <Button
          title={t('common.delete') + ' ' + t('loans.title')}
          onPress={handleDelete}
          variant="ghost"
          fullWidth
        />
      </View>

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

// ── Status Badge ─────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const config: Record<string, { bg: string; fg: string; key: string }> = {
    active: { bg: colors.primary + '20', fg: colors.primary, key: 'loans.statusActive' },
    partially_paid: { bg: colors.warning + '20', fg: colors.warning, key: 'loans.statusPartiallyPaid' },
    completed: { bg: colors.success + '20', fg: colors.success, key: 'loans.statusCompleted' },
    overdue: { bg: colors.error + '20', fg: colors.error, key: 'loans.statusOverdue' },
  };

  const c = config[status] ?? config.active;

  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text variant="caption" color={c.fg}>{t(c.key)}</Text>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerCard: { marginBottom: 16 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  typeIcon: {
    width: 44, height: 44, borderRadius: 22,
    justifyContent: 'center', alignItems: 'center',
  },
  amountRow: {
    flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14,
  },
  amountItem: { alignItems: 'center' },
  progressContainer: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14,
  },
  progressBg: {
    flex: 1, height: 8, borderRadius: 4, overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 4 },
  dateRow: { flexDirection: 'row', gap: 24, marginBottom: 8 },
  dateItem: {},
  description: { marginTop: 8, fontStyle: 'italic' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  balanceCard: { marginBottom: 16, padding: 16 },
  balanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  balanceLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  balanceValue: { marginTop: 6, marginBottom: 8 },
  actionButton: { marginBottom: 10 },
  section: { marginTop: 24, marginBottom: 16 },
  sectionTitle: { marginBottom: 12 },
  noPayments: { textAlign: 'center', padding: 16 },
  paymentRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth,
  },
  paymentLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  paymentInfo: {},
  deleteSection: { marginTop: 16 },
  bottomSpacer: { height: 24 },
});
