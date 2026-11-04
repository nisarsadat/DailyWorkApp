import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AccountLocalRepository } from '@/repositories/local/account-local-repository';
import type { Account } from '@/models';
import type { CreatePayload, UpdatePayload } from '@/types';
import type { UUID } from '@/types';

// ── Query Keys ───────────────────────────────────────────────
export const accountKeys = {
  all: ['accounts'] as const,
  list: (userId: UUID) => [...accountKeys.all, 'list', userId] as const,
  detail: (userId: UUID, id: UUID) => [...accountKeys.all, 'detail', userId, id] as const,
};

// ── Repository factory (scoped per user) ─────────────────────
function repo(userId: UUID): AccountLocalRepository {
  return new AccountLocalRepository(userId);
}

// ── Queries ──────────────────────────────────────────────────

/** Fetch all active accounts for the current user. */
export function useAccounts(userId: UUID | undefined) {
  return useQuery({
    queryKey: userId ? accountKeys.list(userId) : accountKeys.all,
    queryFn: () => repo(userId!).getAll({ orderBy: 'sort_order ASC, created_at DESC' }),
    enabled: !!userId,
  });
}

/** Fetch a single account by ID. */
export function useAccount(userId: UUID | undefined, accountId: UUID | undefined) {
  return useQuery({
    queryKey: userId && accountId ? accountKeys.detail(userId, accountId) : accountKeys.all,
    queryFn: () => repo(userId!).getById(accountId!),
    enabled: !!userId && !!accountId,
  });
}

// ── Mutations ────────────────────────────────────────────────

/** Create a new account. */
export function useCreateAccount(userId: UUID) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (data: CreatePayload<Account>) => repo(userId).create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: accountKeys.list(userId) });
    },
  });
}

/** Update an existing account. */
export function useUpdateAccount(userId: UUID) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: UUID; data: UpdatePayload<Account> }) =>
      repo(userId).update(id, data),
    onSuccess: (_result, variables) => {
      qc.invalidateQueries({ queryKey: accountKeys.list(userId) });
      qc.invalidateQueries({ queryKey: accountKeys.detail(userId, variables.id) });
    },
  });
}

/** Soft-delete an account (sets deleted_at). */
export function useDeleteAccount(userId: UUID) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: UUID) => repo(userId).softDelete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: accountKeys.list(userId) });
    },
  });
}
