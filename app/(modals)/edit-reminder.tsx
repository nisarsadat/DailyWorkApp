import React from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useReminder, useUpdateReminder, useDeleteReminder } from '../../src/hooks/use-reminders';
import { ReminderForm } from '../../src/components/forms/reminder-form';
import { Text } from '../../src/components/ui/text';
import { useTheme } from '../../src/hooks';
import type { UUID } from '../../src/types';

export default function EditReminderModal() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const reminderId = id as UUID;

  const { data: reminder, isLoading } = useReminder(reminderId);
  const updateReminder = useUpdateReminder();
  const deleteReminder = useDeleteReminder();


  if (isLoading) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textSecondary }}>{t('common.loading')}</Text>
      </View>
    );
  }

  if (!reminder) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textSecondary }}>{t('common.notFound')}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ReminderForm
        initialData={{
          title: reminder.title,
          description: reminder.description ?? undefined,
          reminder_date: new Date(reminder.reminder_date),
          reminder_time: (() => {
            if (!reminder.reminder_time) return undefined;
            const [h, m] = reminder.reminder_time.split(':').map(Number);
            const d = new Date();
            d.setHours(h, m, 0, 0);
            return d;
          })(),
          repeat_option: reminder.repeat as 'none' | 'daily' | 'weekly' | 'monthly',
          notification_enabled: reminder.notification_enabled,
        }}
        onSubmit={(data) => {
          updateReminder.mutate(
            {
              reminderId,
              data: {
                title: data.title,
                description: data.description ?? null,
                reminder_date: data.reminder_date.toISOString(),
                reminder_time: data.reminder_time
                  ? `${String(data.reminder_time.getHours()).padStart(2, '0')}:${String(data.reminder_time.getMinutes()).padStart(2, '0')}`
                  : null,
                repeat: (data.repeat_option as 'none' | 'daily' | 'weekly' | 'monthly') ?? 'none',
                notification_enabled: data.notification_enabled ?? true,
              },
            },
            { onSuccess: () => router.back() },
          );
        }}
        onCancel={() => {
          Alert.alert(t('reminders.form.delete'), t('reminders.form.deleteConfirm'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('common.delete'),
              style: 'destructive',
              onPress: () => {
                deleteReminder.mutate(reminderId, {
                  onSuccess: () => router.back(),
                });
              },
            },
          ]);
        }}
        isLoading={updateReminder.isPending}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { justifyContent: 'center', alignItems: 'center' },
});
