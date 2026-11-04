/**
 * SQLite table definitions.
 * These CREATE TABLE statements define the local offline database schema.
 *
 * All tables include sync metadata columns for offline-first architecture.
 * UUIDs are used as primary keys so records can be created offline.
 */

export const TABLES = {
  PROFILES: 'profiles',
  ACCOUNTS: 'accounts',
  CATEGORIES: 'categories',
  TRANSACTIONS: 'transactions',
  LOANS: 'loans',
  LOAN_PAYMENTS: 'loan_payments',
  REMINDERS: 'reminders',
  CURRENCIES: 'currencies',
  PEOPLE: 'people',
} as const;

export type TableName = (typeof TABLES)[keyof typeof TABLES];

/**
 * SQL statements to create each table.
 * Run these in order during database initialization.
 */
export const CREATE_TABLE_STATEMENTS: Record<TableName, string> = {
  [TABLES.PROFILES]: `
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      avatar TEXT,
      locale TEXT NOT NULL DEFAULT 'en',
      theme_mode TEXT NOT NULL DEFAULT 'system',
      biometric_lock_enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'local'
    );
  `,

  [TABLES.ACCOUNTS]: `
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'cash',
      currency TEXT NOT NULL DEFAULT 'AFN',
      balance_cents INTEGER NOT NULL DEFAULT 0,
      icon TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'local'
    );
    CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);
    CREATE INDEX IF NOT EXISTS idx_accounts_sync_status ON accounts(sync_status);
  `,

  [TABLES.CATEGORIES]: `
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'tag',
      color TEXT NOT NULL DEFAULT '#6B7280',
      parent_id TEXT,
      type TEXT NOT NULL DEFAULT 'expense',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'local',
      FOREIGN KEY (parent_id) REFERENCES categories(id)
    );
    CREATE INDEX IF NOT EXISTS idx_categories_user_id ON categories(user_id);
    CREATE INDEX IF NOT EXISTS idx_categories_type ON categories(type);
  `,

  [TABLES.TRANSACTIONS]: `
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      type TEXT NOT NULL,
      account_id TEXT NOT NULL,
      category_id TEXT,
      description TEXT,
      transaction_date TEXT NOT NULL,
      to_account_id TEXT,
      loan_id TEXT,
      receipt_path TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'local',
      FOREIGN KEY (account_id) REFERENCES accounts(id),
      FOREIGN KEY (category_id) REFERENCES categories(id),
      FOREIGN KEY (loan_id) REFERENCES loans(id)
    );
    CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_account_id ON transactions(account_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date);
    CREATE INDEX IF NOT EXISTS idx_transactions_sync_status ON transactions(sync_status);
  `,

  [TABLES.LOANS]: `
    CREATE TABLE IF NOT EXISTS loans (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      contact_phone TEXT,
      person_id TEXT,
      type TEXT NOT NULL,
      principal_cents INTEGER NOT NULL,
      paid_cents INTEGER NOT NULL DEFAULT 0,
      interest_rate REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'AFN',
      description TEXT,
      loan_date TEXT NOT NULL,
      due_date TEXT,
      completed_at TEXT,
      account_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'local',
      FOREIGN KEY (account_id) REFERENCES accounts(id),
      FOREIGN KEY (person_id) REFERENCES people(id)
    );
    CREATE INDEX IF NOT EXISTS idx_loans_user_id ON loans(user_id);
    CREATE INDEX IF NOT EXISTS idx_loans_type ON loans(type);
    CREATE INDEX IF NOT EXISTS idx_loans_person_id ON loans(person_id);
    CREATE INDEX IF NOT EXISTS idx_loans_sync_status ON loans(sync_status);
  `,
  [TABLES.LOAN_PAYMENTS]: `
    CREATE TABLE IF NOT EXISTS loan_payments (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      loan_id TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      payment_date TEXT NOT NULL,
      account_id TEXT,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'local',
      FOREIGN KEY (loan_id) REFERENCES loans(id),
      FOREIGN KEY (account_id) REFERENCES accounts(id)
    );
    CREATE INDEX IF NOT EXISTS idx_loan_payments_user_id ON loan_payments(user_id);
    CREATE INDEX IF NOT EXISTS idx_loan_payments_loan_id ON loan_payments(loan_id);
  `,
  [TABLES.REMINDERS]: `
    CREATE TABLE IF NOT EXISTS reminders (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      reminder_date TEXT NOT NULL,
      reminder_time TEXT,
      notification_enabled INTEGER NOT NULL DEFAULT 1,
      repeat TEXT NOT NULL DEFAULT 'none',
      is_completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      notification_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'local'
    );
    CREATE INDEX IF NOT EXISTS idx_reminders_user_id ON reminders(user_id);
    CREATE INDEX IF NOT EXISTS idx_reminders_date ON reminders(reminder_date);
    CREATE INDEX IF NOT EXISTS idx_reminders_completed ON reminders(is_completed);
  `,
  [TABLES.CURRENCIES]: `
    CREATE TABLE IF NOT EXISTS currencies (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      symbol TEXT NOT NULL DEFAULT '',
      rate REAL NOT NULL DEFAULT 1.0,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_base INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'local'
    );
    CREATE INDEX IF NOT EXISTS idx_currencies_user_id ON currencies(user_id);
    CREATE INDEX IF NOT EXISTS idx_currencies_code ON currencies(user_id, code);
  `,
  [TABLES.PEOPLE]: `
    CREATE TABLE IF NOT EXISTS people (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'local'
    );
    CREATE INDEX IF NOT EXISTS idx_people_user_id ON people(user_id);
    CREATE INDEX IF NOT EXISTS idx_people_name ON people(user_id, name);
    CREATE INDEX IF NOT EXISTS idx_people_sync_status ON people(sync_status);
  `,
};

/**
 * Database version for migration tracking.
 */
export const DATABASE_VERSION = 9;
