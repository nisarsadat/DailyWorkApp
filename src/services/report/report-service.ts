import i18n from '@/i18n';
import { formatCurrency, formatDate } from '@/utils';
import {
  isDateInRange,
  resolveDateRange,
  toDateKey,
  type DateRange,
  type DateRangePreset,
} from '@/utils/date-range';
import { LoanService } from '@/services/loan';
import type {
  Account,
  Loan,
  LoanPayment,
  LoanStatus,
  SupportedLocale,
  Transaction,
  TransactionType,
} from '@/models';

/** Value used by every "any" option in the report filter state. */
export const ANY = 'all';

/**
 * The filter state every report shares.
 * Both the on-screen list and the generated PDF are built from the same object,
 * so a downloaded PDF always matches exactly what the user is looking at.
 */
export interface ReportFilters {
  /** Quick range preset. */
  preset: DateRangePreset;
  /** Custom range start (`YYYY-MM-DD`), used only when preset is `custom`. */
  from: string | null;
  /** Custom range end (`YYYY-MM-DD`), used only when preset is `custom`. */
  to: string | null;
  /** Free-text search over names/descriptions. */
  search: string;
  /** Account filter (`ANY` = all accounts). */
  accountId: string;
  /** Type filter: account type or loan type (`ANY` = all). */
  type: string;
  /** Status filter: account active state or loan status (`ANY` = all). */
  status: string;
  /** Currency code filter (`ANY` = all). */
  currency: string;
}

/** A fresh filter state — a factory so screens never share a mutable object. */
export function createDefaultFilters(): ReportFilters {
  return {
    preset: 'all',
    from: null,
    to: null,
    search: '',
    accountId: ANY,
    type: ANY,
    status: ANY,
    currency: ANY,
  };
}

/** Count the filters that narrow the report (used for the filter badge). */
export function countActiveFilters(filters: ReportFilters): number {
  let count = 0;
  if (filters.preset !== 'all') count += 1;
  if (filters.search.trim()) count += 1;
  if (filters.accountId !== ANY) count += 1;
  if (filters.type !== ANY) count += 1;
  if (filters.status !== ANY) count += 1;
  if (filters.currency !== ANY) count += 1;
  return count;
}

// ── Report shapes ────────────────────────────────────────────

/** One account line of the accounts report. */
export interface AccountReportRow {
  account: Account;
  income_cents: number;
  expense_cents: number;
  transfer_in_cents: number;
  transfer_out_cents: number;
  /** income + transfers in − expense − transfers out */
  net_cents: number;
  transaction_count: number;
}

/** Totals grouped by currency — the app supports several currencies at once. */
export interface AccountCurrencyTotals {
  currency: string;
  balance_cents: number;
  income_cents: number;
  expense_cents: number;
  net_cents: number;
  account_count: number;
  transaction_count: number;
}

export interface AccountReport {
  rows: AccountReportRow[];
  totals: AccountCurrencyTotals[];
  range: DateRange | null;
  filters: ReportFilters;
}

/** A single movement inside an account statement. */
export interface AccountStatementEntry {
  id: string;
  date: string;
  description: string;
  kind: TransactionType | 'transfer_in' | 'transfer_out';
  direction: 'in' | 'out';
  amount_cents: number;
}

export interface AccountStatement {
  account: Account;
  entries: AccountStatementEntry[];
  inflow_cents: number;
  outflow_cents: number;
  net_cents: number;
  range: DateRange | null;
  filters: ReportFilters;
}

/** One loan line of the loans report. */
export interface LoanReportRow {
  loan: Loan;
  status: LoanStatus;
  remaining_cents: number;
  /** 0–1 repayment progress. */
  progress: number;
  /** Repayments received inside the selected period. */
  paid_in_range_cents: number;
  repayment_count: number;
}

export interface LoanCurrencyTotals {
  currency: string;
  lent_cents: number;
  borrowed_cents: number;
  paid_cents: number;
  returned_cents: number;
  /** Signed: + means they owe me, − means I owe them. */
  remaining_cents: number;
  count: number;
}

export interface LoanReport {
  rows: LoanReportRow[];
  totals: LoanCurrencyTotals[];
  statusCounts: Record<LoanStatus, number>;
  range: DateRange | null;
  filters: ReportFilters;
}

