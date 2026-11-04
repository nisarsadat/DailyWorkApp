import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { ReminderLocalRepository } from '../repositories/local/reminder-local-repository';
import { ReminderService } from '../services/reminder/reminder-service';
import { useAuth } from '../providers/auth-provider';
import type { UUID } from '../types';

function repo(userId: UUID): ReminderLocalRepository {
  return new ReminderLocalRepository(userId);
}

function service(userId: UUID): ReminderService {
  return new ReminderService(userId);
}

// ── Queries ──

export function useReminders(completed?: boolean) {
  const { session } = useAuth();
  const userId = session?.userId ?? '';

  return useQuery({
    queryKey: ['reminders', userId, completed],
    queryFn: async () => {
      const r = repo(userId);
      const all = await r.getAll();
      if (completed === true) return all.filter((item) => item.is_completed);
      if (completed === false) return all.filter((item) => !item.is_completed);
      return all;
    },
    enabled: !!userId,
  });
}

export function useUpcomingReminders() {
  const { session } = useAuth();
  const userId = session?.userId ?? '';

  return useQuery({
    queryKey: ['reminders', 'upcoming', userId],
    queryFn: () => repo(userId).getUpcoming(),
    enabled: !!userId,
  });
}

export function useOverdueReminders() {
  const { session } = useAuth();
  const userId = session?.userId ?? '';

  return useQuery({
    queryKey: ['reminders', 'overdue', userId],
    queryFn: () => repo(userId).getOverdue(),
    enabled: !!userId,
  });
}

export function useReminder(id: UUID | undefined) {
  const { session } = useAuth();
  const userId = session?.userId ?? '';

  return useQuery({
    queryKey: ['reminder', id, userId],
    queryFn: () => repo(userId).getById(id!),
    enabled: !!userId && !!id,
  });
}

// ── Mutations ──

export function useCreateReminder() {
  const { session } = useAuth();
  const userId = session?.userId ?? '';
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Parameters<ReminderService['createReminder']>[0]) =>
      service(userId).createReminder(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reminders', userId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useUpdateReminder() {
  const { session } = useAuth();
  const userId = session?.userId ?? '';
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      reminderId,
      data,
    }: {
      reminderId: UUID;
      data: Parameters<ReminderService['updateReminder']>[1];
    }) => service(userId).updateReminder(reminderId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reminders', userId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useCompleteReminder() {
  const { session } = useAuth();
  const userId = session?.userId ?? '';
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (reminderId: UUID) =>
      service(userId).toggleComplete(reminderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reminders', userId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteReminder() {
  const { session } = useAuth();
  const userId = session?.userId ?? '';
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (reminderId: UUID) =>
      service(userId).deleteReminder(reminderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reminders', userId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

// ── Derived ──

export function useReminderStats() {
  const { data: allReminders = [] } = useReminders();
  return useMemo(() => {
    const active = allReminders.filter((r) => !r.is_completed);
    const completed = allReminders.filter((r) => r.is_completed);
    const overdue = active.filter(
      (r) => new Date(r.reminder_date) < new Date()
    );
    return { total: allReminders.length, active: active.length, completed: completed.length, overdue: overdue.length };
  }, [allReminders]);
}
