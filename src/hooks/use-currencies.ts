import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CurrencyLocalRepository } from '@/repositories/local/currency-local-repository';
import { CurrencyService } from '@/services/currency';
import type { Currency } from '@/models';
import type { UUID } from '@/types';

// ── Query Keys ───────────────────────────────────────────────
export const currencyKeys = {
  all: ['currencies'] as const,
  list: (userId: UUID) => [...currencyKeys.all, 'list', userId] as const,
  detail: (userId: UUID, id: UUID) => [...currencyKeys.all, 'detail', userId, id] as const,
};

// ── Repository factory ───────────────────────────────────────
function repo(userId: UUID): CurrencyLocalRepository {
  return new CurrencyLocalRepository(userId);
}

// ── Queries ──────────────────────────────────────────────────

/** Fetch all active currencies for the current user. */
export function useActiveCurrencies(userId: UUID | undefined) {
  return useQuery({
    queryKey: userId ? currencyKeys.list(userId) : currencyKeys.all,
    queryFn: () => repo(userId!).getActive(),
    enabled: !!userId,
  });
}

/** Fetch all currencies (active + inactive) for the current user. */
export function useAllCurrencies(userId: UUID | undefined) {
  return useQuery({
    queryKey: userId ? [...currencyKeys.list(userId), 'all'] : currencyKeys.all,
    queryFn: () => repo(userId!).getAll({ orderBy: 'is_base DESC, code ASC' }),
    enabled: !!userId,
  });
}

/** Fetch a single currency by ID. */
export function useCurrency(userId: UUID | undefined, currencyId: UUID | undefined) {
  return useQuery({
    queryKey: userId && currencyId ? currencyKeys.detail(userId, currencyId) : currencyKeys.all,
    queryFn: () => repo(userId!).getById(currencyId!),
    enabled: !!userId && !!currencyId,
  });
}

// ── Mutations ────────────────────────────────────────────────

/** Create a new currency. */
export function useCreateCurrency(userId: UUID) {
  const qc = useQueryClient();
  const service = new CurrencyService(userId);

  return useMutation({
    mutationFn: (data: { code: string; name: string; symbol: string; rate: number }) =>
      service.createCurrency(data, userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: currencyKeys.list(userId) });
    },
  });
}

/** Update an existing currency. */
export function useUpdateCurrency(userId: UUID) {
  const qc = useQueryClient();
  const service = new CurrencyService(userId);

  return useMutation({
    mutationFn: ({ id, data }: { id: UUID; data: { name?: string; symbol?: string; rate?: number; is_active?: boolean } }) =>
      service.updateCurrency(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: currencyKeys.list(userId) });
    },
  });
}

/** Soft-delete a currency. */
export function useDeleteCurrency(userId: UUID) {
  const qc = useQueryClient();
  const service = new CurrencyService(userId);

  return useMutation({
    mutationFn: (id: UUID) => service.deleteCurrency(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: currencyKeys.list(userId) });
    },
  });
}
