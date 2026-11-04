import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './text';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
  /** Secondary line, e.g. an account balance or a rate. */
  sublabel?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Tint for the option's icon; defaults to the theme primary. */
  color?: string;
  disabled?: boolean;
}

interface SelectProps<T extends string | number = string> {
  /** Field label rendered above (or beside, in `row` variant) the trigger. */
  label?: string;
  value: T | null | undefined;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  /** Sheet heading. Defaults to the label. */
  title?: string;
  disabled?: boolean;
  error?: string;
  /** `field` looks like a text input; `row` looks like a settings row. */
  variant?: 'field' | 'row';
  /** Show a filter box inside the sheet (useful for long lists). */
  searchable?: boolean;
  /** Optional leading icon on the trigger. */
  icon?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
  /** Test / a11y hook. */
  testID?: string;
}

/**
 * Animated dropdown.
 *
 * The trigger is a normal control; tapping it opens a bottom sheet that fades
 * in while the sheet springs up, with the selected option marked by a popping
 * check. It replaces the ad-hoc picker blocks the forms used to inline, so
 * every dropdown in the app now looks and behaves the same.
 */
export function Select<T extends string | number = string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  title,
  disabled = false,
  error,
  variant = 'field',
  searchable = false,
  icon,
  style,
  testID,
}: SelectProps<T>) {
  const { colors } = useTheme();
  const fontFamily = useFontFamily();

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [filter, setFilter] = useState('');

  const progress = useRef(new Animated.Value(0)).current;
  const chevron = useRef(new Animated.Value(0)).current;

  const selected = useMemo(
    () => options.find((option) => option.value === value) ?? null,
    [options, value],
  );

  const visibleOptions = useMemo(() => {
    const term = filter.trim().toLowerCase();
    if (!term) return options;
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(term) ||
        (option.sublabel ?? '').toLowerCase().includes(term),
    );
  }, [filter, options]);

  useEffect(() => {
    if (open) setMounted(true);

    Animated.parallel([
      Animated.timing(progress, {
        toValue: open ? 1 : 0,
        duration: open ? 240 : 180,
        easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(chevron, {
        toValue: open ? 1 : 0,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    if (open) return;

    /*
     * Unmount the sheet on a timer rather than in the animation's completion
     * callback: react-native-web does not reliably report `finished`, and a
     * sheet that never unmounts traps the user behind an overlay that looks
     * like it refused to close. The fade-out still plays for its 180ms.
     */
    const timer = setTimeout(() => {
      setMounted(false);
      setFilter('');
    }, 200);
    return () => clearTimeout(timer);
  }, [open, progress, chevron]);

  const close = useCallback(() => setOpen(false), []);

  const handleSelect = useCallback(
    (option: SelectOption<T>) => {
      if (option.disabled) return;
      onChange(option.value);
      close();
    },
    [close, onChange],
  );

  const isRow = variant === 'row';
  const triggerLabel = selected?.label ?? placeholder ?? '';
  const showPlaceholder = !selected;

  const rotate = chevron.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const sheetTranslate = progress.interpolate({ inputRange: [0, 1], outputRange: [56, 0] });
  const backdropOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

  const borderColor = error ? colors.error : colors.border;

  return (
    <View style={style}>
      {!!label && !isRow && (
        <Text variant="label" color={colors.textSecondary} style={styles.label}>
          {label}
        </Text>
      )}

      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ expanded: open, disabled }}
        accessibilityLabel={label ?? triggerLabel}
        onPress={() => !disabled && setOpen((previous) => !previous)}
        disabled={disabled}
        style={({ pressed }) => [
          isRow ? styles.rowTrigger : styles.trigger,
          isRow
            ? { borderBottomColor: colors.border }
            : {
                backgroundColor: colors.surfaceVariant,
                borderColor,
                opacity: disabled ? 0.55 : 1,
              },
          pressed && styles.pressed,
        ]}
      >
        {isRow && (
          <Text variant="body" color={colors.text} style={styles.rowLabel}>
            {label}
          </Text>
        )}

        {!isRow && !!icon && (
          <Ionicons name={icon} size={18} color={colors.textSecondary} style={styles.triggerIcon} />
        )}

        {!isRow && !!selected?.icon && (
          <Ionicons
            name={selected.icon}
            size={18}
            color={selected.color ?? colors.primary}
            style={styles.triggerIcon}
          />
        )}

        <View style={styles.triggerTextWrap}>
          <Text
            variant="body"
            color={showPlaceholder ? colors.textDisabled : colors.text}
            numberOfLines={1}
          >
            {triggerLabel}
          </Text>
          {isRow && !!selected?.sublabel && (
            <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {selected.sublabel}
            </Text>
          )}
        </View>

        <Animated.View style={{ transform: [{ rotate }] }}>
          <Ionicons name="chevron-down" size={18} color={colors.textDisabled} />
        </Animated.View>
      </Pressable>

      {!!error && (
        <Text variant="caption" color={colors.error} style={styles.errorText}>
          {error}
        </Text>
      )}

      <Modal visible={mounted} transparent animationType="none" onRequestClose={close}>
        <View style={styles.modalHost}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button">
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                styles.backdrop,
                { opacity: backdropOpacity },
              ]}
            />
          </Pressable>

          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: progress,
                transform: [{ translateY: sheetTranslate }],
              },
            ]}
          >
            <View style={styles.handleWrap}>
              <View style={[styles.handle, { backgroundColor: colors.border }]} />
            </View>

            <View style={styles.sheetHeader}>
              <Text variant="h4" color={colors.text} numberOfLines={1} style={styles.sheetTitle}>
                {title ?? label ?? ''}
              </Text>
              <Pressable
                onPress={close}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="close"
                style={({ pressed }) => [
                  styles.closeButton,
                  { backgroundColor: pressed ? colors.surfaceVariant : 'transparent' },
                ]}
              >
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </Pressable>
            </View>

            {searchable && options.length > 6 && (
              <View
                style={[
                  styles.searchWrap,
                  { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
                ]}
              >
                <Ionicons name="search" size={16} color={colors.textSecondary} />
                <TextInput
                  style={[styles.searchInput, { color: colors.text, fontFamily: fontFamily('400') }]}
                  value={filter}
                  onChangeText={setFilter}
                  placeholder={placeholder}
                  placeholderTextColor={colors.textDisabled}
                  autoCorrect={false}
                />
              </View>
            )}

            <FlatList
              data={visibleOptions}
              keyExtractor={(item) => String(item.value)}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <Text variant="bodySmall" color={colors.textSecondary} align="center" style={styles.empty}>
                  {placeholder ?? ''}
                </Text>
              }
              renderItem={({ item }) => (
                <OptionRow
                  option={item}
                  isSelected={item.value === value}
                  onPress={() => handleSelect(item)}
                />
              )}
            />
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

