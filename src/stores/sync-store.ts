import { create } from 'zustand';
import { SyncService } from '@/services/sync';
import { isCloudConfigured } from '@/config';
import { devLog, devError } from '@/utils/dev-logger';
import type { UUID } from '@/types';

// ── Types ────────────────────────────────────────────────────

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'offline';

interface SyncState {
  /** Current sync status */
  status: SyncStatus;
  /** Last successful sync timestamp (ISO string) */
  lastSyncTime: string | null;
  /** Last sync error message */
  error: string | null;
  /** Whether a manual retry is requested */
  retryRequested: boolean;
}

interface SyncActions {
  /** Trigger a sync cycle. Call from any lifecycle event. */
  triggerSync: (userId: UUID) => Promise<void>;
  /** Stop sync for a user (called on sign-out). */
  stopSync: () => void;
  /** Mark as offline. */
  setOffline: () => void;
  /** Mark as online (triggers sync if userId is known). */
  setOnline: (userId: UUID | undefined) => void;
  /** Clear error state. */
  clearError: () => void;
}

export type SyncStore = SyncState & SyncActions;

// ── Store ────────────────────────────────────────────────────

let activeService: SyncService | null = null;

export const useSyncStore = create<SyncStore>()((set, get) => ({
  status: 'idle',
  lastSyncTime: null,
  error: null,
  retryRequested: false,

  triggerSync: async (userId: UUID) => {
    if (!isCloudConfigured()) {
      set({ status: 'offline' });
      return;
    }

    const { status } = get();
    if (status === 'syncing') {
      devLog('sync', 'Sync already in progress — skipping trigger');
      return;
    }

    set({ status: 'syncing', error: null });

    try {
      activeService = new SyncService(userId);
      const success = await activeService.sync();

      if (success) {
        set({
          status: 'synced',
          lastSyncTime: new Date().toISOString(),
          error: null,
        });
      } else {
        set({ status: 'idle' });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sync failed';
      devError('sync', 'Trigger sync failed', err);
      set({ status: 'error', error: message });
    }
  },

  stopSync: () => {
    activeService = null;
    set({ status: 'idle', error: null, retryRequested: false });
    devLog('sync', 'Sync stopped');
  },

  setOffline: () => {
    set({ status: 'offline' });
  },

  setOnline: (userId: UUID | undefined) => {
    const { status } = get();
    if (userId && (status === 'offline' || status === 'error')) {
      // Auto-sync when coming back online
      get().triggerSync(userId);
    }
  },

  clearError: () => {
    set({ error: null });
  },
}));
