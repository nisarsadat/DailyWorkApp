import React from 'react';
import {
  View,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Text, Button } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';
import { z } from 'zod';

// ── Schema ───────────────────────────────────────────────────

const personFormSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  phone: z.string().max(25).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export type PersonFormInput = z.infer<typeof personFormSchema>;

// ── Props ────────────────────────────────────────────────────

interface PersonFormProps {
  initialValues?: Partial<PersonFormInput>;
  onSubmit: (data: PersonFormInput) => void | Promise<void>;
  isSaving?: boolean;
  submitLabel?: string;
}

// ── Component ────────────────────────────────────────────────

export function PersonForm({
  initialValues,
  onSubmit,
  isSaving = false,
  submitLabel,
}: PersonFormProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<PersonFormInput>({
    resolver: zodResolver(personFormSchema),
    defaultValues: {
      name: initialValues?.name ?? '',
      phone: initialValues?.phone ?? '',
      notes: initialValues?.notes ?? '',
    },
  });

  const inputStyle = (hasError: boolean) => [
    styles.input,
    {
      backgroundColor: colors.surfaceVariant,
      borderColor: hasError ? colors.error : colors.border,
      color: colors.text,
      fontFamily: fontFamily('400'),
    },
  ];

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Name */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('people.name')} *
          </Text>
          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={inputStyle(!!errors.name)}
                placeholder={t('people.namePlaceholder')}
                placeholderTextColor={colors.textDisabled}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                editable={!isSaving}
              />
            )}
          />
          {errors.name && (
            <Text variant="caption" color={colors.error} style={styles.fieldError}>
              {errors.name.message}
            </Text>
          )}
        </View>

        {/* Phone */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('people.phone')} ({t('common.optional')})
          </Text>
          <Controller
            control={control}
            name="phone"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={inputStyle(false)}
                placeholder="+93 ..."
                placeholderTextColor={colors.textDisabled}
                value={value ?? ''}
                onChangeText={onChange}
                onBlur={onBlur}
                keyboardType="phone-pad"
                editable={!isSaving}
              />
            )}
          />
        </View>

        {/* Notes */}
        <View style={styles.field}>
          <Text variant="label" color={colors.textSecondary} style={styles.label}>
            {t('people.notes')} ({t('common.optional')})
          </Text>
          <Controller
            control={control}
            name="notes"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={[inputStyle(false), styles.textArea]}
                placeholder={t('people.notesPlaceholder')}
                placeholderTextColor={colors.textDisabled}
                value={value ?? ''}
                onChangeText={onChange}
                onBlur={onBlur}
                multiline
                numberOfLines={3}
                editable={!isSaving}
              />
            )}
          />
        </View>

        {/* Submit */}
        <Button
          title={submitLabel ?? t('common.save')}
          onPress={handleSubmit(onSubmit)}
          variant="primary"
          fullWidth
          loading={isSaving}
          disabled={isSaving}
          style={styles.submitButton}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 16,
  },
  field: {
    marginBottom: 20,
  },
  label: {
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    minHeight: 48,
  },
  textArea: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  fieldError: {
    marginTop: 4,
  },
  submitButton: {
    marginTop: 8,
  },
});
