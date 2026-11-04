import { ReminderLocalRepository } from '@/repositories/local/reminder-local-repository';
import { createUuid } from '@/utils/uuid';
import { ExpoNotificationService } from '@/services/notifications';
import { insertRow, updateRow, softDeleteRow } from '@/database';
import { TABLES } from '@/database';
import type { Reminder, ReminderRepeat } from '@/models';
import type { UUID, SyncStatus } from '@/types';
import { devLog, devError } from '@/utils/dev-logger';

/**
 * Reminder service — handles CRUD + notification scheduling.
 * Keeps notification logic outside of UI screens.
 */
export class ReminderService {
  private repo: ReminderLocalRepository;
  private notifier: ExpoNotificationService;
  private userId: UUID;

  constructor(userId: UUID) {
    this.userId = userId;
    this.repo = new ReminderLocalRepository(userId);
    this.notifier = new ExpoNotificationService();
  }

  /**
   * Create a reminder and optionally schedule a notification.
   */
  async createReminder(
    data: {
      title: string;
      description?: string | null;
      reminder_date: string;
      reminder_time?: string | null;
      notification_enabled?: boolean;
      repeat?: ReminderRepeat;
    },
  ): Promise<Reminder> {
    const now = new Date().toISOString();

    const reminder: Reminder = {
      id: createUuid(),
      user_id: this.userId,
      title: data.title,
      description: data.description ?? null,
      reminder_date: data.reminder_date,
      reminder_time: data.reminder_time ?? null,
      notification_enabled: data.notification_enabled ?? true,
      repeat: data.repeat ?? 'none',
      is_completed: false,
      completed_at: null,
      notification_id: null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
      sync_status: 'local' as SyncStatus,
    };

    await insertRow(TABLES.REMINDERS, this.toRow(reminder));

    // Schedule notification if enabled
    if (reminder.notification_enabled) {
      const notifId = await this.scheduleNotificationForReminder(reminder);
      if (notifId) {
        reminder.notification_id = notifId;
        await updateRow(TABLES.REMINDERS, reminder.id, {
          notification_id: notifId,
        });
      }
    }

    return reminder;
  }

  /**
   * Update a reminder and reschedule notification if needed.
   */
  async updateReminder(
    id: UUID,
    updates: {
      title?: string;
      description?: string | null;
      reminder_date?: string;
      reminder_time?: string | null;
      notification_enabled?: boolean;
      repeat?: ReminderRepeat;
    },
  ): Promise<Reminder> {
    const existing = await this.repo.getById(id);
    if (!existing) throw new Error('Reminder not found');

    const now = new Date().toISOString();
    const updated: Reminder = {
      ...existing,
      ...updates,
      updated_at: now,
      sync_status: 'pending' as SyncStatus,
    };

    await updateRow(TABLES.REMINDERS, id, this.toRow(updated));

    // Handle notification changes
    if (updated.notification_enabled) {
      // Cancel old notification if exists
      if (existing.notification_id) {
        await this.notifier.cancelNotification(existing.notification_id);
      }
      // Schedule new notification
      const notifId = await this.scheduleNotificationForReminder(updated);
      if (notifId) {
        updated.notification_id = notifId;
        await updateRow(TABLES.REMINDERS, id, { notification_id: notifId });
      }
    } else if (existing.notification_id) {
      // Notification was disabled — cancel existing
      await this.notifier.cancelNotification(existing.notification_id);
      updated.notification_id = null;
      await updateRow(TABLES.REMINDERS, id, { notification_id: null });
    }

    return updated;
  }

  /**
   * Toggle the completed status of a reminder.
   */
  async toggleComplete(id: UUID): Promise<Reminder> {
    const existing = await this.repo.getById(id);
    if (!existing) throw new Error('Reminder not found');

    const now = new Date().toISOString();
    const newCompleted = !existing.is_completed;
    const updated: Reminder = {
      ...existing,
      is_completed: newCompleted,
      completed_at: newCompleted ? now : null,
      updated_at: now,
      sync_status: 'pending' as SyncStatus,
    };

    await updateRow(TABLES.REMINDERS, id, this.toRow(updated));

    // Cancel notification if completed
    if (newCompleted && existing.notification_id) {
      await this.notifier.cancelNotification(existing.notification_id);
      updated.notification_id = null;
      await updateRow(TABLES.REMINDERS, id, { notification_id: null });
    }

    return updated;
  }

  /**
   * Delete a reminder and cancel its notification.
   */
  async deleteReminder(id: UUID): Promise<void> {
    const existing = await this.repo.getById(id);
    if (!existing) throw new Error('Reminder not found');

    // Cancel notification
    if (existing.notification_id) {
      await this.notifier.cancelNotification(existing.notification_id);
    }

    await softDeleteRow(TABLES.REMINDERS, id);
  }

  /**
   * Request notification permission from the user.
   */
  async requestNotificationPermission(): Promise<boolean> {
    return this.notifier.requestPermission();
  }

  // ── Helpers ──────────────────────────────────────────────

  private async scheduleNotificationForReminder(reminder: Reminder): Promise<string> {
    try {
      // Build the notification date from reminder_date + reminder_time
      const dateStr = reminder.reminder_date.split('T')[0];
      const timeStr = reminder.reminder_time ?? '09:00';
      const [hours, minutes] = timeStr.split(':').map(Number);

      const notifDate = new Date(dateStr);
      notifDate.setHours(hours, minutes, 0, 0);

      // Don't schedule in the past
      if (notifDate.getTime() <= Date.now()) {
        devLog('reminders', `Skipping notification for "${reminder.title}" — date is in the past`);
        return '';
      }

      const body = reminder.description || `Reminder: ${reminder.title}`;

      return await this.notifier.scheduleNotification({
        title: reminder.title,
        body,
        date: notifDate,
        data: { reminderId: reminder.id },
      });
    } catch (err) {
      devError('reminders', `Failed to schedule notification for reminder ${reminder.id}`, err);
      return '';
    }
  }

  private toRow(reminder: Reminder): Record<string, unknown> {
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
}
