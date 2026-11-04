import React from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { LoadingScreen } from '@/components/ui/loading-screen';

/**
 * Root index — redirects based on authentication state.
 * - If auth is still loading, show a loading screen
 * - If authenticated, go to main app
 * - If not authenticated, go to login
 */
export default function RootIndex() {
  const { isInitialized, isAuthenticated } = useAuth();

  // Still loading auth state — show nothing until resolved
  if (!isInitialized) {
    return <LoadingScreen />;
  }

  if (isAuthenticated) {
    return <Redirect href="/(main)" />;
  }

  return <Redirect href="/(auth)/login" />;
}
