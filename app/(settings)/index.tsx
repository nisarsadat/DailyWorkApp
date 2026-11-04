import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { View, ScrollView, StyleSheet, TouchableOpacity, Alert, TextInput, Modal, Switch } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text, Button, Card, Avatar, Select, type SelectOption } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAppStore } from '@/stores';
import { useAuth } from '@/providers/auth-provider';
import { useAppLock } from '@/hooks/use-app-lock';
import { useFontFamily } from '@/hooks/use-app-fonts';
import { LOCALE_CONFIG } from '@/i18n';
import type { SupportedLocale, ThemeMode, Currency } from '@/models';
import { useAllCurrencies, useCreateCurrency, useUpdateCurrency, useDeleteCurrency } from '@/hooks/use-currencies';
import { useProfile } from '@/hooks/use-profile';
import { DataResetService, isWrongPasswordError } from '@/services/reset';
import { ResetDataFlow } from '@/components/settings/reset-data-flow';
import { useRouter } from 'expo-router';

/**
 * Settings screen.
 * Shows user profile, language, theme, and sign-out.
 */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();
  const { locale, setLocale, themeMode, setThemeMode } = useAppStore();
  const { session, signOut } = useAuth();
  const router = useRouter();
  const userId = session?.userId;
  const email = session?.email ?? '';

  const { data: profile } = useProfile(userId, email, session?.displayName);
  const displayName = profile?.displayName || email.split('@')[0] || email;

  const {
    capability,
    biometricsAvailable,
    platformSupported,
    biometricLockEnabled,
    isPrompting,
    error: lockError,
    enableLock,
    disableLock,
    lockNow,
  } = useAppLock();

  /** Language choices for the dropdown, each named in its own script. */
  const languageOptions: SelectOption<SupportedLocale>[] = (
    Object.keys(LOCALE_CONFIG) as SupportedLocale[]
  ).map((code) => ({
    value: code,
    label: LOCALE_CONFIG[code].nativeLabel,
    sublabel: LOCALE_CONFIG[code].label,
    icon: 'language-outline',
  }));

  /** Theme choices for the dropdown. */
  const themeOptions: SelectOption<ThemeMode>[] = (
    ['light', 'dark', 'system'] as ThemeMode[]
  ).map((mode) => ({
    value: mode,
    label: t(`settings.themeOptions.${mode}`),
    icon:
      mode === 'light'
        ? 'sunny-outline'
        : mode === 'dark'
          ? 'moon-outline'
          : 'contrast-outline',
  }));

  const biometricLabel =
    capability?.type === 'face'
      ? t('settings.securityOptions.faceId')
      : capability?.type === 'iris'
        ? t('settings.securityOptions.iris')
        : t('settings.securityOptions.fingerprint');

  const handleToggleBiometric = async (next: boolean) => {
    if (!next) {
      disableLock();
      return;
    }
    const enabled = await enableLock();
    if (!enabled) {
      Alert.alert(
        t('settings.securityOptions.unavailableTitle'),
        t('settings.securityOptions.unavailableMessage'),
      );
    }
  };

  const queryClient = useQueryClient();
  const { data: currencies } = useAllCurrencies(userId);
  const createCurrency = useCreateCurrency(userId!);
  const updateCurrency = useUpdateCurrency(userId!);
  const deleteCurrency = useDeleteCurrency(userId!);

  const [showCurrencyModal, setShowCurrencyModal] = useState(false);
  const [editingCurrency, setEditingCurrency] = useState<Currency | null>(null);
  const [currencyCode, setCurrencyCode] = useState('');
  const [currencyName, setCurrencyName] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('');
  const [currencyRate, setCurrencyRate] = useState('');
  const [currencyActive, setCurrencyActive] = useState(true);

  const resetCurrencyForm = () => {
    setEditingCurrency(null);
    setCurrencyCode('');
    setCurrencyName('');
    setCurrencySymbol('');
    setCurrencyRate('');
    setCurrencyActive(true);
  };

  const openAddCurrency = () => {
    resetCurrencyForm();
    setShowCurrencyModal(true);
  };

  const openEditCurrency = (currency: Currency) => {
    setEditingCurrency(currency);
    setCurrencyCode(currency.code);
    setCurrencyName(currency.name);
    setCurrencySymbol(currency.symbol);
    setCurrencyRate(String(currency.rate));
    setCurrencyActive(currency.is_active);
    setShowCurrencyModal(true);
  };

  const handleSaveCurrency = async () => {
    const rate = parseFloat(currencyRate);
    if (!currencyCode.trim() || !currencyName.trim() || isNaN(rate) || rate <= 0) {
      Alert.alert(t('common.error'), t('settings.currencies.invalidInput'));
      return;
    }

    try {
      if (editingCurrency) {
        await updateCurrency.mutateAsync({
          id: editingCurrency.id,
          data: {
            name: currencyName.trim(),
            symbol: currencySymbol.trim(),
            rate: editingCurrency.is_base ? 1 : rate,
            is_active: editingCurrency.is_base ? true : currencyActive,
          },
        });
      } else {
        await createCurrency.mutateAsync({
          code: currencyCode.toUpperCase().trim(),
          name: currencyName.trim(),
          symbol: currencySymbol.trim(),
          rate,
        });
      }
      setShowCurrencyModal(false);
      resetCurrencyForm();
    } catch (err) {
      const message = err instanceof Error ? err.message : t('common.error');
      Alert.alert(t('common.error'), message);
    }
  };

  const handleDeleteCurrency = (currency: Currency) => {
    if (currency.is_base) return;
    Alert.alert(
      t('common.delete'),
      t('settings.currencies.deleteConfirm', { code: currency.code }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCurrency.mutateAsync(currency.id);
            } catch (err) {
              const message = err instanceof Error ? err.message : t('common.error');
              Alert.alert(t('common.error'), message);
            }
          },
        },
      ],
    );
  };

  const [showResetFlow, setShowResetFlow] = useState(false);

  const handleResetData = async (password: string): Promise<boolean> => {
    if (!session) return false;

    const resetService = new DataResetService(session.userId);

    // 1. Verify the account password before anything is touched.
    const check = await resetService.verifyPassword(email, password);
    if (!check.verified) {
      // A genuinely wrong password is the flow's own error state. Anything
      // else (rate limit, unconfirmed email, offline) is thrown so the user
      // sees the real reason instead of being told their password is wrong.
      if (isWrongPasswordError(check.error)) return false;
      throw new Error(check.error || t('settings.reset.verifyFailed'));
    }

    // 2. Password is correct — wipe everything. A failure at this point is
    //    reported to the caller so the flow can show the real reason.
    const result = await resetService.resetAllData();

    // Refresh every cached list so all screens show the clean state.
    await queryClient.invalidateQueries();

    // The local database is clean either way; only the cloud copy may remain.
    if (!result.remoteWiped) {
      Alert.alert(
        t('settings.reset.cloudWarningTitle'),
        [t('settings.reset.cloudWarningMessage'), result.remoteError]
          .filter(Boolean)
          .join('\n\n'),
      );
    }

    return true;
  };

  const handleSignOut = () => {
    Alert.alert(
      t('auth.logout'),
      t('settings.confirmSignOut') ?? 'Are you sure you want to sign out?',
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('auth.logout'),
          style: 'destructive',
          onPress: async () => {
            await signOut();
          },
        },
      ],
    );
  };

  return (
    <>
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      {/* Profile Section */}
      {session && (
        <View style={styles.section}>
          <Text variant="label" color={colors.textSecondary} style={styles.sectionTitle}>
            {t('settings.profile')}
          </Text>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => router.push('/(modals)/edit-profile')}
            accessibilityRole="button"
            accessibilityLabel={t('settings.profileEdit.title')}
          >
            <Card variant="elevated" style={styles.profileCard}>
              <View style={styles.profileRow}>
                <Avatar uri={profile?.avatar} name={displayName} size={52} editable />
                <View style={styles.profileInfo}>
                  <Text variant="body" color={colors.text} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    {session.email}
                  </Text>
                </View>
                <View style={styles.profileEditBadge}>
                  <Ionicons name="pencil" size={16} color={colors.primary} />
                </View>
              </View>
            </Card>
          </TouchableOpacity>
        </View>
      )}

      {/*
       * Language Section — a dropdown, so every language reads in its own
       * script. The row labels itself, so there is no section heading above it.
       */}
      <View style={styles.section}>
        <Select
          label={t('settings.language')}
          value={locale}
          options={languageOptions}
          onChange={(code) => setLocale(code)}
          title={t('settings.language')}
          variant="row"
        />
      </View>

      {/* Theme Section — the same dropdown component */}
      <View style={styles.section}>
        <Select
          label={t('settings.theme')}
          value={themeMode}
          options={themeOptions}
          onChange={(mode) => setThemeMode(mode)}
          title={t('settings.theme')}
          variant="row"
        />
      </View>

      {/* Currencies Section */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text variant="label" color={colors.textSecondary} style={styles.sectionTitle}>
            {t('settings.currencies.title')}
          </Text>
          <TouchableOpacity onPress={openAddCurrency} style={styles.addButton}>
            <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
            <Text variant="bodySmall" color={colors.primary}>{t('common.add')}</Text>
          </TouchableOpacity>
        </View>
        {(currencies ?? []).map((currency) => (
          <TouchableOpacity
            key={currency.id}
            style={[styles.settingRow, { borderBottomColor: colors.border }]}
            onPress={() => openEditCurrency(currency)}
          >
            <View style={styles.currencyInfo}>
              <View style={styles.currencyNameRow}>
                <Text variant="body" color={colors.text}>
                  {currency.code}
                </Text>
                <Text variant="caption" color={colors.textSecondary} style={styles.currencySymbol}>
                  {currency.symbol ? `${currency.symbol} · ` : ''}{currency.name}
                </Text>
              </View>
              <Text variant="caption" color={colors.textSecondary}>
                {currency.is_base
                  ? t('settings.currencies.baseCurrency')
                  : `1 USD = ${currency.rate} ${currency.code}`}
              </Text>
            </View>
            <View style={styles.currencyActions}>
              {currency.is_active ? (
                <Ionicons name="checkmark-circle" size={18} color={colors.success} />
              ) : (
                <Ionicons name="pause-circle" size={18} color={colors.textDisabled} />
              )}
              <Ionicons name="chevron-forward" size={18} color={colors.textDisabled} />
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {/* Currency Modal */}
      <Modal visible={showCurrencyModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text variant="h4">
                {editingCurrency ? t('settings.currencies.editCurrency') : t('settings.currencies.addCurrency')}
              </Text>
              <TouchableOpacity onPress={() => { setShowCurrencyModal(false); resetCurrencyForm(); }}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll} keyboardShouldPersistTaps="handled">
              {/* Code */}
              <View style={styles.modalField}>
                <Text variant="label" color={colors.textSecondary}>{t('settings.currencies.code')}</Text>
                <TextInput
                  style={[styles.modalInput, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text, fontFamily: fontFamily('400') }]}
                  value={currencyCode}
                  onChangeText={setCurrencyCode}
                  placeholder="e.g. AFN"
                  placeholderTextColor={colors.textDisabled}
                  autoCapitalize="characters"
                  maxLength={5}
                  editable={!editingCurrency || !editingCurrency.is_base}
                />
              </View>
              {/* Name */}
              <View style={styles.modalField}>
                <Text variant="label" color={colors.textSecondary}>{t('settings.currencies.name')}</Text>
                <TextInput
                  style={[styles.modalInput, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text, fontFamily: fontFamily('400') }]}
                  value={currencyName}
                  onChangeText={setCurrencyName}
                  placeholder="e.g. Afghani"
                  placeholderTextColor={colors.textDisabled}
                />
              </View>
              {/* Symbol */}
              <View style={styles.modalField}>
                <Text variant="label" color={colors.textSecondary}>{t('settings.currencies.symbol')}</Text>
                <TextInput
                  style={[styles.modalInput, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text, fontFamily: fontFamily('400') }]}
                  value={currencySymbol}
                  onChangeText={setCurrencySymbol}
                  placeholder="e.g. ؋"
                  placeholderTextColor={colors.textDisabled}
                  maxLength={3}
                />
              </View>
              {/* Rate */}
              <View style={styles.modalField}>
                <Text variant="label" color={colors.textSecondary}>{t('settings.currencies.rate')}</Text>
                <TextInput
                  style={[styles.modalInput, { backgroundColor: colors.surfaceVariant, borderColor: colors.border, color: colors.text, fontFamily: fontFamily('400') }]}
                  value={currencyRate}
                  onChangeText={setCurrencyRate}
                  placeholder="1"
                  placeholderTextColor={colors.textDisabled}
                  keyboardType="decimal-pad"
                  editable={!editingCurrency?.is_base}
                />
                <Text variant="caption" color={colors.textDisabled} style={styles.modalHint}>
                  {t('settings.currencies.rateHint')}
                </Text>
              </View>
              {/* Active toggle (only for non-base, edit mode) */}
              {editingCurrency && !editingCurrency.is_base && (
                <View style={styles.modalField}>
                  <View style={styles.switchRow}>
                    <Text variant="body" color={colors.text}>{t('settings.currencies.active')}</Text>
                    <Switch
                      value={currencyActive}
                      onValueChange={setCurrencyActive}
                      trackColor={{ false: colors.border, true: colors.primary + '40' }}
                      thumbColor={currencyActive ? colors.primary : colors.textDisabled}
                    />
                  </View>
                </View>
              )}
            </ScrollView>
            <View style={styles.modalActions}>
              {editingCurrency && !editingCurrency.is_base && (
                <Button
                  title={t('common.delete')}
                  onPress={() => {
                    setShowCurrencyModal(false);
                    handleDeleteCurrency(editingCurrency);
                  }}
                  variant="danger"
                  style={styles.modalDeleteBtn}
                />
              )}
              <Button
                title={t('common.save')}
                onPress={handleSaveCurrency}
                variant="primary"
                fullWidth
                loading={createCurrency.isPending || updateCurrency.isPending}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Danger Zone — Reset all data */}
      <View style={styles.section}>
        <Text variant="label" color={colors.textSecondary} style={styles.sectionTitle}>
          {t('settings.reset.dangerZone')}
        </Text>
        <Card variant="outlined" style={styles.dangerCard}>
          <View style={styles.dangerRow}>
            <View style={[styles.dangerIcon, { backgroundColor: colors.error + '1A' }]}>
              <Ionicons name="trash-outline" size={20} color={colors.error} />
            </View>
            <View style={styles.dangerInfo}>
              <Text variant="body" color={colors.text}>
                {t('settings.reset.title')}
              </Text>
              <Text variant="caption" color={colors.textSecondary}>
                {t('settings.reset.description')}
              </Text>
            </View>
          </View>
          <Button
            title={t('settings.reset.button')}
            onPress={() => setShowResetFlow(true)}
            variant="danger"
            fullWidth
          />
        </Card>
      </View>

      {/* Security Section — a real, working biometric lock */}
      <View style={styles.section}>
        <Text variant="label" color={colors.textSecondary} style={styles.sectionTitle}>
          {t('settings.security')}
        </Text>

        <View style={[styles.settingRow, styles.securityRow, { borderBottomColor: colors.border }]}>
          <View
            style={[
              styles.securityIcon,
              { backgroundColor: (biometricsAvailable ? colors.primary : colors.textDisabled) + '1A' },
            ]}
          >
            <Ionicons
              name="finger-print"
              size={20}
              color={biometricsAvailable ? colors.primary : colors.textDisabled}
            />
          </View>
          <View style={styles.securityText}>
            <Text variant="body" color={colors.text}>
              {t('settings.biometricLock')}
            </Text>
            <Text variant="caption" color={lockError ? colors.error : colors.textSecondary}>
              {lockError
                ? lockError
                : biometricsAvailable
                  ? t('settings.securityOptions.enabledWith', { method: biometricLabel })
                  : biometricLockEnabled
                    ? t('settings.securityOptions.passwordFallbackHint')
                    : t('settings.securityOptions.unavailableHint')}
            </Text>
          </View>
          <Switch
            value={biometricLockEnabled}
            onValueChange={handleToggleBiometric}
            disabled={isPrompting}
            trackColor={{ false: colors.border, true: colors.primary + '60' }}
            thumbColor={biometricLockEnabled ? colors.primary : colors.textDisabled}
          />
        </View>

        {biometricLockEnabled && (
          <TouchableOpacity
            style={[styles.settingRow, { borderBottomColor: colors.border }]}
            onPress={lockNow}
            accessibilityRole="button"
          >
            <Text variant="body" color={colors.primary}>
              {t('settings.securityOptions.lockNow')}
            </Text>
            <Ionicons name="lock-closed-outline" size={18} color={colors.primary} />
          </TouchableOpacity>
        )}

        {!platformSupported && (
          <Text variant="caption" color={colors.textDisabled} style={styles.securityHint}>
            {t('settings.securityOptions.webHint')}
          </Text>
        )}
      </View>

      {/* About Section */}
      <View style={styles.section}>
        <Text variant="label" color={colors.textSecondary} style={styles.sectionTitle}>
          {t('settings.about')}
        </Text>
        <View style={styles.settingRow}>
          <Text variant="body">{t('settings.version')}</Text>
          <Text variant="body" color={colors.textSecondary}>
            1.0.0
          </Text>
        </View>
      </View>

      {/* Sign Out */}
      <View style={styles.section}>
        <Button
          title={t('auth.logout')}
          onPress={handleSignOut}
          variant="danger"
          fullWidth
        />
      </View>

      {/* Bottom spacing */}
      <View style={styles.bottomSpacer} />
    </ScrollView>

    <ResetDataFlow
      visible={showResetFlow}
      email={email}
      onClose={() => setShowResetFlow(false)}
      onConfirmWithPassword={handleResetData}
    />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  section: {
    paddingTop: 24,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    marginBottom: 8,
    paddingHorizontal: 16,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  profileCard: {
    marginTop: 4,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileInfo: {
    flex: 1,
  },
  securityRow: {
    gap: 12,
  },
  securityIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  securityText: {
    flex: 1,
  },
  securityHint: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  profileEditBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(37,99,235,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerCard: {
    gap: 12,
    borderColor: 'rgba(220,38,38,0.35)',
  },
  dangerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dangerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerInfo: {
    flex: 1,
  },
  bottomSpacer: {
    height: 40,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  currencyInfo: {
    flex: 1,
  },
  currencyNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  currencySymbol: {
    flexShrink: 1,
  },
  currencyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  modalScroll: {
    padding: 16,
  },
  modalField: {
    marginBottom: 16,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    minHeight: 48,
    marginTop: 6,
  },
  modalHint: {
    marginTop: 4,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalActions: {
    padding: 16,
    gap: 10,
  },
  modalDeleteBtn: {
    marginBottom: 4,
  },
});
