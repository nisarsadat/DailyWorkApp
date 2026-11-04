import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';

interface SearchFilterBannerProps {
  /** The active text filter, if any. */
  query?: string;
  /** Extra label for filters that are not text (e.g. a category name). */
  label?: string;
  onClear: () => void;
}

/**
 * Shown at the top of a list screen when the global search routed to it with a
 * filter applied, so the user can see *why* the list is short and clear it.
 */
export function SearchFilterBanner({ query, label, onClear }: SearchFilterBannerProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const active = query?.trim() || label;
  if (!active) return null;

  return (
    <View
      style={[
        styles.host,
        { backgroundColor: colors.primary + '12', borderColor: colors.primary + '33' },
      ]}
      accessibilityRole="summary"
      accessibilityLabel={t('search.filteredBy', { query: active })}
    >
      <Ionicons name="search" size={15} color={colors.primary} />
      <Text variant="bodySmall" color={colors.primary} numberOfLines={1} style={styles.label}>
        {t('search.filteredBy', { query: active })}
      </Text>
      <Pressable
        onPress={onClear}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('search.clearFilter')}
      >
        <Ionicons name="close-circle" size={18} color={colors.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  label: { flex: 1 },
});
