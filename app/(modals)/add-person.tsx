import React, { useState } from 'react';
import { View, Alert, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { useAuth } from '@/providers/auth-provider';
import { useCreatePerson } from '@/hooks/use-people';
import { PersonForm, type PersonFormInput } from '@/components/forms/person-form';
import { Button } from '@/components/ui';
import { getErrorMessage } from '@/utils';

/**
 * Add Person modal screen.
 * Creates a person profile that groups loans into a single running balance.
 */
export default function AddPersonScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.userId ?? '';

  const createPerson = useCreatePerson(userId);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const handleSubmit = async (data: PersonFormInput) => {
    if (!userId) return;

    try {
      const person = await createPerson.mutateAsync({
        name: data.name,
        phone: data.phone || null,
        notes: data.notes || null,
      });
      setCreatedId(person.id);
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    }
  };

  const handleAddLoan = () => {
    if (!createdId) return;
    // Replace so "back" from add-loan returns to the people list, not this form.
    router.replace({
      pathname: '/(modals)/add-loan',
      params: { personId: createdId },
    });
  };

  const handleDone = () => {
    router.back();
  };

  return (
    <View style={[styles.container, styles.safe]}>
      <PersonForm
        onSubmit={handleSubmit}
        isSaving={createPerson.isPending}
        submitLabel={t('people.addPerson')}
      />
      {createdId && (
        <View style={styles.afterCreate}>
          <Button
            title={t('loans.addLoan')}
            onPress={handleAddLoan}
            variant="primary"
            fullWidth
            style={styles.afterCreateButton}
          />
          <Button title={t('common.close')} onPress={handleDone} variant="outline" fullWidth />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safe: {
    // keep form visible above the after-create actions
  },
  afterCreate: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    paddingTop: 8,
    gap: 8,
  },
  afterCreateButton: {
    marginBottom: 4,
  },
});