export interface LoanStatement {
  loan: Loan;
  status: LoanStatus;
  remaining_cents: number;
  progress: number;
  repayments: LoanPayment[];
  paid_in_range_cents: number;
  range: DateRange | null;
  filters: ReportFilters;
}

/** A generated document, ready for `exportService.exportPdf`. */
export interface ReportDocument {
  fileName: string;
  html: string;
}

// ── Builders (screen + PDF share these) ──────────────────────

/**
 * Accounts report: per-account activity inside the filtered period.
 */
export function buildAccountReport(
  accounts: Account[],
  transactions: Transaction[],
  filters: ReportFilters,
): AccountReport {
  const range = resolveDateRange(filters.preset, filters.from, filters.to);
  const search = filters.search.trim().toLowerCase();

  const matchingAccounts = accounts.filter((account) => {
    if (filters.accountId !== ANY && account.id !== filters.accountId) return false;
    if (filters.type !== ANY && account.type !== filters.type) return false;
    if (filters.currency !== ANY && account.currency !== filters.currency) return false;
    if (filters.status !== ANY && account.is_active !== (filters.status === 'active')) return false;
    if (search && !account.name.toLowerCase().includes(search)) return false;
    return true;
  });

  const totalsByCurrency = new Map<string, AccountCurrencyTotals>();
  const totalsFor = (currency: string): AccountCurrencyTotals => {
    const existing = totalsByCurrency.get(currency);
    if (existing) return existing;
    const created: AccountCurrencyTotals = {
      currency,
      balance_cents: 0,
      income_cents: 0,
      expense_cents: 0,
      net_cents: 0,
      account_count: 0,
      transaction_count: 0,
    };
    totalsByCurrency.set(currency, created);
    return created;
  };

  const rows: AccountReportRow[] = matchingAccounts.map((account) => {
    let income = 0;
    let expense = 0;
    let transferIn = 0;
    let transferOut = 0;
    let count = 0;

    for (const tx of transactions) {
      const isSource = tx.account_id === account.id;
      const isDestination = tx.to_account_id === account.id;
      if (!isSource && !isDestination) continue;
      if (!isDateInRange(tx.transaction_date, range)) continue;

      count += 1;

      if (tx.type === 'income') {
        income += tx.amount_cents;
      } else if (tx.type === 'expense') {
        expense += tx.amount_cents;
      } else {
        if (isSource) transferOut += tx.amount_cents;
        if (isDestination) transferIn += tx.amount_cents;
      }
    }

    const totals = totalsFor(account.currency);
    totals.balance_cents += account.balance_cents;
    totals.income_cents += income;
    totals.expense_cents += expense;
    totals.account_count += 1;
    totals.transaction_count += count;

    return {
      account,
      income_cents: income,
      expense_cents: expense,
      transfer_in_cents: transferIn,
      transfer_out_cents: transferOut,
      net_cents: income + transferIn - expense - transferOut,
      transaction_count: count,
    };
  });

  for (const totals of totalsByCurrency.values()) {
    totals.net_cents = totals.income_cents - totals.expense_cents;
  }

  return {
    rows: rows.sort((a, b) => a.account.sort_order - b.account.sort_order),
    totals: sortByCurrency(totalsByCurrency),
    range,
    filters,
  };
}

/**
 * Account statement: the movements of one account inside the filtered period.
 */
export function buildAccountStatement(
  account: Account,
  transactions: Transaction[],
  filters: ReportFilters,
): AccountStatement {
  const range = resolveDateRange(filters.preset, filters.from, filters.to);

  const entries: AccountStatementEntry[] = [];

  for (const tx of transactions) {
    const isSource = tx.account_id === account.id;
    const isDestination = tx.to_account_id === account.id;
    if (!isSource && !isDestination) continue;
    if (!isDateInRange(tx.transaction_date, range)) continue;

    let kind: AccountStatementEntry['kind'] = tx.type;
    let direction: 'in' | 'out' = tx.type === 'income' ? 'in' : 'out';

    if (tx.type === 'transfer') {
      kind = isSource ? 'transfer_out' : 'transfer_in';
      direction = isSource ? 'out' : 'in';
    }

    entries.push({
      id: tx.id,
      date: tx.transaction_date,
      description: tx.description ?? '',
      kind,
      direction,
      amount_cents: tx.amount_cents,
    });
  }

  entries.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const inflow = entries
    .filter((entry) => entry.direction === 'in')
    .reduce((sum, entry) => sum + entry.amount_cents, 0);
  const outflow = entries
    .filter((entry) => entry.direction === 'out')
    .reduce((sum, entry) => sum + entry.amount_cents, 0);

  return {
    account,
    entries,
    inflow_cents: inflow,
    outflow_cents: outflow,
    net_cents: inflow - outflow,
    range,
    filters,
  };
}

