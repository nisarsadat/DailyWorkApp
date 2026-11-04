import {
  endOfDay,
  endOfMonth,
  endOfWeek,
  endOfYear,
  isWithinInterval,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
} from 'date-fns';

/**
 * Quick date-range presets offered by every report.
 */
export type DateRangePreset =
  | 'all'
  | 'today'
  | 'week'
  | 'month'
  | 'lastMonth'
  | 'year'
  | 'custom';

/** Preset order shown in the filter bar. */
export const DATE_RANGE_PRESETS: readonly DateRangePreset[] = [
  'all',
  'today',
  'week',
  'month',
  'lastMonth',
  'year',
  'custom',
];

/** A resolved, inclusive date range. */
export interface DateRange {
  start: Date;
  end: Date;
}

/**
 * Turn a preset (plus the custom bounds) into a concrete range.
 * `null` means "no date restriction" — the report covers everything.
 */
export function resolveDateRange(
  preset: DateRangePreset,
  from?: string | null,
  to?: string | null,
): DateRange | null {
  const now = new Date();

  switch (preset) {
    case 'all':
      return null;
    case 'today':
      return { start: startOfDay(now), end: endOfDay(now) };
    case 'week':
      return {
        start: startOfWeek(now, { weekStartsOn: 1 }),
        end: endOfWeek(now, { weekStartsOn: 1 }),
      };
    case 'month':
      return { start: startOfMonth(now), end: endOfMonth(now) };
    case 'lastMonth': {
      const lastMonth = subMonths(now, 1);
      return { start: startOfMonth(lastMonth), end: endOfMonth(lastMonth) };
    }
    case 'year':
      return { start: startOfYear(now), end: endOfYear(now) };
    case 'custom': {
      const start = from ? startOfDay(parseISO(from)) : null;
      const end = to ? endOfDay(parseISO(to)) : null;
      if (!start && !end) return null;
      return { start: start ?? new Date(0), end: end ?? endOfDay(now) };
    }
  }
}

/** Local `YYYY-MM-DD` key for a date (avoids the UTC shift of `toISOString`). */
export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parse a `YYYY-MM-DD` key back into a local Date at the start of the day. */
export function fromDateKey(key: string): Date {
  return startOfDay(parseISO(key));
}

/** Is a record date inside the range? A `null` range matches everything. */
export function isDateInRange(
  value: string | Date | null | undefined,
  range: DateRange | null,
): boolean {
  if (!range) return true;
  if (!value) return false;
  const date = typeof value === 'string' ? parseISO(value) : value;
  if (Number.isNaN(date.getTime())) return false;
  return isWithinInterval(date, { start: range.start, end: range.end });
}

/** True when the record date is after the range end (used for "opening" figures). */
export function isAfterRange(
  value: string | Date | null | undefined,
  range: DateRange | null,
): boolean {
  if (!range || !value) return false;
  const date = typeof value === 'string' ? parseISO(value) : value;
  return date.getTime() > range.end.getTime();
}
