import { useEffect, useState, useCallback } from 'react';
import { connectivityService, type ConnectivityStatus } from '@/services/connectivity';

/**
 * Hook that provides the current connectivity status.
 * Automatically subscribes to changes on mount and unsubscribes on unmount.
 */
export function useConnectivity(): {
  isOnline: boolean;
  status: ConnectivityStatus;
  checkConnectivity: () => Promise<ConnectivityStatus>;
} {
  const [status, setStatus] = useState<ConnectivityStatus>(
    connectivityService.getStatus(),
  );

  useEffect(() => {
    // Start the service if not already started
    connectivityService.start();

    const unsubscribe = connectivityService.addListener((newStatus) => {
      setStatus(newStatus);
    });

    return unsubscribe;
  }, []);

  const checkConnectivity = useCallback(async () => {
    return connectivityService.checkConnectivity();
  }, []);

  return {
    isOnline: status === 'online',
    status,
    checkConnectivity,
  };
}
