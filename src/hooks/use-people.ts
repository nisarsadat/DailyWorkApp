import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PersonService, type PersonLoanSummary } from '@/services/person';
import { PersonLocalRepository } from '@/repositories/local/person-local-repository';
import type { Person } from '@/models';
import type { UUID, CreatePayload, UpdatePayload } from '@/types';

// ── Query Keys ───────────────────────────────────────────────
export const personKeys = {
  all: ['people'] as const,
  list: (userId: UUID) => [...personKeys.all, 'list', userId] as const,
  detail: (userId: UUID, id: UUID) => [...personKeys.all, 'detail', userId, id] as const,
  balance: (userId: UUID, id: UUID) => [...personKeys.all, 'balance', userId, id] as const,
  loans: (userId: UUID, id: UUID) => [...personKeys.all, 'loans', userId, id] as const,
  statement: (userId: UUID, id: UUID) => [...personKeys.all, 'statement', userId, id] as const,
};

// ── Repository / service factories ──────────────────────────
function personRepo(userId: UUID): PersonLocalRepository {
  return new PersonLocalRepository(userId);
}

function personService(userId: UUID): PersonService {
  return new PersonService(userId);
}

// ── Queries ──────────────────────────────────────────────────

/** Fetch all people for the current user. */
export function usePeople(userId: UUID | undefined) {
  return useQuery({
    queryKey: userId ? personKeys.list(userId) : personKeys.all,
    queryFn: () => personRepo(userId!).getAll({ orderBy: 'name COLLATE NOCASE ASC' }),
    enabled: !!userId,
  });
}

/** Fetch a single person by ID. */
export function usePerson(userId: UUID | undefined, personId: UUID | undefined) {
  return useQuery({
    queryKey: userId && personId ? personKeys.detail(userId, personId) : personKeys.all,
    queryFn: () => personRepo(userId!).getById(personId!),
    enabled: !!userId && !!personId,
  });
}

/** Aggregated balance + statistics for one person. */
export function usePersonBalance(userId: UUID | undefined, personId: UUID | undefined) {
  return useQuery({
    queryKey: userId && personId ? personKeys.balance(userId, personId) : personKeys.all,
    queryFn: () => personService(userId!).getPersonBalance(personId!),
    enabled: !!userId && !!personId,
  });
}

/** Chronological statement lines for one person. */
export function usePersonStatement(userId: UUID | undefined, personId: UUID | undefined) {
  return useQuery({
    queryKey: userId && personId ? personKeys.statement(userId, personId) : personKeys.all,
    queryFn: () => personService(userId!).getPersonStatement(personId!),
    enabled: !!userId && !!personId,
  });
}

/** Per-loan summaries (remaining amount + progress) for one person. */
export function usePersonLoanSummaries(userId: UUID | undefined, personId: UUID | undefined) {
  return useQuery({
    queryKey: userId && personId ? personKeys.loans(userId, personId) : personKeys.all,
    queryFn: (): Promise<PersonLoanSummary[]> =>
      personService(userId!).getPersonLoanSummaries(personId!),
    enabled: !!userId && !!personId,
  });
}

// ── Mutations ────────────────────────────────────────────────

function invalidatePeople(qc: ReturnType<typeof useQueryClient>, userId: UUID) {
  qc.invalidateQueries({ queryKey: personKeys.list(userId) });
  qc.invalidateQueries({ queryKey: personKeys.all });
}

/** Create a person. */
export function useCreatePerson(userId: UUID) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (data: CreatePayload<Person>) => personService(userId).createPerson(data),
    onSuccess: (person) => {
      invalidatePeople(qc, userId);
      qc.invalidateQueries({ queryKey: personKeys.detail(userId, person.id) });
    },
  });
}

/** Update a person's profile. */
export function useUpdatePerson(userId: UUID) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: UUID; data: UpdatePayload<Person> }) =>
      personService(userId).updatePerson(id, data),
    onSuccess: (_result, variables) => {
      invalidatePeople(qc, userId);
      qc.invalidateQueries({ queryKey: personKeys.detail(userId, variables.id) });
      qc.invalidateQueries({ queryKey: personKeys.balance(userId, variables.id) });
      qc.invalidateQueries({ queryKey: personKeys.statement(userId, variables.id) });
    },
  });
}

/** Archive (soft-delete) a person. Loans are kept and stay usable. */
export function useDeletePerson(userId: UUID) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: UUID) => personService(userId).deletePerson(id),
    onSuccess: (_result, personId) => {
      invalidatePeople(qc, userId);
      qc.invalidateQueries({ queryKey: personKeys.detail(userId, personId) });
      qc.invalidateQueries({ queryKey: ['loans'] });
    },
  });
}
