import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './text';
import { Button } from './button';
import { useTheme } from '@/hooks/use-theme';

interface EmptyStateProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message?: string;
  actionTitle?: string;
  onAction?: () => void;
}

/**
 * Empty state display with optional action button.
 */
export function EmptyState({
  icon = 'document-text-outline',
  title,
  message,
  actionTitle,
  onAction,
}: EmptyStateProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <Ionicons name={icon} size={64} color={colors.textDisabled} />
      <Text variant="h4" style={styles.title}>
        {title}
      </Text>
      {message && (
        <Text variant="bodySmall" color={colors.textSecondary} style={styles.message}>
          {message}
        </Text>
      )}
      {actionTitle && onAction && (
        <Button
          title={actionTitle}
          onPress={onAction}
          variant="primary"
          size="medium"
          style={styles.button}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    marginTop: 16,
    textAlign: 'center',
  },
  message: {
    marginTop: 8,
    textAlign: 'center',
    maxWidth: 300,
  },
  button: {
    marginTop: 24,
  },
});
