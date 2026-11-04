import { BaseLocalRepository } from './base-local-repository';
import { TABLES } from '@/database';
import type { Reminder } from '@/models';
import type { UUID } from '@/types';

/**
 * Local SQLite implementation of the Reminder repository.
 */
export class ReminderLocalRepository extends BaseLocalRepository<Reminder> {
  protected readonly tableName = TABLES.REMINDERS;

  constructor(protected readonly userId: UUID) {
    super();
  }

  protected toRow(reminder: Reminder): Record<string, unknown> {
    return {
      id: reminder.id,
      user_id: reminder.user_id,
      title: reminder.title,
      description: reminder.description,
      reminder_date: reminder.reminder_date,
      reminder_time: reminder.reminder_time,
      notification_enabled: reminder.notification_enabled ? 1 : 0,
      repeat: reminder.repeat,
      is_completed: reminder.is_completed ? 1 : 0,
      completed_at: reminder.completed_at,
      notification_id: reminder.notification_id,
      created_at: reminder.created_at,
      updated_at: reminder.updated_at,
      deleted_at: reminder.deleted_at,
      sync_status: reminder.sync_status,
    };
  }

  protected fromRow(row: Record<string, unknown>): Reminder {
    return {
      id: row.id as UUID,
      user_id: row.user_id as UUID,
      title: row.title as string,
      description: row.description as string | null,
      reminder_date: row.reminder_date as string,
      reminder_time: row.reminder_time as string | null,
      notification_enabled: (row.notification_enabled as number) === 1,
      repeat: row.repeat as Reminder['repeat'],
      is_completed: (row.is_completed as number) === 1,
      completed_at: row.completed_at as string | null,
      notification_id: row.notification_id as string | null,
      created_at: row.created_at as string,
      updated_at: row.updated_at as string,
      deleted_at: row.deleted_at as string | null,
      sync_status: row.sync_status as Reminder['sync_status'],
    };
  }

  /** Get upcoming (non-completed, non-overdue) reminders. */
  async getUpcoming(): Promise<Reminder[]> {
    const today = new Date().toISOString().split('T')[0];
    return this.getAll({
      where: 'is_completed = 0 AND reminder_date >= ?',
      params: [today],
      orderBy: 'reminder_date ASC',
    });
  }

  /** Get overdue (non-completed, past due) reminders. */
  async getOverdue(): Promise<Reminder[]> {
    const today = new Date().toISOString().split('T')[0];
    return this.getAll({
      where: 'is_completed = 0 AND reminder_date < ?',
      params: [today],
      orderBy: 'reminder_date ASC',
    });
  }
}
