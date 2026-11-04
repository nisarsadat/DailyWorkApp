import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CategoryLocalRepository } from '@/repositories/local/category-local-repository';
import { ensureDefaultCategories } from '@/database';
import type { UUID } from '@/types';

// ── Query Keys ───────────────────────────────────────────────
export const categoryKeys = {
  all: ['categories'] as const,
  list: (userId: UUID) => [...categoryKeys.all, 'list', userId] as const,
};

// ── Repository factory ───────────────────────────────────────
function catRepo(userId: UUID): CategoryLocalRepository {
  return new CategoryLocalRepository(userId);
}

// ── Queries ──────────────────────────────────────────────────

/** Fetch all categories for the current user. */
export function useCategories(userId: UUID | undefined) {
  return useQuery({
    queryKey: userId ? categoryKeys.list(userId) : categoryKeys.all,
    queryFn: () => catRepo(userId!).getAll({ orderBy: 'sort_order ASC' }),
    enabled: !!userId,
  });
}

// ── Mutations ────────────────────────────────────────────────

/** Ensure default categories exist for a user, then refetch. */
export function useEnsureDefaultCategories(userId: UUID) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: () => ensureDefaultCategories(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: categoryKeys.list(userId) });
    },
  });
}
