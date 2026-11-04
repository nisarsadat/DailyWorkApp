import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import type { ThemeColors } from '@/theme';

export interface LineChartPoint {
  /** Axis label, e.g. "12 Sep". */
  label: string;
  /** Raw value (cents). May be negative — zero stays inside the plot. */
  value: number;
}

interface LineChartProps {
  points: LineChartPoint[];
  colors: ThemeColors;
  /** Height of the plot area in points. */
  height?: number;
  /** Line + dot color. */
  color?: string;
  /** Formats the top/bottom axis labels. */
  formatValue?: (value: number) => string;
}

/** Vertical breathing room inside the plot so peaks never touch the border. */
const PLOT_PADDING = 10;
const LINE_THICKNESS = 2;

/**
 * Trend chart drawn with plain Views.
 *
 * Each segment is a thin bar rotated around its own center and parked on the
 * midpoint of the two points it connects — no SVG, no charting library, and it
 * renders the same on native and web.
 *
 * Points are placed at the center of equal-width cells, which is exactly how
 * the labels row below lays itself out, so labels always line up.
 */
export function LineChart({
  points,
  colors,
  height = 150,
  color,
  formatValue,
}: LineChartProps) {
  const lineColor = color ?? colors.primary;
  const [width, setWidth] = useState(0);
  const [dots, setDots] = useState<Animated.Value[]>([]);
  const reveal = useRef(new Animated.Value(0)).current;

  const signature = useMemo(
    () => points.map((point) => `${point.label}:${point.value}`).join('|'),
    [points],
  );

  /** Width a single label needs so it never ends in an ellipsis. */
  const labelWidth = useMemo(() => {
    const longest = points.reduce((max, point) => Math.max(max, point.label.length), 0);
    return longest * 7 + 16;
  }, [points]);

  /**
   * Thin out x-axis labels so none is squeezed into an ellipsis. A 14-day chart
   * on a phone gives each point a cell far too narrow for its date, so we show
   * every nth label — spaced widely enough that the neighbors cannot collide.
   */
  const labelStep = useMemo(() => {
    if (width === 0 || points.length === 0) {
      return 1;
    }
    return Math.max(1, Math.ceil(labelWidth / (width / points.length)));
  }, [labelWidth, points.length, width]);

  useEffect(() => {
    if (points.length === 0) {
      setDots([]);
      return;
    }

    const values = points.map(() => new Animated.Value(0));
    setDots(values);
    reveal.setValue(0);

    const animation = Animated.parallel([
      Animated.timing(reveal, {
        toValue: 1,
        duration: 520,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.stagger(
        55,
        values.map((value) =>
          Animated.spring(value, {
            toValue: 1,
            friction: 6,
            tension: 90,
            useNativeDriver: true,
          }),
        ),
      ),
    ]);
    animation.start();
    return () => animation.stop();
    // Rebuilding on the signature keeps this stable for equal-length updates.
  }, [signature, reveal]);

  const geometry = useMemo(() => {
    if (points.length === 0 || width === 0) {
      return { coords: [] as { x: number; y: number }[], max: 0, min: 0, zeroY: null as number | null };
    }

    const values = points.map((point) => point.value);
    const max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    const range = max - min || 1;
    const cell = width / points.length;
    const innerHeight = Math.max(1, height - PLOT_PADDING * 2);

    const yFor = (value: number) => PLOT_PADDING + ((max - value) / range) * innerHeight;
    const coords = points.map((point, index) => ({
      x: cell * (index + 0.5),
      y: yFor(point.value),
    }));

    return {
      coords,
      max,
      min,
      zeroY: min < 0 && max > 0 ? yFor(0) : null,
    };
  }, [points, width, height]);

  const format = formatValue ?? ((value: number) => String(Math.round(value)));

  if (points.length === 0) {
    return (
      <Text variant="caption" color={colors.textDisabled} align="center">
        —
      </Text>
    );
  }

  return (
    <View style={styles.root} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Text variant="caption" color={colors.textDisabled} style={styles.axisLabel}>
        {format(geometry.max)}
      </Text>

      <View style={[styles.plot, { height }]}>
        {/* Zero baseline */}
        {geometry.zeroY !== null && (
          <View
            style={[
              styles.zeroLine,
              { top: geometry.zeroY, borderColor: colors.textDisabled },
            ]}
          />
        )}

        {/* Line segments */}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: reveal }]} pointerEvents="none">
          {geometry.coords.slice(1).map((point, index) => {
            const previous = geometry.coords[index];
            const dx = point.x - previous.x;
            const dy = point.y - previous.y;
            const length = Math.sqrt(dx * dx + dy * dy);
            const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

            return (
              <View
                key={`${points[index].label}-${points[index + 1].label}`}
                style={[
                  styles.segment,
                  {
                    width: length,
                    height: LINE_THICKNESS,
                    backgroundColor: lineColor,
                    left: (previous.x + point.x) / 2 - length / 2,
                    top: (previous.y + point.y) / 2 - LINE_THICKNESS / 2,
                    transform: [{ rotate: `${angle}deg` }],
                  },
                ]}
              />
            );
          })}
        </Animated.View>

        {/* Point markers */}
        {geometry.coords.map((point, index) => (
          <Animated.View
            key={points[index].label + index}
            style={[
              styles.dot,
              {
                left: point.x - 5,
                top: point.y - 5,
                backgroundColor: lineColor,
                borderColor: colors.surface,
                transform: [{ scale: dots[index] ?? 1 }],
              },
            ]}
          />
        ))}
      </View>

      <Text variant="caption" color={colors.textDisabled} style={styles.axisLabel}>
        {format(geometry.min)}
      </Text>

      <View style={styles.labelsRow}>
        {points.map((point, index) => (
          <View key={point.label + index} style={styles.labelCell}>
            {index % labelStep === 0 ? (
              <Text
                variant="caption"
                color={colors.textSecondary}
                numberOfLines={1}
                style={[styles.labelText, { width: labelWidth, maxWidth: labelWidth }]}
              >
                {point.label}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    direction: 'ltr',
  },
  axisLabel: {
    marginVertical: 2,
  },
  plot: {
    width: '100%',
  },
  zeroLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
  },
  segment: {
    position: 'absolute',
    borderRadius: LINE_THICKNESS / 2,
  },
  dot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  labelsRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  labelCell: {
    flex: 1,
    alignItems: 'center',
  },
  labelText: {
    // Wider than the cell on purpose: the cell centers it, so a label that
    // overflows still sits under its own point instead of being clipped.
    // `maxWidth`/`flexShrink` defeat RN-web's `max-width: 100%` on Text, which
    // would otherwise shrink the label back to the cell and ellipsize it.
    flexShrink: 0,
    textAlign: 'center',
  },
});
