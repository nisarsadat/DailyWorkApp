import { BaseRemoteRepository } from './base-remote-repository';
import type { Loan } from '@/models';
import type { UUID } from '@/types';

/**
 * Remote Supabase implementation of the Loan repository.
 *
 * The `loans` table must exist in Supabase (see migration 002).
 * RLS enforces user_id isolation server-side.
 */
export class LoanRemoteRepository extends BaseRemoteRepository<Loan> {
  protected readonly tableName = 'loans';

  protected toRow(loan: Loan): Record<string, unknown> {
    return {
      id: loan.id,
      user_id: loan.user_id,
      contact_name: loan.contact_name,
      contact_phone: loan.contact_phone,
      person_id: loan.person_id,
      type: loan.type,
      principal_cents: loan.principal_cents,
      paid_cents: loan.paid_cents,
      interest_rate: loan.interest_rate,
      currency: loan.currency,
      description: loan.description,
      loan_date: loan.loan_date,
      due_date: loan.due_date,
      completed_at: loan.completed_at,
      account_id: loan.account_id,
      created_at: loan.created_at,
      updated_at: loan.updated_at,
      deleted_at: loan.deleted_at,
      sync_status: loan.sync_status,
    };
  }

  protected fromRow(row: Record<string, unknown>): Loan {
    return {
      id: row.id as UUID,
      user_id: row.user_id as UUID,
      contact_name: row.contact_name as string,
      contact_phone: row.contact_phone as string | null,
      person_id: (row.person_id as UUID | null) ?? null,
      type: row.type as Loan['type'],
      principal_cents: row.principal_cents as number,
      paid_cents: row.paid_cents as number,
      interest_rate: row.interest_rate as number,
      currency: row.currency as string,
      description: row.description as string | null,
      loan_date: row.loan_date as string,
      due_date: row.due_date as string | null,
      completed_at: row.completed_at as string | null,
      account_id: row.account_id as UUID | null,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      deleted_at: row.deleted_at as string | null,
      sync_status: row.sync_status as Loan['sync_status'],
    };
  }
}
