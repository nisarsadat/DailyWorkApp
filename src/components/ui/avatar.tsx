import React from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './text';
import { useTheme } from '@/hooks/use-theme';
import { useFontFamily } from '@/hooks/use-app-fonts';

interface AvatarProps {
  /** `data:` URI or remote URL of the user's photo. */
  uri?: string | null;
  /** Used for the initial letter when there is no photo. */
  name?: string;
  /** Diameter in pixels. */
  size?: number;
  /** Solid background behind the initial. Defaults to the theme primary. */
  color?: string;
  /** Show a camera badge and open the callback on press. */
  editable?: boolean;
  onPress?: () => void;
  /** Show a subtle ring around the photo. */
  ring?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * User avatar.
 *
 * Renders the profile photo when there is one and falls back to the first
 * letter of the name — the same fallback everywhere, so the dashboard, drawer,
 * settings and lock screen never disagree about what the user looks like.
 */
export function Avatar({
  uri,
  name,
  size = 48,
  color,
  editable = false,
  onPress,
  ring = false,
  style,
}: AvatarProps) {
  const { colors } = useTheme();
  const fontFamily = useFontFamily();

  const initial = (name ?? '').trim().charAt(0).toUpperCase() || '?';
  const radius = size / 2;

  const content = (
    <View
      style={[
        styles.host,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: color ?? colors.primary,
          borderColor: ring ? colors.background : 'transparent',
          borderWidth: ring ? 3 : 0,
        },
        style,
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text
          color={colors.white}
          style={{
            fontSize: Math.round(size * 0.42),
            lineHeight: Math.round(size * 0.5),
            fontWeight: '600',
            fontFamily: fontFamily('600'),
          }}
        >
          {initial}
        </Text>
      )}

      {editable && (
        <View
          style={[
            styles.badge,
            {
              backgroundColor: colors.primary,
              borderColor: colors.background,
              width: Math.max(24, size * 0.34),
              height: Math.max(24, size * 0.34),
              borderRadius: Math.max(12, size * 0.17),
            },
          ]}
        >
          <Ionicons name="camera" size={Math.max(12, size * 0.16)} color={colors.white} />
        </View>
      )}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={({ pressed }) => (pressed ? styles.pressed : undefined)}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  host: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badge: {
    position: 'absolute',
    end: -1,
    bottom: -1,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
});
