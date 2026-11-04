import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Avatar } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';
import { useDebouncedValue, useGlobalSearch, useRecentSearches } from '@/hooks/use-global-search';
import type { SearchResult, SearchResultType } from '@/services/search';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/hooks/use-profile';

/** Order the groups appear in, and the icon/title key for each section. */
const SECTION_ORDER: SearchResultType[] = [
  'account',
  'transaction',
  'loan',
  'person',
  'reminder',
  'category',
  'currency',
];

/**
 * Screens that accept a text filter, so a search can route *and* pre-filter.
 */
const SEE_ALL_ROUTES: Partial<Record<SearchResultType, string>> = {
  account: '/(main)/accounts',
  transaction: '/(main)/transactions',
  loan: '/(main)/loans',
};

interface GlobalSearchOverlayProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * System-wide search.
 *
 * Opens over whatever screen you were on, searches every table the user owns
 * (locally, so it works offline), and both navigates to and filters the target
 * screen when you pick a result.
 */
export function GlobalSearchOverlay({ visible, onClose }: GlobalSearchOverlayProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();
  const router = useRouter();
  const { session } = useAuth();
  const { data: profile } = useProfile(session?.userId, session?.email, session?.displayName);

  const [query, setQuery] = useState('');
  const [mounted, setMounted] = useState(visible);
  const debounced = useDebouncedValue(query, 200);
  const { data, isFetching } = useGlobalSearch(session?.userId, debounced);
  const { recent, remember, clear } = useRecentSearches();

  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (visible) setMounted(true);

    Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? 240 : 180,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !visible) {
        setMounted(false);
        setQuery('');
      }
    });

    if (visible) {
      // Let the sheet finish appearing before stealing focus — otherwise the
      // keyboard animates against the entrance and looks janky on Android.
      const timer = setTimeout(() => inputRef.current?.focus(), 260);
      return () => clearTimeout(timer);
    }
  }, [visible, progress]);

  const results = data?.results ?? [];
  const counts = data?.counts;

  const grouped = useMemo(() => {
    const map = new Map<SearchResultType, SearchResult[]>();
    for (const result of results) {
      const bucket = map.get(result.type);
      if (bucket) bucket.push(result);
      else map.set(result.type, [result]);
    }
    return map;
  }, [results]);

  const handleOpenResult = useCallback(
    (result: SearchResult) => {
      remember(query);
      Keyboard.dismiss();
      onClose();
      const params = result.params ?? {};
      setTimeout(() => {
        router.push({ pathname: result.route, params } as never);
      }, 160);
    },
    [onClose, query, remember, router],
  );

  const handleSeeAll = useCallback(
    (type: SearchResultType) => {
      const route = SEE_ALL_ROUTES[type];
      if (!route) return;
      remember(query);
      Keyboard.dismiss();
      onClose();
      setTimeout(() => {
        router.push({ pathname: route, params: { q: query.trim() } } as never);
      }, 160);
    },
    [onClose, query, remember, router],
  );

  const handleRecent = useCallback((term: string) => {
    setQuery(term);
  }, []);

  if (!mounted) return null;

  const hasQuery = query.trim().length > 0;
  const isEmpty = hasQuery && !isFetching && results.length === 0;

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] });
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] });

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.host}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button">
          <Animated.View
            style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}
          />
        </Pressable>

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.panel,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              opacity: progress,
              transform: [{ translateY }, { scale }],
            },
          ]}
        >
          {/* Header bar */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View
              style={[
                styles.inputWrap,
                { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
              ]}
            >
              <Ionicons name="search" size={18} color={colors.textSecondary} />
              <TextInput
                ref={inputRef}
                style={[styles.input, { color: colors.text, fontFamily: fontFamily('400') }]}
                value={query}
                onChangeText={setQuery}
                placeholder={t('search.placeholder')}
                placeholderTextColor={colors.textDisabled}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                accessibilityLabel={t('search.placeholder')}
              />
              {hasQuery && (
                <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button">
                  <Ionicons name="close-circle" size={18} color={colors.textDisabled} />
                </Pressable>
              )}
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('common.cancel')}
              style={styles.cancel}
            >
              <Text variant="bodySmall" color={colors.primary}>
                {t('common.cancel')}
              </Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Idle state — recent searches + what can be searched */}
            {!hasQuery && (
              <>
                {recent.length > 0 && (
                  <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                      <Text variant="label" color={colors.textSecondary}>
                        {t('search.recent')}
                      </Text>
                      <Pressable onPress={clear} hitSlop={8} accessibilityRole="button">
                        <Text variant="caption" color={colors.primary}>
                          {t('search.clearRecent')}
                        </Text>
                      </Pressable>
                    </View>
                    <View style={styles.chipRow}>
                      {recent.map((term) => (
                        <Pressable
                          key={term}
                          onPress={() => handleRecent(term)}
                          style={[
                            styles.chip,
                            { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
                          ]}
                        >
                          <Ionicons name="time-outline" size={13} color={colors.textSecondary} />
                          <Text variant="caption" color={colors.text} style={styles.chipLabel}>
                            {term}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}

                <View style={[styles.userRow, { borderColor: colors.border }]}>
                  <Avatar uri={profile?.avatar} name={profile?.displayName ?? session?.email} size={36} />
                  <View style={styles.userText}>
                    <Text variant="bodySmall" color={colors.text} numberOfLines={1}>
                      {profile?.displayName ?? session?.email}
                    </Text>
                    <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
                      {t('search.scopeHint')}
                    </Text>
                  </View>
                </View>
              </>
            )}

            {/* Results, grouped by kind */}
            {hasQuery &&
              SECTION_ORDER.filter((type) => (grouped.get(type)?.length ?? 0) > 0).map((type) => {
                const items = grouped.get(type) ?? [];
                const total = counts?.[type] ?? items.length;
                const canSeeAll = !!SEE_ALL_ROUTES[type] && total > items.length;

                return (
                  <View key={type} style={styles.section}>
                    <Text variant="label" color={colors.textSecondary} style={styles.sectionTitle}>
                      {t(`search.types.${type}`)}
                    </Text>

                    {items.map((result) => (
                      <Pressable
                        key={result.key}
                        onPress={() => handleOpenResult(result)}
                        accessibilityRole="button"
                        accessibilityLabel={result.title}
                        style={({ pressed }) => [
                          styles.resultRow,
                          {
                            backgroundColor: pressed ? colors.surfaceVariant : colors.surface,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.resultIcon,
                            { backgroundColor: (result.color ?? colors.primary) + '18' },
                          ]}
                        >
                          <Ionicons
                            name={result.icon as keyof typeof Ionicons.glyphMap}
                            size={18}
                            color={result.color ?? colors.primary}
                          />
                        </View>
                        <View style={styles.resultText}>
                          <Text variant="body" color={colors.text} numberOfLines={1}>
                            {result.title}
                          </Text>
                          {!!result.subtitle && (
                            <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
                              {result.subtitle}
                            </Text>
                          )}
                        </View>
                        {!!result.meta && (
                          <Text variant="bodySmall" color={colors.textSecondary} numberOfLines={1}>
                            {result.meta}
                          </Text>
                        )}
                        <Ionicons name="chevron-forward" size={16} color={colors.textDisabled} />
                      </Pressable>
                    ))}

                    {canSeeAll && (
                      <Pressable
                        onPress={() => handleSeeAll(type)}
                        accessibilityRole="button"
                        style={styles.seeAll}
                      >
                        <Text variant="bodySmall" color={colors.primary}>
                          {t('search.seeAll', { count: total, type: t(`search.types.${type}`) })}
                        </Text>
                        <Ionicons name="arrow-forward" size={14} color={colors.primary} />
                      </Pressable>
                    )}
                  </View>
                );
              })}

            {isEmpty && (
              <View style={styles.empty}>
                <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceVariant }]}>
                  <Ionicons name="search-outline" size={26} color={colors.textDisabled} />
                </View>
                <Text variant="body" color={colors.text} style={styles.emptyTitle}>
                  {t('search.noResults')}
                </Text>
                <Text variant="bodySmall" color={colors.textSecondary} align="center">
                  {t('search.noResultsHint', { query: query.trim() })}
                </Text>
              </View>
            )}

            <View style={styles.bottomSpacer} />
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, paddingTop: 60, paddingHorizontal: 10, paddingBottom: 20 },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)' },
  panel: {
    flex: 1,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  input: { flex: 1, fontSize: 15, paddingVertical: 0 },
  cancel: { paddingHorizontal: 6, paddingVertical: 6 },
  scroll: { flex: 1 },
  scrollContent: { padding: 14 },
  section: { marginBottom: 18 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: { marginBottom: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipLabel: { marginTop: 1 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  userText: { flex: 1 },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 6,
  },
  resultIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultText: { flex: 1 },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  empty: { alignItems: 'center', paddingVertical: 40, gap: 6 },
  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: { fontWeight: '600' },
  bottomSpacer: { height: 20 },
});
