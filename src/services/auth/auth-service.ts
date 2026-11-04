import { cloud, isCloudConfigured, type CloudSession } from '@/config';
import type { UUID } from '@/types';

/**
 * User session information.
 */
export interface AuthSession {
  userId: UUID;
  email: string;
  accessToken: string;
  displayName?: string;
}

function toAuthSession(session: CloudSession): AuthSession {
  return {
    userId: session.userId as UUID,
    email: session.email,
    accessToken: session.accessToken,
    displayName: session.displayName,
  };
}

/**
 * Authentication service interface.
 * Handles sign-in, sign-up, sign-out, and session management.
 */
export interface AuthService {
  /** Get the current session, if any */
  getCurrentSession(): Promise<AuthSession | null>;
  /** Sign in with email/password */
  signIn(email: string, password: string): Promise<AuthSession>;
  /** Sign up with email/password, storing the display name */
  signUp(email: string, password: string, displayName?: string): Promise<AuthSession>;
  /** Sign out */
  signOut(): Promise<void>;
  /** Verify the user's password without creating a new session */
  reauthenticate(email: string, password: string): Promise<void>;
  /** Change the password for the signed-in user */
  changePassword(newPassword: string): Promise<void>;
  /** Update the display name stored for the signed-in user */
  updateDisplayName(displayName: string): Promise<void>;
  /** Listen to auth state changes */
  onAuthStateChange(callback: (session: AuthSession | null, event: string) => void): () => void;
}

/**
 * Email/password auth against the Neon-backed API.
 */
export class CloudAuthService implements AuthService {
  async getCurrentSession(): Promise<AuthSession | null> {
    if (!isCloudConfigured()) return null;
    const session = await cloud.getSession();
    return session ? toAuthSession(session) : null;
  }

  async signIn(email: string, password: string): Promise<AuthSession> {
    if (!isCloudConfigured()) {
      throw new Error('Cloud server is not configured');
    }
    return toAuthSession(await cloud.signIn(email, password));
  }

  async signUp(email: string, password: string, displayName?: string): Promise<AuthSession> {
    if (!isCloudConfigured()) {
      throw new Error('Cloud server is not configured');
    }
    return toAuthSession(await cloud.signUp(email, password, displayName));
  }

  async signOut(): Promise<void> {
    if (!isCloudConfigured()) return;
    await cloud.signOut();
  }

  async reauthenticate(email: string, password: string): Promise<void> {
    if (!isCloudConfigured()) return;
    await cloud.reauthenticate(email, password);
  }

  async changePassword(newPassword: string): Promise<void> {
    if (!isCloudConfigured()) {
      throw new Error('Cloud server is not configured');
    }
    await cloud.updatePassword(newPassword);
  }

  async updateDisplayName(displayName: string): Promise<void> {
    if (!isCloudConfigured()) return;
    await cloud.updateDisplayName(displayName);
  }

  onAuthStateChange(callback: (session: AuthSession | null, event: string) => void): () => void {
    if (!isCloudConfigured()) return () => {};
    return cloud.onAuthChange((session, event) => {
      callback(session ? toAuthSession(session) : null, event);
    });
  }
}