/**
 * Loans report: loans created inside the period (when a period is set) with the
 * repayments received during that same period.
 */
export function buildLoanReport(
  loans: Loan[],
  payments: LoanPayment[],
  filters: ReportFilters,
): LoanReport {
  const range = resolveDateRange(filters.preset, filters.from, filters.to);
  const search = filters.search.trim().toLowerCase();

  const statusCounts: Record<LoanStatus, number> = {
    active: 0,
    partially_paid: 0,
    completed: 0,
    overdue: 0,
  };

  const totalsByCurrency = new Map<string, LoanCurrencyTotals>();
  const totalsFor = (currency: string): LoanCurrencyTotals => {
    const existing = totalsByCurrency.get(currency);
    if (existing) return existing;
    const created: LoanCurrencyTotals = {
      currency,
      lent_cents: 0,
      borrowed_cents: 0,
      paid_cents: 0,
      returned_cents: 0,
      remaining_cents: 0,
      count: 0,
    };
    totalsByCurrency.set(currency, created);
    return created;
  };

  const rows: LoanReportRow[] = [];

  // Date filter applies to the loan date; repayment figures are then clamped to
  // the same window so both halves of the report describe one period.
  const inRangeLoans = loans.filter((loan) => isDateInRange(loan.loan_date, range));

  for (const loan of inRangeLoans) {
    if (filters.type !== ANY && loan.type !== filters.type) continue;
    if (filters.currency !== ANY && loan.currency !== filters.currency) continue;
    if (filters.accountId !== ANY && loan.account_id !== filters.accountId) continue;

    const status = LoanService.getLoanStatus(loan);
    if (filters.status !== ANY && status !== filters.status) continue;

    if (search) {
      const haystack = `${loan.contact_name} ${loan.contact_phone ?? ''} ${
        loan.description ?? ''
      }`.toLowerCase();
      if (!haystack.includes(search)) continue;
    }

    const loanPayments = payments.filter(
      (payment) =>
        payment.loan_id === loan.id && isDateInRange(payment.payment_date, range),
    );
    const paidInRange = loanPayments.reduce((sum, payment) => sum + payment.amount_cents, 0);

    const remaining = loan.principal_cents - loan.paid_cents;
    statusCounts[status] += 1;

    const totals = totalsFor(loan.currency);
    totals.count += 1;
    if (loan.type === 'lent') {
      totals.lent_cents += loan.principal_cents;
      totals.paid_cents += loan.paid_cents;
      totals.remaining_cents += remaining;
    } else {
      totals.borrowed_cents += loan.principal_cents;
      totals.returned_cents += loan.paid_cents;
      totals.remaining_cents -= remaining;
    }

    rows.push({
      loan,
      status,
      remaining_cents: remaining,
      progress: loan.principal_cents > 0 ? loan.paid_cents / loan.principal_cents : 0,
      paid_in_range_cents: paidInRange,
      repayment_count: loanPayments.length,
    });
  }

  return {
    rows: rows.sort(
      (a, b) => new Date(b.loan.loan_date).getTime() - new Date(a.loan.loan_date).getTime(),
    ),
    totals: sortByCurrency(totalsByCurrency),
    statusCounts,
    range,
    filters,
  };
}

/** Loan statement: one loan plus its repayments inside the filtered period. */
export function buildLoanStatement(
  loan: Loan,
  payments: LoanPayment[],
  filters: ReportFilters,
): LoanStatement {
  const range = resolveDateRange(filters.preset, filters.from, filters.to);
  const inRange = payments
    .filter((payment) => payment.loan_id === loan.id && isDateInRange(payment.payment_date, range))
    .sort((a, b) => new Date(b.payment_date).getTime() - new Date(a.payment_date).getTime());

  return {
    loan,
    status: LoanService.getLoanStatus(loan),
    remaining_cents: loan.principal_cents - loan.paid_cents,
    progress: loan.principal_cents > 0 ? loan.paid_cents / loan.principal_cents : 0,
    repayments: inRange,
    paid_in_range_cents: inRange.reduce((sum, payment) => sum + payment.amount_cents, 0),
    range,
    filters,
  };
}

