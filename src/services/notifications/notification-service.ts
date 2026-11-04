import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { devLog, devError } from '@/utils/dev-logger';

export interface NotificationSchedule {
  title: string;
  body: string;
  date: Date;
  data?: Record<string, unknown>;
}

export interface NotificationService {
  /** Request notification permissions */
  requestPermission(): Promise<boolean>;
  /** Schedule a local notification */
  scheduleNotification(schedule: NotificationSchedule): Promise<string>;
  /** Cancel a scheduled notification by ID */
  cancelNotification(notificationId: string): Promise<void>;
  /** Cancel all scheduled notifications */
  cancelAllNotifications(): Promise<void>;
}

/**
 * Expo-based notification service.
 * Handles local notification scheduling for reminders.
 */
export class ExpoNotificationService implements NotificationService {
  constructor() {
    // Configure how notifications appear when app is in foreground
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  }

  async requestPermission(): Promise<boolean> {
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        devLog('notifications', 'Notification permission denied');
        return false;
      }

      // Android needs a notification channel
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('reminders', {
          name: 'Reminders',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
        });
      }

      devLog('notifications', 'Notification permission granted');
      return true;
    } catch (err) {
      devError('notifications', 'Failed to request permission', err);
      return false;
    }
  }

  async scheduleNotification(schedule: NotificationSchedule): Promise<string> {
    try {
      // Don't schedule in the past
      if (schedule.date.getTime() <= Date.now()) {
        devLog('notifications', 'Skipping notification scheduling — date is in the past');
        return '';
      }

      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: schedule.title,
          body: schedule.body,
          data: schedule.data ?? {},
          sound: true,
          ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: schedule.date,
        },
      });

      devLog('notifications', `Scheduled notification ${id} for ${schedule.date.toISOString()}`);
      return id;
    } catch (err) {
      devError('notifications', 'Failed to schedule notification', err);
      return '';
    }
  }

  async cancelNotification(notificationId: string): Promise<void> {
    try {
      await Notifications.cancelScheduledNotificationAsync(notificationId);
      devLog('notifications', `Cancelled notification ${notificationId}`);
    } catch (err) {
      devError('notifications', `Failed to cancel notification ${notificationId}`, err);
    }
  }

  async cancelAllNotifications(): Promise<void> {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
      devLog('notifications', 'Cancelled all notifications');
    } catch (err) {
      devError('notifications', 'Failed to cancel all notifications', err);
    }
  }
}
