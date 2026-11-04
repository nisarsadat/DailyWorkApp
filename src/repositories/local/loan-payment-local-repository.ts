import { BaseLocalRepository } from './base-local-repository';
import { TABLES } from '@/database';
import type { LoanPayment } from '@/models';
import type { UUID } from '@/types';

/**
 * Local SQLite implementation of the LoanPayment repository.
 */
export class LoanPaymentLocalRepository extends BaseLocalRepository<LoanPayment> {
  protected readonly tableName = TABLES.LOAN_PAYMENTS;

  constructor(protected readonly userId: UUID) {
    super();
  }

  protected toRow(payment: LoanPayment): Record<string, unknown> {
    return {
      id: payment.id,
      user_id: payment.user_id,
      loan_id: payment.loan_id,
      amount_cents: payment.amount_cents,
      payment_date: payment.payment_date,
      account_id: payment.account_id,
      description: payment.description,
      created_at: payment.created_at,
      updated_at: payment.updated_at,
      deleted_at: payment.deleted_at,
      sync_status: payment.sync_status,
    };
  }

  protected fromRow(row: Record<string, unknown>): LoanPayment {
    return {
      id: row.id as UUID,
      user_id: row.user_id as UUID,
      loan_id: row.loan_id as UUID,
      amount_cents: row.amount_cents as number,
      payment_date: row.payment_date as string,
      account_id: row.account_id as UUID | null,
      description: row.description as string | null,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      deleted_at: row.deleted_at as string | null,
      sync_status: row.sync_status as LoanPayment['sync_status'],
    };
  }
}