// ── HTML / PDF documents ─────────────────────────────────────

/** Accounts report PDF, built from the already-filtered report. */
export function accountReportDocument(
  report: AccountReport,
  locale: SupportedLocale,
): ReportDocument {
  const tr = translator(locale);
  const rowsHtml = report.rows
    .map((row) => {
      const account = row.account;
      return `<tr>
        <td class="strong">${escapeHtml(account.name)}</td>
        <td>${escapeHtml(tr(`accounts.types.${account.type}`))}</td>
        <td>${escapeHtml(account.currency)}</td>
        <td class="num">${money(account.balance_cents, account.currency, locale)}</td>
        <td class="num pos">${money(row.income_cents, account.currency, locale)}</td>
        <td class="num neg">${money(row.expense_cents, account.currency, locale)}</td>
        <td class="num ${signedClass(row.net_cents)}">${signedMoney(
          row.net_cents,
          account.currency,
          locale,
        )}</td>
        <td class="num">${row.transaction_count}</td>
      </tr>`;
    })
    .join('');

  const body = `
    ${reportHeader(tr('reports.accountsReport'), tr('reports.accountsReportDescription'), locale)}
    ${filtersHtml(report.filters, report.range, locale)}
    ${summaryCards(
      report.totals.map((totals) => ({
        label: `${totals.currency} · ${tr('reports.summary')}`,
        rows: [
          [tr('reports.columns.balance'), money(totals.balance_cents, totals.currency, locale)],
          [tr('reports.columns.income'), money(totals.income_cents, totals.currency, locale)],
          [tr('reports.columns.expense'), money(totals.expense_cents, totals.currency, locale)],
          [tr('reports.netMovement'), signedMoney(totals.net_cents, totals.currency, locale)],
          [tr('reports.accountCount'), String(totals.account_count)],
        ],
      })),
    )}
    ${
      report.rows.length === 0
        ? `<p class="empty">${escapeHtml(tr('reports.noResults'))}</p>`
        : `<table>
            <thead>
              <tr>
                <th>${escapeHtml(tr('reports.columns.account'))}</th>
                <th>${escapeHtml(tr('reports.columns.type'))}</th>
                <th>${escapeHtml(tr('reports.columns.currency'))}</th>
                <th class="num">${escapeHtml(tr('reports.columns.balance'))}</th>
                <th class="num">${escapeHtml(tr('reports.columns.income'))}</th>
                <th class="num">${escapeHtml(tr('reports.columns.expense'))}</th>
                <th class="num">${escapeHtml(tr('reports.netMovement'))}</th>
                <th class="num">${escapeHtml(tr('reports.columns.records'))}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>`
    }
    ${reportFooter(locale)}`;

  return {
    fileName: `${slug(tr('reports.accountsReport'))}-${toDateKey(new Date())}.pdf`,
    html: htmlShell({
      title: tr('reports.accountsReport'),
      locale,
      body,
    }),
  };
}

