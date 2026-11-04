import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { TransactionService } from '@/services/transaction';
import { TransactionLocalRepository } from '@/repositories/local/transaction-local-repository';
import type { Transaction, TransactionType } from '@/models';
import type { CreatePayload } from '@/types';
import type { UUID } from '@/types';

// ── Query Keys ───────────────────────────────────────────────
export const transactionKeys = {
  all: ['transactions'] as const,
  list: (userId: UUID) => [...transactionKeys.all, 'list', userId] as const,
  filtered: (userId: UUID, filters: string) =>
    [...transactionKeys.all, 'filtered', userId, filters] as const,
  detail: (userId: UUID, id: UUID) =>
    [...transactionKeys.all, 'detail', userId, id] as const,
};

// ── Repository factory ───────────────────────────────────────
function txRepo(userId: UUID): TransactionLocalRepository {
  return new TransactionLocalRepository(userId);
}

// ── Queries ──────────────────────────────────────────────────

/** Fetch all transactions for the current user, ordered by date descending. */
export function useTransactions(userId: UUID | undefined) {
  return useQuery({
    queryKey: userId ? transactionKeys.list(userId) : transactionKeys.all,
    queryFn: () => txRepo(userId!).getAll({ orderBy: 'transaction_date DESC' }),
    enabled: !!userId,
  });
}

/** Fetch a single transaction by ID. */
export function useTransaction(userId: UUID | undefined, transactionId: UUID | undefined) {
  return useQuery({
    queryKey:
      userId && transactionId
        ? transactionKeys.detail(userId, transactionId)
        : transactionKeys.all,
    queryFn: () => txRepo(userId!).getById(transactionId!),
    enabled: !!userId && !!transactionId,
  });
}

// ── Mutations ────────────────────────────────────────────────

/** Create a transaction with automatic balance adjustment. */
export function useCreateTransaction(userId: UUID) {
  const qc = useQueryClient();
  const service = new TransactionService(userId);

  return useMutation({
    mutationFn: (data: CreatePayload<Transaction>) =>
      service.createTransaction(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: transactionKeys.list(userId) });
      qc.invalidateQueries({ queryKey: ['accounts'] });
    },
  });
}

/** Update a transaction with automatic balance reversal and re-application. */
export function useUpdateTransaction(userId: UUID) {
  const qc = useQueryClient();
  const service = new TransactionService(userId);

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: UUID;
      data: {
        amount_cents?: number;
        type?: TransactionType;
        account_id?: UUID;
        category_id?: UUID | null;
        description?: string | null;
        transaction_date?: string;
      };
    }) => service.updateTransaction(id, data),
    onSuccess: (_result, variables) => {
      qc.invalidateQueries({ queryKey: transactionKeys.list(userId) });
      qc.invalidateQueries({
        queryKey: transactionKeys.detail(userId, variables.id),
      });
      qc.invalidateQueries({ queryKey: ['accounts'] });
    },
  });
}

/** Delete a transaction with automatic balance reversal. */
export function useDeleteTransaction(userId: UUID) {
  const qc = useQueryClient();
  const service = new TransactionService(userId);

  return useMutation({
    mutationFn: (id: UUID) => service.deleteTransaction(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: transactionKeys.list(userId) });
      qc.invalidateQueries({ queryKey: ['accounts'] });
    },
  });
}
