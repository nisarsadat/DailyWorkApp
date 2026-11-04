import React, { useEffect, useRef } from 'react';
import { Stack, useRouter } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { devLog } from '@/utils/dev-logger';

/**
 * Auth group layout.
 * Contains login, signup, and password reset screens.
 *
 * Route guard: if the user is already authenticated (e.g. just signed in
 * or session restored), redirect to the main app immediately.
 */
export default function AuthLayout() {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const navigatedRef = useRef(false);

  useEffect(() => {
    if (isAuthenticated && !navigatedRef.current) {
      navigatedRef.current = true;
      devLog('auth', 'AuthLayout: user authenticated, redirecting to /(main)');
      // router.replace so back button won't return to login
      router.replace('/(main)');
    }
  }, [isAuthenticated, router]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}
