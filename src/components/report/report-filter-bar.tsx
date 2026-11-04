import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/hooks/use-theme';
import { fromDateKey, toDateKey, DATE_RANGE_PRESETS, type DateRangePreset } from '@/utils';
import { ANY, countActiveFilters, type ReportFilters } from '@/services/report';

/** One selectable value of a filter group. */
export interface FilterOption {
  value: string;
  label: string;
}

interface ReportFilterBarProps {
  filters: ReportFilters;
  onChange: (filters: ReportFilters) => void;
  /** Number of records currently matching the filters (shown as the count). */
  resultCount: number;
  /** Allow exporting even with zero records (statements still carry a summary). */
  exportWhenEmpty?: boolean;
  /** Generates and shares the PDF for the current filters. */
  onExport: () => void;
  exporting?: boolean;
  /** Hide the free-text search (single-record reports). */
  showSearch?: boolean;
  searchPlaceholder?: string;
  accountOptions?: FilterOption[];
  typeOptions?: FilterOption[];
  statusOptions?: FilterOption[];
  currencyOptions?: FilterOption[];
}

/**
 * Shared filter bar for every report screen.
 *
 * It owns the whole `ReportFilters` object, so the same state drives the list,
 * the summary cards and the generated PDF — change a filter and the downloaded
 * document follows.
 */
