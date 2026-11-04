import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ReminderForm } from '../../src/components/forms/reminder-form';
import { useCreateReminder } from '../../src/hooks/use-reminders';
import { Text } from '../../src/components/ui/text';
import { useTheme } from '../../src/hooks';

export default function AddReminderModal() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const createReminder = useCreateReminder();

  if (createReminder.isError) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.error }]}>
          {t('reminders.form.createError')}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ReminderForm
        onSubmit={(data) => {
          createReminder.mutate(
            {
              title: data.title,
              description: data.description ?? null,
              reminder_date: data.reminder_date.toISOString(),
              reminder_time: data.reminder_time
                ? `${String(data.reminder_time.getHours()).padStart(2, '0')}:${String(data.reminder_time.getMinutes()).padStart(2, '0')}`
                : null,
              repeat: (data.repeat_option as 'none' | 'daily' | 'weekly' | 'monthly') ?? 'none',
              notification_enabled: data.notification_enabled ?? true,
            },
            {
              onSuccess: () => router.back(),
            },
          );
        }}
        onCancel={() => router.back()}
        isLoading={createReminder.isPending}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  errorText: { textAlign: 'center', marginTop: 40, fontSize: 16 },
});
