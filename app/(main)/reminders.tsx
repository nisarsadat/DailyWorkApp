import React, { useState, useMemo } from 'react';
import { View, StyleSheet, FlatList, Pressable } from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../../src/components/ui/text';
import { Card } from '../../src/components/ui/card';
import { Button } from '../../src/components/ui/button';
import { EmptyState } from '../../src/components/ui/empty-state';
import { useReminders, useCompleteReminder, useReminderStats } from '../../src/hooks/use-reminders';
import { useTheme } from '../../src/hooks';
import { formatDate, formatTime } from '../../src/utils/date-utils';
import { getRepeatLabel } from '../../src/constants';
import type { Reminder } from '../../src/models';

type FilterType = 'upcoming' | 'completed';

export default function RemindersScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const [filter, setFilter] = useState<FilterType>('upcoming');

  const { data: allReminders = [], isLoading, refetch, isRefetching } = useReminders();
  const completeReminder = useCompleteReminder();
  const stats = useReminderStats();

  const filteredReminders = useMemo(() => {
    if (filter === 'upcoming') return allReminders.filter((r: Reminder) => !r.is_completed);
    return allReminders.filter((r: Reminder) => r.is_completed);
  }, [allReminders, filter]);

  const isOverdue = (reminder: Reminder) => {
    if (reminder.is_completed) return false;
    return new Date(reminder.reminder_date) < new Date();
  };

  const renderFilterChip = (label: string, value: FilterType, count: number) => (
    <Pressable
      style={[
        styles.chip,
        {
          backgroundColor: filter === value ? colors.primary : colors.surfaceVariant,
          borderColor: filter === value ? colors.primary : colors.border,
        },
      ]}
      onPress={() => setFilter(value)}
    >
      <Text style={{ color: filter === value ? colors.white : colors.text, fontSize: 13 }}>
        {label} ({count})
      </Text>
    </Pressable>
  );

  const renderReminderItem = ({ item }: { item: Reminder }) => {
    const overdue = isOverdue(item);
    return (
      <Card
        style={{
          ...styles.card,
          backgroundColor: colors.surface,
          borderColor: overdue ? colors.warning : colors.border,
          borderLeftWidth: overdue ? 3 : 1,
        }}
      >
        <Pressable
          style={styles.cardContent}
          onPress={() => router.push({ pathname: '/(modals)/edit-reminder', params: { id: item.id } })}
        >
          <View style={styles.cardTop}>
            <View style={styles.cardTitleRow}>
              {item.notification_enabled && (
                <Ionicons
                  name="notifications"
                  size={14}
                  color={colors.primary}
                  style={{ marginRight: 6 }}
                />
              )}
              <Text
                variant="body"
                style={[
                  styles.titleText,
                  { color: colors.text },
                  item.is_completed && styles.completedText,
                ]}
                numberOfLines={1}
              >
                {item.title}
              </Text>
            </View>
            {overdue && (
              <View style={[styles.badge, { backgroundColor: colors.warning }]}>
                <Text style={styles.badgeText}>{t('reminders.overdue')}</Text>
              </View>
            )}
          </View>

          {item.description ? (
            <Text style={[styles.description, { color: colors.textSecondary }]} numberOfLines={1}>
              {item.description}
            </Text>
          ) : null}

          <View style={styles.cardMeta}>
            <View style={styles.metaItem}>
              <Ionicons name="calendar-outline" size={13} color={colors.textSecondary} />
              <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                {formatDate(item.reminder_date)}
              </Text>
            </View>
            {item.reminder_time ? (
              <View style={styles.metaItem}>
                <Ionicons name="time-outline" size={13} color={colors.textSecondary} />
                <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                  {formatTime(item.reminder_time)}
                </Text>
              </View>
            ) : null}
            {item.repeat && item.repeat !== 'none' ? (
              <View style={styles.metaItem}>
                <Ionicons name="repeat" size={13} color={colors.textSecondary} />
                <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                  {getRepeatLabel(item.repeat)}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>

        {!item.is_completed && (
          <View style={styles.cardActions}>
            <Button
              title={t('reminders.complete')}
              variant="outline"
              size="small"
              onPress={() =>
                completeReminder.mutate(item.id)
              }
            />
          </View>
        )}
      </Card>
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textSecondary }}>{t('common.loading')}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: t('reminders.title') }} />

      <View style={styles.chips}>
        {renderFilterChip(t('reminders.upcoming'), 'upcoming', stats.active)}
        {renderFilterChip(t('reminders.completedFilter'), 'completed', stats.completed)}
      </View>

      <FlatList
        data={filteredReminders}
        keyExtractor={(item) => item.id}
        renderItem={renderReminderItem}
        contentContainerStyle={filteredReminders.length === 0 ? styles.emptyContent : styles.listContent}
        ListEmptyComponent={
          <EmptyState
            title={t(`reminders.empty.${filter}`)}
            message={t(`reminders.empty.${filter}Message`)}
            icon={filter === 'completed' ? 'checkmark-done-outline' : 'notifications-outline'}
          />
        }
        refreshing={isRefetching}
        onRefresh={refetch}
      />

    <Pressable
      style={[styles.fab, { backgroundColor: colors.primary }]}
      onPress={() => router.push('/(modals)/add-reminder')}
    >
      <Ionicons name="add" size={28} color={colors.white} />
    </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { justifyContent: 'center', alignItems: 'center' },
  chips: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  listContent: { padding: 20, paddingBottom: 100 },
  emptyContent: { flex: 1 },
  card: {
    marginBottom: 12,
    borderLeftWidth: 1,
  },
  cardContent: { padding: 16 },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  titleText: { fontWeight: '600', fontSize: 15, flex: 1 },
  completedText: { textDecorationLine: 'line-through', opacity: 0.6 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 8,
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '600' },
  description: { fontSize: 13, marginTop: 4 },
  cardMeta: {
    flexDirection: 'row',
    marginTop: 8,
    gap: 12,
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12 },
  cardActions: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: 'flex-end',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
});
