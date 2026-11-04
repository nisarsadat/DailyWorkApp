import { cloud, isCloudConfigured } from '@/config';
import type { UUID, SyncStatus, CreatePayload, UpdatePayload, BaseEntity } from '@/types';
import type { BaseRepository } from '../base-repository';

/**
 * Base remote repository implementation.
 * Talks to the Neon API. The server keeps each user inside their own rows.
 *
 * Subclasses must provide:
 * - `tableName` — the Postgres table name
 * - `toRow()` — convert an entity into a row
 * - `fromRow()` — convert a row back into an entity
 */
export abstract class BaseRemoteRepository<T extends BaseEntity>
  implements BaseRepository<T>
{
  protected abstract readonly tableName: string;

  protected abstract toRow(entity: T): Record<string, unknown>;
  protected abstract fromRow(row: Record<string, unknown>): T;

  private ensureConfigured(): void {
    if (!isCloudConfigured()) {
      throw new Error('Cloud server is not configured');
    }
  }

  private withSyncStatus(row: Record<string, unknown>): Record<string, unknown> {
    return { sync_status: 'synced', ...row };
  }

  async getById(id: UUID): Promise<T | null> {
    this.ensureConfigured();
    const row = await cloud.getRow(this.tableName, id);
    return row ? this.fromRow(this.withSyncStatus(row)) : null;
  }

  async getAll(options?: {
    where?: string;
    params?: (string | number | null)[];
    orderBy?: string;
    limit?: number;
  }): Promise<T[]> {
    this.ensureConfigured();

    // Ownership is enforced by the API. The SQL `where` clause from the local
    // repository does not apply here.
    const rows = await cloud.listRows(this.tableName, {
      orderBy: options?.orderBy,
      limit: options?.limit,
    });
    return rows.map((row) => this.fromRow(this.withSyncStatus(row)));
  }

  async getBySyncStatus(_status: SyncStatus): Promise<T[]> {
    // Sync state lives only in the on-device database.
    return [];
  }

  async create(data: CreatePayload<T>): Promise<T> {
    this.ensureConfigured();
    const row = await cloud.insertRow(this.tableName, this.toRow(data as T));
    return this.fromRow(this.withSyncStatus(row));
  }

  async update(id: UUID, data: UpdatePayload<T>): Promise<T | null> {
    this.ensureConfigured();

    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) updates[key] = value;
    }

    if (Object.keys(updates).length === 0) return this.getById(id);

    const row = await cloud.updateRow(this.tableName, id, updates);
    return row ? this.fromRow(this.withSyncStatus(row)) : null;
  }

  async softDelete(id: UUID): Promise<void> {
    this.ensureConfigured();
    await cloud.softDelete(this.tableName, id);
  }

  async count(): Promise<number> {
    this.ensureConfigured();
    return cloud.count(this.tableName, true);
  }
}
