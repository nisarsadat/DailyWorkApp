/**
 * Unique identifier type - UUID v4 string.
 * All records use UUIDs so they can be created offline and synced later
 * without changing their identity.
 */
export type UUID = string;

/**
 * ISO 8601 date-time string.
 */
export type ISODateTime = string;

/**
 * Sync status for offline-first architecture.
 * Tracks whether a record has been synchronized with the remote database.
 */
export enum SyncStatus {
  /** Record exists only locally */
  LOCAL = 'local',
  /** Record has been synced to remote */
  SYNCED = 'synced',
  /** Record has local changes pending sync */
  PENDING = 'pending',
  /** Record deletion is pending sync */
  PENDING_DELETE = 'pending_delete',
}

/**
 * Sync metadata present on all syncable records.
 * Provides the foundation for offline → online synchronization.
 */
export interface SyncMetadata {
  /** Globally unique identifier */
  id: UUID;
  /** Owner user ID from Supabase Auth */
  user_id: UUID;
  /** When the record was first created */
  created_at: ISODateTime;
  /** When the record was last modified */
  updated_at: ISODateTime;
  /** Soft delete timestamp — null means active */
  deleted_at: ISODateTime | null;
  /** Local sync status for tracking pending changes */
  sync_status: SyncStatus;
}

/**
 * Base interface for all domain entities.
 */
export type BaseEntity = SyncMetadata;

/**
 * Fields returned by Supabase after an insert or update.
 * The remote database may override some fields (e.g., generated timestamps).
 */
export interface RemoteRecord {
  id: UUID;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * Payload for creating a new record (client-generated ID).
 */
export type CreatePayload<T extends SyncMetadata> = Omit<T, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'deleted_at' | 'sync_status'>;

/**
 * Payload for updating an existing record (partial fields).
 */
export type UpdatePayload<T extends SyncMetadata> = Partial<Omit<T, 'id' | 'user_id' | 'created_at'>>;
