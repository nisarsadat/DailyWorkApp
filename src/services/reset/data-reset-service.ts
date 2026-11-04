import { cloud, isCloudConfigured } from '@/config';
import {
  deleteAllUserData,
  TABLES,
  ensureDefaultCurrencies,
  ensureDefaultAccounts,
  ensureDefaultCategories,
} from '@/database';
import { CloudAuthService } from '@/services/auth';
import { ExpoNotificationService } from '@/services/notifications';
import type { UUID } from '@/types';
import { devLog, devError } from '@/utils/dev-logger';

/** Result summary for a completed data reset. */
export interface DataResetResult {
  /** Number of local rows hard-deleted, per table. */
  deletedCounts: Record<string, number>;
  /** Number of remote rows hard-deleted, per table. */
  remoteDeletedCounts: Record<string, number>;
  /** Whether the remote (Supabase) wipe succeeded. */
  remoteWiped: boolean;
  /** Error message when the remote wipe failed (local wipe still succeeded). */
  remoteError: string | null;
}

/** Outcome of the password check that gates a reset. */
export interface PasswordVerification {
  /** True when the password proved the account owner. */
  verified: boolean;
  /** Raw provider message when the check failed (null on success). */
  error: string | null;
  /** True when no password check was possible (Supabase not configured). */
  unverified: boolean;
}

/** Provider messages that mean "this password is simply wrong". */
const WRONG_PASSWORD_PATTERN = /invalid login credentials|invalid_grant|invalid password/i;

/**
 * True when a failed verification was a wrong password rather than a
 * transient problem (rate limit, unconfirmed email, offline, ...).
 */
export function isWrongPasswordError(error: string | null): boolean {
  return !!error && WRONG_PASSWORD_PATTERN.test(error);
}

// All user data tables wiped on reset (profiles is intentionally excluded).
const RESET_TABLES = [
  TABLES.REMINDERS,
  TABLES.LOAN_PAYMENTS,
  TABLES.TRANSACTIONS,
  TABLES.LOANS,
  TABLES.PEOPLE,
  TABLES.ACCOUNTS,
  TABLES.CATEGORIES,
  TABLES.CURRENCIES,
] as const;

/**
 * Detect the "table does not exist" errors PostgREST returns so a missing
 * table never blocks the rest of the wipe.
 */
function isMissingTableError(error: { code?: string; message?: string }): boolean {
  const message = (error.message ?? '').toLowerCase();
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    message.includes('does not exist') ||
    message.includes('could not find the table') ||
    message.includes('schema cache') ||
    message.includes('unknown table')
  );
}

/**
 * Service that permanently erases all of a user's data.
 *
 * Flow:
 * 1. `verifyPassword` — re-authenticates against Supabase so only the
 *    account owner can trigger the wipe.
 * 2. `resetAllData` — cancels scheduled reminder notifications, deletes every
 *    row the user owns in Supabase (hard DELETE, not soft), wipes the local
 *    SQLite tables, then reseeds default currencies/accounts/categories so
 *    the app starts from a clean baseline.
 *
 * The user's auth identity is never touched.
 */
export class DataResetService {
  private userId: UUID;
  private notifications: ExpoNotificationService;

  constructor(userId: UUID) {
    this.userId = userId;
    this.notifications = new ExpoNotificationService();
  }

  /**
   * Verify the user's password by re-authenticating.
   *
   * The caller decides what to do with a failure: `isWrongPasswordError`
   * separates "wrong password" from "could not check right now" (offline,
   * rate limit, unconfirmed email) so the UI never blames the user for a
   * problem the network caused.
   *
   * When Supabase is not configured (offline-only mode) there is nothing to
   * check against, so the password is accepted and `unverified` is set.
   */
  async verifyPassword(email: string, password: string): Promise<PasswordVerification> {
    if (!isCloudConfigured()) {
      return { verified: true, error: null, unverified: true };
    }

    try {
      await new CloudAuthService().reauthenticate(email, password);
      return { verified: true, error: null, unverified: false };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      devError('reset', 'Password verification failed', err);
      return { verified: false, error: message, unverified: false };
    }
  }

  /**
   * Wipe the user's rows in Supabase (hard DELETE) and prove that they are gone.
   *
   * Three things make this trustworthy:
   * - every table is attempted even if an earlier one fails, so one bad table
   *   cannot leave the rest of the account populated;
   * - tables that do not exist remotely (an environment that has not run every
   *   migration) are skipped instead of aborting the reset;
   * - each delete is counted and re-counted afterwards, because RLS silently
   *   filters rows out of a DELETE — without the second read a blocked delete
   *   looks like a success while the data stays in the cloud, ready to sync
   *   straight back onto this device.
   */
  private async wipeRemote(): Promise<{
    deletedCounts: Record<string, number>;
    failures: string[];
  }> {
    const deletedCounts: Record<string, number> = {};
    const failures: string[] = [];

    if (!isCloudConfigured()) return { deletedCounts, failures };

    for (const tableName of RESET_TABLES) {
      try {
        const ids = await cloud.deleteAll(tableName);
        deletedCounts[tableName] = ids.length;

        const remaining = await cloud.count(tableName, false);
        if (remaining > 0) {
          failures.push(`${tableName}: ${remaining} row(s) still in the cloud`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (isMissingTableError({ message })) {
          devLog('reset', `Skipping remote table "${tableName}" (not present in this project)`);
          continue;
        }
        failures.push(`${tableName}: ${message}`);
      }
    }

    return { deletedCounts, failures };
  }

  /** Wipe the local SQLite database and reseed defaults. */
  private async wipeLocal(): Promise<Record<string, number>> {
    await this.notifications.cancelAllNotifications();

    const counts = await deleteAllUserData(this.userId);

    // Bring the app back to the same clean state as a fresh sign-in.
    await ensureDefaultCurrencies(this.userId);
    await ensureDefaultAccounts(this.userId);
    await ensureDefaultCategories(this.userId);

    devLog('reset', 'Local data wiped and defaults reseeded');
    return counts;
  }

  /**
   * Run the full reset: remote wipe first, then local wipe + reseed.
   * The remote wipe is attempted once; if it fails the local reset still
   * completes and the error is surfaced in the result.
   */
  async resetAllData(): Promise<DataResetResult> {
    let remoteWiped = false;
    let remoteError: string | null = null;
    let remoteDeletedCounts: Record<string, number> = {};

    try {
      const remote = await this.wipeRemote();
      remoteDeletedCounts = remote.deletedCounts;
      if (remote.failures.length > 0) {
        remoteError = remote.failures.join('\n');
        devError('reset', `Remote wipe incomplete:\n${remoteError}`);
      } else {
        remoteWiped = true;
      }
    } catch (err) {
      remoteError = err instanceof Error ? err.message : String(err);
      devError('reset', 'Remote wipe failed', err);
    }

    try {
      const deletedCounts = await this.wipeLocal();
      return { deletedCounts, remoteDeletedCounts, remoteWiped, remoteError };
    } catch (err) {
      devError('reset', 'Local wipe failed', err);
      throw err;
    }
  }
}

export type { UUID };
