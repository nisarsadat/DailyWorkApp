import { BaseRemoteRepository } from './base-remote-repository';
import type { Currency } from '@/models';
import type { UUID } from '@/types';

/**
 * Remote Supabase implementation of the Currency repository.
 *
 * The `currencies` table must exist in Supabase (see migration 005).
 * RLS enforces user_id isolation server-side.
 */
export class CurrencyRemoteRepository extends BaseRemoteRepository<Currency> {
  protected readonly tableName = 'currencies';

  protected toRow(currency: Currency): Record<string, unknown> {
    return {
      id: currency.id,
      user_id: currency.user_id,
      code: currency.code,
      name: currency.name,
      symbol: currency.symbol,
      rate: currency.rate,
      is_active: currency.is_active,
      is_base: currency.is_base,
      created_at: currency.created_at,
      updated_at: currency.updated_at,
      deleted_at: currency.deleted_at,
      sync_status: currency.sync_status,
    };
  }

  protected fromRow(row: Record<string, unknown>): Currency {
    return {
      id: row.id as UUID,
      user_id: row.user_id as UUID,
      code: row.code as string,
      name: row.name as string,
      symbol: row.symbol as string,
      rate: row.rate as number,
      is_active: row.is_active as boolean,
      is_base: row.is_base as boolean,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      deleted_at: row.deleted_at as string | null,
      sync_status: row.sync_status as Currency['sync_status'],
    };
  }
}
