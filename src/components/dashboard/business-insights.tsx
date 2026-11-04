import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui';
import { BarChart, LineChart, ShareBars } from '@/components/charts';
import { useTheme } from '@/hooks/use-theme';
import { useAnalytics } from '@/hooks/use-analytics';
import { useAuth } from '@/providers/auth-provider';
import { useAppStore } from '@/stores';
import { formatCurrency } from '@/utils';
import { ANALYTICS_CURRENCY } from '@/services/analytics';

type LocaleCode = 'en' | 'fa-AF' | 'ps-AF';
type Colors = ReturnType<typeof useTheme>['colors'];

const CURRENCY = ANALYTICS_CURRENCY;
/** Selectable trend windows, in months. */
const WINDOW_OPTIONS = [6, 12] as const;

/**
 * The analytical half of the home screen: KPIs, trend, cash flow, category
 * breakdowns, account standings and loan stats over the same data the cards
 * above summarise.
 *
 * Everything is normalised to USD so mixed-currency accounts and loans can be
 * compared on one axis. Lives here rather than on its own screen so "business
 * dashboard" is not a second destination beside Home.
 */
export function BusinessInsights() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { session } = useAuth();
  const locale = (useAppStore((s) => s.locale) ?? 'en') as LocaleCode;
  const [months, setMonths] = useState<number>(6);

  const { data, isLoading, isError } = useAnalytics(session?.userId, months);

  const money = (cents: number) => formatCurrency(cents, CURRENCY, locale);

  return (
    <View style={styles.root}>
      {/* ── Title + window picker ─────────────────────────────────── */}
      <View style={styles.header}>
        <Text variant="h4" color={colors.text} style={styles.headerTitle}>
          {t('analytics.title')}
        </Text>
        <View style={styles.windowRow}>
          {WINDOW_OPTIONS.map((option) => {
            const active = months === option;
            return (
              <TouchableOpacity
                key={option}
                onPress={() => setMonths(option)}
                activeOpacity={0.8}
                style={[
                  styles.windowChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceVariant,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text variant="caption" color={active ? colors.white : colors.textSecondary}>
                  {t('analytics.windowOption', { months: option })}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <Text variant="caption" color={colors.textSecondary} style={styles.subtitle}>
        {t('analytics.subtitle')}
      </Text>

      {/* ── Loading / error / empty ───────────────────────────────── */}
      {isLoading && (
        <View style={[styles.placeholder, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.loadingDot, { backgroundColor: colors.primary }]} />
          <Text variant="caption" color={colors.textSecondary}>
            {t('common.loading')}
          </Text>
        </View>
      )}

      {!isLoading && (isError || !data || data.kpis.activeAccountCount === 0) && (
        <View style={[styles.placeholder, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="stats-chart-outline" size={18} color={colors.textDisabled} />
          <Text variant="caption" color={colors.textSecondary} style={styles.placeholderText}>
            {t('analytics.emptyMessage')}
          </Text>
        </View>
      )}

      {!isLoading && !isError && data && data.kpis.activeAccountCount > 0 && (
        <InsightBody data={data} months={months} colors={colors} money={money} t={t} locale={locale} />
      )}
    </View>
  );
}

// ── Body ─────────────────────────────────────────────────────

interface InsightBodyProps {
  data: NonNullable<ReturnType<typeof useAnalytics>['data']>;
  months: number;
  colors: Colors;
  money: (cents: number) => string;
  t: (key: string, options?: Record<string, unknown>) => string;
  locale: LocaleCode;
}

function InsightBody({ data, months, colors, money, t, locale }: InsightBodyProps) {
  const {
    kpis,
    monthlyTrend,
    dailyFlow,
    expenseByCategory,
    incomeByCategory,
    accountStandings,
    loans,
  } = data;

  const netIsPositive = kpis.netUsdCents >= 0;
  const netColor = netIsPositive ? colors.success : colors.error;

  return (
    <>
      <View style={styles.grid}>
        <KpiTile
          icon="arrow-down-circle-outline"
          label={t('analytics.income')}
          value={money(kpis.incomeUsdCents)}
          accent={colors.success}
          colors={colors}
        />
        <KpiTile
          icon="arrow-up-circle-outline"
          label={t('analytics.expenses')}
          value={money(kpis.expenseUsdCents)}
          accent={colors.error}
          colors={colors}
        />
        <KpiTile
          icon={netIsPositive ? 'trending-up-outline' : 'trending-down-outline'}
          label={t('analytics.net')}
          value={money(kpis.netUsdCents)}
          accent={netColor}
          colors={colors}
        />
        <KpiTile
          icon="pie-chart-outline"
          label={t('analytics.savingsRate')}
          value={`${kpis.savingsRatePct.toFixed(0)}%`}
          accent={colors.primary}
          colors={colors}
        />
      </View>

      <View style={[styles.metaCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <MetaRow
          icon="repeat-outline"
          label={t('analytics.transactions')}
          value={String(kpis.transactionCount)}
          colors={colors}
        />
        <MetaRow
          icon="wallet-outline"
          label={t('analytics.activeAccounts')}
          value={String(kpis.activeAccountCount)}
          colors={colors}
        />
        <MetaRow
          icon="calendar-outline"
          label={t('analytics.avgMonthlyExpense')}
          value={money(kpis.avgMonthlyExpenseUsdCents)}
          colors={colors}
        />
        {kpis.bestMonthLabel && (
          <MetaRow
            icon="trophy-outline"
            label={t('analytics.bestMonth', { month: kpis.bestMonthLabel })}
            value={money(kpis.bestMonthNetUsdCents)}
            colors={colors}
          />
        )}
      </View>

      <ChartSection title={t('analytics.trendTitle', { months })} colors={colors}>
        <BarChart
          data={monthlyTrend.map((month) => ({
            label: month.label,
            values: [month.incomeUsdCents, month.expenseUsdCents],
          }))}
          series={[
            { label: t('analytics.income'), color: colors.success },
            { label: t('analytics.expenses'), color: colors.error },
          ]}
          colors={colors}
          formatValue={money}
        />
      </ChartSection>

      <ChartSection title={t('analytics.flowTitle', { days: data.flowDays })} colors={colors}>
        <LineChart
          points={dailyFlow.map((point) => ({ label: point.label, value: point.value }))}
          colors={colors}
          color={colors.primary}
          formatValue={money}
        />
      </ChartSection>

      <ChartSection title={t('analytics.expenseByCategory', { months })} colors={colors}>
        <ShareBars
          items={expenseByCategory.map((slice) => ({
            id: slice.id,
            label: `${slice.label} · ${slice.sharePct.toFixed(0)}%`,
            valueCents: slice.valueCents,
            color: slice.color,
          }))}
          colors={colors}
          formatValue={money}
          limit={6}
          emptyLabel={t('analytics.noData')}
        />
      </ChartSection>

      {incomeByCategory.length > 0 && (
        <ChartSection title={t('analytics.incomeByCategory', { months })} colors={colors}>
          <ShareBars
            items={incomeByCategory.map((slice) => ({
              id: slice.id,
              label: `${slice.label} · ${slice.sharePct.toFixed(0)}%`,
              valueCents: slice.valueCents,
              color: slice.color,
            }))}
            colors={colors}
            formatValue={money}
            limit={6}
            emptyLabel={t('analytics.noData')}
          />
        </ChartSection>
      )}

      <ChartSection title={t('analytics.accountStandings')} colors={colors}>
        <ShareBars
          items={accountStandings.map((account) => ({
            id: account.id,
            label: account.label,
            valueCents: account.valueCents,
            color: colors.primary,
            hint:
              account.currency !== CURRENCY
                ? `(${formatCurrency(account.originalCents, account.currency, locale)})`
                : undefined,
          }))}
          colors={colors}
          formatValue={money}
          limit={6}
          emptyLabel={t('analytics.noData')}
        />
      </ChartSection>

      <ChartSection title={t('analytics.loans')} colors={colors}>
        <View style={styles.grid}>
          <KpiTile
            icon="cash-outline"
            label={t('analytics.lentOut')}
            value={money(loans.lentOutstandingUsdCents)}
            accent={colors.warning}
            colors={colors}
          />
          <KpiTile
            icon="card-outline"
            label={t('analytics.borrowed')}
            value={money(loans.borrowedOutstandingUsdCents)}
            accent={colors.info}
            colors={colors}
          />
          <KpiTile
            icon="checkmark-done-outline"
            label={t('analytics.recovered')}
            value={money(loans.recoveredUsdCents)}
            accent={colors.success}
            colors={colors}
          />
          <KpiTile
            icon="alert-circle-outline"
            label={t('analytics.overdueLoans')}
            value={String(loans.overdueCount)}
            accent={colors.error}
            colors={colors}
          />
        </View>
      </ChartSection>
    </>
  );
}

// ── Pieces ───────────────────────────────────────────────────

function ChartSection({
  title,
  colors,
  children,
}: {
  title: string;
  colors: Colors;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.chartSection}>
      <Text variant="body" color={colors.text} style={styles.chartTitle} numberOfLines={1}>
        {title}
      </Text>
      <View style={[styles.chartCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {children}
      </View>
    </View>
  );
}

interface KpiTileProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  accent: string;
  colors: Colors;
}

function KpiTile({ icon, label, value, accent, colors }: KpiTileProps) {
  return (
    <View style={[styles.kpiTile, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.kpiIcon, { backgroundColor: accent + '1A' }]}>
        <Ionicons name={icon} size={16} color={accent} />
      </View>
      <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="bodySmall" color={colors.text} style={styles.kpiValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function MetaRow({
  icon,
  label,
  value,
  colors,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  colors: Colors;
}) {
  return (
    <View style={styles.metaRow}>
      <Ionicons name={icon} size={16} color={colors.textSecondary} />
      <Text variant="bodySmall" color={colors.textSecondary} style={styles.metaLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="bodySmall" color={colors.text} style={styles.metaValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { paddingHorizontal: 16, marginBottom: 24 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  headerTitle: { fontWeight: '700' },
  subtitle: { marginBottom: 12 },
  windowRow: { flexDirection: 'row', gap: 8 },
  windowChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },

  placeholder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  placeholderText: { flex: 1 },
  loadingDot: { width: 8, height: 8, borderRadius: 4, opacity: 0.6 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },

  kpiTile: {
    width: '47.8%',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 4,
  },
  kpiIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  kpiValue: { fontWeight: '700' },

  metaCard: {
    marginTop: 10,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
  },
  metaLabel: { flex: 1 },
  metaValue: { fontWeight: '600' },

  chartSection: { marginTop: 18 },
  chartTitle: { marginBottom: 8, fontWeight: '600' },
  chartCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
});