interface OptionRowProps<T extends string | number> {
  option: SelectOption<T>;
  isSelected: boolean;
  onPress: () => void;
}

function OptionRow<T extends string | number>({ option, isSelected, onPress }: OptionRowProps<T>) {
  const { colors } = useTheme();
  // Options animate their mark in when the sheet opens for the selected one.
  const mark = useRef(new Animated.Value(isSelected ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(mark, {
      toValue: isSelected ? 1 : 0,
      useNativeDriver: true,
      friction: 6,
      tension: 120,
    }).start();
  }, [isSelected, mark]);

  return (
    <Pressable
      onPress={onPress}
      disabled={option.disabled}
      accessibilityRole="menuitem"
      accessibilityState={{ selected: isSelected, disabled: option.disabled }}
      style={({ pressed }) => [
        styles.optionRow,
        {
          backgroundColor: isSelected
            ? colors.primary + '14'
            : pressed
              ? colors.surfaceVariant
              : 'transparent',
          borderColor: isSelected ? colors.primary + '40' : 'transparent',
          opacity: option.disabled ? 0.45 : 1,
        },
      ]}
    >
      {(!!option.icon || isSelected) && (
        <View
          style={[
            styles.optionIcon,
            {
              backgroundColor: isSelected
                ? colors.primary
                : (option.color ?? colors.primary) + '18',
            },
          ]}
        >
          <Ionicons
            name={option.icon ?? 'checkmark'}
            size={16}
            color={isSelected ? colors.white : (option.color ?? colors.primary)}
          />
        </View>
      )}

      <View style={styles.optionTextWrap}>
        <Text
          variant="body"
          color={isSelected ? colors.primary : colors.text}
          numberOfLines={1}
        >
          {option.label}
        </Text>
        {!!option.sublabel && (
          <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {option.sublabel}
          </Text>
        )}
      </View>

      {isSelected && (
        <Animated.View
          style={[
            styles.checkMark,
            { opacity: mark, transform: [{ scale: mark }] },
          ]}
        >
          <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 8 },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 50,
  },
  rowTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { flex: 1 },
  triggerIcon: { marginEnd: -2 },
  triggerTextWrap: { flex: 1 },
  pressed: { opacity: 0.7 },
  errorText: { marginTop: 4 },
  modalHost: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    maxHeight: '78%',
    paddingBottom: 10,
  },
  handleWrap: { alignItems: 'center', paddingTop: 10 },
  handle: { width: 44, height: 4, borderRadius: 2 },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
  },
  sheetTitle: { flex: 1 },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 18,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 0 },
  list: { flexGrow: 0 },
  listContent: { paddingHorizontal: 12, paddingBottom: 16 },
  empty: { paddingVertical: 28 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 6,
  },
  optionIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTextWrap: { flex: 1 },
  checkMark: {},
});
