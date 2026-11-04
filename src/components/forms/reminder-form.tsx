import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Platform } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../ui/text';
import { Input } from '../ui/input';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { useTheme } from '../../hooks';
import { formatDate, formatTime } from '../../utils/date-utils';
import { REMINDER_REPEAT_OPTIONS } from '../../constants';

const reminderSchema = z.object({
  title: z.string().min(1, 'Title is required').max(100),
  description: z.string().max(500).optional(),
  reminder_date: z.date(),
  reminder_time: z.date().optional(),
  repeat_option: z.enum(['none', 'daily', 'weekly', 'monthly']).optional(),
  notification_enabled: z.boolean().optional(),
});

type ReminderFormData = z.infer<typeof reminderSchema>;

interface Props {
  initialData?: Partial<ReminderFormData>;
  onSubmit: (data: ReminderFormData) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export function ReminderForm({ initialData, onSubmit, onCancel, isLoading }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ReminderFormData>({
    resolver: zodResolver(reminderSchema),
    defaultValues: {
      title: initialData?.title ?? '',
      description: initialData?.description ?? '',
      reminder_date: initialData?.reminder_date ?? new Date(),
      reminder_time: initialData?.reminder_time,
      repeat_option: initialData?.repeat_option ?? 'none',
      notification_enabled: initialData?.notification_enabled ?? true,
    },
  });

  const repeatOption = watch('repeat_option');
  const notificationEnabled = watch('notification_enabled');
  const reminderDate = watch('reminder_date');

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text variant="label" color={colors.textSecondary} style={styles.label}>
        {t('reminders.form.title')} *
      </Text>
      <Controller
        control={control}
        name="title"
        render={({ field: { onChange, onBlur, value } }) => (
          <Input
            placeholder={t('reminders.form.titlePlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
          />
        )}
      />
      {errors.title && <Text style={[styles.error, { color: colors.error }]}>{errors.title.message}</Text>}

      <Text variant="label" color={colors.textSecondary} style={styles.label}>
        {t('reminders.form.description')}
      </Text>
      <Controller
        control={control}
        name="description"
        render={({ field: { onChange, onBlur, value } }) => (
          <Input
            placeholder={t('reminders.form.descriptionPlaceholder')}
            value={value ?? ''}
            onChangeText={onChange}
            onBlur={onBlur}
            multiline
            numberOfLines={3}
          />
        )}
      />

      <Text variant="label" color={colors.textSecondary} style={styles.label}>
        {t('reminders.form.date')} *
      </Text>
      <Pressable
        style={[styles.dateButton, { borderColor: colors.border }]}
        onPress={() => setShowDatePicker(true)}
      >
        <Ionicons name="calendar-outline" size={20} color={colors.primary} />
        <Text style={[styles.dateText, { color: colors.text }]}>
          {formatDate(reminderDate)}
        </Text>
      </Pressable>
      {showDatePicker && (
        <DateTimePicker
          value={reminderDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          minimumDate={new Date()}
          onChange={(_, date) => {
            setShowDatePicker(Platform.OS === 'ios');
            if (date) setValue('reminder_date', date);
          }}
        />
      )}
      {errors.reminder_date && <Text style={[styles.error, { color: colors.error }]}>{errors.reminder_date.message}</Text>}

      <Text variant="label" color={colors.textSecondary} style={styles.label}>
        {t('reminders.form.time')}
      </Text>
      <Pressable
        style={[styles.dateButton, { borderColor: colors.border }]}
        onPress={() => setShowTimePicker(true)}
      >
        <Ionicons name="time-outline" size={20} color={colors.primary} />
        <Text style={[styles.dateText, { color: colors.text }]}>
          {watch('reminder_time') ? formatTime(watch('reminder_time')!) : t('reminders.form.noTime')}
        </Text>
      </Pressable>
      {showTimePicker && (
        <DateTimePicker
          value={watch('reminder_time') ?? new Date()}
          mode="time"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(_, date) => {
            setShowTimePicker(Platform.OS === 'ios');
            if (date) setValue('reminder_time', date);
          }}
        />
      )}

      <Text variant="label" color={colors.textSecondary} style={styles.label}>
        {t('reminders.form.repeat')}
      </Text>
      <View style={styles.chipRow}>
        {REMINDER_REPEAT_OPTIONS.map((option) => (
          <Pressable
            key={option.value}
            style={[
              styles.chip,
              {
                backgroundColor: repeatOption === option.value ? colors.primary : colors.surfaceVariant,
                borderColor: repeatOption === option.value ? colors.primary : colors.border,
              },
            ]}
            onPress={() => setValue('repeat_option', option.value as 'none' | 'daily' | 'weekly' | 'monthly')}
          >
            <Text
              style={{
                color: repeatOption === option.value ? '#fff' : colors.text,
                fontSize: 13,
              }}
            >
              {t(option.labelKey)}
            </Text>
          </Pressable>
        ))}
      </View>

      <Card style={{ ...styles.toggleCard, backgroundColor: colors.surface, borderColor: colors.border }}>
        <Pressable
          style={styles.toggleRow}
          onPress={() => setValue('notification_enabled', !notificationEnabled)}
        >
          <View style={styles.toggleLeft}>
            <Ionicons
              name={notificationEnabled ? 'notifications' : 'notifications-off'}
              size={20}
              color={notificationEnabled ? colors.primary : colors.textSecondary}
            />
            <Text style={{ color: colors.text, marginLeft: 12 }}>
              {t('reminders.form.notification')}
            </Text>
          </View>
          <View
            style={[
              styles.toggle,
              {
                backgroundColor: notificationEnabled ? colors.primary : colors.border,
              },
            ]}
          >
            <View
              style={[
                styles.toggleKnob,
                { transform: [{ translateX: notificationEnabled ? 20 : 0 }] },
              ]}
            />
          </View>
        </Pressable>
      </Card>

      <View style={styles.actions}>
        <Button
          title={t('common.cancel')}
          variant="outline"
          onPress={onCancel}
          style={styles.button}
        />
        <Button
          title={isLoading ? t('common.saving') : (initialData?.title ? t('common.save') : t('common.add'))}
          variant="primary"
          onPress={handleSubmit(onSubmit)}
          loading={isLoading}
          disabled={isLoading}
          style={styles.button}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20 },
  label: { fontSize: 14, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  error: { fontSize: 12, marginTop: 4 },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    borderRadius: 12,
    gap: 10,
  },
  dateText: { fontSize: 15 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  toggleCard: { marginTop: 16, padding: 16 },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toggleLeft: { flexDirection: 'row', alignItems: 'center' },
  toggle: {
    width: 44,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  toggleKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#fff',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 24,
    gap: 12,
  },
  button: { flex: 1 },
});
