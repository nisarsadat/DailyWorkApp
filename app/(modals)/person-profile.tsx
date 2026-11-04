import React, { useMemo, useState } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState, Button } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import {
  usePerson,
  usePersonBalance,
  usePersonStatement,
  usePersonLoanSummaries,
} from '@/hooks/use-people';
import { StatementRow } from '@/components/ui/statement-row';
import { formatCurrency, formatDate } from '@/utils';
import { useAppStore } from '@/stores';
import type { PersonBalance } from '@/models';

/**
 * Person Profile modal screen — the per-person ledger.
 *
 * Layout (inspired by stakeholder profiles):
 * 1. Big signed balance card: + = they owe me, − = I owe them.
 * 2. Stat grid: total lent, received back, total borrowed, paid back.
 * 3. Open loans list with progress bars.
 * 4. Activity statement (loans + repayments merged chronologically).
 * 5. Actions: Lend money / Borrow money / Receive repayment / Edit person.
 */
export default function PersonProfileScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { personId } = useLocalSearchParams<{ personId: string }>();
  const { session } = useAuth();
  const locale = useAppStore((s) => s.locale);
  const userId = session?.userId ?? '';

  const [showAllStatement, setShowAllStatement] = useState(false);

  const { data: person, isLoading, error } = usePerson(userId || undefined, personId);
  const { data: balance } = usePersonBalance(userId || undefined, personId);
  const { data: statement } = usePersonStatement(userId || undefined, personId);
  const { data: loanSummaries } = usePersonLoanSummaries(userId || undefined, personId);

  const localeCode = locale as 'en' | 'fa-AF' | 'ps-AF';

  const visibleStatement = useMemo(
    () => (statement ?? []).slice(0, showAllStatement ? undefined : 8),
    [statement, showAllStatement],
  );

  const handleLend = () => {
    router.push({
      pathname: '/(modals)/add-loan',
      params: { personId: personId!, type: 'lent', currency: balance?.currency },
    });
  };

  const handleBorrow = () => {
    router.push({
      pathname: '/(modals)/add-loan',
      params: { personId: personId!, type: 'borrowed', currency: balance?.currency },
    });
  };

  const handleEdit = () => {
    router.push({ pathname: '/(modals)/edit-person', params: { personId: personId! } });
  };

  const handleLoanPress = (loanId: string) => {
    router.push({ pathname: '/(modals)/loan-detail', params: { loanId } });
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text variant="body" color={colors.textSecondary}>{t('common.loading')}</Text>
      </View>
    );
  }

  if (error || !person) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="alert-circle-outline"
          title={t('common.error')}
          message={error?.message ?? t('common.notFound')}
          actionTitle={t('common.close')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const b: PersonBalance = balance ?? {
    balance_cents: 0,
    currency: 'AFN',
    lent_remaining_cents: 0,
    borrowed_remaining_cents: 0,
    open_loans: 0,
    completed_loans: 0,
    total_lent_cents: 0,
    total_borrowed_cents: 0,
    total_paid_back_cents: 0,
    total_returned_cents: 0,
  };

  const positive = b.balance_cents > 0;
  const negative = b.balance_cents < 0;
  const accent = positive ? colors.primary : negative ? colors.warning : colors.success;
  const amount = formatCurrency(Math.abs(b.balance_cents), b.currency, localeCode);

  const initial = (person.name || '?').trim().charAt(0).toUpperCase();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* ── Header: avatar, name, phone ─────────────────────────── */}
      <Card variant="elevated" style={styles.headerCard}>
        <View style={styles.headerRow}>
          <View style={[styles.avatar, { backgroundColor: accent + '18' }]}>
            <Text variant="h3" color={accent}>{initial}</Text>
          </View>
          <View style={styles.headerInfo}>
            <Text variant="h4" color={colors.text}>{person.name}</Text>
            {person.phone ? (
              <View style={styles.phoneRow}>
                <Ionicons name="call-outline" size={13} color={colors.textSecondary} />
                <Text variant="caption" color={colors.textSecondary}>{person.phone}</Text>
              </View>
            ) : null}
          </View>
          <TouchableOpacity onPress={handleEdit} hitSlop={8} accessibilityRole="button">
            <Ionicons name="settings-outline" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* ── Balance card ──────────────────────────────────────── */}
        <View style={[styles.balanceBox, { backgroundColor: colors.background }]}>
          <Text variant="caption" color={colors.textSecondary}>{t('people.balance')}</Text>
          <Text variant="h2" color={accent} style={styles.balanceValue}>
            {positive ? '+' : negative ? '−' : ''}
            {amount}
          </Text>
          <Text variant="bodySmall" color={colors.textSecondary}>
            {positive
              ? t('people.theyOweMe', { amount })
              : negative
                ? t('people.iOweThem', { amount })
                : t('people.settled')}
          </Text>
        </View>
      </Card>

      {/* ── Stat grid ─────────────────────────────────────────── */}
      <View style={styles.statGrid}>
        <StatCard
          icon="arrow-up-outline"
          label={t('people.totalLent')}
          value={formatCurrency(b.total_lent_cents, b.currency, localeCode)}
          color={colors.primary}
          colors={colors}
        />
        <StatCard
          icon="arrow-down-outline"
          label={t('people.totalBorrowed')}
          value={formatCurrency(b.total_borrowed_cents, b.currency, localeCode)}
          color={colors.warning}
          colors={colors}
        />
        <StatCard
          icon="download-outline"
          label={t('people.receivedBack')}
          value={formatCurrency(b.total_paid_back_cents, b.currency, localeCode)}
          color={colors.success}
          colors={colors}
        />
        <StatCard
          icon="cash-outline"
          label={t('people.paidBack')}
          value={formatCurrency(b.total_returned_cents, b.currency, localeCode)}
          color={colors.error}
          colors={colors}
        />
      </View>

      {/* ── Open loans ────────────────────────────────────────── */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text variant="h4" color={colors.text}>{t('loans.title')}</Text>
          <View style={styles.sectionCounts}>
            {b.open_loans > 0 && (
              <View style={[styles.countBadge, { backgroundColor: colors.primary + '20' }]}>
                <Text variant="caption" color={colors.primary}>
                  {t('people.openCount', { count: b.open_loans })}
                </Text>
              </View>
            )}
            {b.completed_loans > 0 && (
              <View style={[styles.countBadge, { backgroundColor: colors.success + '20' }]}>
                <Text variant="caption" color={colors.success}>
                  {t('people.completedCount', { count: b.completed_loans })}
                </Text>
              </View>
            )}
          </View>
        </View>

        {!loanSummaries || loanSummaries.length === 0 ? (
          <Text variant="bodySmall" color={colors.textSecondary} style={styles.noLoans}>
            {t('loans.noLoans')}
          </Text>
        ) : (
          loanSummaries.map(
            (item: {
              loan: import('@/models').Loan;
              paid_cents: number;
              remaining_cents: number;
              progress: number;
            }) => {
            const isLent = item.loan.type === 'lent';
            const typeAccent = isLent ? colors.primary : colors.warning;
            return (
              <TouchableOpacity
                key={item.loan.id}
                style={[styles.loanCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => handleLoanPress(item.loan.id)}
                activeOpacity={0.7}
              >
                <View style={styles.loanHeader}>
                  <View style={styles.loanLeft}>
                    <View style={[styles.loanIcon, { backgroundColor: typeAccent + '18' }]}>
                      <Ionicons
                        name={isLent ? 'arrow-up-outline' : 'arrow-down-outline'}
                        size={16}
                        color={typeAccent}
                      />
                    </View>
                    <View>
                      <Text variant="bodySmall" color={colors.text} style={styles.loanType}>
                        {isLent ? t('loans.lent') : t('loans.borrowed')}
                        {' • '}
                        {formatDate(item.loan.loan_date, localeCode)}
                      </Text>
                      {item.loan.description ? (
                        <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
                          {item.loan.description}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <Text variant="body" color={item.remaining_cents > 0 ? typeAccent : colors.success} style={styles.loanAmount}>
                    {formatCurrency(item.remaining_cents, item.loan.currency, localeCode)}
                  </Text>
                </View>
                <View style={styles.progressRow}>
                  <View style={[styles.progressBg, { backgroundColor: colors.surfaceVariant }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(item.progress * 100, 100)}%`,
                          backgroundColor: item.remaining_cents > 0 ? typeAccent : colors.success,
                        },
                      ]}
                    />
                  </View>
                  <Text variant="caption" color={colors.textDisabled}>
                    {Math.round(item.progress * 100)}%
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </View>

      {/* ── Statement ─────────────────────────────────────────── */}
      <View style={styles.section}>
        <Text variant="h4" color={colors.text} style={styles.sectionTitle}>
          {t('people.activity')}
        </Text>

        {!statement || statement.length === 0 ? (
          <Text variant="bodySmall" color={colors.textSecondary} style={styles.noLoans}>
            {t('people.noActivity')}
          </Text>
        ) : (
          <>
            {visibleStatement.map((line) => (
              <StatementRow
                key={line.id}
                direction={line.direction}
                typeLabel={
                  line.kind === 'lent'
                    ? t('people.entryType.loan_given')
                    : line.kind === 'borrowed'
                      ? t('people.entryType.loan_received')
                      : line.direction === 'in'
                        ? t('people.entryType.repayment_received')
                        : t('people.entryType.repayment_paid')
                }
                amount={`${line.direction === 'out' ? '−' : '+'}${formatCurrency(line.amount_cents, line.currency, localeCode)}`}
                date={formatDate(line.date, localeCode)}
                note={line.note ?? undefined}
              />
            ))}
            {statement.length > 8 && (
              <TouchableOpacity
                style={styles.showAllBtn}
                onPress={() => setShowAllStatement((v) => !v)}
              >
                <Text variant="bodySmall" color={colors.primary}>
                  {showAllStatement
                    ? t('people.showLess')
                    : t('people.showAllActivity', { count: statement.length })}
                </Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {/* ── Actions ───────────────────────────────────────────── */}
      <View style={styles.actionsRow}>
        <Button title={t('people.lend')} onPress={handleLend} variant="primary" style={styles.actionBtn} />
        <Button title={t('people.borrow')} onPress={handleBorrow} variant="secondary" style={styles.actionBtn} />
      </View>

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

// ── Stat card ────────────────────────────────────────────────

interface StatCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  color: string;
  colors: ReturnType<typeof useTheme>['colors'];
}

function StatCard({ icon, label, value, color, colors }: StatCardProps) {
  return (
    <View style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.statIcon, { backgroundColor: color + '1A' }]}>
        <Ionicons name={icon} size={16} color={color} />
      </View>
      <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="bodySmall" color={colors.text} style={styles.statValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  headerCard: { marginBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerInfo: { flex: 1, gap: 2 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },

  balanceBox: {
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 4,
  },
  balanceValue: { marginTop: 2 },

  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  statCard: {
    width: '48.2%',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 4,
  },
  statIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  statValue: { fontWeight: '700' },

  section: { marginBottom: 20 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { marginBottom: 10 },
  sectionCounts: { flexDirection: 'row', gap: 6 },
  countBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  noLoans: { textAlign: 'center', padding: 14 },

  loanCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  loanHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  loanLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  loanIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loanType: { fontWeight: '600' },
  loanAmount: { fontWeight: '700' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progressBg: { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },

  showAllBtn: { alignItems: 'center', paddingVertical: 10 },

  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  actionBtn: { flex: 1 },
  bottomSpacer: { height: 32 },
});