/** Single-account statement PDF. */
export function accountStatementDocument(
  statement: AccountStatement,
  locale: SupportedLocale,
): ReportDocument {
  const tr = translator(locale);
  const { account } = statement;

  const rowsHtml = statement.entries
    .map(
      (entry) => `<tr>
        <td>${escapeHtml(formatDate(entry.date, locale, 'MMM dd, yyyy'))}</td>
        <td>${escapeHtml(entry.description || tr(`reports.txKind.${entry.kind}`))}</td>
        <td>${escapeHtml(tr(`reports.txKind.${entry.kind}`))}</td>
        <td class="num ${entry.direction === 'in' ? 'pos' : 'neg'}">${
          entry.direction === 'in' ? '+' : '−'
        }${money(entry.amount_cents, account.currency, locale)}</td>
      </tr>`,
    )
    .join('');

  const body = `
    ${reportHeader(
      `${tr('reports.accountStatement')} — ${account.name}`,
      tr(`accounts.types.${account.type}`),
      locale,
    )}
    ${filtersHtml(statement.filters, statement.range, locale)}
    ${summaryCards([
      {
        label: tr('accounts.balance'),
        rows: [
          [tr('reports.columns.balance'), money(account.balance_cents, account.currency, locale)],
          [tr('reports.columns.currency'), account.currency],
          [tr('reports.columns.type'), tr(`accounts.types.${account.type}`)],
          [
            tr('reports.columns.status'),
            account.is_active
              ? tr('reports.accountStatus.active')
              : tr('reports.accountStatus.archived'),
          ],
        ],
      },
      {
        label: tr('reports.periodTotals'),
        rows: [
          [tr('reports.inflow'), money(statement.inflow_cents, account.currency, locale)],
          [tr('reports.outflow'), money(statement.outflow_cents, account.currency, locale)],
          [tr('reports.netMovement'), signedMoney(statement.net_cents, account.currency, locale)],
          [tr('reports.columns.records'), String(statement.entries.length)],
        ],
      },
    ])}
    ${
      statement.entries.length === 0
        ? `<p class="empty">${escapeHtml(tr('reports.noResults'))}</p>`
        : `<table>
            <thead>
              <tr>
                <th>${escapeHtml(tr('reports.columns.date'))}</th>
                <th>${escapeHtml(tr('reports.columns.description'))}</th>
                <th>${escapeHtml(tr('reports.columns.type'))}</th>
                <th class="num">${escapeHtml(tr('reports.columns.amount'))}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr>
                <td colspan="3">${escapeHtml(tr('reports.netMovement'))}</td>
                <td class="num ${signedClass(statement.net_cents)}">${signedMoney(
                  statement.net_cents,
                  account.currency,
                  locale,
                )}</td>
              </tr>
            </tfoot>
          </table>`
    }
    ${reportFooter(locale)}`;

  return {
    fileName: `${slug(account.name)}-${slug(tr('reports.accountStatement'))}-${toDateKey(
      new Date(),
    )}.pdf`,
    html: htmlShell({ title: `${tr('reports.accountStatement')} — ${account.name}`, locale, body }),
  };
}

/** Loans report PDF. */
export function loanReportDocument(report: LoanReport, locale: SupportedLocale): ReportDocument {
  const tr = translator(locale);

  const rowsHtml = report.rows
    .map((row) => {
      const loan = row.loan;
      const isLent = loan.type === 'lent';
      return `<tr>
        <td class="strong">${escapeHtml(loan.contact_name)}${
          loan.contact_phone ? `<div class="muted">${escapeHtml(loan.contact_phone)}</div>` : ''
        }</td>
        <td>${escapeHtml(isLent ? tr('loans.lent') : tr('loans.borrowed'))}</td>
        <td class="num">${money(loan.principal_cents, loan.currency, locale)}</td>
        <td class="num">${money(loan.paid_cents, loan.currency, locale)}</td>
        <td class="num">${money(row.remaining_cents, loan.currency, locale)}</td>
        <td class="num">${Math.round(row.progress * 100)}%</td>
        <td>${statusBadge(row.status, locale)}</td>
        <td class="num">${money(row.paid_in_range_cents, loan.currency, locale)}</td>
        <td>${escapeHtml(formatDate(loan.loan_date, locale, 'MMM dd, yyyy'))}</td>
        <td>${loan.due_date ? escapeHtml(formatDate(loan.due_date, locale, 'MMM dd, yyyy')) : '—'}</td>
      </tr>`;
    })
    .join('');

  const body = `
    ${reportHeader(tr('reports.loansReport'), tr('reports.loansReportDescription'), locale)}
    ${filtersHtml(report.filters, report.range, locale)}
    ${summaryCards(
      report.totals.map((totals) => ({
        label: `${totals.currency} · ${tr('reports.summary')}`,
        rows: [
          [tr('reports.lentPrincipal'), money(totals.lent_cents, totals.currency, locale)],
          [tr('reports.borrowedPrincipal'), money(totals.borrowed_cents, totals.currency, locale)],
          [tr('reports.totalPaid'), money(totals.paid_cents, totals.currency, locale)],
          [tr('reports.totalReturned'), money(totals.returned_cents, totals.currency, locale)],
          [tr('reports.netBalance'), signedMoney(totals.remaining_cents, totals.currency, locale)],
          [tr('reports.loanCount'), String(totals.count)],
        ],
      })),
    )}
    <p class="muted">${escapeHtml(
      [
        `${tr('loans.statusActive')}: ${report.statusCounts.active}`,
        `${tr('loans.statusPartiallyPaid')}: ${report.statusCounts.partially_paid}`,
        `${tr('loans.statusCompleted')}: ${report.statusCounts.completed}`,
        `${tr('loans.statusOverdue')}: ${report.statusCounts.overdue}`,
      ].join(' · '),
    )}</p>
    ${
      report.rows.length === 0
        ? `<p class="empty">${escapeHtml(tr('reports.noResults'))}</p>`
        : `<table>
            <thead>
              <tr>
                <th>${escapeHtml(tr('reports.loanColumns.person'))}</th>
                <th>${escapeHtml(tr('reports.columns.type'))}</th>
                <th class="num">${escapeHtml(tr('loans.principal'))}</th>
                <th class="num">${escapeHtml(tr('loans.paid'))}</th>
                <th class="num">${escapeHtml(tr('loans.remaining'))}</th>
                <th class="num">${escapeHtml(tr('reports.columns.progress'))}</th>
                <th>${escapeHtml(tr('reports.columns.status'))}</th>
                <th class="num">${escapeHtml(tr('reports.paidInPeriod'))}</th>
                <th>${escapeHtml(tr('loans.loanDate'))}</th>
                <th>${escapeHtml(tr('loans.dueDate'))}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>`
    }
    ${reportFooter(locale)}`;

  return {
    fileName: `${slug(tr('reports.loansReport'))}-${toDateKey(new Date())}.pdf`,
    html: htmlShell({ title: tr('reports.loansReport'), locale, body }),
  };
}

