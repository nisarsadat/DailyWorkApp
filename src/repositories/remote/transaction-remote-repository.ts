import { BaseRemoteRepository } from './base-remote-repository';
import type { Transaction } from '@/models';
import type { UUID } from '@/types';

/**
 * Remote Supabase implementation of the Transaction repository.
 *
 * The `transactions` table must exist in Supabase (see migration 002).
 * RLS enforces user_id isolation server-side.
 */
export class TransactionRemoteRepository extends BaseRemoteRepository<Transaction> {
  protected readonly tableName = 'transactions';

  protected toRow(transaction: Transaction): Record<string, unknown> {
    return {
      id: transaction.id,
      user_id: transaction.user_id,
      amount_cents: transaction.amount_cents,
      type: transaction.type,
      account_id: transaction.account_id,
      category_id: transaction.category_id,
      description: transaction.description,
      transaction_date: transaction.transaction_date,
      to_account_id: transaction.to_account_id,
      loan_id: transaction.loan_id,
      receipt_path: transaction.receipt_path,
      created_at: transaction.created_at,
      updated_at: transaction.updated_at,
      deleted_at: transaction.deleted_at,
      sync_status: transaction.sync_status,
    };
  }

  protected fromRow(row: Record<string, unknown>): Transaction {
    return {
      id: row.id as UUID,
      user_id: row.user_id as UUID,
      amount_cents: row.amount_cents as number,
      type: row.type as Transaction['type'],
      account_id: row.account_id as UUID,
      category_id: row.category_id as UUID,
      description: row.description as string | null,
      transaction_date: row.transaction_date as string,
      to_account_id: row.to_account_id as UUID | null,
      loan_id: row.loan_id as UUID | null,
      receipt_path: row.receipt_path as string | null,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      deleted_at: row.deleted_at as string | null,
      sync_status: row.sync_status as Transaction['sync_status'],
    };
  }
}
