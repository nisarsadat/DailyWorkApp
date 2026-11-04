import { type UUID, type BaseEntity, type ISODateTime } from '@/types';

/**
 * Language codes supported by the application.
 */
export type SupportedLocale = 'en' | 'fa-AF' | 'ps-AF';

/**
 * Theme mode preference.
 */
export type ThemeMode = 'light' | 'dark' | 'system';

/**
 * User profile — extends Supabase Auth user with app-specific fields.
 * Represents the authenticated user and their preferences.
 */
export interface UserProfile extends BaseEntity {
  /** Display name */
  display_name: string;
  /** Email address */
  email: string;
  /** Profile photo as a data URI (null when the user has not set one) */
  avatar: string | null;
  /** Selected language */
  locale: SupportedLocale;
  /** Theme preference */
  theme_mode: ThemeMode;
  /** Whether biometric lock is enabled */
  biometric_lock_enabled: boolean;
}

/**
 * Financial account (e.g., bank account, cash, mobile wallet).
 */
export interface Account extends BaseEntity {
  /** Display name */
  name: string;
  /** Account type */
  type: AccountType;
  /** Currency code (e.g., AFN, USD) */
  currency: string;
  /** Current balance (stored as integer cents/smallest unit) */
  balance_cents: number;
  /** Optional icon identifier */
  icon: string | null;
  /** Sort order for display */
  sort_order: number;
  /** Whether this account is active */
  is_active: boolean;
}

export type AccountType = 'cash' | 'bank' | 'mobile_wallet' | 'savings' | 'other';

/**
 * Category for classifying transactions.
 */
export interface Category extends BaseEntity {
  /** Display name */
  name: string;
  /** Category icon identifier */
  icon: string;
  /** Category color hex */
  color: string;
  /** Parent category ID for subcategories */
  parent_id: UUID | null;
  /** Category type */
  type: CategoryType;
  /** Sort order for display */
  sort_order: number;
}

export type CategoryType = 'income' | 'expense' | 'transfer' | 'loan';

/**
 * A financial transaction (income, expense, or transfer).
 */
export interface Transaction extends BaseEntity {
  /** Transaction amount in cents/smallest currency unit */
  amount_cents: number;
  /** Transaction type */
  type: TransactionType;
  /** Reference to the account */
  account_id: UUID;
  /** Reference to the category (nullable for uncategorized transactions) */
  category_id: UUID | null;
  /** Optional description or note */
  description: string | null;
  /** Transaction date (may differ from created_at) */
  transaction_date: ISODateTime;
  /** For transfers: the destination account */
  to_account_id: UUID | null;
  /** Associated loan ID, if this relates to a loan */
  loan_id: UUID | null;
  /** Optional receipt photo path */
  receipt_path: string | null;
}

export type TransactionType = 'income' | 'expense' | 'transfer';

/**
 * A person the user lends to or borrows from.
 * Acts as the profile that groups multiple loans into one running balance.
 */
export interface Person extends BaseEntity {
  /** Display name */
  name: string;
  /** Phone number */
  phone: string | null;
  /** Optional note (address, description, etc.) */
  notes: string | null;
}

/**
 * Loan record — tracks money lent to or borrowed from someone.
 */
export interface Loan extends BaseEntity {
  /** Contact involved */
  contact_name: string;
  /** Contact phone number */
  contact_phone: string | null;
  /** Linked person profile (groups loans into one balance) */
  person_id: UUID | null;
  /** Loan type */
  type: LoanType;
  /** Original amount in cents */
  principal_cents: number;
  /** Amount paid so far in cents */
  paid_cents: number;
  /** Interest rate percentage (0 for no interest) */
  interest_rate: number;
  /** Currency code */
  currency: string;
  /** Description or reason */
  description: string | null;
  /** Date the loan was given/taken */
  loan_date: ISODateTime;
  /** Expected repayment date */
  due_date: ISODateTime | null;
  /** Date fully repaid */
  completed_at: ISODateTime | null;
  /** Associated account ID */
  account_id: UUID | null;
}

export type LoanType = 'lent' | 'borrowed';

/** Derived loan status. */
export type LoanStatus = 'active' | 'partially_paid' | 'completed' | 'overdue';

/** Derived person balance summary used by the people list and profile. */
export interface PersonBalance {
  /** Signed balance in cents: + = they owe me, − = I owe them */
  balance_cents: number;
  /** Currency code this balance is computed in */
  currency: string;
  /** Total remaining from loans I gave them (positive direction) */
  lent_remaining_cents: number;
  /** Total remaining from loans I took from them (negative direction) */
  borrowed_remaining_cents: number;
  /** Number of open (not completed) loans */
  open_loans: number;
  /** Number of fully repaid loans */
  completed_loans: number;
  /** Total money ever lent (principal, before repayments) */
  total_lent_cents: number;
  /** Total money ever borrowed (principal, before repayments) */
  total_borrowed_cents: number;
  /** Total received back across lent loans */
  total_paid_back_cents: number;
  /** Total I have paid back across borrowed loans */
  total_returned_cents: number;
}

/** A single repayment against a loan. */
export interface LoanPayment extends BaseEntity {
  /** The loan this payment applies to */
  loan_id: UUID;
  /** Payment amount in cents */
  amount_cents: number;
  /** Date the payment was made */
  payment_date: ISODateTime;
  /** Account used for the payment */
  account_id: UUID | null;
  /** Optional note */
  description: string | null;
}

/**
 * A currency that the user has configured.
 * USD is the permanent base currency with rate = 1.
 */
export interface Currency extends BaseEntity {
  /** Currency code, e.g. USD, AFN, EUR */
  code: string;
  /** Currency display name, e.g. US Dollar */
  name: string;
  /** Currency symbol, e.g. $, ؋, € */
  symbol: string;
  /** Exchange rate relative to USD (1 USD = rate units of this currency) */
  rate: number;
  /** Whether this currency is active (appears in selectors) */
  is_active: boolean;
  /** Whether this is the base currency (always USD) */
  is_base: boolean;
}

/** Repeat option for reminders. */
export type ReminderRepeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

/** A reminder / task / activity. */
export interface Reminder extends BaseEntity {
  /** Reminder title */
  title: string;
  /** Optional description */
  description: string | null;
  /** Reminder date (YYYY-MM-DD) */
  reminder_date: ISODateTime;
  /** Optional time (HH:MM, 24h) */
  reminder_time: string | null;
  /** Whether to send a local notification */
  notification_enabled: boolean;
  /** Repeat pattern */
  repeat: ReminderRepeat;
  /** Whether the reminder is completed */
  is_completed: boolean;
  /** Date when completed (null if not completed) */
  completed_at: ISODateTime | null;
  /** Scheduled notification identifier (for cancellation) */
  notification_id: string | null;
}
