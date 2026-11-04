import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Alert,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Button, EmptyState, LoadingScreen } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import { useAllCurrencies, useUpdateCurrency } from '@/hooks/use-currencies';
import type { Currency } from '@/models';

type Colors = ReturnType<typeof useTheme>['colors'];

/**
 * Currency rates popup.
 *
 * Opened from the header button on every main tab. Lists each configured
 * currency with its rate in front of the name and lets the user edit the rate
 * inline, then submit them all at once.
 *
 * Rate convention: 1 USD = rate units of the currency (e.g. AFN = 70).
 * USD is the permanent base currency, so its rate is shown locked at 1 and can
 * never be edited.
 */
export default function CurrencyRatesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.userId;

  const { data: currencies, isLoading, isError, error, refetch } = useAllCurrencies(userId);
  const updateCurrency = useUpdateCurrency(userId ?? '');

  // Draft rates keyed by currency id, seeded from the stored values.
  const [draftRates, setDraftRates] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!currencies) return;
    const next: Record<string, string> = {};
    for (const currency of currencies) {
      next[currency.id] = String(currency.rate);
    }
    setDraftRates(next);
  }, [currencies]);

  /** Only non-base currencies have an editable rate. */
  const editableCurrencies = useMemo(
    () => (currencies ?? []).filter((currency) => !currency.is_base),
    [currencies],
  );

  const invalidIds = useMemo(() => {
    const ids = new Set<string>();
    for (const currency of editableCurrencies) {
      const raw = (draftRates[currency.id] ?? '').trim();
      const value = Number(raw);
      if (raw === '' || !Number.isFinite(value) || value <= 0) ids.add(currency.id);
    }
    return ids;
  }, [editableCurrencies, draftRates]);

  const changedCurrencies = useMemo(
    () =>
      editableCurrencies.filter((currency) => {
        const value = Number((draftRates[currency.id] ?? '').trim());
        return Number.isFinite(value) && value !== currency.rate;
      }),
    [editableCurrencies, draftRates],
  );

  const handleRateChange = useCallback((id: string, value: string) => {
    setDraftRates((prev) => ({ ...prev, [id]: value }));
  }, []);

  /** Close the popup, falling back to the main screen when opened by deep link. */
  const dismiss = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(main)');
    }
  }, [router]);

  const handleSubmit = async () => {
    if (!userId) return;

    if (invalidIds.size > 0) {
      Alert.alert(t('common.error'), t('settings.currencyRates.invalidRate'));
      return;
    }

    if (changedCurrencies.length === 0) {
      dismiss();
      return;
    }

    try {
      for (const currency of changedCurrencies) {
        await updateCurrency.mutateAsync({
          id: currency.id,
          data: { rate: Number((draftRates[currency.id] ?? '').trim()) },
        });
      }
      Alert.alert(t('common.success'), t('settings.currencyRates.saved'));
      dismiss();
    } catch (submitError) {
      Alert.alert(
        t('common.error'),
        submitError instanceof Error ? submitError.message : String(submitError),
      );
    }
  };

  if (!userId || isLoading) {
    return <LoadingScreen />;
  }

  if (isError) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="alert-circle-outline"
          title={t('common.error')}
          message={error?.message}
          actionTitle={t('common.retry')}
          onAction={() => refetch()}
        />
      </View>
    );
  }

  if (!currencies || currencies.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="cash-outline"
          title={t('settings.currencies.title')}
          message={t('settings.currencyRates.empty')}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text variant="bodySmall" color={colors.textSecondary} style={styles.description}>
          {t('settings.currencyRates.description')}
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {currencies.map((currency, index) => (
            <RateRow
              key={currency.id}
              currency={currency}
              value={draftRates[currency.id] ?? ''}
              invalid={invalidIds.has(currency.id)}
              isLast={index === currencies.length - 1}
              onChange={handleRateChange}
              colors={colors}
            />
          ))}
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: colors.background, borderTopColor: colors.border },
        ]}
      >
        <Button
          title={updateCurrency.isPending ? t('common.saving') : t('common.save')}
          onPress={handleSubmit}
          loading={updateCurrency.isPending}
          disabled={updateCurrency.isPending}
          fullWidth
          size="large"
        />
      </View>
    </KeyboardAvoidingView>
  );
}

// ── Rate row ─────────────────────────────────────────────────

interface RateRowProps {
  currency: Currency;
  value: string;
  invalid: boolean;
  isLast: boolean;
  onChange: (id: string, value: string) => void;
  colors: Colors;
}

function RateRow({ currency, value, invalid, isLast, onChange, colors }: RateRowProps) {
  const { t } = useTranslation();

  return (
    <View
      style={[
        styles.row,
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
      ]}
    >
      <View style={styles.rowTop}>
        <View style={styles.currencyInfo}>
          <View style={styles.nameRow}>
            <Text variant="body" color={colors.text} numberOfLines={1} style={styles.flexShrink}>
              {currency.name}
            </Text>
            {currency.is_base && (
              <View style={[styles.badge, { backgroundColor: colors.primary + '1A' }]}>
                <Text variant="caption" color={colors.primary}>
                  {t('settings.currencyRates.baseBadge')}
                </Text>
              </View>
            )}
            {!currency.is_active && (
              <View style={[styles.badge, { backgroundColor: colors.surfaceVariant }]}>
                <Text variant="caption" color={colors.textSecondary}>
                  {t('settings.currencyRates.inactiveBadge')}
                </Text>
              </View>
            )}
          </View>
          <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {currency.symbol ? `${currency.symbol} · ${currency.code}` : currency.code}
          </Text>
        </View>

        {currency.is_base ? (
          <View
            style={[
              styles.lockedRate,
              { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
            ]}
            accessibilityLabel={`${currency.name} 1`}
          >
            <Ionicons name="lock-closed" size={13} color={colors.textDisabled} />
            <Text variant="body" color={colors.textSecondary}>
              1
            </Text>
          </View>
        ) : (
          <TextInput
            style={[
              styles.rateInput,
              {
                backgroundColor: colors.surfaceVariant,
                borderColor: invalid ? colors.error : colors.border,
                color: colors.text,
              },
            ]}
            value={value}
            onChangeText={(next) => onChange(currency.id, next)}
            keyboardType="decimal-pad"
            inputMode="decimal"
            placeholder="0"
            placeholderTextColor={colors.textDisabled}
            accessibilityLabel={`${currency.name} ${t('settings.currencies.rate')}`}
          />
        )}
      </View>

      {!currency.is_base && (
        <Text
          variant="caption"
          color={invalid ? colors.error : colors.textSecondary}
          style={styles.rateHint}
          numberOfLines={2}
        >
          {invalid
            ? t('settings.currencyRates.invalidRate')
            : t('settings.currencyRates.convention', { rate: value || '0', code: currency.code })}
        </Text>
      )}
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { padding: 16, paddingBottom: 8 },
  description: { marginBottom: 12 },
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: { paddingHorizontal: 14, paddingVertical: 12 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  currencyInfo: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  rateInput: {
    width: 104,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    minHeight: 42,
  },
  lockedRate: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    width: 104,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  rateHint: { marginTop: 6 },
  footer: {
    padding: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
