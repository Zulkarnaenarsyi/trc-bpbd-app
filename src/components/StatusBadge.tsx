import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../constants/theme';
import type { IconName } from '../constants/weather';
import type { OutboxState } from '../types/report';

export type BadgeTone =
  | 'neutral'
  | 'primary'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger';

export type StatusBadgeProps = {
  label: string;
  tone?: BadgeTone;
  icon?: IconName;
  testID?: string;
};

export type OutboxStatusBadgeProps = {
  state: OutboxState;
  testID?: string;
};

const TONE_STYLES: Record<
  BadgeTone,
  { bg: string; border: string; text: string }
> = {
  neutral: {
    bg: COLORS.surfaceMuted,
    border: COLORS.border,
    text: COLORS.textSecondary,
  },
  primary: {
    bg: COLORS.primarySoft,
    border: COLORS.primary,
    text: COLORS.primary,
  },
  info: {
    bg: COLORS.infoBg,
    border: COLORS.infoBorder,
    text: COLORS.info,
  },
  success: {
    bg: COLORS.successBg,
    border: COLORS.successBorder,
    text: COLORS.success,
  },
  warning: {
    bg: COLORS.warningBg,
    border: COLORS.warningBorder,
    text: COLORS.warning,
  },
  danger: {
    bg: COLORS.dangerBg,
    border: COLORS.dangerBorder,
    text: COLORS.danger,
  },
};

const OUTBOX_STATUS_META: Record<
  OutboxState,
  { label: string; tone: BadgeTone; icon: IconName }
> = {
  draft: {
    label: 'Draft lokal',
    tone: 'neutral',
    icon: 'pencil-outline',
  },
  queued: {
    label: 'Menunggu kirim',
    tone: 'info',
    icon: 'clock-outline',
  },
  uploading_photo: {
    label: 'Mengunggah foto',
    tone: 'info',
    icon: 'cloud-upload-outline',
  },
  submitting: {
    label: 'Mengirim laporan',
    tone: 'info',
    icon: 'sync',
  },
  submitted: {
    label: 'Terkirim',
    tone: 'success',
    icon: 'check-circle-outline',
  },
  failed_retryable: {
    label: 'Akan dicoba ulang',
    tone: 'warning',
    icon: 'alert-outline',
  },
  failed_permanent: {
    label: 'Perlu tindakan admin',
    tone: 'danger',
    icon: 'alert-circle-outline',
  },
};

export function StatusBadge({
  label,
  tone = 'neutral',
  icon,
  testID,
}: StatusBadgeProps) {
  const palette = TONE_STYLES[tone];

  return (
    <View
      testID={testID}
      accessibilityRole="text"
      style={[
        styles.badge,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
      ]}
    >
      {icon ? (
        <MaterialCommunityIcons name={icon} size={16} color={palette.text} />
      ) : null}
      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

export function OutboxStatusBadge({ state, testID }: OutboxStatusBadgeProps) {
  const meta = OUTBOX_STATUS_META[state];
  return (
    <StatusBadge
      testID={testID}
      label={meta.label}
      tone={meta.tone}
      icon={meta.icon}
    />
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  label: {
    fontSize: TYPOGRAPHY.caption,
    fontWeight: '700',
    flexShrink: 1,
  },
});