/** Single-loan statement PDF. */
export function loanStatementDocument(
  statement: LoanStatement,
  locale: SupportedLocale,
): ReportDocument {
  const tr = translator(locale);
  const { loan } = statement;
  const isLent = loan.type === 'lent';

  const rowsHtml = statement.repayments
    .map(
      (payment) => `<tr>
        <td>${escapeHtml(formatDate(payment.payment_date, locale, 'MMM dd, yyyy'))}</td>
        <td class="num">${money(payment.amount_cents, loan.currency, locale)}</td>
        <td>${escapeHtml(payment.description ?? '—')}</td>
      </tr>`,
    )
    .join('');

  const body = `
    ${reportHeader(
      `${tr('reports.loanStatement')} — ${loan.contact_name}`,
      isLent ? tr('loans.lent') : tr('loans.borrowed'),
      locale,
    )}
    ${filtersHtml(statement.filters, statement.range, locale)}
    ${summaryCards([
      {
        label: tr('reports.loanSummary'),
        rows: [
          [tr('loans.principal'), money(loan.principal_cents, loan.currency, locale)],
          [tr('loans.paid'), money(loan.paid_cents, loan.currency, locale)],
          [tr('loans.remaining'), money(statement.remaining_cents, loan.currency, locale)],
          [tr('reports.columns.progress'), `${Math.round(statement.progress * 100)}%`],
          [tr('reports.columns.status'), statusLabel(statement.status, locale)],
          [tr('accounts.currency'), loan.currency],
        ],
      },
      {
        label: tr('reports.periodTotals'),
        rows: [
          [tr('reports.paidInPeriod'), money(statement.paid_in_range_cents, loan.currency, locale)],
          [tr('reports.repaymentCount'), String(statement.repayments.length)],
          [tr('loans.loanDate'), formatDate(loan.loan_date, locale, 'MMM dd, yyyy')],
          [
            tr('loans.dueDate'),
            loan.due_date ? formatDate(loan.due_date, locale, 'MMM dd, yyyy') : '—',
          ],
        ],
      },
    ])}
    ${loan.description ? `<p class="muted">${escapeHtml(loan.description)}</p>` : ''}
    ${
      statement.repayments.length === 0
        ? `<p class="empty">${escapeHtml(tr('loans.noPayments'))}</p>`
        : `<table>
            <thead>
              <tr>
                <th>${escapeHtml(tr('reports.columns.date'))}</th>
                <th class="num">${escapeHtml(tr('reports.columns.amount'))}</th>
                <th>${escapeHtml(tr('reports.columns.description'))}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr>
                <td colspan="2">${escapeHtml(tr('reports.paidInPeriod'))}</td>
                <td class="num strong">${money(
                  statement.paid_in_range_cents,
                  loan.currency,
                  locale,
                )}</td>
              </tr>
            </tfoot>
          </table>`
    }
    ${reportFooter(locale)}`;

  return {
    fileName: `${slug(loan.contact_name)}-${slug(tr('reports.loanStatement'))}-${toDateKey(
      new Date(),
    )}.pdf`,
    html: htmlShell({ title: `${tr('reports.loanStatement')} — ${loan.contact_name}`, locale, body }),
  };
}

