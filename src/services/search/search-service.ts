import { getDatabase, TABLES } from '@/database';
import { formatCurrency, formatDate } from '@/utils';
import type { UUID } from '@/types';
import type { SupportedLocale } from '@/models';

export type SearchResultType =
  | 'account'
  | 'transaction'
  | 'loan'
  | 'person'
  | 'reminder'
  | 'category'
  | 'currency';

/**
 * One hit from the global search. It carries everything the UI needs to draw a
 * row *and* to take the user to the right place: the route plus the params that
 * pre-filter or open the matching record.
 */
export interface SearchResult {
  /** Stable key: `${type}:${id}` */
  key: string;
  id: string;
  type: SearchResultType;
  title: string;
  subtitle?: string;
  /** Ionicons name for the row. */
  icon: string;
  /** Hex color for the row's icon bubble. */
  color?: string;
  /** Route to open when the row is tapped. */
  route: string;
  /** Params handed to the route (filter query or record id). */
  params?: Record<string, string>;
  /** Trailing label, usually a formatted amount or a date. */
  meta?: string;
}

/** How many rows of each kind are returned before the "show all" row takes over. */
const DEFAULT_LIMIT_PER_TYPE = 3;

/** Escape LIKE wildcards so a literal % or _ in a search term stays literal. */
function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Searches every table the user owns, locally and offline-first.
 *
 * The whole search runs against SQLite, so it works with no connection and
 * returns instantly. Each kind of record maps onto the screen that lists it,
 * so selecting a result both navigates *and* filters that screen.
 */
export class GlobalSearchService {
  private userId: UUID;
  private locale: SupportedLocale;

  constructor(userId: UUID, locale: SupportedLocale = 'en') {
    this.userId = userId;
    this.locale = locale;
  }

