import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

export type ConnectivityStatus = 'online' | 'offline';

export type ConnectivityListener = (status: ConnectivityStatus) => void;

/**
 * Centralized connectivity service.
 * Provides a single source of truth for online/offline state.
 * Will later trigger synchronization when reconnecting.
 */
class ConnectivityService {
  private listeners: Set<ConnectivityListener> = new Set();
  private currentStatus: ConnectivityStatus = 'online';
  private unsubscribe: (() => void) | null = null;

  /**
   * Start listening to network state changes.
   * Call this once at app startup.
   */
  start(): void {
    this.unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      const newStatus = this.getConnectivityStatus(state);

      if (newStatus !== this.currentStatus) {
        this.currentStatus = newStatus;
        this.notifyListeners(newStatus);
      }
    });

    // Get initial state and notify if different from default 'online'
    NetInfo.fetch().then((state) => {
      const initialStatus = this.getConnectivityStatus(state);
      if (initialStatus !== this.currentStatus) {
        this.currentStatus = initialStatus;
        this.notifyListeners(initialStatus);
      }
    });
  }

  /**
   * Stop listening to network state changes.
   */
  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  /**
   * Get the current connectivity status.
   */
  getStatus(): ConnectivityStatus {
    return this.currentStatus;
  }

  /**
   * Check if the device is currently online.
   */
  isOnline(): boolean {
    return this.currentStatus === 'online';
  }

  /**
   * Subscribe to connectivity changes.
   * Returns an unsubscribe function.
   */
  addListener(listener: ConnectivityListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Force a connectivity check (useful after reconnection attempt).
   */
  async checkConnectivity(): Promise<ConnectivityStatus> {
    const state = await NetInfo.fetch();
    this.currentStatus = this.getConnectivityStatus(state);
    return this.currentStatus;
  }

  private getConnectivityStatus(state: NetInfoState): ConnectivityStatus {
    return state.isConnected ? 'online' : 'offline';
  }

  private notifyListeners(status: ConnectivityStatus): void {
    for (const listener of this.listeners) {
      listener(status);
    }
  }
}

/**
 * Singleton instance of the connectivity service.
 */
export const connectivityService = new ConnectivityService();
