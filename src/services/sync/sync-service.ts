import { cloud, isCloudConfigured } from '@/config';
import { getDatabase } from '@/database';
import { TABLES } from '@/database';
import type { UUID } from '@/types';
import { devLog, devError } from '@/utils/dev-logger';

// ── Configuration ────────────────────────────────────────────

const SYNC_TABLES = [
  TABLES.CURRENCIES,
  TABLES.ACCOUNTS,
  TABLES.CATEGORIES,
  TABLES.TRANSACTIONS,
  TABLES.PEOPLE,
  TABLES.LOANS,
  TABLES.LOAN_PAYMENTS,
  TABLES.REMINDERS,
] as const;

type SyncTableName = (typeof SYNC_TABLES)[number];

// All columns that exist in every syncable table
const SYNC_COLUMNS = 'id, user_id, created_at, updated_at, deleted_at';

// Entity-specific data columns (everything except sync metadata)
const ENTITY_COLUMNS: Record<SyncTableName, string> = {
  [TABLES.CURRENCIES]: 'code, name, symbol, rate, is_active, is_base',
  [TABLES.ACCOUNTS]: 'name, type, currency, balance_cents, icon, sort_order, is_active',
  [TABLES.CATEGORIES]: 'name, icon, color, parent_id, type, sort_order',
  [TABLES.TRANSACTIONS]: 'amount_cents, type, account_id, category_id, description, transaction_date, to_account_id, loan_id, receipt_path',
  [TABLES.PEOPLE]: 'name, phone, notes',
  [TABLES.LOANS]: 'contact_name, contact_phone, person_id, type, principal_cents, paid_cents, interest_rate, currency, description, loan_date, due_date, completed_at, account_id',
  [TABLES.LOAN_PAYMENTS]: 'loan_id, amount_cents, payment_date, account_id, description',
  [TABLES.REMINDERS]: 'title, description, reminder_date, reminder_time, notification_enabled, repeat, is_completed, completed_at, notification_id',
};

// ── Sync Service ─────────────────────────────────────────────

export class SyncService {
  private userId: UUID;
  private isSyncing = false;

  constructor(userId: UUID) {
    this.userId = userId;
  }

  /**
   * Run a full sync cycle: push local changes, then pull remote changes.
   * Returns true if sync completed, false if skipped or failed.
   */
  async sync(): Promise<boolean> {
    if (!isCloudConfigured()) {
      devLog('sync', 'Cloud server not configured — skipping sync');
      return false;
    }

    if (this.isSyncing) {
      devLog('sync', 'Sync already in progress — skipping');
      return false;
    }

    this.isSyncing = true;

    try {
      // Push phase: send local pending changes to Neon
      for (const tableName of SYNC_TABLES) {
        await this.pushTable(tableName);
      }

      // Pull phase: fetch newer records from Neon into local
      for (const tableName of SYNC_TABLES) {
        await this.pullTable(tableName);
      }

      devLog('sync', 'Full sync cycle completed');
      return true;
    } catch (err) {
      devError('sync', 'Sync cycle failed', err);
      throw err;
    } finally {
      this.isSyncing = false;
    }
  }

  /** Check if a sync is currently running. */
  getIsSyncing(): boolean {
    return this.isSyncing;
  }

  // ── Push ──────────────────────────────────────────────────

  /**
   * Push all pending local records for a table to Neon.
   * Handles creates (sync_status=local), updates (sync_status=pending),
   * and soft-deletes (sync_status=pending_delete).
   */
  private async pushTable(tableName: SyncTableName): Promise<void> {
    const database = await getDatabase();

    // Push pending creates and updates
    const pendingRows = await database.getAllAsync<Record<string, unknown>>(
      `SELECT * FROM ${tableName} WHERE user_id = ? AND sync_status IN ('local', 'pending') AND deleted_at IS NULL`,
      [this.userId],
    );

    for (const row of pendingRows) {
      try {
        await this.pushRecord(tableName, row);
      } catch (err) {
        devError('sync', `Push failed for ${tableName} record ${row.id}`, err);
      }
    }

    // Push pending deletes
    const pendingDeletes = await database.getAllAsync<Record<string, unknown>>(
      `SELECT id FROM ${tableName} WHERE user_id = ? AND sync_status = 'pending_delete'`,
      [this.userId],
    );

    for (const row of pendingDeletes) {
      try {
        await this.pushDelete(tableName, row.id as UUID);
      } catch (err) {
        devError('sync', `Push delete failed for ${tableName} record ${row.id}`, err);
      }
    }
  }

  /**
   * Push a single record to Neon (upsert by UUID).
   */
  private async pushRecord(tableName: SyncTableName, row: Record<string, unknown>): Promise<void> {
    // sync_status stays on the device. Neon does not store it.
    const payload: Record<string, unknown> = {};
    const allColumns = `${SYNC_COLUMNS}, ${ENTITY_COLUMNS[tableName]}`;

    for (const col of allColumns.split(', ')) {
      if (col === 'is_active' || col === 'notification_enabled' || col === 'is_completed' || col === 'is_base') {
        payload[col] = row[col] === 1 || row[col] === true;
      } else if (col in row) {
        payload[col] = row[col];
      }
    }

    await cloud.upsert(tableName, payload, 'id');

    // Mark as synced locally
    const database = await getDatabase();
    await database.runAsync(
      `UPDATE ${tableName} SET sync_status = 'synced' WHERE id = ?`,
      [row.id as string],
    );
  }

