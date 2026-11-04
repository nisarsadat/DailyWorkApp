import { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, parseISO, isWithinInterval } from 'date-fns';
import type { Account, Transaction, Loan, Reminder, Currency } from '@/models';
import { LoanService } from '@/services/loan';
import { CurrencyService } from '@/services/currency';
import { createCurrencyContext, type CurrencyContext } from '@/utils/currency-context';

// ── Types ────────────────────────────────────────────────────

export interface CurrencyBalance {
  currency: string;
  balanceCents: number;
}

export interface TransactionPeriodSummary {
  incomeCents: number;
  expenseCents: number;
}


export interface DashboardData {
  /** Total balance in USD equivalent (for combined display) */
  totalBalanceUSDCents: number;
  /**
   * The currency every period total is expressed in.
   * Screens must label the period cards with this — reading the first
   * account's currency instead labelled USD income as AFN.
   */
  baseCurrency: string;
  /** Total balance grouped by currency */
  accountBalances: CurrencyBalance[];
  /** Today's income and expense */
  today: TransactionPeriodSummary;
  /** This week's income and expense */
  thisWeek: TransactionPeriodSummary;
  /** This month's income and expense */
  thisMonth: TransactionPeriodSummary;
  /** This year's income and expense */
  thisYear: TransactionPeriodSummary;
  /** Total money people owe me (active lent loans) */
  peopleOweMe: CurrencyBalance[];
  /** Total money I owe people (active borrowed loans) */
  iOwePeople: CurrencyBalance[];
  /** Active loans count */
  activeLoanCount: number;
  /** Overdue loans count */
  overdueLoanCount: number;
  /** Upcoming active reminders (next 7 days) */
  upcomingReminders: Reminder[];
  /** Overdue active reminders */
  overdueReminders: Reminder[];
}

// ── Date Range Helpers ───────────────────────────────────────

export function getTodayRange(): { start: Date; end: Date } {
  const now = new Date();
  return { start: startOfDay(now), end: endOfDay(now) };
}

export function getThisWeekRange(): { start: Date; end: Date } {
  const now = new Date();
  return { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) };
}

export function getThisMonthRange(): { start: Date; end: Date } {
  const now = new Date();
  return { start: startOfMonth(now), end: endOfMonth(now) };
}

export function getThisYearRange(): { start: Date; end: Date } {
  const now = new Date();
  return { start: startOfYear(now), end: endOfYear(now) };
}

// ── Pure Computation Functions ───────────────────────────────

/**
 * Compute total balance grouped by currency from active accounts.
 * Only sums accounts where is_active is true.
 */
export function computeAccountBalances(accounts: Account[]): CurrencyBalance[] {
  const map = new Map<string, number>();
  for (const acc of accounts) {
    if (!acc.is_active) continue;
    const current = map.get(acc.currency) ?? 0;
    map.set(acc.currency, current + acc.balance_cents);
  }
  return Array.from(map.entries()).map(([currency, balanceCents]) => ({
    currency,
    balanceCents,
  }));
}

/**
 * Filter transactions by a date range and compute income/expense totals,
 * converted into a single currency.
 *
 * Only counts 'income' and 'expense' types (ignores 'transfer').
 * Excludes transactions with a loan_id (loan repayments) to avoid double-counting.
 *
 * The conversion is what makes the totals addable at all: without it a 2,500
 * USD income and a 500 AFN expense were summed as one number and then labelled
 * with whichever currency came first.
 */
export function computeTransactionSummary(
  transactions: Transaction[],
  range: { start: Date; end: Date },
  conversion?: CurrencyContext,
): TransactionPeriodSummary {
  let incomeCents = 0;
  let expenseCents = 0;

  for (const tx of transactions) {
    // Skip loan repayment transactions to avoid double-counting
    if (tx.loan_id) continue;
    // Skip transfers
    if (tx.type === 'transfer') continue;

    const txDate = parseISO(tx.transaction_date);
    if (!isWithinInterval(txDate, { start: range.start, end: range.end })) continue;

    const amount = conversion ? conversion.toBase(tx.amount_cents, tx.account_id) : tx.amount_cents;

    if (tx.type === 'income') {
      incomeCents += amount;
    } else if (tx.type === 'expense') {
      expenseCents += amount;
    }
  }

  return { incomeCents, expenseCents };
}

/**
 * Compute loan summary: who owes me, who I owe, active/overdue counts.
 * Groups by currency. Only counts non-completed loans.
 */
export function computeLoanSummary(loans: Loan[]): {
  peopleOweMe: CurrencyBalance[];
  iOwePeople: CurrencyBalance[];
  activeLoanCount: number;
  overdueLoanCount: number;
} {
  const oweMeMap = new Map<string, number>();
  const iOweMap = new Map<string, number>();
  let activeCount = 0;
  let overdueCount = 0;

  for (const loan of loans) {
    const status = LoanService.getLoanStatus(loan);
    if (status === 'completed') continue;

    const remaining = loan.principal_cents - loan.paid_cents;
    if (remaining <= 0) continue;

    if (status === 'overdue') {
      overdueCount++;
    } else {
      activeCount++;
    }

    if (loan.type === 'lent') {
      const current = oweMeMap.get(loan.currency) ?? 0;
      oweMeMap.set(loan.currency, current + remaining);
    } else {
      const current = iOweMap.get(loan.currency) ?? 0;
      iOweMap.set(loan.currency, current + remaining);
    }
  }

  return {
    peopleOweMe: Array.from(oweMeMap.entries()).map(([currency, balanceCents]) => ({
      currency,
      balanceCents,
    })),
    iOwePeople: Array.from(iOweMap.entries()).map(([currency, balanceCents]) => ({
      currency,
      balanceCents,
    })),
    activeLoanCount: activeCount,
    overdueLoanCount: overdueCount,
  };
}

/**
 * Compute all dashboard data from fetched entities.
 */
export function computeDashboardData(
  accounts: Account[],
  transactions: Transaction[],
  loans: Loan[],
  reminders: Reminder[] = [],
  currencies: Currency[] = [],
): DashboardData {
  const activeReminders = reminders.filter((r) => !r.is_completed);
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const upcomingReminders = activeReminders
    .filter((r) => {
      const d = new Date(r.reminder_date);
      return d >= now && d <= nextWeek;
    })
    .sort((a, b) => new Date(a.reminder_date).getTime() - new Date(b.reminder_date).getTime())
    .slice(0, 5);

  const overdueReminders = activeReminders.filter((r) => new Date(r.reminder_date) < now);

  const accountBalances = computeAccountBalances(accounts);
  const totalBalanceUSDCents = CurrencyService.convertBalancesToUSDTotal(accountBalances, currencies);

  // Every period total is expressed in the user's base currency.
  const conversion = createCurrencyContext(accounts, currencies);
  const baseCurrency = conversion.baseCurrency;

  return {
    totalBalanceUSDCents,
    baseCurrency,
    accountBalances,
    today: computeTransactionSummary(transactions, getTodayRange(), conversion),
    thisWeek: computeTransactionSummary(transactions, getThisWeekRange(), conversion),
    thisMonth: computeTransactionSummary(transactions, getThisMonthRange(), conversion),
    thisYear: computeTransactionSummary(transactions, getThisYearRange(), conversion),
    ...computeLoanSummary(loans),
    upcomingReminders,
    overdueReminders,
  };
}
