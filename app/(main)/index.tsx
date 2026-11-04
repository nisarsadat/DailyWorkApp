import React from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity, RefreshControl } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, EmptyState, Avatar } from '@/components/ui';
import { BusinessInsights } from '@/components/dashboard/business-insights';
import { useTheme } from '@/hooks/use-theme';
import { useDashboard } from '@/hooks/use-dashboard';
import { useProfile } from '@/hooks/use-profile';
import { useAuth } from '@/providers/auth-provider';
import { useAppStore } from '@/stores';
import { formatCurrency } from '@/utils';

type LocaleCode = 'en' | 'fa-AF' | 'ps-AF';
type Colors = ReturnType<typeof useTheme>['colors'];

const CARD_RADIUS = 20;

/**
 * Home/Dashboard — dark, RTL-first fintech layout.
 *
 * Order mirrors the design: balance card, overview grid, quick actions, then
 * the analytical insights (KPIs, charts, standings — the "business dashboard"
 * is folded in here rather than living behind its own menu entry) and finally
 * upcoming reminders.
 */
export default function HomeScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { session } = useAuth();
  const locale = useAppStore((s) => s.locale);
  const userId = session?.userId;
  const localeCode = locale as LocaleCode;

  const { data: dashboard, isLoading, isError, error, refetch } = useDashboard(userId);
  const { data: profile } = useProfile(userId, session?.email, session?.displayName);

  const getUserGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return t('home.goodMorning');
    if (hour < 18) return t('home.goodAfternoon');
    return t('home.goodEvening');
  };

  /**
   * The greeting shows the user's full display name. The profile row is the
   * source of truth (it is what the profile editor writes to); the auth
   * session and finally the email are only fallbacks.
   */
  const getUserName = () => {
    const name = profile?.displayName || session?.displayName;
    if (name && name.trim()) return name.trim();
    if (session?.email) return session.email.split('@')[0];
    return '';
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <View style={[styles.loadingDot, { backgroundColor: colors.primary }]} />
        <Text variant="body" color={colors.textSecondary} style={{ marginTop: 12 }}>
          {t('common.loading')}
        </Text>
      </View>
    );
  }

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

  if (!dashboard) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.emptyContent}
      >
        <EmptyState
          icon="wallet-outline"
          title={t('home.welcome')}
          message={t('home.getStarted')}
          actionTitle={t('accounts.addAccount')}
          onAction={() => router.push('/(modals)/add-account')}
        />
      </ScrollView>
    );
  }

  const hasAccounts = dashboard.accountBalances.length > 0;
  // The currency the period totals are computed in — not "whatever account is
  // first", which used to label USD income with the AFN account's code.
  const primaryCurrency = dashboard.baseCurrency;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={false}
          onRefresh={refetch}
          colors={[colors.primary]}
          tintColor={colors.primary}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* ── Balance card ───────────────────────────────────────────── */}
      <View style={[styles.balanceCard, { backgroundColor: colors.primary }]}>
        <View style={styles.balanceTopRow}>
          <View style={styles.balanceGreetingBlock}>
            <Text variant="bodySmall" color="rgba(255,255,255,0.75)">
              {getUserGreeting()}
            </Text>
            <Text variant="h4" color="#FFFFFF" style={styles.balanceUserName} numberOfLines={1}>
              {getUserName() || t('home.title')}
            </Text>
          </View>
          <View style={styles.balanceAvatar}>
            <Avatar
              uri={profile?.avatar}
              name={getUserName() || 'U'}
              size={44}
              color="rgba(255,255,255,0.2)"
            />
          </View>
        </View>

        <Text variant="caption" color="rgba(255,255,255,0.75)" style={styles.balanceLabel}>
          {t('home.totalBalance')}
        </Text>
        <Text variant="h1" color="#FFFFFF" style={styles.balanceAmount}>
          {hasAccounts ? formatCurrency(dashboard.totalBalanceUSDCents, 'USD', localeCode) : '—'}
        </Text>

        {/* Small pill controls — original balances stay in their own currency */}
        {hasAccounts && (
          <View style={styles.pillRow}>
            {dashboard.accountBalances.slice(0, 3).map((b) => (
              <TouchableOpacity
                key={b.currency}
                style={styles.pill}
                activeOpacity={0.7}
                onPress={() => router.push('/(main)/accounts')}
              >
                <Text variant="caption" color="#FFFFFF">
                  {formatCurrency(b.balanceCents, b.currency, localeCode)}
                </Text>
              </TouchableOpacity>
            ))}
            {dashboard.accountBalances.length > 3 && (
              <View style={styles.pill}>
                <Text variant="caption" color="#FFFFFF">
                  +{dashboard.accountBalances.length - 3}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* ── Overview ───────────────────────────────────────────────── */}
      <View style={styles.section}>
        <SectionTitle title={t('home.overview')} colors={colors} />
        <View style={styles.grid}>
          <PeriodCard
            icon="calendar-outline"
            label={t('home.thisWeek')}
            income={dashboard.thisWeek.incomeCents}
            expense={dashboard.thisWeek.expenseCents}
            currency={primaryCurrency}
            locale={localeCode}
            colors={colors}
          />
          <PeriodCard
            icon="today-outline"
            label={t('home.today')}
            income={dashboard.today.incomeCents}
            expense={dashboard.today.expenseCents}
            currency={primaryCurrency}
            locale={localeCode}
            colors={colors}
          />
          <PeriodCard
            icon="globe-outline"
            label={t('home.thisYear')}
            income={dashboard.thisYear.incomeCents}
            expense={dashboard.thisYear.expenseCents}
            currency={primaryCurrency}
            locale={localeCode}
            colors={colors}
          />
          <PeriodCard
            icon="calendar-number-outline"
            label={t('home.thisMonth')}
            income={dashboard.thisMonth.incomeCents}
            expense={dashboard.thisMonth.expenseCents}
            currency={primaryCurrency}
            locale={localeCode}
            colors={colors}
          />
        </View>
      </View>

      {/* ── Quick actions ──────────────────────────────────────────── */}
      <View style={styles.section}>
        <SectionTitle title={t('home.quickActions')} colors={colors} />
        <View style={styles.grid}>
          <QuickActionCard
            icon="arrow-down"
            label={t('home.addIncome')}
            color={colors.success}
            colors={colors}
            onPress={() =>
              router.push({ pathname: '/(modals)/add-transaction', params: { type: 'income' } })
            }
          />
          <QuickActionCard
            icon="arrow-up"
            label={t('home.addExpense')}
            color={colors.error}
            colors={colors}
            onPress={() =>
              router.push({ pathname: '/(modals)/add-transaction', params: { type: 'expense' } })
            }
          />
          <QuickActionCard
            icon="cash-outline"
            label={t('home.addLoan')}
            color={colors.primary}
            colors={colors}
            onPress={() => router.push('/(modals)/add-loan')}
          />
          <QuickActionCard
            icon="checkmark-circle-outline"
            label={t('home.recordRepayment')}
            color={colors.warning}
            colors={colors}
            onPress={() => router.push('/(main)/loans')}
          />
        </View>
      </View>

      {/* ── Business insights ──────────────────────────────────────── */}
      <BusinessInsights />

      {/* ── Reminders ──────────────────────────────────────────────── */}
      {(dashboard.upcomingReminders.length > 0 || dashboard.overdueReminders.length > 0) && (
        <View style={styles.section}>
          <SectionTitle title={t('home.reminders')} colors={colors} />
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {dashboard.overdueReminders.slice(0, 3).map((r) => (
              <TouchableOpacity
                key={r.id}
                style={[styles.reminderRow, { borderBottomColor: colors.border }]}
                onPress={() => router.push({ pathname: '/(modals)/edit-reminder', params: { id: r.id } })}
              >
                <View style={[styles.reminderDot, { backgroundColor: colors.error }]} />
                <Text variant="body" color={colors.error} style={styles.flex} numberOfLines={1}>
                  {r.title}
                </Text>
                <Text variant="caption" color={colors.error}>
                  {t('home.overdue')}
                </Text>
              </TouchableOpacity>
            ))}
            {dashboard.upcomingReminders.slice(0, 3).map((r) => (
              <TouchableOpacity
                key={r.id}
                style={[styles.reminderRow, { borderBottomColor: colors.border }]}
                onPress={() => router.push({ pathname: '/(modals)/edit-reminder', params: { id: r.id } })}
              >
                <View style={[styles.reminderDot, { backgroundColor: colors.primary }]} />
                <Text variant="body" color={colors.text} style={styles.flex} numberOfLines={1}>
                  {r.title}
                </Text>
                <Text variant="caption" color={colors.textSecondary}>
                  {new Date(r.reminder_date).toLocaleDateString()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

// ── Section title ────────────────────────────────────────────

function SectionTitle({ title, colors, inline }: { title: string; colors: Colors; inline?: boolean }) {
  return (
    <Text
      variant="h4"
      color={colors.text}
      style={inline ? styles.sectionTitleInline : styles.sectionTitle}
    >
      {title}
    </Text>
  );
}

// ── Period card ──────────────────────────────────────────────

interface PeriodCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  income: number;
  expense: number;
  currency: string;
  locale: LocaleCode;
  colors: Colors;
}

function PeriodCard({ icon, label, income, expense, currency, locale, colors }: PeriodCardProps) {
  const hasData = income > 0 || expense > 0;
  const net = income - expense;

  return (
    <View style={[styles.card, styles.periodCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.periodIconWrap, { backgroundColor: colors.primary + '1A' }]}>
        <Ionicons name={icon} size={16} color={colors.primary} />
      </View>
      <Text variant="caption" color={colors.textSecondary} numberOfLines={1} style={styles.periodLabel}>
        {label}
      </Text>
      {hasData ? (
        <>
          <Text variant="body" color={net >= 0 ? colors.success : colors.error} style={styles.periodValue}>
            {(net >= 0 ? '+' : '−') + formatCurrency(Math.abs(net), currency, locale)}
          </Text>
          <View style={styles.periodMetaRow}>
            <Ionicons name="arrow-down" size={11} color={colors.success} />
            <Text variant="caption" color={colors.success} numberOfLines={1}>
              {formatCurrency(income, currency, locale)}
            </Text>
            <Ionicons name="arrow-up" size={11} color={colors.error} style={styles.periodMetaGap} />
            <Text variant="caption" color={colors.error} numberOfLines={1}>
              {formatCurrency(expense, currency, locale)}
            </Text>
          </View>
        </>
      ) : (
        <Text variant="h4" color={colors.textDisabled} style={styles.periodValue}>
          —
        </Text>
      )}
    </View>
  );
}

// ── Quick action card ────────────────────────────────────────

interface QuickActionCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  colors: Colors;
  onPress: () => void;
}

function QuickActionCard({ icon, label, color, colors, onPress }: QuickActionCardProps) {
  return (
    <TouchableOpacity
      style={[styles.card, styles.quickActionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[styles.quickActionIcon, { backgroundColor: color + '1A' }]}>
        <Ionicons name={icon} size={24} color={color} />
      </View>
      <Text variant="body" color={colors.text} style={styles.quickActionLabel} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: 24 },
  emptyContent: { flexGrow: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingDot: { width: 8, height: 8, borderRadius: 4, opacity: 0.6 },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },

  // Balance card
  balanceCard: {
    margin: 16,
    marginBottom: 20,
    borderRadius: 22,
    padding: 20,
  },
  balanceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  balanceGreetingBlock: { flex: 1 },
  balanceUserName: { marginTop: 2 },
  balanceAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginStart: 12,
  },
  balanceLabel: { marginBottom: 4 },
  balanceAmount: { marginBottom: 14 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },

  // Sections / grid
  section: { paddingHorizontal: 16, marginBottom: 24 },
  sectionTitle: { marginBottom: 12, fontWeight: '700' },
  sectionTitleInline: { fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: {
    borderRadius: CARD_RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },

  // Period cards
  periodCard: { width: '47.8%', minHeight: 112 },
  periodIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  periodLabel: { marginBottom: 4 },
  periodValue: { fontWeight: '700' },
  periodMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  periodMetaGap: { marginStart: 6 },

  // Quick actions
  quickActionCard: { width: '47.8%', alignItems: 'center', paddingVertical: 18 },
  quickActionIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  quickActionLabel: { fontWeight: '600', textAlign: 'center' },

  // Reminders
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  reminderDot: { width: 6, height: 6, borderRadius: 3, marginEnd: 10 },

  bottomSpacer: { height: 24 },
});