export function ReportFilterBar({
  filters,
  onChange,
  resultCount,
  onExport,
  exporting = false,
  exportWhenEmpty = false,
  showSearch = true,
  searchPlaceholder,
  accountOptions,
  typeOptions,
  statusOptions,
  currencyOptions,
}: ReportFilterBarProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const [expanded, setExpanded] = useState(false);
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);

  const activeCount = countActiveFilters(filters);
  const canExport = resultCount > 0 || exportWhenEmpty;
  const hasGroups = Boolean(
    accountOptions?.length || typeOptions?.length || statusOptions?.length || currencyOptions?.length,
  );

  const patch = (changes: Partial<ReportFilters>) => onChange({ ...filters, ...changes });

  const selectPreset = (preset: DateRangePreset) => {
    if (preset === 'custom') {
      patch({ preset, from: filters.from ?? toDateKey(new Date()), to: filters.to ?? toDateKey(new Date()) });
      setExpanded(true);
      return;
    }
    patch({ preset, from: null, to: null });
  };

  const clearFilters = () => {
    onChange({
      preset: 'all',
      from: null,
      to: null,
      search: '',
      accountId: ANY,
      type: ANY,
      status: ANY,
      currency: ANY,
    });
  };

  const pickerValue = () => {
    const key = picker === 'from' ? filters.from : filters.to;
    return key ? fromDateKey(key) : new Date();
  };

  return (
    <View style={styles.host}>
      {/* ── Search + filter toggle ─────────────────────────────── */}
      <View style={styles.topRow}>
        {showSearch && (
          <View
            style={[
              styles.searchWrap,
              { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
            ]}
          >
            <Ionicons name="search" size={16} color={colors.textDisabled} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder={searchPlaceholder ?? t('reports.searchPlaceholder')}
              placeholderTextColor={colors.textDisabled}
              value={filters.search}
              onChangeText={(search) => patch({ search })}
              autoCapitalize="none"
            />
            {filters.search.length > 0 && (
              <TouchableOpacity onPress={() => patch({ search: '' })} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={colors.textDisabled} />
              </TouchableOpacity>
            )}
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.filterToggle,
            {
              backgroundColor: expanded ? colors.primary : colors.surfaceVariant,
              borderColor: expanded ? colors.primary : colors.border,
            },
          ]}
          onPress={() => setExpanded((value) => !value)}
          activeOpacity={0.8}
        >
          <Ionicons
            name="options-outline"
            size={16}
            color={expanded ? colors.white : colors.textSecondary}
          />
          {activeCount > 0 && (
            <View style={[styles.badge, { backgroundColor: expanded ? colors.white : colors.primary }]}>
              <Text
                variant="caption"
                color={expanded ? colors.primary : colors.white}
                style={styles.badgeText}
              >
                {activeCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* ── Date presets ───────────────────────────────────────── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.presetRow}
      >
        {DATE_RANGE_PRESETS.map((preset) => {
          const active = filters.preset === preset;
          return (
            <TouchableOpacity
              key={preset}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.primary : colors.surfaceVariant,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
              onPress={() => selectPreset(preset)}
              activeOpacity={0.8}
            >
              <Text variant="caption" color={active ? colors.white : colors.textSecondary}>
                {t(`reports.presets.${preset}`)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* ── Custom range ───────────────────────────────────────── */}
      {filters.preset === 'custom' && (
        <View style={styles.customRow}>
          <DateField
            label={t('reports.from')}
            value={filters.from}
            onPress={() => setPicker('from')}
          />
          <DateField label={t('reports.to')} value={filters.to} onPress={() => setPicker('to')} />
        </View>
      )}

      {picker && (
        <DateTimePicker
          value={pickerValue()}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(_, date) => {
            setPicker(Platform.OS === 'ios' ? picker : null);
            if (date) {
              const key = toDateKey(date);
              patch(picker === 'from' ? { preset: 'custom', from: key } : { preset: 'custom', to: key });
            }
          }}
        />
      )}

      {/* ── Advanced groups ────────────────────────────────────── */}
      {expanded && (
        <View style={styles.groups}>
          {accountOptions && accountOptions.length > 0 && (
            <FilterGroup
              title={t('reports.accountFilter')}
              options={[{ value: ANY, label: t('reports.all') }, ...accountOptions]}
              value={filters.accountId}
              onSelect={(accountId) => patch({ accountId })}
            />
          )}
          {typeOptions && typeOptions.length > 0 && (
            <FilterGroup
              title={t('reports.typeFilter')}
              options={[{ value: ANY, label: t('reports.all') }, ...typeOptions]}
              value={filters.type}
              onSelect={(type) => patch({ type })}
            />
          )}
          {statusOptions && statusOptions.length > 0 && (
            <FilterGroup
              title={t('reports.statusFilter')}
              options={[{ value: ANY, label: t('reports.all') }, ...statusOptions]}
              value={filters.status}
              onSelect={(status) => patch({ status })}
            />
          )}
          {currencyOptions && currencyOptions.length > 0 && (
            <FilterGroup
              title={t('reports.currencyFilter')}
              options={[{ value: ANY, label: t('reports.all') }, ...currencyOptions]}
              value={filters.currency}
              onSelect={(currency) => patch({ currency })}
            />
          )}

          {activeCount > 0 && (
            <TouchableOpacity style={styles.clearButton} onPress={clearFilters} activeOpacity={0.7}>
              <Ionicons name="refresh-outline" size={14} color={colors.error} />
              <Text variant="caption" color={colors.error}>
                {t('reports.clearFilters')}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {!expanded && !hasGroups && activeCount > 0 && (
        <TouchableOpacity style={styles.clearButton} onPress={clearFilters} activeOpacity={0.7}>
          <Ionicons name="refresh-outline" size={14} color={colors.error} />
          <Text variant="caption" color={colors.error}>
            {t('reports.clearFilters')}
          </Text>
        </TouchableOpacity>
      )}

      {/* ── Result count + PDF download ────────────────────────── */}
      <View style={styles.footerRow}>
        <Text variant="caption" color={colors.textSecondary}>
          {t('reports.resultCount', { count: resultCount })}
        </Text>
        <TouchableOpacity
          style={[
            styles.exportButton,
            {
              backgroundColor: colors.primary,
              opacity: exporting || !canExport ? 0.5 : 1,
            },
          ]}
          onPress={onExport}
          disabled={exporting || !canExport}
          activeOpacity={0.85}
        >
          {exporting ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <Ionicons name="download-outline" size={16} color={colors.white} />
          )}
          <Text variant="caption" color={colors.white} style={styles.exportText}>
            {exporting ? t('reports.exporting') : t('reports.downloadPdf')}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Sub-components ───────────────────────────────────────────

function DateField({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string | null;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  return (
    <TouchableOpacity
      style={[styles.dateField, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text variant="caption" color={colors.textSecondary}>
        {label}
      </Text>
      <View style={styles.dateValueRow}>
        <Ionicons name="calendar-outline" size={14} color={colors.primary} />
        <Text variant="bodySmall" color={colors.text}>
          {value
            ? value
            : t('reports.pickDate')}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

function FilterGroup({
  title,
  options,
  value,
  onSelect,
}: {
  title: string;
  options: FilterOption[];
  value: string;
  onSelect: (value: string) => void;
}) {
  const { colors } = useTheme();

  return (
    <View style={styles.group}>
      <Text variant="caption" color={colors.textSecondary} style={styles.groupTitle}>
        {title}
      </Text>
      <View style={styles.chipWrap}>
        {options.map((option) => {
          const active = value === option.value;
          return (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
              onPress={() => onSelect(option.value)}
              activeOpacity={0.8}
            >
              <Text
                variant="caption"
                color={active ? colors.white : colors.textSecondary}
                numberOfLines={1}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────

const styles = StyleSheet.create({
  host: {
    marginBottom: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 6,
  },
  filterToggle: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -5,
    end: -5,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontWeight: '700',
    fontSize: 10,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
    paddingEnd: 8,
    paddingBottom: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  customRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  dateField: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 4,
  },
  dateValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  groups: {
    marginTop: 12,
    gap: 12,
  },
  group: {
    gap: 6,
  },
  groupTitle: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontSize: 10,
    fontWeight: '700',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  clearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 10,
  },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  exportText: {
    fontWeight: '700',
  },
});
