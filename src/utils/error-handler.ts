/**
 * Centralized error handling for user-facing error messages.
 * Translates technical errors into friendly messages.
 */

type ErrorType = 'auth' | 'database' | 'network' | 'sync' | 'validation' | 'unknown';

interface AppError {
  type: ErrorType;
  message: string;
  /** Original error for development logging */
  originalError?: unknown;
}

/**
 * Map Supabase / technical error codes to user-friendly messages.
 */
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  'Invalid login credentials': 'Invalid email or password. Please try again.',
  'Email not confirmed': 'Please confirm your email address before signing in.',
  'User already registered': 'An account with this email already exists.',
  'Password should be at least 6 characters': 'Password must be at least 6 characters.',
  'Unable to validate email address: invalid format': 'Please enter a valid email address.',
  'Signup requires a valid password': 'Please enter a valid password.',
  'Email rate limit exceeded': 'Too many attempts. Please wait a few minutes and try again.',
};

/**
 * Convert a technical error into a user-friendly AppError.
 */
export function toAppError(error: unknown, fallbackType: ErrorType = 'unknown'): AppError {
  if (error instanceof Error) {
    const message = error.message;

    // Check known auth errors
    for (const [key, friendly] of Object.entries(AUTH_ERROR_MESSAGES)) {
      if (message.includes(key)) {
        return { type: 'auth', message: friendly, originalError: error };
      }
    }

    // Network errors
    if (
      message.toLowerCase().includes('network') ||
      message.toLowerCase().includes('fetch') ||
      message.toLowerCase().includes('timeout')
    ) {
      return {
        type: 'network',
        message: 'Network error. Please check your connection and try again.',
        originalError: error,
      };
    }

    return { type: fallbackType, message: 'Something went wrong. Please try again.', originalError: error };
  }

  return {
    type: 'unknown',
    message: 'An unexpected error occurred.',
    originalError: error,
  };
}

/**
 * Get a display-friendly error message for UI.
 */
export function getErrorMessage(error: unknown): string {
  return toAppError(error).message;
}
