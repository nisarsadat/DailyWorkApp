import React from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text, Card, EmptyState, Button, DetailRow } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/providers/auth-provider';
import { useTransactions } from '@/hooks/use-transactions';
import { useAccounts } from '@/hooks/use-accounts';
import { useCategories } from '@/hooks/use-categories';
import { formatCurrency, formatDate } from '@/utils';
import { useAppStore } from '@/stores';

/**
 * Transaction Detail modal.
 * Shows all transaction information with account/category info.
 */
export default function TransactionDetailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { transactionId } = useLocalSearchParams<{ transactionId: string }>();
  const { session } = useAuth();
  const locale = useAppStore((s) => s.locale);
  const userId = session?.userId;

  const { data: transactions, isLoading: txLoading } = useTransactions(userId);
  const { data: accounts } = useAccounts(userId);
  const { data: categories } = useCategories(userId);

  const tx = transactions?.find((tx) => tx.id === transactionId);

  if (txLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text variant="body" color={colors.textSecondary}>{t('common.loading')}</Text>
      </View>
    );
  }

  if (!tx) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState icon="document-outline" title={t('transactions.notFound')} message={t('transactions.notFound')} />
      </View>
    );
  }

  const account = accounts?.find((a) => a.id === tx.account_id);
  const category = tx.category_id ? categories?.find((c) => c.id === tx.category_id) : null;
  const isIncome = tx.type === 'income';
  const accentColor = isIncome ? colors.success : tx.type === 'expense' ? colors.error : colors.primary;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Amount Header */}
      <Card variant="elevated" style={styles.headerCard}>
        <View style={styles.headerCenter}>
          <View style={[styles.typeIcon, { backgroundColor: accentColor + '18' }]}>
            <Ionicons
              name={isIncome ? 'arrow-down-circle' : 'arrow-up-circle'}
              size={32}
              color={accentColor}
            />
          </View>
          <Text variant="caption" color={colors.textSecondary} style={{ marginTop: 8 }}>
            {t(`transactions.${tx.type}`)}
          </Text>
          <Text variant="h1" color={accentColor} style={{ marginTop: 4 }}>
            {isIncome ? '+' : '-'}{formatCurrency(tx.amount_cents, account?.currency ?? 'USD')}
          </Text>
        </View>
      </Card>

      {/* Details */}
      <Card variant="elevated" style={styles.detailsCard}>
        <Text variant="h4" color={colors.text} style={styles.sectionTitle}>
          {t('common.details', { defaultValue: 'Details' })}
        </Text>
        <DetailRow label={t('transactions.type')} value={t(`transactions.${tx.type}`)} />
        <DetailRow
          label={t('transactions.amount')}
          value={formatCurrency(tx.amount_cents, account?.currency ?? 'USD')}
          valueColor={accentColor}
        />
        <DetailRow
          label={t('transactions.account')}
          value={account?.name ?? '—'}
        />
        {category && (
          <DetailRow label={t('transactions.category')} value={category.name} />
        )}
        <DetailRow
          label={t('transactions.date')}
          value={formatDate(tx.transaction_date, locale as 'en' | 'fa-AF' | 'ps-AF')}
        />
        {tx.description && (
          <DetailRow label={t('transactions.description')} value={tx.description} isLast />
        )}
        {!tx.description && (
          <DetailRow label={t('transactions.description')} value="—" isLast />
        )}
      </Card>

      {/* Edit/Delete */}
      <View style={styles.actions}>
        <Button
          title={t('common.edit')}
          onPress={() => router.push({ pathname: '/(modals)/edit-transaction', params: { transactionId: tx.id } })}
          variant="primary"
          style={{ flex: 1 }}
        />
      </View>

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerCard: { marginBottom: 16 },
  headerCenter: { alignItems: 'center', paddingVertical: 8 },
  typeIcon: {
    width: 56, height: 56, borderRadius: 28,
    justifyContent: 'center', alignItems: 'center',
  },
  detailsCard: { marginBottom: 16 },
  sectionTitle: { marginBottom: 12, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 10 },
  bottomSpacer: { height: 24 },
});