  async search(query: string, limitPerType = DEFAULT_LIMIT_PER_TYPE): Promise<SearchResult[]> {
    const term = query.trim();
    if (term.length < 1) return [];

    const pattern = `%${escapeLike(term)}%`;
    const database = await getDatabase();
    const results: SearchResult[] = [];

    // ── Accounts ───────────────────────────────────────────────
    const accounts = await database.getAllAsync<{
      id: string;
      name: string;
      currency: string;
      balance_cents: number;
      type: string;
    }>(
      `SELECT id, name, currency, balance_cents, type FROM ${TABLES.ACCOUNTS}
       WHERE user_id = ? AND deleted_at IS NULL AND name LIKE ? ESCAPE '\\'
       ORDER BY name ASC LIMIT ?`,
      [this.userId, pattern, limitPerType],
    );

    for (const account of accounts) {
      results.push({
        key: `account:${account.id}`,
        id: account.id,
        type: 'account',
        title: account.name,
        subtitle: account.currency,
        icon: 'wallet-outline',
        route: '/(modals)/account-detail',
        params: { accountId: account.id },
        meta: formatCurrency(account.balance_cents, account.currency, this.locale),
      });
    }

    // ── Transactions (description, category name, account name) ──
    const transactions = await database.getAllAsync<{
      id: string;
      description: string | null;
      amount_cents: number;
      type: string;
      transaction_date: string;
      account_currency: string | null;
      account_name: string | null;
      category_name: string | null;
    }>(
      `SELECT t.id, t.description, t.amount_cents, t.type, t.transaction_date,
              a.currency AS account_currency, a.name AS account_name, c.name AS category_name
       FROM ${TABLES.TRANSACTIONS} t
       LEFT JOIN ${TABLES.ACCOUNTS} a ON a.id = t.account_id
       LEFT JOIN ${TABLES.CATEGORIES} c ON c.id = t.category_id
       WHERE t.user_id = ? AND t.deleted_at IS NULL
         AND (t.description LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR a.name LIKE ? ESCAPE '\\')
       ORDER BY t.transaction_date DESC LIMIT ?`,
      [this.userId, pattern, pattern, pattern, limitPerType],
    );

    for (const tx of transactions) {
      const isIncome = tx.type === 'income';
      results.push({
        key: `transaction:${tx.id}`,
        id: tx.id,
        type: 'transaction',
        title: tx.description?.trim() || tx.category_name || tx.account_name || 'Transaction',
        subtitle: [tx.category_name, tx.account_name].filter(Boolean).join(' · '),
        icon: isIncome ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline',
        route: '/(modals)/transaction-detail',
        params: { transactionId: tx.id },
        meta: `${isIncome ? '+' : '-'}${formatCurrency(
          tx.amount_cents,
          tx.account_currency ?? 'USD',
          this.locale,
        )}`,
      });
    }

    // ── Loans ──────────────────────────────────────────────────
    const loans = await database.getAllAsync<{
      id: string;
      contact_name: string;
      description: string | null;
      principal_cents: number;
      currency: string;
      type: string;
    }>(
      `SELECT id, contact_name, description, principal_cents, currency, type FROM ${TABLES.LOANS}
       WHERE user_id = ? AND deleted_at IS NULL
         AND (contact_name LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')
       ORDER BY loan_date DESC LIMIT ?`,
      [this.userId, pattern, pattern, limitPerType],
    );

    for (const loan of loans) {
      results.push({
        key: `loan:${loan.id}`,
        id: loan.id,
        type: 'loan',
        title: loan.contact_name,
        subtitle: loan.description?.trim() || undefined,
        icon: loan.type === 'lent' ? 'trending-up-outline' : 'trending-down-outline',
        route: '/(modals)/loan-detail',
        params: { loanId: loan.id },
        meta: formatCurrency(loan.principal_cents, loan.currency, this.locale),
      });
    }

    // ── People ─────────────────────────────────────────────────
    const people = await database.getAllAsync<{
      id: string;
      name: string;
      phone: string | null;
      notes: string | null;
    }>(
      `SELECT id, name, phone, notes FROM ${TABLES.PEOPLE}
       WHERE user_id = ? AND deleted_at IS NULL
         AND (name LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' OR notes LIKE ? ESCAPE '\\')
       ORDER BY name ASC LIMIT ?`,
      [this.userId, pattern, pattern, pattern, limitPerType],
    );

    for (const person of people) {
      results.push({
        key: `person:${person.id}`,
        id: person.id,
        type: 'person',
        title: person.name,
        subtitle: person.phone ?? undefined,
        icon: 'person-outline',
        route: '/(modals)/person-profile',
        params: { personId: person.id },
      });
    }

    // ── Reminders ──────────────────────────────────────────────
    const reminders = await database.getAllAsync<{
      id: string;
      title: string;
      description: string | null;
      reminder_date: string;
      is_completed: number;
    }>(
      `SELECT id, title, description, reminder_date, is_completed FROM ${TABLES.REMINDERS}
       WHERE user_id = ? AND deleted_at IS NULL
         AND (title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')
       ORDER BY reminder_date DESC LIMIT ?`,
      [this.userId, pattern, pattern, limitPerType],
    );

    for (const reminder of reminders) {
      results.push({
        key: `reminder:${reminder.id}`,
        id: reminder.id,
        type: 'reminder',
        title: reminder.title,
        subtitle: reminder.description?.trim() || undefined,
        icon: reminder.is_completed ? 'checkmark-circle-outline' : 'notifications-outline',
        route: '/(modals)/edit-reminder',
        params: { id: reminder.id },
        meta: formatDate(reminder.reminder_date, this.locale),
      });
    }

    // ── Categories (filter the transactions list) ──────────────
    const categories = await database.getAllAsync<{
      id: string;
      name: string;
      type: string;
    }>(
      `SELECT id, name, type FROM ${TABLES.CATEGORIES}
       WHERE user_id = ? AND deleted_at IS NULL AND name LIKE ? ESCAPE '\\'
       ORDER BY name ASC LIMIT ?`,
      [this.userId, pattern, limitPerType],
    );

    for (const category of categories) {
      results.push({
        key: `category:${category.id}`,
        id: category.id,
        type: 'category',
        title: category.name,
        subtitle: category.type,
        icon: 'pricetag-outline',
        route: '/(main)/transactions',
        params: { categoryId: category.id },
      });
    }

    // ── Currencies ─────────────────────────────────────────────
    const currencies = await database.getAllAsync<{
      id: string;
      code: string;
      name: string;
      symbol: string;
      rate: number;
    }>(
      `SELECT id, code, name, symbol, rate FROM ${TABLES.CURRENCIES}
       WHERE user_id = ? AND deleted_at IS NULL
         AND (code LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')
       ORDER BY code ASC LIMIT ?`,
      [this.userId, pattern, pattern, limitPerType],
    );

    for (const currency of currencies) {
      results.push({
        key: `currency:${currency.id}`,
        id: currency.id,
        type: 'currency',
        title: `${currency.code} · ${currency.name}`,
        subtitle: currency.symbol || undefined,
        icon: 'cash-outline',
        route: '/(settings)',
        meta: `1 USD = ${currency.rate}`,
      });
    }

    return results;
  }

