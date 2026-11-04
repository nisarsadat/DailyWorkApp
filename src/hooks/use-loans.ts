import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { LoanService } from '@/services/loan';
import { LoanLocalRepository } from '@/repositories/local/loan-local-repository';
import { getDatabase } from '@/database';
import { TABLES } from '@/database';
import { personKeys } from '@/hooks/use-people';
import type { LoanPayment } from '@/models';
import type { UUID } from '@/types';

// ── Query Keys ───────────────────────────────────────────────
export const loanKeys = {
  all: ['loans'] as const,
  list: (userId: UUID) => [...loanKeys.all, 'list', userId] as const,
  detail: (userId: UUID, id: UUID) => [...loanKeys.all, 'detail', userId, id] as const,
  payments: (userId: UUID, loanId: UUID) =>
    [...loanKeys.all, 'payments', userId, loanId] as const,
  allPayments: (userId: UUID) => [...loanKeys.all, 'payments', 'all', userId] as const,
};

/** Map a raw `loan_payments` row onto the domain model. */
function mapPaymentRow(row: Record<string, unknown>): LoanPayment {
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

// ── Repository factory ───────────────────────────────────────
function loanRepo(userId: UUID): LoanLocalRepository {
  return new LoanLocalRepository(userId);
}



// ── Queries ──────────────────────────────────────────────────

/** Fetch all loans for the current user. */
export function useLoans(userId: UUID | undefined) {
  return useQuery({
    queryKey: userId ? loanKeys.list(userId) : loanKeys.all,
    queryFn: () => loanRepo(userId!).getAll({ orderBy: 'created_at DESC' }),
    enabled: !!userId,
  });
}

/** Fetch a single loan by ID. */
export function useLoan(userId: UUID | undefined, loanId: UUID | undefined) {
  return useQuery({
    queryKey: userId && loanId ? loanKeys.detail(userId, loanId) : loanKeys.all,
    queryFn: () => loanRepo(userId!).getById(loanId!),
    enabled: !!userId && !!loanId,
  });
}

/** Fetch all payments for a loan. */
export function useLoanPayments(userId: UUID | undefined, loanId: UUID | undefined) {
  return useQuery({
    queryKey: userId && loanId ? loanKeys.payments(userId, loanId) : loanKeys.all,
    queryFn: async () => {
      const db = await getDatabase();
      const rows = await db.getAllAsync<Record<string, unknown>>(
        `SELECT * FROM ${TABLES.LOAN_PAYMENTS} WHERE loan_id = ? AND user_id = ? AND deleted_at IS NULL ORDER BY payment_date DESC`,
        [loanId!, userId!],
      );
      return rows.map(mapPaymentRow);
    },
    enabled: !!userId && !!loanId,
  });
}

/**
 * Fetch every repayment of the current user.
 * Used by the loans report, which aggregates repayments across all loans.
 */
export function useAllLoanPayments(userId: UUID | undefined) {
  return useQuery({
    queryKey: userId ? loanKeys.allPayments(userId) : loanKeys.all,
    queryFn: async () => {
      const db = await getDatabase();
      const rows = await db.getAllAsync<Record<string, unknown>>(
        `SELECT * FROM ${TABLES.LOAN_PAYMENTS} WHERE user_id = ? AND deleted_at IS NULL ORDER BY payment_date DESC`,
        [userId!],
      );
      return rows.map(mapPaymentRow);
    },
    enabled: !!userId,
  });
}

// ── Mutations ────────────────────────────────────────────────

/** Create a loan with automatic balance adjustment. */
export function useCreateLoan(userId: UUID) {
  const qc = useQueryClient();
  const service = new LoanService(userId);

  return useMutation({
    mutationFn: (data: Parameters<typeof service.createLoan>[0]) =>
      service.createLoan(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: loanKeys.list(userId) });
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: personKeys.all });
    },
  });
}

/** Update a loan with automatic balance reversal and re-application. */
export function useUpdateLoan(userId: UUID) {
  const qc = useQueryClient();
  const service = new LoanService(userId);

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: UUID;
      data: Parameters<typeof service.updateLoan>[1];
    }) => service.updateLoan(id, data),
    onSuccess: (_result, variables) => {
      qc.invalidateQueries({ queryKey: loanKeys.list(userId) });
      qc.invalidateQueries({ queryKey: loanKeys.detail(userId, variables.id) });
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: personKeys.all });
    },
  });
}

/** Delete a loan with automatic balance reversal. */
export function useDeleteLoan(userId: UUID) {
  const qc = useQueryClient();
  const service = new LoanService(userId);

  return useMutation({
    mutationFn: (id: UUID) => service.deleteLoan(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: loanKeys.list(userId) });
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: personKeys.all });
    },
  });
}

/** Record a repayment against a loan. */
export function useRecordRepayment(userId: UUID) {
  const qc = useQueryClient();
  const service = new LoanService(userId);

  return useMutation({
    mutationFn: ({
      loanId,
      amountCents,
      accountId,
      paymentDate,
      description,
    }: {
      loanId: UUID;
      amountCents: number;
      accountId: UUID | null;
      paymentDate: string;
      description?: string;
    }) => service.recordRepayment(loanId, amountCents, accountId, paymentDate, description),
    onSuccess: (_result, variables) => {
      qc.invalidateQueries({ queryKey: loanKeys.list(userId) });
      qc.invalidateQueries({ queryKey: loanKeys.detail(userId, variables.loanId) });
      qc.invalidateQueries({ queryKey: loanKeys.payments(userId, variables.loanId) });
      qc.invalidateQueries({ queryKey: loanKeys.allPayments(userId) });
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: personKeys.all });
    },
  });
}

/** Delete a repayment and reverse its effects. */
export function useDeleteRepayment(userId: UUID) {
  const qc = useQueryClient();
  const service = new LoanService(userId);

  return useMutation({
    mutationFn: (paymentId: UUID) => service.deleteRepayment(paymentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: loanKeys.list(userId) });
      qc.invalidateQueries({ queryKey: loanKeys.allPayments(userId) });
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: personKeys.all });
    },
  });
}
