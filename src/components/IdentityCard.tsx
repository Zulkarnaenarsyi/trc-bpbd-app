import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import {
  COLORS,
  LINE_HEIGHT,
  RADIUS,
  SPACING,
  TYPOGRAPHY,
} from '../constants/theme';
import type { OfficerIdentity, TeamCode } from '../types/report';

export type IdentityCardProps = {
  identity: OfficerIdentity;
  title?: string;
  note?: string;
  testID?: string;
};

function formatTeam(team: TeamCode): string {
  return team === 'none' ? 'Tanpa Regu' : `Regu ${team}`;
}

export function IdentityCard({
  identity,
  title = 'Identitas Petugas',
  note = 'Wilayah, kelurahan, dan regu terkunci dari akun.',
  testID,
}: IdentityCardProps) {
  const rows = [
    { label: 'Regu', value: formatTeam(identity.team) },
    { label: 'Kelurahan', value: identity.subdistrictName },
    { label: 'Kecamatan', value: identity.districtName },
    { label: 'Wilayah', value: identity.regionName },
  ];

  return (
    <View testID={testID} style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <View style={styles.lockTag}>
          <MaterialCommunityIcons
            name="lock-outline"
            size={16}
            color={COLORS.primary}
          />
          <Text style={styles.lockText}>Terkunci</Text>
        </View>
      </View>

      <View style={styles.nameBlock}>
        <Text style={styles.officerName}>{identity.fullName}</Text>
        {identity.roleLabel ? (
          <Text style={styles.roleLabel}>{identity.roleLabel}</Text>
        ) : null}
      </View>

      <View style={styles.divider} />

      <View style={styles.details}>
        {rows.map((row) => (
          <View key={row.label} style={styles.row}>
            <Text style={styles.rowLabel}>{row.label}</Text>
            <Text style={styles.rowValue}>{row.value}</Text>
          </View>
        ))}
      </View>

      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surfaceLocked,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    fontWeight: '600',
    color: COLORS.textMuted,
    flexShrink: 1,
  },
  lockTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.sm,
  },
  lockText: {
    fontSize: TYPOGRAPHY.badge,
    lineHeight: LINE_HEIGHT.badge,
    fontWeight: '600',
    color: COLORS.primary,
  },
  nameBlock: {
    gap: SPACING.xs,
  },
  officerName: {
    fontSize: TYPOGRAPHY.sectionTitle,
    lineHeight: LINE_HEIGHT.sectionTitle,
    fontWeight: '700',
    color: COLORS.text,
  },
  roleLabel: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    fontWeight: '600',
    color: COLORS.primary,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  details: {
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  rowLabel: {
    minWidth: 92,
    fontSize: TYPOGRAPHY.bodyImportant,
    lineHeight: LINE_HEIGHT.bodyImportant,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  rowValue: {
    flex: 1,
    fontSize: TYPOGRAPHY.bodyImportant,
    lineHeight: LINE_HEIGHT.bodyImportant,
    fontWeight: '600',
    color: COLORS.text,
  },
  note: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    color: COLORS.textMuted,
  },
});