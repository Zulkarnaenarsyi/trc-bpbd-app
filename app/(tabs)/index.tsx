import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { FieldButton, IdentityCard } from '../../src/components';
import {
  COLORS,
  LINE_HEIGHT,
  RADIUS,
  SPACING,
  STATUS_COLORS,
  TYPOGRAPHY,
} from '../../src/constants/theme';
import { useAuth } from '../../src/contexts/AuthContext';
import type { OfficerRoleName } from '../../src/types/auth';
import type { OfficerIdentity } from '../../src/types/report';

const ROLE_LABELS: Record<OfficerRoleName, string> = {
  officer: 'PIC Kelurahan',
  region_admin: 'Admin Wilayah',
  danton: 'Danton',
  super_admin: 'Super Admin',
};

export default function BerandaScreen() {
  const router = useRouter();
  const { profile } = useAuth();

  const identity: OfficerIdentity = useMemo(() => {
    const primaryRole = profile?.roles?.[0]?.role ?? 'officer';
    return {
      fullName: profile?.full_name ?? '-',
      team: profile?.team ?? 'none',
      regionName: profile?.region?.name ?? '-',
      districtName: profile?.district?.name ?? '-',
      subdistrictName: profile?.subdistrict?.name ?? '-',
      roleLabel: ROLE_LABELS[primaryRole] ?? primaryRole,
    };
  }, [profile]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <IdentityCard identity={identity} />

      <FieldButton
        label="Buat Laporan Cuaca"
        variant="accent"
        size="hero"
        icon="plus-circle-outline"
        onPress={() => router.push('/laporan-cuaca')}
      />

      <View style={styles.infoBanner}>
        <Text style={styles.infoTitle}>Alur Laporan Cepat</Text>
        <Text style={styles.infoText}>
          Tekan Buat Laporan Cuaca untuk memilih waktu kejadian, kondisi cuaca,
          dan sumber laporan. Lampirkan foto kamera atau galeri, lalu simpan ke antrean offline untuk dilihat di tab Laporan.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxl,
    gap: SPACING.xl,
  },
  infoBanner: {
    backgroundColor: STATUS_COLORS.info.bg,
    borderColor: STATUS_COLORS.info.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  infoTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    lineHeight: LINE_HEIGHT.cardTitle,
    fontWeight: '600',
    color: STATUS_COLORS.info.text,
  },
  infoText: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    color: STATUS_COLORS.info.text,
  },
});
