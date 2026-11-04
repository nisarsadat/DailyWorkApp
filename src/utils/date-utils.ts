import { format, formatDistanceToNow, isToday, isYesterday, parseISO } from 'date-fns';
import { enUS, faIR } from 'date-fns/locale';

/**
 * Map our locale codes to date-fns locale objects.
 */
const LOCALE_MAP = {
  en: enUS,
  'fa-AF': faIR,
  'ps-AF': faIR, // Pashto uses same calendar as Dari/Farsi
} as const;

type AppLocale = keyof typeof LOCALE_MAP;

/**
 * Format a date string for display.
 * Adapts format based on the selected locale.
 */
export function formatDate(
  dateString: string | Date,
  locale: AppLocale = 'en',
  formatStr?: string,
): string {
  const date = typeof dateString === 'string' ? parseISO(dateString) : dateString;
  const fnsLocale = LOCALE_MAP[locale];

  if (formatStr) {
    return format(date, formatStr, { locale: fnsLocale });
  }

  // Default format based on locale
  if (isToday(date)) {
    return locale === 'en' ? 'Today' : locale === 'fa-AF' ? 'امروز' : 'نن';
  }
  if (isYesterday(date)) {
    return locale === 'en' ? 'Yesterday' : locale === 'fa-AF' ? 'دیروز' : 'سترینۍ';
  }

  // For English: MM/dd/yyyy, for Dari/Pashto: dd/MM/yyyy (or Persian calendar in future)
  const defaultFormat = locale === 'en' ? 'MMM dd, yyyy' : 'MMM dd, yyyy';
  return format(date, defaultFormat, { locale: fnsLocale });
}

/**
 * Format a date as relative time (e.g., "3 hours ago").
 */
export function formatRelativeTime(
  dateString: string,
  locale: AppLocale = 'en',
): string {
  const date = parseISO(dateString);
  const fnsLocale = LOCALE_MAP[locale];
  return formatDistanceToNow(date, { addSuffix: true, locale: fnsLocale });
}

/**
 * Format currency cents to display string.
 * E.g., 123456 cents → "1,234.56 AFN"
 */
export function formatCurrency(
  cents: number,
  currency: string = 'AFN',
  locale: AppLocale = 'en',
): string {
  const amount = cents / 100;

  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'fa-AF', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Format a time (Date or HH:MM string) for display.
 */
export function formatTime(
  time: Date | string,
  locale: AppLocale = 'en',
): string {
  let date: Date;
  if (typeof time === 'string') {
    // Handle 'HH:MM' format
    const [h, m] = time.split(':').map(Number);
    date = new Date();
    date.setHours(h, m, 0, 0);
  } else {
    date = time;
  }

  const fnsLocale = LOCALE_MAP[locale];
  return format(date, 'HH:mm', { locale: fnsLocale });
}

/**
 * Format a number with locale-aware separators.
 */
export function formatNumber(
  value: number,
  locale: AppLocale = 'en',
): string {
  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'fa-AF').format(value);
}
