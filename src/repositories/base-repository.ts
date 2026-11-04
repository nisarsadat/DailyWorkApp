import type { UUID, SyncStatus, CreatePayload, UpdatePayload } from '@/types';
import type { BaseEntity } from '@/types';

/**
 * Base repository interface.
 * All repositories implement this contract, ensuring a consistent
 * API between local (SQLite) and remote (Supabase) implementations.
 *
 * UI → Hook → Repository → Database / Sync Service
 *
 * Screens never talk directly to Supabase or SQLite.
 */
export interface BaseRepository<T extends BaseEntity> {
  /**
   * Get a single record by ID.
   */
  getById(id: UUID): Promise<T | null>;

  /**
   * Get all records, optionally filtered.
   */
  getAll(options?: {
    where?: string;
    params?: (string | number | null)[];
    orderBy?: string;
    limit?: number;
  }): Promise<T[]>;

  /**
   * Get all records with a specific sync status.
   */
  getBySyncStatus(status: SyncStatus): Promise<T[]>;

  /**
   * Create a new record (generates UUID locally).
   */
  create(data: CreatePayload<T>): Promise<T>;

  /**
   * Update an existing record.
   */
  update(id: UUID, data: UpdatePayload<T>): Promise<T | null>;

  /**
   * Soft-delete a record (sets deleted_at, marks as pending_delete for sync).
   */
  softDelete(id: UUID): Promise<void>;

  /**
   * Count total records.
   */
  count(): Promise<number>;
}
