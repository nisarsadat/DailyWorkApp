import React from 'react';
import { View, Alert, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { usePerson, useUpdatePerson, useDeletePerson } from '@/hooks/use-people';
import { PersonForm, type PersonFormInput } from '@/components/forms/person-form';
import { Button, EmptyState } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { getErrorMessage } from '@/utils';

/**
 * Edit Person modal screen.
 * Updates profile details and offers archiving (loans are kept).
 */
export default function EditPersonScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { personId } = useLocalSearchParams<{ personId: string }>();
  const { session } = useAuth();
  const userId = session?.userId ?? '';

  const { data: person, isLoading, error } = usePerson(userId || undefined, personId);
  const updatePerson = useUpdatePerson(userId);
  const deletePerson = useDeletePerson(userId);

  const handleSubmit = async (data: PersonFormInput) => {
    if (!personId || !person) return;

    try {
      await updatePerson.mutateAsync({
        id: personId,
        data: {
          name: data.name,
          phone: data.phone || null,
          notes: data.notes || null,
        },
      });
      router.back();
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    }
  };

  const handleDelete = () => {
    Alert.alert(
      t('people.archivePerson'),
      t('people.archiveConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePerson.mutateAsync(personId!);
              router.back();
            } catch (err) {
              Alert.alert(t('common.error'), getErrorMessage(err));
            }
          },
        },
      ],
    );
  };

  if (isLoading) {
    return <View style={[styles.container, { backgroundColor: colors.background }]} />;
  }

  if (error || !person) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="alert-circle-outline"
          title={t('common.error')}
          message={error?.message ?? t('common.notFound')}
          actionTitle={t('common.close')}
          onAction={() => router.back()}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <PersonForm
        initialValues={{
          name: person.name,
          phone: person.phone ?? '',
          notes: person.notes ?? '',
        }}
        onSubmit={handleSubmit}
        isSaving={updatePerson.isPending}
        submitLabel={t('common.save')}
      />
      <View style={styles.deleteContainer}>
        <Button
          title={t('people.archivePerson')}
          onPress={handleDelete}
          variant="danger"
          fullWidth
          loading={deletePerson.isPending}
          disabled={deletePerson.isPending}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteContainer: {
    padding: 16,
    paddingBottom: 32,
  },
});
