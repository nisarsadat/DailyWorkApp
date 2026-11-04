import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import type { ThemeColors } from '@/theme';

export interface BarChartSeries {
  /** Legend label, e.g. "Income". */
  label: string;
  color: string;
}

export interface BarChartDatum {
  /** Axis label, e.g. "Mar". */
  label: string;
  /** One value per series, in the same order as `series`. */
  values: number[];
}

interface BarChartProps {
  data: BarChartDatum[];
  series: BarChartSeries[];
  colors: ThemeColors;
  /** Height of the plot area in points. */
  height?: number;
  /** Formats axis + legend values (defaults to a plain grouped number). */
  formatValue?: (value: number) => string;
  /** Height of a single bar in points. */
  barWidth?: number;
}

/**
 * Grouped bar chart drawn entirely with Views — no charting dependency, and
 * identical on native and web.
 *
 * Bars grow from the bottom: a single animated progress value drives every
 * bar's percentage height, which is why the animation runs on the JS driver
 * (`useNativeDriver: false`).
 */
export function BarChart({
  data,
  series,
  colors,
  height = 160,
  formatValue,
  barWidth = 12,
}: BarChartProps) {
  const progress = useRef(new Animated.Value(0)).current;

  // Re-run the grow animation whenever the underlying numbers change.
  const signature = useMemo(
    () => data.map((d) => `${d.label}:${d.values.join(',')}`).join('|'),
    [data],
  );

  useEffect(() => {
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 720,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [signature, progress]);

  /**
   * `peak` is the tallest bar (0 when there is nothing to show) and `max` is
   * the scale used for geometry — kept at 1 so an empty chart does not divide
   * by zero. The axis label shows the peak, so an empty period reads "$0.00"
   * instead of the meaningless "$0.01" the 1-cent scale would print.
   */
  const { max, peak } = useMemo(() => {
    let highest = 0;
    for (const datum of data) {
      for (const value of datum.values) {
        if (value > highest) highest = value;
      }
    }
    return { max: highest > 0 ? highest : 1, peak: highest };
  }, [data]);

  const format = formatValue ?? ((value: number) => String(Math.round(value)));

  if (data.length === 0) {
    return (
      <Text variant="caption" color={colors.textDisabled} align="center">
        —
      </Text>
    );
  }

  return (
    <View style={styles.root}>
      {/* Axis maximum */}
      <Text variant="caption" color={colors.textDisabled} style={styles.maxLabel}>
        {format(peak)}
      </Text>

      <View style={[styles.plot, { height }]}>
        {/* Horizontal grid lines */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
            <View
              key={ratio}
              style={[
                styles.gridLine,
                { top: `${ratio * 100}%`, backgroundColor: colors.border },
              ]}
            />
          ))}
        </View>

        {/* Bars */}
        <View style={styles.groupsRow}>
          {data.map((datum) => (
            <View key={datum.label} style={styles.group}>
              <View style={styles.barsRow}>
                {datum.values.map((value, index) => {
                  const share = Math.max(0, Math.min(1, value / max));
                  const barHeight = progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', `${share * 100}%`],
                  });
                  return (
                    <Animated.View
                      key={series[index]?.label ?? index}
                      style={[
                        styles.bar,
                        {
                          width: barWidth,
                          height: barHeight,
                          backgroundColor: series[index]?.color ?? colors.primary,
                        },
                      ]}
                    />
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* X axis labels */}
      <View style={styles.labelsRow}>
        {data.map((datum) => (
          <View key={datum.label} style={styles.labelCell}>
            <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {datum.label}
            </Text>
          </View>
        ))}
      </View>

      {/* Legend */}
      <View style={styles.legendRow}>
        {series.map((item) => (
          <View key={item.label} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: item.color }]} />
            <Text variant="caption" color={colors.textSecondary}>
              {item.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    // Keep the time axis left→right even in RTL locales so the geometry and
    // the labels can never disagree.
    direction: 'ltr',
  },
  maxLabel: {
    marginBottom: 4,
  },
  plot: {
    width: '100%',
    overflow: 'hidden',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  groupsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  group: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  barsRow: {
    height: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
  },
  bar: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  labelsRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  labelCell: {
    flex: 1,
    alignItems: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 14,
    marginTop: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