/**
 * Report service — a thin namespace over the builders above so screens can call
 * `ReportService.accountReport(...)` and keep the logic out of the UI layer.
 */
export class ReportService {
  static accountReport = buildAccountReport;
  static accountStatement = buildAccountStatement;
  static loanReport = buildLoanReport;
  static loanStatement = buildLoanStatement;

  static accountReportDocument = accountReportDocument;
  static accountStatementDocument = accountStatementDocument;
  static loanReportDocument = loanReportDocument;
  static loanStatementDocument = loanStatementDocument;
}

// ── Internal helpers ─────────────────────────────────────────

function sortByCurrency<T extends { currency: string }>(map: Map<string, T>): T[] {
  return [...map.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

/** Bind i18next to the report language so labels match the rest of the app. */
function translator(locale: SupportedLocale): (key: string) => string {
  const t = i18n.getFixedT(locale);
  return (key: string) => String(t(key));
}

/** `1234` cents in `AFN` → formatted currency string (locale aware). */
function money(cents: number, currency: string, locale: SupportedLocale): string {
  return formatCurrency(cents, currency, locale);
}

/** Signed money with an explicit + / − prefix. */
function signedMoney(cents: number, currency: string, locale: SupportedLocale): string {
  if (cents === 0) return money(0, currency, locale);
  return `${cents > 0 ? '+' : '−'}${money(Math.abs(cents), currency, locale)}`;
}

function signedClass(cents: number): string {
  if (cents === 0) return '';
  return cents > 0 ? 'pos' : 'neg';
}

function statusLabel(status: LoanStatus, locale: SupportedLocale): string {
  const tr = translator(locale);
  switch (status) {
    case 'completed':
      return tr('loans.statusCompleted');
    case 'partially_paid':
      return tr('loans.statusPartiallyPaid');
    case 'overdue':
      return tr('loans.statusOverdue');
    default:
      return tr('loans.statusActive');
  }
}

function statusBadge(status: LoanStatus, locale: SupportedLocale): string {
  const tone: Record<LoanStatus, string> = {
    active: 'blue',
    partially_paid: 'amber',
    completed: 'green',
    overdue: 'red',
  };
  return `<span class="badge ${tone[status]}">${escapeHtml(statusLabel(status, locale))}</span>`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slug(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'report'
  );
}

function htmlShell(opts: { title: string; locale: SupportedLocale; body: string }): string {
  const rtl = opts.locale === 'fa-AF' || opts.locale === 'ps-AF';
  return `<!DOCTYPE html>
<html dir="${rtl ? 'rtl' : 'ltr'}" lang="${opts.locale}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(opts.title)}</title>
<style>${REPORT_CSS}</style>
</head>
<body>
${opts.body}
</body>
</html>`;
}

function reportHeader(title: string, subtitle: string, locale: SupportedLocale): string {
  const tr = translator(locale);
  const generated = formatDate(new Date(), locale, 'MMM dd, yyyy · HH:mm');
  return `<header class="report-header">
    <div class="brand">${escapeHtml(tr('tabs.report'))}</div>
    <h1>${escapeHtml(title)}</h1>
    <div class="subtitle">${escapeHtml(subtitle)}</div>
    <div class="meta">${escapeHtml(tr('reports.generatedOn'))}: ${escapeHtml(generated)}</div>
  </header>`;
}

/** The chip row that documents which filters produced this document. */
function filtersHtml(
  filters: ReportFilters,
  range: DateRange | null,
  locale: SupportedLocale,
): string {
  const tr = translator(locale);
  const chips: string[] = [];

  if (range) {
    chips.push(
      `${tr('reports.period')}: ${formatDate(range.start, locale, 'MMM dd, yyyy')} → ${formatDate(
        range.end,
        locale,
        'MMM dd, yyyy',
      )}`,
    );
  }
  if (filters.search.trim()) {
    chips.push(`${tr('reports.search')}: ${filters.search.trim()}`);
  }
  if (filters.type !== ANY) {
    chips.push(`${tr('reports.columns.type')}: ${filterTypeLabel(filters.type, locale)}`);
  }
  if (filters.status !== ANY) {
    chips.push(`${tr('reports.columns.status')}: ${filterStatusLabel(filters.status, locale)}`);
  }
  if (filters.currency !== ANY) {
    chips.push(`${tr('reports.columns.currency')}: ${filters.currency}`);
  }

  const list =
    chips.length === 0
      ? `<div class="chip">${escapeHtml(tr('reports.allTime'))}</div>`
      : chips.map((chip) => `<div class="chip">${escapeHtml(chip)}</div>`).join('');

  return `<section class="filters">
    <div class="filters-title">${escapeHtml(tr('reports.appliedFilters'))}</div>
    ${list}
  </section>`;
}

function filterTypeLabel(type: string, locale: SupportedLocale): string {
  const tr = translator(locale);
  if (type === 'lent') return tr('loans.lent');
  if (type === 'borrowed') return tr('loans.borrowed');
  return tr(`accounts.types.${type}`);
}

function filterStatusLabel(status: string, locale: SupportedLocale): string {
  const tr = translator(locale);
  if (status === 'active') return tr('reports.accountStatus.active');
  if (status === 'archived') return tr('reports.accountStatus.archived');
  return statusLabel(status as LoanStatus, locale);
}

/** Plain (pre-escape) label/value pairs are escaped here, so callers pass raw text. */
function summaryCards(cards: { label: string; rows: [string, string][] }[]): string {
  if (cards.length === 0) return '';
  return `<section class="summary-grid">${cards
    .map(
      (card) => `<div class="summary-card">
        <div class="label">${escapeHtml(card.label)}</div>
        ${card.rows
          .map(
            ([label, value]) =>
              `<div class="row"><span>${escapeHtml(label)}</span><span class="strong">${escapeHtml(
                value,
              )}</span></div>`,
          )
          .join('')}
      </div>`,
    )
    .join('')}</section>`;
}

function reportFooter(locale: SupportedLocale): string {
  const tr = translator(locale);
  return `<footer class="footer">${escapeHtml(tr('reports.footerNote'))}</footer>`;
}

const REPORT_CSS = `
  * { box-sizing: border-box; }
  @page { margin: 14mm; }
  body {
    font-family: -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Naskh Arabic", sans-serif;
    margin: 0;
    padding: 20px;
    color: #111827;
    font-size: 12px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .report-header { border-bottom: 2px solid #2563EB; padding-bottom: 12px; margin-bottom: 16px; }
  .brand { color: #2563EB; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; }
  h1 { font-size: 22px; margin: 6px 0 2px; }
  .subtitle { color: #6B7280; font-size: 13px; }
  .meta { color: #9CA3AF; font-size: 11px; margin-top: 6px; }
  .filters { background: #F3F4F6; border-radius: 8px; padding: 10px 12px; margin-bottom: 16px; }
  .filters-title { font-size: 10px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; color: #6B7280; margin-bottom: 6px; }
  .chip { display: inline-block; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 999px; padding: 3px 10px; margin: 0 6px 6px 0; font-size: 11px; }
  .summary-grid { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
  .summary-card { flex: 1 1 30%; min-width: 150px; border: 1px solid #E5E7EB; border-radius: 8px; padding: 10px 12px; }
  .summary-card .label { font-size: 10px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; color: #6B7280; margin-bottom: 6px; }
  .summary-card .row { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th { background: #F9FAFB; text-align: start; font-size: 10px; text-transform: uppercase; letter-spacing: 0.4px; color: #6B7280; padding: 8px; border-bottom: 1px solid #E5E7EB; }
  td { padding: 8px; border-bottom: 1px solid #F3F4F6; vertical-align: top; }
  td.num, th.num { text-align: end; font-variant-numeric: tabular-nums; }
  tfoot td { font-weight: 700; background: #F9FAFB; border-top: 1px solid #E5E7EB; }
  .strong { font-weight: 700; }
  .muted { color: #6B7280; }
  .pos { color: #16A34A; }
  .neg { color: #DC2626; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; }
  .badge.green { background: #DCFCE7; color: #166534; }
  .badge.amber { background: #FEF3C7; color: #92400E; }
  .badge.red { background: #FEE2E2; color: #991B1B; }
  .badge.blue { background: #DBEAFE; color: #1E40AF; }
  .empty { text-align: center; color: #6B7280; border: 1px dashed #E5E7EB; border-radius: 8px; padding: 24px; }
  .footer { margin-top: 20px; border-top: 1px solid #E5E7EB; padding-top: 8px; color: #9CA3AF; font-size: 10px; text-align: center; }
  @media print { body { padding: 0; } }
`;
