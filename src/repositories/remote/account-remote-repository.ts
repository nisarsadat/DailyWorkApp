import { BaseRemoteRepository } from './base-remote-repository';
import type { Account } from '@/models';
import type { UUID } from '@/types';

/**
 * Remote Supabase implementation of the Account repository.
 *
 * The `accounts` table must exist in Supabase (see migration 002).
 * RLS enforces user_id isolation server-side.
 */
export class AccountRemoteRepository extends BaseRemoteRepository<Account> {
  protected readonly tableName = 'accounts';

  protected toRow(account: Account): Record<string, unknown> {
    return {
      id: account.id,
      user_id: account.user_id,
      name: account.name,
      type: account.type,
      currency: account.currency,
      balance_cents: account.balance_cents,
      icon: account.icon,
      sort_order: account.sort_order,
      is_active: account.is_active,
      created_at: account.created_at,
      updated_at: account.updated_at,
      deleted_at: account.deleted_at,
      sync_status: account.sync_status,
    };
  }

  protected fromRow(row: Record<string, unknown>): Account {
    return {
      id: row.id as UUID,
      user_id: row.user_id as UUID,
      name: row.name as string,
      type: row.type as Account['type'],
      currency: row.currency as string,
      balance_cents: row.balance_cents as number,
      icon: row.icon as string | null,
      sort_order: row.sort_order as number,
      is_active: row.is_active as boolean,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      deleted_at: row.deleted_at as string | null,
      sync_status: row.sync_status as Account['sync_status'],
    };
  }
}