  /**
   * Counts of every kind, so the UI can offer "see all N accounts" style rows
   * that navigate to the matching screen filtered by the same term.
   */
  async counts(query: string): Promise<Record<SearchResultType, number>> {
    const term = query.trim();
    const empty: Record<SearchResultType, number> = {
      account: 0,
      transaction: 0,
      loan: 0,
      person: 0,
      reminder: 0,
      category: 0,
      currency: 0,
    };
    if (!term) return empty;

    const pattern = `%${escapeLike(term)}%`;
    const database = await getDatabase();

    /*
     * The aliases end in `_count` on purpose: `AS transaction` is a syntax
     * error in SQLite — TRANSACTION is a reserved keyword — and the failing
     * count query used to throw away the search results with it.
     */
    const row = await database.getFirstAsync<Record<string, number>>(
      `SELECT
        (SELECT COUNT(*) FROM ${TABLES.ACCOUNTS} WHERE user_id = ? AND deleted_at IS NULL AND name LIKE ? ESCAPE '\\') AS account_count,
        (SELECT COUNT(*) FROM ${TABLES.TRANSACTIONS} WHERE user_id = ? AND deleted_at IS NULL AND description LIKE ? ESCAPE '\\') AS transaction_count,
        (SELECT COUNT(*) FROM ${TABLES.LOANS} WHERE user_id = ? AND deleted_at IS NULL AND (contact_name LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')) AS loan_count,
        (SELECT COUNT(*) FROM ${TABLES.PEOPLE} WHERE user_id = ? AND deleted_at IS NULL AND (name LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\')) AS person_count,
        (SELECT COUNT(*) FROM ${TABLES.REMINDERS} WHERE user_id = ? AND deleted_at IS NULL AND (title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')) AS reminder_count,
        (SELECT COUNT(*) FROM ${TABLES.CATEGORIES} WHERE user_id = ? AND deleted_at IS NULL AND name LIKE ? ESCAPE '\\') AS category_count,
        (SELECT COUNT(*) FROM ${TABLES.CURRENCIES} WHERE user_id = ? AND deleted_at IS NULL AND (code LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')) AS currency_count
      `,
      [
        this.userId,
        pattern,
        this.userId,
        pattern,
        this.userId,
        pattern,
        pattern,
        this.userId,
        pattern,
        pattern,
        this.userId,
        pattern,
        pattern,
        this.userId,
        pattern,
        this.userId,
        pattern,
        pattern,
      ],
    );

    if (!row) return empty;
    return {
      account: Number(row.account_count ?? 0),
      transaction: Number(row.transaction_count ?? 0),
      loan: Number(row.loan_count ?? 0),
      person: Number(row.person_count ?? 0),
      reminder: Number(row.reminder_count ?? 0),
      category: Number(row.category_count ?? 0),
      currency: Number(row.currency_count ?? 0),
    };
  }
}
