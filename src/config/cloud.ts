import AsyncStorage from '@react-native-async-storage/async-storage';
import { env } from './environment';

const SESSION_KEY = '@dailywork/cloud-session';

/**
 * Signed-in user kept on the device. The access token is an API session,
 * not a database password.
 */
export interface CloudSession {
  userId: string;
  email: string;
  accessToken: string;
  displayName?: string;
}

type AuthListener = (session: CloudSession | null, event: string) => void;

const listeners = new Set<AuthListener>();

export class CloudError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'CloudError';
    this.status = status;
  }
}

/** True when the app knows where the API server is. */
export function isCloudConfigured(): boolean {
  return env.apiUrl.length > 0;
}

function emit(session: CloudSession | null, event: string): void {
  for (const listener of listeners) {
    listener(session, event);
  }
}

async function readStored(): Promise<CloudSession | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CloudSession>;
    if (!parsed.accessToken || !parsed.userId || !parsed.email) return null;
    return {
      userId: parsed.userId,
      email: parsed.email,
      accessToken: parsed.accessToken,
      displayName: parsed.displayName,
    };
  } catch {
    return null;
  }
}

async function writeStored(session: CloudSession): Promise<void> {
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

async function clearStored(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_KEY);
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  if (!isCloudConfigured()) {
    throw new CloudError('Cloud server is not configured', 0);
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  if (options.auth !== false) {
    const stored = await readStored();
    if (stored?.accessToken) headers.Authorization = `Bearer ${stored.accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${env.apiUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new CloudError('Cannot reach the cloud server', 0);
  }

  const text = await response.text();
  let payload: { error?: string } | null = null;
  if (text) {
    try {
      payload = JSON.parse(text) as { error?: string };
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    throw new CloudError(payload?.error || `Request failed (${response.status})`, response.status);
  }

  return (payload ?? {}) as T;
}

interface AuthResponse {
  accessToken: string;
  user: { id: string; email: string; displayName: string };
}

function toSession(data: AuthResponse): CloudSession {
  return {
    userId: data.user.id,
    email: data.user.email,
    accessToken: data.accessToken,
    displayName: data.user.displayName || undefined,
  };
}

export const cloud = {
  onAuthChange(listener: AuthListener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  async getSession(): Promise<CloudSession | null> {
    const stored = await readStored();
    if (!stored) return null;

    try {
      const data = await request<{ user: AuthResponse['user'] }>('/v1/auth/session');
      const session: CloudSession = {
        ...stored,
        userId: data.user.id,
        email: data.user.email,
        displayName: data.user.displayName || undefined,
      };
      await writeStored(session);
      return session;
    } catch (error) {
      if (error instanceof CloudError && error.status === 401) {
        await clearStored();
        return null;
      }
      throw error;
    }
  },

  async signIn(email: string, password: string): Promise<CloudSession> {
    const data = await request<AuthResponse>('/v1/auth/signin', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
    const session = toSession(data);
    await writeStored(session);
    emit(session, 'SIGNED_IN');
    return session;
  },

  async signUp(email: string, password: string, displayName?: string): Promise<CloudSession> {
    const data = await request<AuthResponse>('/v1/auth/signup', {
      method: 'POST',
      body: { email, password, displayName },
      auth: false,
    });
    const session = toSession(data);
    await writeStored(session);
    emit(session, 'SIGNED_UP');
    return session;
  },

  async signOut(): Promise<void> {
    try {
      await request('/v1/auth/signout', { method: 'POST', body: {} });
    } catch {
      // Local sign-out still stands when the server cannot be reached.
    }
    await clearStored();
    emit(null, 'SIGNED_OUT');
  },

  async reauthenticate(email: string, password: string): Promise<void> {
    await request('/v1/auth/reauthenticate', {
      method: 'POST',
      body: { email, password },
    });
  },

  async updatePassword(password: string): Promise<void> {
    await request('/v1/auth/user', { method: 'PATCH', body: { password } });
  },

  async updateDisplayName(displayName: string): Promise<void> {
    const data = await request<{ user: AuthResponse['user'] }>('/v1/auth/user', {
      method: 'PATCH',
      body: { displayName },
    });
    const stored = await readStored();
    if (!stored) return;
    const session: CloudSession = {
      ...stored,
      displayName: data.user.displayName || undefined,
    };
    await writeStored(session);
    emit(session, 'USER_UPDATED');
  },

  async getProfile(): Promise<Record<string, unknown> | null> {
    const data = await request<{ profile: Record<string, unknown> | null }>('/v1/profile');
    return data.profile;
  },

  async upsert(
    table: string,
    row: Record<string, unknown>,
    onConflict: 'id' | 'user_id',
  ): Promise<void> {
    await request(`/v1/data/${table}/upsert`, {
      method: 'POST',
      body: { row, onConflict },
    });
  },

  async pull(table: string, columns: string): Promise<Record<string, unknown>[]> {
    const params = new URLSearchParams({
      columns,
      order: 'updated_at',
      ascending: '1',
    });
    const data = await request<{ rows: Record<string, unknown>[] }>(
      `/v1/data/${table}?${params.toString()}`,
    );
    return data.rows ?? [];
  },

  async deleteAll(table: string): Promise<string[]> {
    const data = await request<{ ids: string[] }>(`/v1/data/${table}`, { method: 'DELETE' });
    return data.ids ?? [];
  },

  async count(table: string, activeOnly: boolean): Promise<number> {
    const active = activeOnly ? '?active=1' : '';
    const data = await request<{ count: number }>(`/v1/data/${table}/count${active}`);
    return data.count ?? 0;
  },

  async getRow(table: string, id: string): Promise<Record<string, unknown> | null> {
    const params = new URLSearchParams({ id, active: '1' });
    const data = await request<{ rows: Record<string, unknown>[] }>(
      `/v1/data/${table}?${params.toString()}`,
    );
    return data.rows?.[0] ?? null;
  },

  async listRows(
    table: string,
    options?: { orderBy?: string; limit?: number },
  ): Promise<Record<string, unknown>[]> {
    const params = new URLSearchParams({ active: '1' });
    if (options?.orderBy) {
      const [column, direction] = options.orderBy.split(' ');
      params.set('order', column);
      params.set('ascending', direction?.toUpperCase() === 'ASC' ? '1' : '0');
    }
    if (options?.limit) params.set('limit', String(options.limit));
    const data = await request<{ rows: Record<string, unknown>[] }>(
      `/v1/data/${table}?${params.toString()}`,
    );
    return data.rows ?? [];
  },

  async insertRow(table: string, row: Record<string, unknown>): Promise<Record<string, unknown>> {
    const data = await request<{ row: Record<string, unknown> }>(`/v1/data/${table}/rows`, {
      method: 'POST',
      body: { row },
    });
    return data.row;
  },

  async updateRow(
    table: string,
    id: string,
    updates: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null> {
    const data = await request<{ row: Record<string, unknown> | null }>(
      `/v1/data/${table}/rows/${id}`,
      { method: 'PATCH', body: { updates, requireActive: true } },
    );
    return data.row;
  },

  async softDelete(table: string, id: string): Promise<void> {
    await request(`/v1/data/${table}/rows/${id}/soft-delete`, { method: 'POST', body: {} });
  },
};
