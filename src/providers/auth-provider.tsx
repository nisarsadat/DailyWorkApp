import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthSession } from '@/services/auth';
import { CloudAuthService } from '@/services/auth';
import { isCloudConfigured } from '@/config';
import { connectivityService } from '@/services/connectivity';
import { devLog } from '@/utils/dev-logger';

/**
 * Authentication state exposed to the app.
 */
interface AuthState {
  /** Whether the auth state has been determined (loading complete) */
  isInitialized: boolean;
  /** Whether the user is currently signed in */
  isAuthenticated: boolean;
  /** The current session, or null if not authenticated */
  session: AuthSession | null;
  /** Whether an auth operation is in progress */
  isLoading: boolean;
  /** Last error message, if any */
  error: string | null;
}

interface AuthContextValue extends AuthState {
  /** Sign in with email and password */
  signIn: (email: string, password: string) => Promise<void>;
  /** Sign up with email and password, optionally with display name */
  signUp: (email: string, password: string, displayName?: string) => Promise<void>;
  /** Sign out the current user */
  signOut: () => Promise<void>;
  /**
   * Reflect a new display name in the current session (state + offline
   * identity). Persisting it to Supabase is the profile service's job.
   */
  updateDisplayName: (displayName: string) => Promise<void>;
  /** Clear any auth error */
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const authService = new CloudAuthService();
const OFFLINE_IDENTITY_KEY = '@dailywork/offline-identity';

type OfflineIdentity = Pick<AuthSession, 'userId' | 'email' | 'displayName'>;

function toOfflineSession(identity: OfflineIdentity): AuthSession {
  return { ...identity, accessToken: '' };
}

async function saveOfflineIdentity(session: AuthSession): Promise<void> {
  const identity: OfflineIdentity = {
    userId: session.userId,
    email: session.email,
    displayName: session.displayName,
  };
  await AsyncStorage.setItem(OFFLINE_IDENTITY_KEY, JSON.stringify(identity));
}

async function getOfflineSession(): Promise<AuthSession | null> {
  const rawIdentity = await AsyncStorage.getItem(OFFLINE_IDENTITY_KEY);
  if (!rawIdentity) return null;

  const identity = JSON.parse(rawIdentity) as Partial<OfflineIdentity>;
  if (!identity.userId || !identity.email) return null;

  return toOfflineSession({
    userId: identity.userId,
    email: identity.email,
    displayName: identity.displayName,
  });
}

interface AuthProviderProps {
  children: React.ReactNode;
}

/**
 * Authentication provider.
 * Manages auth state, session persistence, and auth state changes.
 *
 * Flow:
 * - On mount, checks for an existing session (restored from AsyncStorage)
 * - Subscribes to cloud auth state changes
 * - Provides signIn, signUp, signOut to the entire app
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();

  const [state, setState] = useState<AuthState>({
    isInitialized: false,
    isAuthenticated: false,
    session: null,
    isLoading: false,
    error: null,
  });

  useEffect(() => {
    let mounted = true;

    const setAuthenticatedSession = (session: AuthSession, source: 'online' | 'offline') => {
      if (!mounted) return;
      setState((prev) => ({
        ...prev,
        isInitialized: true,
        isAuthenticated: true,
        session,
        isLoading: false,
        error: null,
      }));
      devLog('auth', `Session restored from ${source} storage`);
    };

    const restoreOfflineSession = async (force = false): Promise<boolean> => {
      if (!force) {
        const connectionStatus = await connectivityService.checkConnectivity();
        if (connectionStatus !== 'offline') return false;
      }

      try {
        const offlineSession = await getOfflineSession();
        if (!offlineSession) return false;
        setAuthenticatedSession(offlineSession, 'offline');
        return true;
      } catch (err) {
        devLog('auth', `Offline session restore error: ${err}`);
        return false;
      }
    };

    async function initialize() {
      try {
        // Do not ask the API to refresh a session when there is no connection.
        // Use the last successful local identity instead.
        if (await restoreOfflineSession()) return;

        if (!isCloudConfigured()) {
          devLog('auth', 'Cloud server not configured — running in offline-only mode');
          if (mounted) {
            setState((prev) => ({
              ...prev,
              isInitialized: true,
            }));
          }
          return;
        }

        const session = await authService.getCurrentSession();
        if (session) {
          await saveOfflineIdentity(session);
          setAuthenticatedSession(session, 'online');
        } else if (mounted) {
          setState((prev) => ({
            ...prev,
            isInitialized: true,
            isAuthenticated: false,
            session: null,
          }));
          devLog('auth', 'No session found');
        }
      } catch (err) {
        devLog('auth', `Session initialization error: ${err}`);
        if (await restoreOfflineSession(true)) return;
        if (mounted) {
          setState((prev) => ({
            ...prev,
            isInitialized: true,
          }));
        }
      }
    }

    initialize();

    // Subscribe to auth state changes
    const unsubscribe = authService.onAuthStateChange((session, event) => {
      void (async () => {
        if (!mounted) return;

        if (session) {
          try {
            await saveOfflineIdentity(session);
          } catch (err) {
            devLog('auth', `Offline identity save error: ${err}`);
          }
          setAuthenticatedSession(session, 'online');
          return;
        }

        if (await restoreOfflineSession()) {
          devLog('auth', `Keeping the local session after ${event} while offline`);
          return;
        }

        if (mounted) {
        setState((prev) => ({
          ...prev,
          isInitialized: true,
          isAuthenticated: session !== null,
          session,
          isLoading: false,
        }));
          devLog('auth', `Auth state: ${event}`);
        }
      })();
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const session = await authService.signIn(email, password);
      await saveOfflineIdentity(session);
      // Session update will be handled by the onAuthStateChange listener
      devLog('auth', 'Sign-in successful');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign in failed';
      devLog('auth', `Sign-in error: ${message}`);
      setState((prev) => ({ ...prev, isLoading: false, error: message }));
      throw err;
    }
  }, []);

  const signUp = useCallback(async (email: string, password: string, displayName?: string) => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const session = await authService.signUp(email, password, displayName);
      if (session.userId) {
        await saveOfflineIdentity(session);
      }
      // Session update will be handled by the onAuthStateChange listener
      devLog('auth', 'Sign-up successful');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign up failed';
      devLog('auth', `Sign-up error: ${message}`);
      setState((prev) => ({ ...prev, isLoading: false, error: message }));
      throw err;
    }
  }, []);

  const signOut = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      // Clear all TanStack Query caches (user-specific data)
      queryClient.clear();
      devLog('auth', 'Query cache cleared');

      // A user-requested sign-out must take effect even when the device is
      // offline and the API cannot be reached.
      await AsyncStorage.removeItem(OFFLINE_IDENTITY_KEY);
      setState((prev) => ({
        ...prev,
        isAuthenticated: false,
        session: null,
      }));

      await authService.signOut();
      devLog('auth', 'Sign-out successful');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign out failed';
      devLog('auth', `Sign-out error: ${message}`);
      setState((prev) => ({ ...prev, isLoading: false, error: message }));
    } finally {
      setState((prev) => ({ ...prev, isLoading: false }));
    }
  }, [queryClient]);

  const updateDisplayName = useCallback(
    async (displayName: string) => {
      const trimmed = displayName.trim();
      setState((prev) => ({ ...prev, error: null }));
      try {
        // Keep the offline identity in step so the name survives a restart.
        const currentSession = state.session;
        if (currentSession) {
          try {
            await saveOfflineIdentity({ ...currentSession, displayName: trimmed });
          } catch (err) {
            devLog('auth', `Offline identity update error: ${err}`);
          }
        }
        setState((prev) =>
          prev.session
            ? { ...prev, session: { ...prev.session, displayName: trimmed } }
            : prev,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Update failed';
        setState((prev) => ({ ...prev, error: message }));
        throw err;
      }
    },
    [state.session],
  );

  const clearError = useCallback(() => {
    setState((prev) => ({ ...prev, error: null }));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        ...state,
        signIn,
        signUp,
        signOut,
        updateDisplayName,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Hook to access authentication state and actions.
 * Must be used within an AuthProvider.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
