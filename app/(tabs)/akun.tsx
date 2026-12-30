import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAuth } from '../../src/contexts/AuthContext';
import type { OfficerRoleItem, OfficerRoleName } from '../../src/types/auth';

const ROLE_LABELS: Record<OfficerRoleName, string> = {
  officer: 'PIC Kelurahan',
  region_admin: 'Admin Wilayah',
  danton: 'Danton',
  super_admin: 'Super Admin',
};

function formatRoleLabel(item: OfficerRoleItem): string {
  const base = ROLE_LABELS[item.role] ?? item.role;
  if (item.region_name) {
    return `${base} (${item.region_name})`;
  }
  return base;
}

function formatTeamLabel(team: 'A' | 'B' | 'C' | 'none' | null): string {
  if (!team || team === 'none') {
    return 'Tidak terikat regu';
  }
  return `Regu ${team}`;
}

function formatDateIndonesia(dateStr: string | null): string {
  if (!dateStr) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month, day, 5, 0, 0));

  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(utcDate);
  } catch {
    return dateStr;
  }
}

export default function AkunScreen() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshProfile();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleConfirmSignOut = () => {
    Alert.alert(
      'Keluar dari Akun?',
      'Anda perlu masuk kembali menggunakan akun Google yang terdaftar untuk mengirim laporan.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Keluar',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setIsSigningOut(true);
              try {
                await signOut();
              } finally {
                setIsSigningOut(false);
              }
            })();
          },
        },
      ]
    );
  };

  if (!profile) {
    return (
      <View style={styles.emptyContainer}>
        <ActivityIndicator size="large" color="#0F2942" />
        <Text style={styles.emptyText}>Memuat profil petugas...</Text>
      </View>
    );
  }

  const rolesText =
    profile.roles.length > 0
      ? profile.roles.map(formatRoleLabel).join(', ')
      : '-';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void handleRefresh()}
          colors={['#0F2942']}
        />
      }
    >
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.cardTitle}>Identitas Petugas</Text>
          <View style={styles.lockBadge}>
            <Text style={styles.lockBadgeText}>Terkunci</Text>
          </View>
        </View>

        <View style={styles.identityBlock}>
          <Text style={styles.officerName}>{profile.full_name}</Text>
          <Text style={styles.officerEmail}>{profile.email}</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Status Akun</Text>
          <Text
            style={[
              styles.infoValue,
              profile.is_active ? styles.statusActive : styles.statusInactive,
            ]}
          >
            {profile.is_active ? 'Aktif' : 'Nonaktif'}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Peran</Text>
          <Text style={styles.infoValue}>{rolesText}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Regu</Text>
          <Text style={styles.infoValue}>{formatTeamLabel(profile.team)}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Efektif Regu</Text>
          <Text style={styles.infoValue}>
            {formatDateIndonesia(profile.team_effective_from)}
          </Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Kelurahan</Text>
          <Text style={styles.infoValue}>
            {profile.subdistrict?.name ?? '-'}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Kecamatan</Text>
          <Text style={styles.infoValue}>
            {profile.district?.name ?? '-'}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Wilayah</Text>
          <Text style={styles.infoValue}>{profile.region?.name ?? '-'}</Text>
        </View>

        <Text style={styles.helperNote}>
          Identitas, peran, regu, dan wilayah penugasan dikelola oleh admin dan
          tidak dapat diubah dari aplikasi.
        </Text>
      </View>

      <Pressable
        style={({ pressed }) => [
          styles.secondaryButton,
          pressed && styles.buttonPressed,
          isRefreshing && styles.buttonDisabled,
        ]}
        onPress={() => void handleRefresh()}
        disabled={isRefreshing || isSigningOut}
        accessibilityRole="button"
        accessibilityLabel="Muat Ulang Profil"
      >
        {isRefreshing ? (
          <ActivityIndicator color="#0F2942" />
        ) : (
          <Text style={styles.secondaryButtonText}>Muat Ulang Profil</Text>
        )}
      </Pressable>

      <Pressable
        style={({ pressed }) => [
          styles.logoutButton,
          pressed && styles.buttonPressed,
          isSigningOut && styles.buttonDisabled,
        ]}
        onPress={handleConfirmSignOut}
        disabled={isSigningOut || isRefreshing}
        accessibilityRole="button"
        accessibilityLabel="Keluar dari Akun"
      >
        {isSigningOut ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.logoutButtonText}>Keluar dari Akun</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6F9',
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  emptyContainer: {
    flex: 1,
    backgroundColor: '#F4F6F9',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    color: '#475569',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#334155',
  },
  lockBadge: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  lockBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F2942',
  },
  identityBlock: {
    gap: 2,
  },
  officerName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  officerEmail: {
    fontSize: 15,
    color: '#475569',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  infoLabel: {
    fontSize: 15,
    color: '#64748B',
    minWidth: 104,
  },
  infoValue: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#0F172A',
    textAlign: 'right',
  },
  statusActive: {
    color: '#15803D',
  },
  statusInactive: {
    color: '#B91C1C',
  },
  helperNote: {
    fontSize: 14,
    lineHeight: 20,
    color: '#64748B',
    marginTop: 4,
  },
  secondaryButton: {
    minHeight: 56,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#0F2942',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F2942',
  },
  logoutButton: {
    minHeight: 56,
    borderRadius: 12,
    backgroundColor: '#B91C1C',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  logoutButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
