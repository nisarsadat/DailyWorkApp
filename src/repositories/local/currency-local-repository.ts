import { BaseLocalRepository } from './base-local-repository';
import { TABLES } from '@/database';
import { getDatabase } from '@/database';
import type { Currency } from '@/models';
import type { UUID } from '@/types';

/**
 * Local SQLite implementation of the Currency repository.
 */
export class CurrencyLocalRepository extends BaseLocalRepository<Currency> {
  protected readonly tableName = TABLES.CURRENCIES;

  constructor(protected readonly userId: UUID) {
    super();
  }

  protected toRow(currency: Currency): Record<string, unknown> {
    return {
      id: currency.id,
      user_id: currency.user_id,
      code: currency.code,
      name: currency.name,
      symbol: currency.symbol,
      rate: currency.rate,
      is_active: currency.is_active ? 1 : 0,
      is_base: currency.is_base ? 1 : 0,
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
      is_active: (row.is_active as number) === 1,
      is_base: (row.is_base as number) === 1,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      deleted_at: row.deleted_at as string | null,
      sync_status: row.sync_status as Currency['sync_status'],
    };
  }

  /** Get only active currencies. */
  async getActive(): Promise<Currency[]> {
    return this.getAll({ where: 'is_active = 1', orderBy: 'is_base DESC, code ASC' });
  }

  /** Find a currency by its code. */
  async getByCode(code: string): Promise<Currency | null> {
    const rows = await this.getAll({
      where: 'code = ?',
      params: [code],
      limit: 1,
    });
    return rows.length > 0 ? rows[0] : null;
  }

  /** Check if a currency code already exists (for duplicate prevention). */
  async codeExists(code: string, excludeId?: UUID): Promise<boolean> {
    const database = await getDatabase();
    const where = excludeId
      ? 'user_id = ? AND code = ? AND id != ? AND deleted_at IS NULL'
      : 'user_id = ? AND code = ? AND deleted_at IS NULL';
    const params = excludeId
      ? [this.userId, code, excludeId]
      : [this.userId, code];
    const result = await database.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM ${this.tableName} WHERE ${where}`,
      params,
    );
    return (result?.cnt ?? 0) > 0;
  }
}
