import * as SQLite from 'expo-sqlite';
import { CREATE_TABLE_STATEMENTS, DATABASE_VERSION, TABLES, type TableName } from './schema';
import type { UUID, SyncStatus } from '@/types';
import { createUuid } from '@/utils/uuid';

const DB_NAME = 'dailywork.db';

/**
 * Default categories created per user on first transaction.
 * These provide a baseline set of income/expense categories.
 */
const DEFAULT_CATEGORIES = [
  { name: 'Uncategorized', icon: 'tag', color: '#6B7280', type: 'expense', sort_order: 0 },
  { name: 'Food & Dining', icon: 'restaurant-outline', color: '#F97316', type: 'expense', sort_order: 1 },
  { name: 'Transportation', icon: 'car-outline', color: '#3B82F6', type: 'expense', sort_order: 2 },
  { name: 'Housing', icon: 'home-outline', color: '#8B5CF6', type: 'expense', sort_order: 3 },
  { name: 'Utilities', icon: 'flash-outline', color: '#EF4444', type: 'expense', sort_order: 4 },
  { name: 'Healthcare', icon: 'medical-outline', color: '#10B981', type: 'expense', sort_order: 5 },
  { name: 'Education', icon: 'school-outline', color: '#06B6D4', type: 'expense', sort_order: 6 },
  { name: 'Shopping', icon: 'bag-outline', color: '#EC4899', type: 'expense', sort_order: 7 },
  { name: 'Salary', icon: 'briefcase-outline', color: '#22C55E', type: 'income', sort_order: 10 },
  { name: 'Business', icon: 'trending-up-outline', color: '#14B8A6', type: 'income', sort_order: 11 },
  { name: 'Investment', icon: 'pie-chart-outline', color: '#6366F1', type: 'income', sort_order: 12 },
  { name: 'Gift', icon: 'gift-outline', color: '#F59E0B', type: 'income', sort_order: 13 },
  { name: 'Other Income', icon: 'cash-outline', color: '#10B981', type: 'income', sort_order: 14 },
] as const;

/**
 * Default currencies — USD is always the base with rate = 1.
 */
const DEFAULT_CURRENCIES = [
  { code: 'USD', name: 'US Dollar', symbol: '$', rate: 1.0, is_base: true },
  { code: 'AFN', name: 'Afghan Afghani', symbol: '؋', rate: 70.0, is_base: false },
] as const;

const DEFAULT_ACCOUNTS = [
  { name: 'AFN Cash', currency: 'AFN', sort_order: 0 },
  { name: 'USD Cash', currency: 'USD', sort_order: 1 },
] as const;

/**
 * Ensure default currencies exist for a user.
 * Safe to call multiple times — only inserts if no currencies exist.
 * USD is always created as the base currency with rate = 1.
 */
