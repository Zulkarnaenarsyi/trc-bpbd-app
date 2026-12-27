import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  COLORS,
  LINE_HEIGHT,
  RADIUS,
  SPACING,
  TOUCH,
  TYPOGRAPHY,
} from '../constants/theme';
import type { IconName } from '../constants/weather';

export type RadioCardProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  description?: string;
  icon?: IconName;
  accentColor?: string;
  accentBgColor?: string;
  accentBorderColor?: string;
  disabled?: boolean;
  testID?: string;
};

export function RadioCard({
  label,
  selected,
  onPress,
  description,
  icon,
  accentColor = COLORS.primary,
  accentBgColor = COLORS.primaryTint,
  accentBorderColor = COLORS.primary,
  disabled = false,
  testID,
}: RadioCardProps) {
  const iconColor = disabled ? COLORS.disabledText : accentColor;
  const iconBg = disabled ? COLORS.disabledBg : accentBgColor;
  const radioColor = disabled
    ? COLORS.borderStrong
    : selected
      ? accentColor
      : COLORS.borderStrong;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={description ? `${label}, ${description}` : label}
      accessibilityState={{ checked: selected, disabled }}
      style={({ pressed }) => [
        styles.card,
        {
          borderColor: disabled
            ? COLORS.border
            : selected
              ? accentBorderColor
              : COLORS.border,
          borderWidth: selected ? 2 : 1,
          backgroundColor: disabled
            ? COLORS.surfaceMuted
            : pressed
              ? COLORS.surfaceMuted
              : selected
                ? accentBgColor
                : COLORS.surface,
        },
      ]}
    >
      {icon ? (
        <View
          style={[
            styles.iconBox,
            {
              backgroundColor: selected && !disabled ? COLORS.surface : iconBg,
              borderColor:
                selected && !disabled ? accentBorderColor : 'transparent',
              borderWidth: 1,
            },
          ]}
        >
          <MaterialCommunityIcons name={icon} size={24} color={iconColor} />
        </View>
      ) : null}

      <View style={styles.textWrap}>
        <Text
          style={[
            styles.label,
            { color: disabled ? COLORS.disabledText : COLORS.text },
          ]}
        >
          {label}
        </Text>
        {description ? (
          <Text
            style={[
              styles.description,
              { color: disabled ? COLORS.disabledText : COLORS.textMuted },
            ]}
          >
            {description}
          </Text>
        ) : null}
      </View>

      <View style={[styles.radioOuter, { borderColor: radioColor }]}>
        {selected ? (
          <View
            style={[
              styles.radioInner,
              {
                backgroundColor: disabled ? COLORS.disabledText : accentColor,
              },
            ]}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: TOUCH.primaryTarget,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textWrap: {
    flex: 1,
    gap: SPACING.xs,
  },
  label: {
    fontSize: TYPOGRAPHY.cardTitle,
    lineHeight: LINE_HEIGHT.cardTitle,
    fontWeight: '600',
  },
  description: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    fontWeight: '500',
  },
  radioOuter: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    flexShrink: 0,
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: RADIUS.pill,
  },
});