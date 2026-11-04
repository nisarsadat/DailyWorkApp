import {
  endOfDay,
  endOfMonth,
  format,
  isWithinInterval,
  parseISO,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
} from 'date-fns';
import { enUS, faIR } from 'date-fns/locale';
import type { Account, Category, Currency, Loan, Transaction } from '@/models';
import { LoanService } from '@/services/loan';
import { CurrencyService } from '@/services/currency';

// ── Locales ──────────────────────────────────────────────────

export type AnalyticsLocale = 'en' | 'fa-AF' | 'ps-AF';

const LOCALE_MAP = {
  en: enUS,
  'fa-AF': faIR,
  'ps-AF': faIR, // Pashto shares the same calendar as Dari/Farsi
} as const;

/** Every analytics figure is normalised to USD so different currencies compare. */
export const ANALYTICS_CURRENCY = 'USD';

/** Rolling window used by the trend and category sections. */
export const DEFAULT_TREND_MONTHS = 6;
/** Rolling window used by the daily cash-flow chart. */
export const DEFAULT_FLOW_DAYS = 14;
/** Fallback slice color when a category has no color of its own. */
const UNCATEGORIZED_COLOR = '#6B7280';

// ── Types ────────────────────────────────────────────────────

export interface AnalyticsKpis {
  /** Income inside the trend window, USD cents. */
  incomeUsdCents: number;
  /** Expenses inside the trend window, USD cents. */
  expenseUsdCents: number;
  /** Income − expenses inside the trend window, USD cents. */
  netUsdCents: number;
  /** Share of income kept, 0–100 (0 when there is no income). */
  savingsRatePct: number;
  /** Average monthly expense inside the window, USD cents. */
  avgMonthlyExpenseUsdCents: number;
  /** Transactions counted inside the window. */
  transactionCount: number;
  /** Active accounts right now. */
  activeAccountCount: number;
  /** Label of the best month in the window (null when there is no data). */
  bestMonthLabel: string | null;
  /** Net result of that best month, USD cents. */
  bestMonthNetUsdCents: number;
}

export interface MonthlyTrendPoint {
  /** Short month label, already localised. */
  label: string;
  incomeUsdCents: number;
  expenseUsdCents: number;
  netUsdCents: number;
}

export interface DailyFlowPoint {
  /** Day label, already localised (e.g. "12/9"). */
  label: string;
  /** Net cash flow for the day (income − expenses), USD cents. */
  value: number;
}

export interface CategorySlice {
  id: string;
  label: string;
  color: string;
  valueCents: number;
  /** Share of the section total, 0–100. */
  sharePct: number;
}

export interface AccountStanding {
  id: string;
  label: string;
  /** Balance converted to USD cents (what the bar is sized by). */
  valueCents: number;
  /** Balance in the account's own currency, cents. */
  originalCents: number;
  currency: string;
}

export interface LoanOutlook {
  /** Outstanding on loans I gave out, USD cents. */
  lentOutstandingUsdCents: number;
  /** Outstanding on loans I took, USD cents. */
  borrowedOutstandingUsdCents: number;
  /** Money already repaid to me across lent loans, USD cents. */
  recoveredUsdCents: number;
  activeCount: number;
  overdueCount: number;
}

export interface BusinessDashboardData {
  kpis: AnalyticsKpis;
  monthlyTrend: MonthlyTrendPoint[];
  dailyFlow: DailyFlowPoint[];
  expenseByCategory: CategorySlice[];
  incomeByCategory: CategorySlice[];
  accountStandings: AccountStanding[];
  loans: LoanOutlook;
  /** How many months the trend window covers. */
  trendMonths: number;
  /** How many days the cash-flow window covers. */
  flowDays: number;
}

// ── Helpers ──────────────────────────────────────────────────

/**
 * Transactions that move the needle on income/expense reporting:
 * transfers are internal and loan repayments are counted through the loan
 * ledger, so both are excluded (same rule the dashboard uses).
 */