export async function ensureDefaultCurrencies(userId: UUID): Promise<void> {
  const database = await getDatabase();
  const now = new Date().toISOString();
  for (const cur of DEFAULT_CURRENCIES) {
    const currencyExists = await database.getFirstAsync<{ id: string }>(
      `SELECT id FROM ${TABLES.CURRENCIES} WHERE user_id = ? AND code = ? AND deleted_at IS NULL LIMIT 1`,
      [userId, cur.code],
    );
    if (currencyExists) continue;

    await database.runAsync(
      `INSERT INTO ${TABLES.CURRENCIES} (id, user_id, code, name, symbol, rate, is_active, is_base, created_at, updated_at, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      [createUuid(), userId, cur.code, cur.name, cur.symbol, cur.rate, cur.is_base ? 1 : 0, now, now, 'local'],
    );
  }
}

/**
 * Ensure each new user starts with one cash account per default currency.
 * Existing accounts are preserved and never duplicated.
 */
export async function ensureDefaultAccounts(userId: UUID): Promise<void> {
  const database = await getDatabase();
  const now = new Date().toISOString();

  for (const account of DEFAULT_ACCOUNTS) {
    const existing = await database.getFirstAsync<{ id: string }>(
      `SELECT id FROM ${TABLES.ACCOUNTS}
       WHERE user_id = ? AND currency = ? AND deleted_at IS NULL
       ORDER BY created_at ASC LIMIT 1`,
      [userId, account.currency],
    );
    if (existing) continue;

    await database.runAsync(
      `INSERT INTO ${TABLES.ACCOUNTS}
       (id, user_id, name, type, currency, balance_cents, icon, sort_order, is_active, created_at, updated_at, sync_status)
       VALUES (?, ?, ?, 'cash', ?, 0, 'wallet-outline', ?, 1, ?, ?, 'local')`,
      [createUuid(), userId, account.name, account.currency, account.sort_order, now, now],
    );
  }
}

/**
 * Ensure default categories exist for a user.
 * Safe to call multiple times — only inserts if no categories exist.
 */
export async function ensureDefaultCategories(userId: UUID): Promise<void> {
  const database = await getDatabase();
  const existing = await database.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM ${TABLES.CATEGORIES} WHERE user_id = ? AND deleted_at IS NULL`,
    [userId],
  );
  if (existing && existing.cnt > 0) return;

  const now = new Date().toISOString();
  for (const cat of DEFAULT_CATEGORIES) {
    await database.runAsync(
      `INSERT INTO ${TABLES.CATEGORIES} (id, user_id, name, icon, color, type, sort_order, created_at, updated_at, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [createUuid(), userId, cat.name, cat.icon, cat.color, cat.type, cat.sort_order, now, now, 'local'],
    );
  }
}

/**
 * Hard-delete every row the user owns across all data tables.
 * Used by "Reset all data": the user's sign-in identity is untouched,
 * only their financial records are erased.
 * Rows are removed individually (not with DELETE ... WHERE user_id) so the
 * result is identical whether or not foreign_keys PRAGMA is currently on.
 * Rows owned by other users are never touched.
 *
 * @returns A map of table name → number of rows removed.
 */
export async function deleteAllUserData(userId: UUID): Promise<Record<string, number>> {
  const database = await getDatabase();
  const counts: Record<string, number> = {};

  // Reminders first: their notifications must be cancelled outside the DB,
  // but their rows reference nothing else.
  const wipeOrder: TableName[] = [
    TABLES.REMINDERS,
    TABLES.LOAN_PAYMENTS,
    TABLES.TRANSACTIONS,
    TABLES.LOANS,
    TABLES.PEOPLE,
    TABLES.ACCOUNTS,
    TABLES.CATEGORIES,
    TABLES.CURRENCIES,
  ];

  for (const tableName of wipeOrder) {
    const result = await database.runAsync(
      `DELETE FROM ${tableName} WHERE user_id = ?`,
      [userId],
    );
    counts[tableName] = result.changes;
  }

  return counts;
}

let db: SQLite.SQLiteDatabase | null = null;
let dbInitialization: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Get or create the database connection.
 * Returns a singleton instance.
 */
export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (db) {
    return db;
  }

  if (dbInitialization) {
    return dbInitialization;
  }

  dbInitialization = (async () => {
    const database = await SQLite.openDatabaseAsync(DB_NAME);
    await initializeDatabase(database);
    db = database;
    return database;
  })();

  try {
    return await dbInitialization;
  } catch (error) {
    dbInitialization = null;
    throw error;
  }
}

/**
 * Initialize the database schema.
 * Creates all tables if they don't exist and handles migrations.
 */
async function initializeDatabase(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync('PRAGMA journal_mode = WAL;');

  // Check current version
  const result = await database.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version;',
  );
  const currentVersion = result?.user_version ?? 0;

  if (currentVersion < DATABASE_VERSION) {
    await runMigrations(database, currentVersion);
    await database.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);
  }
}

/**
 * Run database migrations.
 * Add new migrations here as the schema evolves.
 */
async function runMigrations(
  database: SQLite.SQLiteDatabase,
  fromVersion: number,
): Promise<void> {
  if (fromVersion < 1) {
    // Initial schema: create all tables
    for (const tableName of Object.values(TABLES)) {
      const sql = CREATE_TABLE_STATEMENTS[tableName];
      if (sql) {
        // Split by semicolons and execute each statement
        const statements = sql
          .split(';')
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
        for (const statement of statements) {
          await database.execAsync(`${statement};`);
        }
      }
    }
  }

  if (fromVersion < 2) {
    // Migration 2: add loan_payments table
    const sql = CREATE_TABLE_STATEMENTS[TABLES.LOAN_PAYMENTS];
    if (sql) {
      const statements = sql
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      for (const statement of statements) {
        await database.execAsync(`${statement};`);
      }
    }
  }

  if (fromVersion < 3) {
    // Migration 3: add reminders table
    const sql = CREATE_TABLE_STATEMENTS[TABLES.REMINDERS];
    if (sql) {
      const statements = sql
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      for (const statement of statements) {
        await database.execAsync(`${statement};`);
      }
    }
  }

  if (fromVersion < 4) {
    // Migration 4: add currencies table
    const sql = CREATE_TABLE_STATEMENTS[TABLES.CURRENCIES];
    if (sql) {
      const statements = sql
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      for (const statement of statements) {
        await database.execAsync(`${statement};`);
      }
    }
  }

  if (fromVersion < 7) {
    // Remove the local People feature while preserving existing loan contacts.
    await database.execAsync('DROP TABLE IF EXISTS person_ledger_entries;');
    await database.execAsync('DROP TABLE IF EXISTS person_currency_accounts;');
    await database.execAsync('DROP TABLE IF EXISTS people;');
  }

  if (fromVersion < 8) {
    // Reintroduce People as loan profiles: group loans by person.
    const peopleSql = CREATE_TABLE_STATEMENTS[TABLES.PEOPLE];
    if (peopleSql) {
      const statements = peopleSql
        .split(';')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      for (const statement of statements) {
        await database.execAsync(`${statement};`);
      }
    }

    // Add person_id to loans if missing (SQLite cannot ADD COLUMN with FK,
    // so the column is added as plain TEXT; integrity is enforced in code).
    const loanCols = await database.getAllAsync<{ name: string }>(
      `PRAGMA table_info(${TABLES.LOANS});`,
    );
    if (!loanCols.some((c) => c.name === 'person_id')) {
      await database.execAsync(`ALTER TABLE ${TABLES.LOANS} ADD COLUMN person_id TEXT;`);
    }
    await database.execAsync(
      `CREATE INDEX IF NOT EXISTS idx_loans_person_id ON ${TABLES.LOANS}(person_id);`,
    );

    // Backfill: one person profile per distinct contact (name + phone).
    const loanRows = await database.getAllAsync<{
      id: string;
      user_id: string;
      contact_name: string;
      contact_phone: string | null;
    }>(
      `SELECT id, user_id, contact_name, contact_phone FROM ${TABLES.LOANS} WHERE deleted_at IS NULL`,
    );

    const personKeyByUser = new Map<string, Map<string, string>>();
    const nowIso = new Date().toISOString();

    for (const loan of loanRows) {
      const name = (loan.contact_name ?? '').trim();
      if (!name) continue;
      const phone = (loan.contact_phone ?? '').trim();
      const key = `${name.toLowerCase()}|${phone.toLowerCase()}`;

      let userMap = personKeyByUser.get(loan.user_id);
      if (!userMap) {
        userMap = new Map();
        personKeyByUser.set(loan.user_id, userMap);
      }

      let personId = userMap.get(key);
      if (!personId) {
        personId = createUuid();
        userMap.set(key, personId);
        await database.runAsync(
          `INSERT INTO ${TABLES.PEOPLE} (id, user_id, name, phone, notes, created_at, updated_at, deleted_at, sync_status)
           VALUES (?, ?, ?, ?, NULL, ?, ?, NULL, 'local')`,
          [personId, loan.user_id, name, phone || null, nowIso, nowIso],
        );
      }

      await database.runAsync(
        `UPDATE ${TABLES.LOANS} SET person_id = ? WHERE id = ?`,
        [personId, loan.id],
      );
    }
  }

  if (fromVersion < 9) {
    // Migration 9: profile photo, stored inline as a data URI so it can never
    // be lost with a cleared cache and needs no file storage permissions.
    const profileCols = await database.getAllAsync<{ name: string }>(
      `PRAGMA table_info(${TABLES.PROFILES});`,
    );
    if (!profileCols.some((c) => c.name === 'avatar')) {
      await database.execAsync(`ALTER TABLE ${TABLES.PROFILES} ADD COLUMN avatar TEXT;`);
    }
  }
}

/**
 * Close the database connection.
 * Call this when the app is shutting down.
 */
export async function closeDatabase(): Promise<void> {
  if (dbInitialization && !db) {
    await dbInitialization;
  }

  if (db) {
    await db.closeAsync();
    db = null;
  }
  dbInitialization = null;
}

/**
 * Generic helper to insert a row into any table.
 */
export async function insertRow(
  tableName: TableName,
  data: Record<string, unknown>,
): Promise<void> {
  const database = await getDatabase();
  const columns = Object.keys(data);
  const placeholders = columns.map(() => '?').join(', ');
  const values = Object.values(data);

  await database.runAsync(
    `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`,
    values as (string | number | null)[],
  );
}

/**
 * Generic helper to update a row by ID.
 */
export async function updateRow(
  tableName: TableName,
  id: UUID,
  data: Record<string, unknown>,
): Promise<void> {
  const database = await getDatabase();
  const columns = Object.keys(data);
  if (columns.length === 0) return;

  const setClause = columns.map((col) => `${col} = ?`).join(', ');
  const values = [...Object.values(data), id];

  await database.runAsync(
    `UPDATE ${tableName} SET ${setClause} WHERE id = ?`,
    values as (string | number | null)[],
  );
}

/**
 * Generic helper to soft-delete a row by setting deleted_at.
 */
export async function softDeleteRow(
  tableName: TableName,
  id: UUID,
): Promise<void> {
  const database = await getDatabase();
  const now = new Date().toISOString();
  await database.runAsync(
    `UPDATE ${tableName} SET deleted_at = ?, sync_status = ?, updated_at = ? WHERE id = ?`,
    [now, 'pending_delete', now, id],
  );
}

/**
 * Generic helper to query rows with optional conditions.
 */
export async function queryRows<T extends object>(
  tableName: TableName,
  options?: {
    where?: string;
    params?: (string | number | null)[];
    orderBy?: string;
    limit?: number;
  },
): Promise<T[]> {
  const database = await getDatabase();
  let sql = `SELECT * FROM ${tableName} WHERE deleted_at IS NULL`;

  if (options?.where) {
    sql += ` AND ${options.where}`;
  }

  sql += ` ORDER BY ${options?.orderBy ?? 'created_at DESC'}`;

  if (options?.limit) {
    sql += ` LIMIT ${options.limit}`;
  }

  return database.getAllAsync<T>(sql, options?.params ?? []);
}

/**
 * Get all records with a given sync status (for sync engine).
 */
export async function getRecordsBySyncStatus<T extends object>(
  tableName: TableName,
  syncStatus: SyncStatus,
): Promise<T[]> {
  const database = await getDatabase();
  return database.getAllAsync<T>(
    `SELECT * FROM ${tableName} WHERE sync_status = ? AND deleted_at IS NULL`,
    [syncStatus],
  );
}
