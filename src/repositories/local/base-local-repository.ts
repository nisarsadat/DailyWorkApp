import type { UUID, SyncStatus, CreatePayload, UpdatePayload, BaseEntity, ISODateTime } from '@/types';
import { createUuid } from '@/utils/uuid';
import type { BaseRepository } from '../base-repository';
import {
  insertRow,
  updateRow,
  softDeleteRow,
  queryRows,
  getRecordsBySyncStatus,
} from '@/database';
import type { TableName } from '@/database';

/**
 * Base local repository implementation.
 * Provides SQLite-backed CRUD operations for any entity.
 *
 * Subclasses must provide:
 * - `tableName` — the SQLite table name
 * - `toRow()` — convert entity to a flat DB row
 * - `fromRow()` — convert a flat DB row back to an entity
 */
export abstract class BaseLocalRepository<T extends BaseEntity>
  implements BaseRepository<T>
{
  protected abstract readonly tableName: TableName;
  protected abstract readonly userId: UUID;

  /**
   * Convert an entity to a flat row for SQLite insertion.
   */
  protected abstract toRow(entity: T): Record<string, unknown>;

  /**
   * Convert a flat SQLite row back to an entity.
   */
  protected abstract fromRow(row: Record<string, unknown>): T;

  async getById(id: UUID): Promise<T | null> {
    const rows = await queryRows<Record<string, unknown>>(this.tableName, {
      where: 'id = ? AND user_id = ?',
      params: [id, this.userId],
      limit: 1,
    });
    return rows.length > 0 ? this.fromRow(rows[0]) : null;
  }

  async getAll(options?: {
    where?: string;
    params?: (string | number | null)[];
    orderBy?: string;
    limit?: number;
  }): Promise<T[]> {
    const whereClause = options?.where
      ? `user_id = ? AND ${options.where}`
      : 'user_id = ?';
    const params = options?.params
      ? [this.userId, ...options.params]
      : [this.userId];

    const rows = await queryRows<Record<string, unknown>>(this.tableName, {
      where: whereClause,
      params,
      orderBy: options?.orderBy,
      limit: options?.limit,
    });

    return rows.map((row) => this.fromRow(row));
  }

  async getBySyncStatus(status: SyncStatus): Promise<T[]> {
    const rows = await getRecordsBySyncStatus<Record<string, unknown>>(this.tableName, status);
    return rows
      .filter((row) => row.user_id === this.userId)
      .map((row) => this.fromRow(row));
  }

  async create(data: CreatePayload<T>): Promise<T> {
    const now: ISODateTime = new Date().toISOString();
    const entity = {
      ...data,
      id: createUuid(),
      user_id: this.userId,
      created_at: now,
      updated_at: now,
      deleted_at: null,
      sync_status: 'local' as SyncStatus,
    } as T;

    await insertRow(this.tableName, this.toRow(entity));
    return entity;
  }

  async update(id: UUID, data: UpdatePayload<T>): Promise<T | null> {
    const existing = await this.getById(id);
    if (!existing) return null;

    const now: ISODateTime = new Date().toISOString();
    const updated = {
      ...existing,
      ...data,
      updated_at: now,
      sync_status: 'pending' as SyncStatus,
    } as T;

    await updateRow(this.tableName, id, this.toRow(updated));
    return updated;
  }

  async softDelete(id: UUID): Promise<void> {
    await softDeleteRow(this.tableName, id);
  }

  async count(): Promise<number> {
    const rows = await queryRows<Record<string, unknown>>(this.tableName, {
      where: 'user_id = ?',
      params: [this.userId],
    });
    return rows.length;
  }
}
