import React from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import { useAccounts } from '@/hooks/use-accounts';
import { useLoans } from '@/hooks/use-loans';
import type { Href } from 'expo-router';

/**
 * Reports hub.
 *
 * Entry point for the printable/shareable reports. Each report opens with its
 * own filter bar (date range, search, account, type, status, currency) and can
 * be exported to PDF — the PDF always reflects the active filters.
 */
export default function ReportsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.userId;

  const { data: accounts } = useAccounts(userId);
  const { data: loans } = useLoans(userId);

  const openReport = (route: Href) => {
    router.push(route);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Intro */}
      <Card variant="elevated" style={styles.introCard}>
        <View style={[styles.introIcon, { backgroundColor: colors.primary + '18' }]}>
          <Ionicons name="document-text-outline" size={24} color={colors.primary} />
        </View>
        <Text variant="h4" color={colors.text} style={styles.introTitle}>
          {t('reports.title')}
        </Text>
        <Text variant="bodySmall" color={colors.textSecondary}>
          {t('reports.subtitle')}
        </Text>
      </Card>

      {/* Accounts report */}
      <ReportCard
        icon="wallet-outline"
        accent={colors.primary}
        title={t('reports.accountsReport')}
        description={t('reports.accountsReportDescription')}
        meta={t('reports.accountCountValue', { count: accounts?.length ?? 0 })}
        onPress={() => openReport('/(modals)/account-report')}
      />

      {/* Loans report */}
      <ReportCard
        icon="cash-outline"
        accent={colors.warning}
        title={t('reports.loansReport')}
        description={t('reports.loansReportDescription')}
        meta={t('reports.loanCountValue', { count: loans?.length ?? 0 })}
        onPress={() => openReport('/(modals)/loan-report')}
      />

      {/* Hint */}
      <View style={[styles.hint, { backgroundColor: colors.surfaceVariant }]}>
        <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
        <Text variant="caption" color={colors.textSecondary} style={styles.hintText}>
          {t('reports.hint')}
        </Text>
      </View>

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

// ── Report card ──────────────────────────────────────────────

interface ReportCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  title: string;
  description: string;
  meta: string;
  onPress: () => void;
}

function ReportCard({ icon, accent, title, description, meta, onPress }: ReportCardProps) {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={[styles.cardIcon, { backgroundColor: accent + '18' }]}>
        <Ionicons name={icon} size={22} color={accent} />
      </View>
      <View style={styles.cardBody}>
        <Text variant="body" color={colors.text} style={styles.cardTitle}>
          {title}
        </Text>
        <Text variant="caption" color={colors.textSecondary}>
          {description}
        </Text>
        <Text variant="caption" color={colors.textDisabled} style={styles.cardMeta}>
          {meta}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textDisabled} />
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
  introCard: {
    marginBottom: 16,
    gap: 6,
  },
  introIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  introTitle: {
    marginBottom: 2,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
    gap: 12,
  },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontWeight: '600',
  },
  cardMeta: {
    marginTop: 2,
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    marginTop: 4,
  },
  hintText: {
    flex: 1,
  },
  bottomSpacer: {
    height: 32,
  },
});
