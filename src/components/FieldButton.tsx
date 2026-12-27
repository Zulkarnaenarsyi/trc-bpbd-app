import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  COLORS,
  LINE_HEIGHT,
  RADIUS,
  SPACING,
  TOUCH,
  TYPOGRAPHY,
} from '../constants/theme';
import type { IconName } from '../constants/weather';

export type FieldButtonVariant =
  | 'primary'
  | 'accent'
  | 'secondary'
  | 'whatsapp'
  | 'danger';

export type FieldButtonSize = 'default' | 'compact' | 'hero';

export type FieldButtonProps = {
  label: string;
  onPress: () => void;
  variant?: FieldButtonVariant;
  size?: FieldButtonSize;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  testID?: string;
};

const VARIANT_STYLES: Record<
  FieldButtonVariant,
  { bg: string; pressedBg: string; text: string; border: string }
> = {
  primary: {
    bg: COLORS.primary,
    pressedBg: COLORS.primaryPressed,
    text: COLORS.surface,
    border: COLORS.primary,
  },
  accent: {
    bg: COLORS.accent,
    pressedBg: COLORS.accentPressed,
    text: COLORS.surface,
    border: COLORS.accent,
  },
  secondary: {
    bg: COLORS.surface,
    pressedBg: COLORS.surfaceMuted,
    text: COLORS.primary,
    border: COLORS.primary,
  },
  whatsapp: {
    bg: COLORS.whatsapp,
    pressedBg: COLORS.whatsappPressed,
    text: COLORS.surface,
    border: COLORS.whatsapp,
  },
  danger: {
    bg: COLORS.danger,
    pressedBg: COLORS.dangerPressed,
    text: COLORS.surface,
    border: COLORS.danger,
  },
};

const MIN_HEIGHT_BY_SIZE: Record<FieldButtonSize, number> = {
  compact: TOUCH.minTarget,
  default: TOUCH.primaryTarget,
  hero: TOUCH.heroTarget,
};

export function FieldButton({
  label,
  onPress,
  variant = 'primary',
  size = 'default',
  icon,
  loading = false,
  disabled = false,
  fullWidth = true,
  accessibilityHint,
  testID,
}: FieldButtonProps) {
  const isDisabled = disabled || loading;
  const palette = VARIANT_STYLES[variant];
  const contentColor = isDisabled ? COLORS.disabledText : palette.text;
  const minHeight = MIN_HEIGHT_BY_SIZE[size];

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        fullWidth && styles.fullWidth,
        {
          minHeight,
          backgroundColor: isDisabled
            ? COLORS.disabledBg
            : pressed
              ? palette.pressedBg
              : palette.bg,
          borderColor: isDisabled ? COLORS.border : palette.border,
        },
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="small" color={contentColor} />
        ) : icon ? (
          <MaterialCommunityIcons name={icon} size={24} color={contentColor} />
        ) : null}
        <Text style={[styles.label, { color: contentColor }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  label: {
    fontSize: TYPOGRAPHY.buttonLabel,
    lineHeight: LINE_HEIGHT.buttonLabel,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
});