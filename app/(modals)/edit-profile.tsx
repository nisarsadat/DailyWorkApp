import React, { useState, useEffect } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Alert,
  TextInput,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Text, Button, Avatar } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';
import { useAuth } from '@/providers/auth-provider';
import { useProfile, useUpdateDisplayName, useUpdateAvatar } from '@/hooks/use-profile';
import {
  pickAvatarImage,
  captureAvatarImage,
  MediaCancelledError,
  MediaPermissionError,
} from '@/services/media';
import { getErrorMessage } from '@/utils';

/**
 * Edit Profile modal screen.
 * Lets the user change their display name and their account password.
 */
export default function EditProfileScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fontFamily = useFontFamily();
  const { session, updateDisplayName: updateAuthDisplayName } = useAuth();
  const userId = session?.userId;
  const email = session?.email ?? '';

  const { data: profile, isLoading } = useProfile(userId, email, session?.displayName);
  const updateName = useUpdateDisplayName(userId);
  const updateAvatar = useUpdateAvatar(userId);
  const [savingPhoto, setSavingPhoto] = useState(false);

  // Display name form
  const [name, setName] = useState('');
  const [nameLoaded, setNameLoaded] = useState(false);

  // Password form
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    if (profile && !nameLoaded) {
      setName(profile.displayName);
      setNameLoaded(true);
    }
  }, [profile, nameLoaded]);

  const trimmedName = name.trim();
  const nameChanged = profile ? trimmedName !== profile.displayName : trimmedName.length > 0;

  const handleSaveName = async () => {
    if (!trimmedName) {
      Alert.alert(t('common.error'), t('settings.profileEdit.nameRequired'));
      return;
    }
    try {
      await updateName.mutateAsync(trimmedName);
      // Keep the auth session's display name in sync for instant UI updates.
      try {
        await updateAuthDisplayName(trimmedName);
      } catch {
        // Auth metadata update is best-effort; local profile already saved.
      }
      Alert.alert(t('common.success'), t('settings.profileEdit.nameSaved'));
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    }
  };

  const validatePassword = (): string | null => {
    if (newPassword.length < 8) return t('settings.profileEdit.passwordTooShort');
    if (newPassword !== confirmPassword) return t('settings.profileEdit.passwordMismatch');
    return null;
  };

  const handleChangePassword = async () => {
    const validationError = validatePassword();
    if (validationError) {
      Alert.alert(t('common.error'), validationError);
      return;
    }

    setChangingPassword(true);
    try {
      const { CloudAuthService } = await import('@/services/auth');
      const authService = new CloudAuthService();
      await authService.changePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert(t('common.success'), t('settings.profileEdit.passwordChanged'));
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    } finally {
      setChangingPassword(false);
    }
  };

  const passwordValid = newPassword.length >= 8 && newPassword === confirmPassword;

  /** Pick a new photo (library or camera) and save it to the profile. */
  const handlePickPhoto = async (source: 'library' | 'camera') => {
    setSavingPhoto(true);
    try {
      const dataUri = source === 'camera' ? await captureAvatarImage() : await pickAvatarImage();
      await updateAvatar.mutateAsync(dataUri);
    } catch (err) {
      if (err instanceof MediaCancelledError) return;
      if (err instanceof MediaPermissionError) {
        Alert.alert(t('settings.profileEdit.photoPermissionTitle'), t('settings.profileEdit.photoPermissionMessage'));
        return;
      }
      Alert.alert(t('common.error'), getErrorMessage(err));
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setSavingPhoto(true);
    try {
      await updateAvatar.mutateAsync(null);
    } catch (err) {
      Alert.alert(t('common.error'), getErrorMessage(err));
    } finally {
      setSavingPhoto(false);
    }
  };

  /** Small action sheet for the photo choices. */
  const openPhotoOptions = () => {
    Alert.alert(t('settings.profileEdit.photo'), undefined, [
      { text: t('settings.profileEdit.choosePhoto'), onPress: () => void handlePickPhoto('library') },
      { text: t('settings.profileEdit.takePhoto'), onPress: () => void handlePickPhoto('camera') },
      ...(profile?.avatar
        ? [
            {
              text: t('settings.profileEdit.removePhoto'),
              style: 'destructive' as const,
              onPress: () => void handleRemovePhoto(),
            },
          ]
        : []),
      { text: t('common.cancel'), style: 'cancel' as const },
    ]);
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
    >
      {/* Profile photo */}
      <View style={[styles.photoSection, { borderBottomColor: colors.border }]}>
        <View style={styles.photoWrap}>
          <Avatar
            uri={profile?.avatar}
            name={profile?.displayName || email}
            size={104}
            editable
            onPress={openPhotoOptions}
          />
          {savingPhoto && (
            <View style={styles.photoBusy}>
              <ActivityIndicator color={colors.primary} />
            </View>
          )}
        </View>
        <Pressable onPress={openPhotoOptions} accessibilityRole="button" style={styles.photoAction}>
          <Text variant="bodySmall" color={colors.primary}>
            {profile?.avatar ? t('settings.profileEdit.changePhoto') : t('settings.profileEdit.addPhoto')}
          </Text>
        </Pressable>
        <Text variant="caption" color={colors.textSecondary} align="center" style={styles.photoHint}>
          {t('settings.profileEdit.photoHint')}
        </Text>
      </View>

      {/* Display name */}
      <View style={styles.section}>
        <Text variant="label" color={colors.textSecondary} style={styles.sectionTitle}>
          {t('settings.profileEdit.displayName')}
        </Text>
        <View style={[styles.inputWrap, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
          <Ionicons name="person-outline" size={18} color={colors.textSecondary} />
          <TextInput
            style={[styles.input, { color: colors.text, fontFamily: fontFamily('400') }]}
            value={name}
            onChangeText={setName}
            placeholder={t('auth.namePlaceholder')}
            placeholderTextColor={colors.textDisabled}
            autoCorrect={false}
          />
        </View>
        <Button
          title={t('common.save')}
          onPress={handleSaveName}
          variant="primary"
          fullWidth
          disabled={!nameChanged || !trimmedName}
          loading={updateName.isPending}
          style={styles.saveBtn}
        />
      </View>

      {/* Account email (read-only) */}
      <View style={styles.section}>
        <Text variant="label" color={colors.textSecondary} style={styles.sectionTitle}>
          {t('settings.profileEdit.accountEmail')}
        </Text>
        <View style={[styles.inputWrap, styles.inputDisabled, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
          <Ionicons name="mail-outline" size={18} color={colors.textDisabled} />
          <TextInput
            style={[styles.input, { color: colors.textSecondary, fontFamily: fontFamily('400') }]}
            value={email}
            editable={false}
          />
        </View>
      </View>

      {/* Password change */}
      <View style={styles.section}>
        <Text variant="label" color={colors.textSecondary} style={styles.sectionTitle}>
          {t('settings.profileEdit.changePassword')}
        </Text>

        <View style={[styles.inputWrap, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} />
          <TextInput
            style={[styles.input, { color: colors.text, fontFamily: fontFamily('400') }]}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder={t('settings.profileEdit.newPassword')}
            placeholderTextColor={colors.textDisabled}
            secureTextEntry={!showNew}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable onPress={() => setShowNew((v) => !v)} hitSlop={8}>
            <Ionicons name={showNew ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textSecondary} />
          </Pressable>
        </View>

        <View style={[styles.inputWrap, styles.gapTop, { backgroundColor: colors.surfaceVariant, borderColor: colors.border }]}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} />
          <TextInput
            style={[styles.input, { color: colors.text, fontFamily: fontFamily('400') }]}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder={t('auth.confirmPasswordPlaceholder')}
            placeholderTextColor={colors.textDisabled}
            secureTextEntry={!showConfirm}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable onPress={() => setShowConfirm((v) => !v)} hitSlop={8}>
            <Ionicons name={showConfirm ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textSecondary} />
          </Pressable>
        </View>

        {newPassword.length > 0 && confirmPassword.length > 0 && newPassword !== confirmPassword && (
          <Text variant="caption" color={colors.error} style={styles.hint}>
            {t('settings.profileEdit.passwordMismatch')}
          </Text>
        )}

        <Button
          title={changingPassword ? t('settings.profileEdit.changing') : t('settings.profileEdit.changePasswordBtn')}
          onPress={handleChangePassword}
          variant="primary"
          fullWidth
          disabled={!passwordValid || changingPassword}
          loading={changingPassword}
          style={styles.saveBtn}
        />
      </View>

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingBottom: 24,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  section: {
    paddingTop: 20,
    paddingHorizontal: 16,
  },
  photoSection: {
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  photoWrap: {
    position: 'relative',
  },
  photoBusy: {
    position: 'absolute',
    top: 0,
    end: 0,
    bottom: 0,
    start: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoAction: {
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  photoHint: {
    paddingHorizontal: 24,
  },
  sectionTitle: {
    marginBottom: 8,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 50,
  },
  inputDisabled: {
    opacity: 0.7,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  gapTop: {
    marginTop: 12,
  },
  hint: {
    marginTop: 6,
  },
  saveBtn: {
    marginTop: 12,
  },
  bottomSpacer: {
    height: 40,
  },
});