  /**
   * Push a soft-delete to Neon.
   */
  private async pushDelete(tableName: SyncTableName, recordId: UUID): Promise<void> {
    const now = new Date().toISOString();

    await cloud.upsert(
      tableName,
      { id: recordId, deleted_at: now, updated_at: now },
      'id',
    );

    // Mark as synced locally
    const database = await getDatabase();
    await database.runAsync(
      `UPDATE ${tableName} SET sync_status = 'synced' WHERE id = ?`,
      [recordId],
    );
  }

  // ── Pull ──────────────────────────────────────────────────

  /**
   * Pull newer records from Neon into local SQLite.
   * Compares updated_at timestamps to avoid overwriting newer local data.
   * Skips records that are locally pending (local changes take priority).
   */
  private async pullTable(tableName: SyncTableName): Promise<void> {
    const columns = `${SYNC_COLUMNS}, ${ENTITY_COLUMNS[tableName]}`;

    const remoteRows = await cloud.pull(tableName, columns);
    if (remoteRows.length === 0) return;

    const database = await getDatabase();
    let syncedCount = 0;

    for (const raw of remoteRows) {
      const remote = raw as unknown as Record<string, unknown>;
      try {
        await this.mergeRecord(tableName, remote, database);
        syncedCount++;
      } catch (err) {
        devError('sync', `Pull merge failed for ${tableName} record ${remote.id}`, err);
      }
    }

    if (syncedCount > 0) {
      devLog('sync', `Pulled ${syncedCount} records for ${tableName}`);
    }
  }

  /**
   * Merge a single remote record into local SQLite.
   *
   * Strategy:
   * - If record doesn't exist locally → insert it (synced)
   * - If record exists locally with sync_status 'local' or 'pending' → skip
   *   (local changes take priority, will be pushed later)
   * - If record exists locally with sync_status 'synced' → update if remote is newer
   * - If remote has deleted_at and local doesn't → apply soft-delete locally
   */
  private async mergeRecord(
    tableName: SyncTableName,
    remote: Record<string, unknown>,
    database: Awaited<ReturnType<typeof getDatabase>>,
  ): Promise<void> {
    const remoteId = remote.id as UUID;

    // Fetch local record
    const localRow = await database.getFirstAsync<Record<string, unknown>>(
      `SELECT id, sync_status, updated_at, deleted_at FROM ${tableName} WHERE id = ?`,
      [remoteId],
    );

    // Remote record is soft-deleted
    if (remote.deleted_at) {
      if (localRow) {
        // If local has pending changes (including pending_delete), don't overwrite
        if (localRow.sync_status === 'local' || localRow.sync_status === 'pending' || localRow.sync_status === 'pending_delete') {
          return;
        }
        // Apply the remote deletion locally
        await database.runAsync(
          `UPDATE ${tableName} SET deleted_at = ?, sync_status = 'synced', updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
          [remote.deleted_at as string, remote.updated_at as string, remoteId],
        );
      }
      // If record doesn't exist locally, skip (was deleted on another device, never existed here)
      return;
    }

    // Remote record is active (not deleted)

    if (!localRow) {
      // Record doesn't exist locally — insert it
      const columns = Object.keys(remote).filter((k) => k !== 'sync_status');
      const placeholders = columns.map(() => '?').join(', ');
      const values = columns.map((k) => {
        if (k === 'is_active' || k === 'notification_enabled' || k === 'is_completed' || k === 'is_base') return remote[k] === true ? 1 : 0;
        return remote[k];
      });

      await database.runAsync(
        `INSERT OR IGNORE INTO ${tableName} (${columns.join(', ')}, sync_status) VALUES (${placeholders}, 'synced')`,
        values as (string | number | null)[],
      );
      return;
    }

    // Record exists locally

    // Skip if local has any pending changes (local/pending/pending_delete)
    // This ensures offline-first: local changes always win over remote
    if (localRow.sync_status === 'local' || localRow.sync_status === 'pending' || localRow.sync_status === 'pending_delete') {
      return;
    }

    // Skip if local is newer
    const localUpdated = localRow.updated_at as string;
    const remoteUpdated = remote.updated_at as string;
    if (localUpdated >= remoteUpdated) {
      return;
    }

    // Update local with remote data
    const dataColumns = Object.keys(remote).filter(
      (k) => k !== 'id' && k !== 'sync_status',
    );
    const setClauses = dataColumns.map((col) => `${col} = ?`);
    const values: (string | number | null)[] = dataColumns.map((col) => {
      if (col === 'is_active' || col === 'notification_enabled' || col === 'is_completed' || col === 'is_base') return (remote[col] === true ? 1 : 0) as number;
      return (remote[col] as string | number | null) ?? null;
    });

    await database.runAsync(
      `UPDATE ${tableName} SET ${setClauses.join(', ')}, sync_status = 'synced' WHERE id = ?`,
      [...values, remoteId] as (string | number | null)[],
    );
  }
}
