import { cloud, isCloudConfigured } from '@/config';
import { getDatabase, TABLES } from '@/database';
import type { UUID } from '@/types';
import { devLog, devError } from '@/utils/dev-logger';

/**
 * The signed-in user's editable profile data.
 */
export interface UserProfileData {
  /** Display name shown across the app (empty string when not set yet). */
  displayName: string;
  /** Account email (read-only, comes from auth). */
  email: string;
  /** Profile photo as a data URI, or null when none is set. */
  avatar: string | null;
}

/**
 * Service for reading and updating the signed-in user's profile.
 * Backed by the local `profiles` table, with a copy in Neon when the API is reachable.
 */
export class ProfileService {
  private userId: UUID;

  constructor(userId: UUID) {
    this.userId = userId;
  }

  /** Read the user's profile. Returns null when no profile row exists yet. */
  async getProfile(): Promise<UserProfileData | null> {
    await this.refreshFromCloud();
    const database = await getDatabase();
    const row = await database.getFirstAsync<{
      display_name: string;
      email: string;
      avatar: string | null;
    }>(
      `SELECT display_name, email, avatar FROM ${TABLES.PROFILES} WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
      [this.userId],
    );

    if (!row) return null;
    return {
      displayName: row.display_name ?? '',
      email: row.email ?? '',
      avatar: row.avatar ?? null,
    };
  }

  /**
   * Update the display name locally and in Neon.
   */
  async updateDisplayName(displayName: string): Promise<void> {
    const trimmed = displayName.trim();
    const now = new Date().toISOString();

    // 1. Local profiles row (create it if this is the first edit).
    await this.ensureLocalRow();

    const database = await getDatabase();
    await database.runAsync(
      `UPDATE ${TABLES.PROFILES} SET display_name = ?, updated_at = ?, sync_status = 'pending' WHERE user_id = ?`,
      [trimmed, now, this.userId],
    );

    // 2. Cloud profile, so another device sees the name on the next sign-in.
    if (isCloudConfigured()) {
      try {
        await cloud.upsert(
          TABLES.PROFILES,
          { user_id: this.userId, display_name: trimmed, updated_at: now },
          'user_id',
        );
        await cloud.updateDisplayName(trimmed);
        await database.runAsync(
          `UPDATE ${TABLES.PROFILES} SET sync_status = 'synced' WHERE user_id = ?`,
          [this.userId],
        );
      } catch (err) {
        devError('profile', 'Cloud profile update failed', err);
      }
    }

    devLog('profile', 'Display name updated');
  }

  /**
   * Save the profile photo (a `data:image/...;base64,` URI) or clear it with
   * null. Stored on the profile row so it survives cache clears and follows
   * the account to other devices.
   */
  async updateAvatar(avatar: string | null): Promise<void> {
    const now = new Date().toISOString();

    await this.ensureLocalRow();

    const database = await getDatabase();
    await database.runAsync(
      `UPDATE ${TABLES.PROFILES} SET avatar = ?, updated_at = ?, sync_status = 'pending' WHERE user_id = ?`,
      [avatar, now, this.userId],
    );

    if (isCloudConfigured()) {
      try {
        await cloud.upsert(
          TABLES.PROFILES,
          { user_id: this.userId, avatar, updated_at: now },
          'user_id',
        );
        await database.runAsync(
          `UPDATE ${TABLES.PROFILES} SET sync_status = 'synced' WHERE user_id = ?`,
          [this.userId],
        );
      } catch (err) {
        devError('profile', 'Cloud avatar update failed', err);
      }
    }

    devLog('profile', avatar ? 'Avatar updated' : 'Avatar cleared');
  }

  /**
   * Copy a newer cloud profile onto this device.
   * Pending local edits are left alone so an offline change is not lost.
   */
  private async refreshFromCloud(): Promise<void> {
    if (!isCloudConfigured()) return;

    try {
      const remote = await cloud.getProfile();
      if (!remote) return;

      await this.ensureLocalRow();
      const database = await getDatabase();
      const local = await database.getFirstAsync<{ updated_at: string; sync_status: string }>(
        `SELECT updated_at, sync_status FROM ${TABLES.PROFILES} WHERE user_id = ? LIMIT 1`,
        [this.userId],
      );
      if (!local) return;
      if (
        local.sync_status === 'local' ||
        local.sync_status === 'pending' ||
        local.sync_status === 'pending_delete'
      ) {
        return;
      }
      const remoteUpdated = String(remote.updated_at ?? '');
      if (local.updated_at >= remoteUpdated) return;

      await database.runAsync(
        `UPDATE ${TABLES.PROFILES}
         SET display_name = ?, email = ?, avatar = ?, updated_at = ?, sync_status = 'synced'
         WHERE user_id = ?`,
        [
          String(remote.display_name ?? ''),
          String(remote.email ?? ''),
          (remote.avatar as string | null) ?? null,
          remoteUpdated,
          this.userId,
        ],
      );
    } catch (err) {
      devError('profile', 'Cloud profile refresh failed', err);
    }
  }

  /** Make sure a local profiles row exists before updating it. */
  private async ensureLocalRow(): Promise<void> {
    const database = await getDatabase();
    const existing = await database.getFirstAsync<{ id: string }>(
      `SELECT id FROM ${TABLES.PROFILES} WHERE user_id = ? LIMIT 1`,
      [this.userId],
    );
    if (existing) return;

    const now = new Date().toISOString();
    await database.runAsync(
      `INSERT INTO ${TABLES.PROFILES} (id, user_id, display_name, email, avatar, created_at, updated_at, sync_status)
       VALUES (?, ?, '', '', NULL, ?, ?, 'local')`,
      [`${this.userId}-profile`, this.userId, now, now],
    );
  }
}
