/**
 * Centralized environment configuration.
 * EXPO_PUBLIC_* variables are readable by the phone app.
 * Database passwords are not among them.
 */

export const env = {
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, ''),
} as const;

/**
 * Check if the required environment variables are configured.
 */
export function isEnvironmentConfigured(): boolean {
  return env.apiUrl.length > 0;
}