function isReportable(tx: Transaction): boolean {
  return tx.type !== 'transfer' && !tx.loan_id;
}

function buildRateLookup(currencies: Currency[]): Map<string, number> {
  const rates = new Map<string, number>();
  for (const currency of currencies) rates.set(currency.code, currency.rate);
  return rates;
}

function buildAccountCurrencyLookup(accounts: Account[]): Map<string, string> {
  const lookup = new Map<string, string>();
  for (const account of accounts) lookup.set(account.id, account.currency);
  return lookup;
}

// ── Computation ──────────────────────────────────────────────

/**
 * Compute everything the business dashboard renders.
 *
 * Pure function — no I/O — so it can be unit tested with plain arrays.
 * Every monetary value is normalised to USD cents using the account's (or
 * loan's) currency rate, which is what makes mixed-currency charts meaningful.
 */
export function computeBusinessDashboard(
  accounts: Account[] = [],
  transactions: Transaction[] = [],
  loans: Loan[] = [],
  categories: Category[] = [],
  currencies: Currency[] = [],
  locale: AnalyticsLocale = 'en',
  months: number = DEFAULT_TREND_MONTHS,
  days: number = DEFAULT_FLOW_DAYS,
): BusinessDashboardData {
  const fnsLocale = LOCALE_MAP[locale] ?? enUS;
  const rates = buildRateLookup(currencies);
  const accountCurrency = buildAccountCurrencyLookup(accounts);

  const toUsd = (amountCents: number, currencyCode: string | undefined): number =>
    CurrencyService.convertToUSD(amountCents, rates.get(currencyCode ?? 'USD') ?? 1);

  const accountIdToUsd = (amountCents: number, accountId: string): number =>
    toUsd(amountCents, accountCurrency.get(accountId));

  const reportable = transactions.filter(isReportable);

  const now = new Date();

  // ── Monthly trend ──────────────────────────────────────────
  const monthlyTrend: MonthlyTrendPoint[] = [];
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const monthStart = startOfMonth(subMonths(now, offset));
    const interval = { start: monthStart, end: endOfMonth(monthStart) };

    let incomeUsdCents = 0;
    let expenseUsdCents = 0;

    for (const tx of reportable) {
      const date = parseISO(tx.transaction_date);
      if (!isWithinInterval(date, interval)) continue;
      const amount = accountIdToUsd(tx.amount_cents, tx.account_id);
      if (tx.type === 'income') incomeUsdCents += amount;
      else if (tx.type === 'expense') expenseUsdCents += amount;
    }

    monthlyTrend.push({
      label: format(monthStart, 'MMM', { locale: fnsLocale }),
      incomeUsdCents,
      expenseUsdCents,
      netUsdCents: incomeUsdCents - expenseUsdCents,
    });
  }

  const windowStart = subMonths(startOfMonth(now), months - 1);
  const windowInterval = { start: windowStart, end: endOfMonth(now) };
  const windowTransactions = reportable.filter((tx) =>
    isWithinInterval(parseISO(tx.transaction_date), windowInterval),
  );

  const incomeUsdCents = monthlyTrend.reduce((total, m) => total + m.incomeUsdCents, 0);
  const expenseUsdCents = monthlyTrend.reduce((total, m) => total + m.expenseUsdCents, 0);
  const netUsdCents = incomeUsdCents - expenseUsdCents;

  const bestMonth = monthlyTrend.reduce<MonthlyTrendPoint | null>(
    (best, month) => (best === null || month.netUsdCents > best.netUsdCents ? month : best),
    null,
  );

  const kpis: AnalyticsKpis = {
    incomeUsdCents,
    expenseUsdCents,
    netUsdCents,
    savingsRatePct: incomeUsdCents > 0 ? (netUsdCents / incomeUsdCents) * 100 : 0,
    avgMonthlyExpenseUsdCents: months > 0 ? Math.round(expenseUsdCents / months) : 0,
    transactionCount: windowTransactions.length,
    activeAccountCount: accounts.filter((account) => account.is_active).length,
    bestMonthLabel: bestMonth && bestMonth.netUsdCents !== 0 ? bestMonth.label : null,
    bestMonthNetUsdCents: bestMonth?.netUsdCents ?? 0,
  };

  // ── Daily cash flow ────────────────────────────────────────
  const dailyFlow: DailyFlowPoint[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = subDays(now, offset);
    const interval = { start: startOfDay(day), end: endOfDay(day) };

    let net = 0;
    for (const tx of reportable) {
      if (!isWithinInterval(parseISO(tx.transaction_date), interval)) continue;
      const amount = accountIdToUsd(tx.amount_cents, tx.account_id);
      net += tx.type === 'income' ? amount : -amount;
    }

    dailyFlow.push({ label: format(day, 'd/M', { locale: fnsLocale }), value: net });
  }

  // ── Category breakdown (windowed) ──────────────────────────
  const categoryLookup = new Map<string, Category>();
  for (const category of categories) categoryLookup.set(category.id, category);

  const sumByCategory = (type: 'income' | 'expense'): CategorySlice[] => {
    const totals = new Map<string, number>();

    for (const tx of windowTransactions) {
      if (tx.type !== type) continue;
      const key = tx.category_id ?? 'uncategorized';
      totals.set(key, (totals.get(key) ?? 0) + accountIdToUsd(tx.amount_cents, tx.account_id));
    }

    const total = Array.from(totals.values()).reduce((sum, value) => sum + value, 0);
    return Array.from(totals.entries())
      .map(([id, valueCents]) => {
        const category = categoryLookup.get(id);
        return {
          id,
          label: category?.name ?? '—',
          color: category?.color || UNCATEGORIZED_COLOR,
          valueCents,
          sharePct: total > 0 ? (valueCents / total) * 100 : 0,
        };
      })
      .sort((a, b) => b.valueCents - a.valueCents);
  };

  const expenseByCategory = sumByCategory('expense');
  const incomeByCategory = sumByCategory('income');

  // ── Account standings (current) ────────────────────────────
  const accountStandings: AccountStanding[] = accounts
    .filter((account) => account.is_active)
    .map((account) => ({
      id: account.id,
      label: account.name,
      valueCents: toUsd(account.balance_cents, account.currency),
      originalCents: account.balance_cents,
      currency: account.currency,
    }))
    .sort((a, b) => b.valueCents - a.valueCents);

  // ── Loans (current) ────────────────────────────────────────
  let lentOutstandingUsdCents = 0;
  let borrowedOutstandingUsdCents = 0;
  let recoveredUsdCents = 0;
  let activeCount = 0;
  let overdueCount = 0;

  for (const loan of loans) {
    const rate = rates.get(loan.currency) ?? 1;
    const status = LoanService.getLoanStatus(loan);
    const remaining = loan.principal_cents - loan.paid_cents;

    if (loan.type === 'lent' && loan.paid_cents > 0) {
      recoveredUsdCents += CurrencyService.convertToUSD(loan.paid_cents, rate);
    }

    if (status === 'completed' || remaining <= 0) continue;

    if (status === 'overdue') overdueCount += 1;
    else activeCount += 1;

    const outstanding = CurrencyService.convertToUSD(remaining, rate);
    if (loan.type === 'lent') lentOutstandingUsdCents += outstanding;
    else borrowedOutstandingUsdCents += outstanding;
  }

  return {
    kpis,
    monthlyTrend,
    dailyFlow,
    expenseByCategory,
    incomeByCategory,
    accountStandings,
    loans: {
      lentOutstandingUsdCents,
      borrowedOutstandingUsdCents,
      recoveredUsdCents,
      activeCount,
      overdueCount,
    },
    trendMonths: months,
    flowDays: days,
  };
}
