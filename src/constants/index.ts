/**
 * Application-wide constants.
 */

export const APP_NAME = 'DailyWorkApp';

export const APP_VERSION = '1.0.0';

/**
 * @deprecated Use CurrencyService and useActiveCurrencies hook instead.
 * Kept for backward compatibility during migration.
 */
export const CURRENCIES = [
  { code: 'AFN', name: 'Afghan Afghani', symbol: '؋' },
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨' },
  { code: 'IRR', name: 'Iranian Rial', symbol: '﷼' },
] as const;

/**
 * Default currency for new accounts.
 */
export const DEFAULT_CURRENCY = 'USD';

/**
 * Database configuration.
 */
export const DATABASE_CONFIG = {
  NAME: 'dailywork.db',
  VERSION: 1,
} as const;

/**
 * Storage keys for AsyncStorage.
 */
export const STORAGE_KEYS = {
  APP_STORE: 'app-store',
  USER_PREFERENCES: 'user-preferences',
} as const;

/**
 * Reminder repeat options.
 */
export const REMINDER_REPEAT_OPTIONS = [
  { value: 'none', labelKey: 'reminders.repeat.none' },
  { value: 'daily', labelKey: 'reminders.repeat.daily' },
  { value: 'weekly', labelKey: 'reminders.repeat.weekly' },
  { value: 'monthly', labelKey: 'reminders.repeat.monthly' },
] as const;

export function getRepeatLabel(repeat: string): string {
  const opt = REMINDER_REPEAT_OPTIONS.find((o) => o.value === repeat);
  return opt ? opt.labelKey : repeat;
}
