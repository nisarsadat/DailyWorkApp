import React, { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useSyncStore } from '@/stores/sync-store';
import { useAuth } from '@/providers/auth-provider';
import { connectivityService } from '@/services/connectivity';
import { cloud, isCloudConfigured } from '@/config';
import { ensureDefaultCurrencies, ensureDefaultAccounts } from '@/database';
import { accountKeys } from '@/hooks/use-accounts';
import { currencyKeys } from '@/hooks/use-currencies';
import { devLog } from '@/utils/dev-logger';
import type { UUID } from '@/types';

interface SyncProviderProps {
  children: React.ReactNode;
}

/**
 * SyncProvider — manages the lifecycle of offline-to-cloud synchronization.
 *
 * Triggers sync when:
 * - User signs in (auth state change)
 * - App starts while authenticated
 * - App returns to foreground
 * - Device changes from offline → online
 *
 * Stops sync when:
 * - User signs out
 * - The cloud API is not configured
 */
export function SyncProvider({ children }: SyncProviderProps) {
  const { isAuthenticated, session } = useAuth();
  const queryClient = useQueryClient();
  const triggerSync = useSyncStore((s) => s.triggerSync);
  const stopSync = useSyncStore((s) => s.stopSync);
  const setOffline = useSyncStore((s) => s.setOffline);
  const setOnline = useSyncStore((s) => s.setOnline);

  const userIdRef = useRef<UUID | null>(null);
  const lastAuthStateRef = useRef<boolean>(false);

  // Track userId
  useEffect(() => {
    userIdRef.current = session?.userId ?? null;
  }, [session?.userId]);

  // Seed defaults for restored sessions too, not only fresh sign-ins.
  useEffect(() => {
    if (!isAuthenticated || !session?.userId) return;

    const userId = session.userId;
    ensureDefaultCurrencies(userId)
      .then(() => ensureDefaultAccounts(userId))
      .then(() => {
        queryClient.invalidateQueries({ queryKey: accountKeys.list(userId) });
        queryClient.invalidateQueries({ queryKey: currencyKeys.list(userId) });
        queryClient.invalidateQueries({ queryKey: [...currencyKeys.list(userId), 'all'] });
        devLog('sync', 'Default currencies and accounts ensured');
      })
      .catch((err) => devLog('sync', `Error ensuring defaults: ${err}`));
  }, [isAuthenticated, session?.userId, queryClient]);

  // ── Auth-triggered sync ──────────────────────────────────
  // When user signs in (transitions from not-auth to auth), trigger sync
  useEffect(() => {
    if (isAuthenticated && session?.userId && !lastAuthStateRef.current) {
      devLog('sync', 'User signed in — triggering initial sync');
      triggerSync(session.userId);
    }

    if (!isAuthenticated && lastAuthStateRef.current) {
      devLog('sync', 'User signed out — stopping sync');
      stopSync();
    }

    lastAuthStateRef.current = isAuthenticated;
  }, [isAuthenticated, session?.userId, triggerSync, stopSync, queryClient]);

  // ── App foreground sync ──────────────────────────────────
  useEffect(() => {
    if (!isAuthenticated || !session?.userId) return;

    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        const userId = userIdRef.current;
        if (userId) {
          devLog('sync', 'App foreground — triggering sync');
          triggerSync(userId);
        }
      }
    };

    const subscription = AppState.addEventListener('change', handleAppState);
    return () => subscription.remove();
  }, [isAuthenticated, session?.userId, triggerSync]);

  // ── Connectivity-triggered sync ──────────────────────────
  useEffect(() => {
    const unsubscribe = connectivityService.addListener((status) => {
      if (status === 'online') {
        const userId = userIdRef.current;
        if (userId) {
          devLog('sync', 'Device online — triggering sync');
          setOnline(userId);
        }
      } else {
        setOffline();
      }
    });

    return unsubscribe;
  }, [setOffline, setOnline]);

  // Stop sync as soon as the cloud session is cleared, even if the auth
  // provider's React state has not caught up yet.
  useEffect(() => {
    if (!isCloudConfigured()) return;

    return cloud.onAuthChange((session) => {
      if (!session) {
        devLog('sync', 'Signed out — stopping sync');
        stopSync();
      }
    });
  }, [stopSync]);

  return <>{children}</>;
}
