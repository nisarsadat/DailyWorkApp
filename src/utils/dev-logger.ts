type LogCategory =
  | 'auth'
  | 'db'
  | 'sync'
  | 'connectivity'
  | 'general'
  | 'notifications'
  | 'reminders'
  | 'profile'
  | 'reset'
  | 'lock'
  | 'biometric'
  | 'media'
  | 'search';

const CATEGORY_PREFIXES: Record<LogCategory, string> = {
  auth: '🔐 [Auth]',
  db: '💾 [DB]',
  sync: '🔄 [Sync]',
  connectivity: '📡 [Connectivity]',
  general: '📋 [App]',
  notifications: '🔔 [Notifications]',
  reminders: '⏰ [Reminders]',
  profile: '👤 [Profile]',
  reset: '🗑️ [Reset]',
  lock: '🔒 [Lock]',
  biometric: '🫆 [Biometric]',
  media: '🖼️ [Media]',
  search: '🔎 [Search]',
};

/**
 * Development-only logger for debugging auth, sync, and connectivity events.
 * Logs are stripped in production builds via process.env.NODE_ENV check.
 * Never log tokens, passwords, or other sensitive user data.
 */
export function devLog(category: LogCategory, message: string): void {
  if (__DEV__) {
    const prefix = CATEGORY_PREFIXES[category] ?? CATEGORY_PREFIXES.general;
    const timestamp = new Date().toISOString().slice(11, 23); // HH:MM:SS.mmm
    console.log(`${prefix} ${timestamp}: ${message}`);
  }
}

/**
 * Development-only error logger.
 */
export function devError(category: LogCategory, message: string, error?: unknown): void {
  if (__DEV__) {
    const prefix = CATEGORY_PREFIXES[category] ?? CATEGORY_PREFIXES.general;
    const timestamp = new Date().toISOString().slice(11, 23);
    const errorDetail = error instanceof Error ? error.message : String(error);
    console.error(`${prefix} ${timestamp}: ${message}`, errorDetail);
  }
}
