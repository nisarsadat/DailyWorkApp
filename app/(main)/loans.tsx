import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  RefreshControl,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';
import { usePeople, useCreatePerson } from '@/hooks/use-people';
import { useLoans } from '@/hooks/use-loans';
import { useAllCurrencies } from '@/hooks/use-currencies';
import { PersonService } from '@/services/person';
import { useAuth } from '@/providers/auth-provider';
import { formatCurrency, createCurrencyContext } from '@/utils';
import { useAppStore } from '@/stores';

/**
 * People (Loans) screen — people-first view.
 *
 * Shows one card per person with their running balance:
 *   + balance → the person owes me (I lent them money)
 *   − balance → I owe the person (I borrowed from them)
 * Tapping a person opens their profile with full stats and statement.
 */
export default function PeopleScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();
  const router = useRouter();
  const { session } = useAuth();
  const locale = useAppStore((s) => s.locale);
  const userId = session?.userId;

  // The global search can land here with `q`, so seed the filter with it.
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [search, setSearch] = useState(q ?? '');

  useEffect(() => {
    if (q !== undefined) setSearch(q);
  }, [q]);

  const { data: people, isLoading, isError, error, refetch, isRefetching } = usePeople(userId);
  const { data: loans } = useLoans(userId);
  const createPerson = useCreatePerson(userId ?? '');
  const { data: currencies } = useAllCurrencies(userId);

  /** One balance summary per person, computed from all loans. */
  const personSummaries = useMemo(() => {
    if (!people || !loans) return [];
    return people.map((person) => {
      const personLoans = loans.filter((l) => l.person_id === person.id);
      return { person, balance: PersonService.computeBalance(personLoans), loanCount: personLoans.length };
    });
  }, [people, loans]);

  const totals = useMemo(() => {
    const owedToMe = new Map<string, number>();
    const iOwe = new Map<string, number>();
    for (const { balance } of personSummaries) {
      const positive = Math.max(0, balance.balance_cents);
      const negative = Math.min(0, balance.balance_cents);
      if (positive !== 0) {
        owedToMe.set(balance.currency, (owedToMe.get(balance.currency) ?? 0) + positive);
      }
      if (negative !== 0) {
        iOwe.set(balance.currency, (iOwe.get(balance.currency) ?? 0) + negative);
      }
    }
    return { owedToMe, iOwe };
  }, [personSummaries]);

  const filtered = useMemo(() => {
    if (!search.trim()) return personSummaries;
    const q = PersonService.normalizeName(search);
    const qPhone = PersonService.normalizePhone(search);
    return personSummaries.filter(
      ({ person }) =>
        PersonService.normalizeName(person.name).includes(q) ||
        (!!qPhone && PersonService.normalizePhone(person.phone).includes(qPhone)),
    );
  }, [personSummaries, search]);

  /*
   * Loans are held in whichever currency they were written in, so both totals
   * are converted into the base currency before being shown as one number.
   */
  const currencyContext = createCurrencyContext([], currencies ?? []);
  const firstCurrency = currencyContext.baseCurrency;
  const sumInBase = (byCurrency: Map<string, number>) =>
    Array.from(byCurrency.entries()).reduce(
      (sum, [code, amount]) => sum + currencyContext.toBaseFrom(amount, code),
      0,
    );
  const totalOwedToMe = sumInBase(totals.owedToMe);
  const totalIOwe = sumInBase(totals.iOwe);

  // ── Handlers ──────────────────────────────────────────────

  const handleAddPerson = () => {
    router.push('/(modals)/add-person');
  };

  const handleQuickLoan = async (type: 'lent' | 'borrowed') => {
    // Quick action: create a placeholder person then jump to add-loan.
    router.push({ pathname: '/(modals)/add-loan', params: { type } });
  };

  const handlePersonPress = (personId: string) => {
    router.push({ pathname: '/(modals)/person-profile', params: { personId } });
  };

  // ── Loading / Error / Empty States ────────────────────────

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text variant="body" color={colors.textSecondary}>{t('common.loading')}</Text>
      </View>
    );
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

  const hasPeople = (people?.length ?? 0) > 0;

  // ── Data Display ──────────────────────────────────────────

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={refetch} colors={[colors.primary]} />
        }
      >
        {/* Summary Card */}
        <Card variant="elevated" style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text variant="caption" color={colors.primary}>{t('loans.peopleOweMe')}</Text>
              <Text variant="body" color={colors.primary}>
                +{formatCurrency(totalOwedToMe, firstCurrency, locale as 'en' | 'fa-AF' | 'ps-AF')}
              </Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text variant="caption" color={colors.warning}>{t('loans.iOwePeople')}</Text>
              <Text variant="body" color={colors.warning}>
                −{formatCurrency(totalIOwe, firstCurrency, locale as 'en' | 'fa-AF' | 'ps-AF')}
              </Text>
            </View>
          </View>
        </Card>

        {/* Search */}
        {hasPeople && (
          <View style={[styles.searchWrap, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
            <Ionicons name="search" size={18} color={colors.textDisabled} />
            <TextInput
              style={[styles.searchInput, { color: colors.text, fontFamily: fontFamily('400') }]}
              placeholder={t('people.searchPlaceholder')}
              placeholderTextColor={colors.textDisabled}
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.textDisabled} />
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Add person */}
        <TouchableOpacity
          style={[styles.addPersonButton, { backgroundColor: colors.primary }]}
          onPress={handleAddPerson}
          activeOpacity={0.85}
        >
          <View style={styles.addPersonIcon}>
            <Ionicons name="person-add" size={22} color={colors.primary} />
          </View>
          <View style={styles.addPersonText}>
            <Text variant="body" color={colors.white} style={styles.addPersonTitle}>
              {t('people.addPerson')}
            </Text>
            <Text variant="caption" color={colors.white} style={styles.addPersonSubtitle}>
              {t('people.addPersonSubtitle')}
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={20} color={colors.white} />
        </TouchableOpacity>

        {/* People List */}
        <View style={styles.section}>
          {!hasPeople ? (
            <EmptyState
              icon="people-outline"
              title={t('people.noPeople')}
              message={t('people.noPeopleMessage')}
              actionTitle={t('people.addPerson')}
              onAction={handleAddPerson}
            />
          ) : filtered.length === 0 ? (
            <Text variant="bodySmall" color={colors.textSecondary} style={styles.noResults}>
              {t('people.noResults')}
            </Text>
          ) : (
            filtered.map(({ person, balance }) => (
              <PersonCard
                key={person.id}
                name={person.name}
                phone={person.phone}
                balance={balance}
                locale={locale as 'en' | 'fa-AF' | 'ps-AF'}
                onPress={() => handlePersonPress(person.id)}
              />
            ))
          )}
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* Floating quick actions: give / take money */}
      {hasPeople && (
        <View style={styles.fabRow}>
          <TouchableOpacity
            style={[styles.fab, { backgroundColor: colors.primary }]}
            onPress={() => handleQuickLoan('lent')}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={t('loans.lent')}
          >
            <Ionicons name="arrow-up-outline" size={22} color={colors.white} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.fab, { backgroundColor: colors.warning }]}
            onPress={() => handleQuickLoan('borrowed')}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={t('loans.borrowed')}
          >
            <Ionicons name="arrow-down-outline" size={22} color={colors.white} />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

// ── Person Card ──────────────────────────────────────────────

interface PersonCardProps {
  name: string;
  phone: string | null;
  balance: ReturnType<typeof PersonService.computeBalance>;
  locale: 'en' | 'fa-AF' | 'ps-AF';
  onPress: () => void;
}

function PersonCard({ name, phone, balance, locale, onPress }: PersonCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const positive = balance.balance_cents > 0;
  const negative = balance.balance_cents < 0;
  const accent = positive ? colors.primary : negative ? colors.warning : colors.textSecondary;
  const amount = formatCurrency(Math.abs(balance.balance_cents), balance.currency, locale);

  const initial = (name || '?').trim().charAt(0).toUpperCase();

  return (
    <TouchableOpacity
      style={[styles.personCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={[styles.avatar, { backgroundColor: accent + '18' }]}>
        <Text variant="h4" color={accent}>{initial}</Text>
      </View>

      <View style={styles.personInfo}>
        <Text variant="body" color={colors.text} numberOfLines={1} style={styles.personName}>
          {name}
        </Text>
        <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
          {phone
            ? phone
            : positive
              ? t('people.owesMe')
              : negative
                ? t('people.iOwe')
                : t('people.settled')}
        </Text>
      </View>

      <View style={styles.personRight}>
        {balance.balance_cents === 0 ? (
          <View style={[styles.settledBadge, { backgroundColor: colors.success + '20' }]}>
            <Text variant="caption" color={colors.success}>{t('people.settledBadge')}</Text>
          </View>
        ) : (
          <>
            <Text variant="body" color={accent} style={styles.personBalance}>
              {positive ? '+' : negative ? '−' : ''}
              {amount}
            </Text>
            <Text variant="caption" color={colors.textSecondary}>
              {positive ? t('people.owesMe') : t('people.iOwe')}
            </Text>
          </>
        )}
        <Ionicons name="chevron-forward" size={16} color={colors.textDisabled} />
      </View>
    </TouchableOpacity>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryCard: {
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(0,0,0,0.1)',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 46,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
  },
  addPersonButton: {
    minHeight: 68,
    borderRadius: 16,
    paddingHorizontal: 16,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  addPersonIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addPersonText: {
    flex: 1,
    gap: 2,
  },
  addPersonTitle: {
    fontWeight: '700',
  },
  addPersonSubtitle: {
    opacity: 0.85,
  },
  section: {
    marginBottom: 16,
  },
  noResults: {
    textAlign: 'center',
    padding: 20,
  },
  personCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  personInfo: {
    flex: 1,
    gap: 2,
  },
  personName: {
    fontWeight: '600',
  },
  personRight: {
    alignItems: 'flex-end',
    gap: 3,
  },
  personBalance: {
    fontWeight: '700',
  },
  settledBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
  },
  bottomSpacer: {
    height: 88,
  },
  fabRow: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    flexDirection: 'row',
    gap: 12,
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
});
