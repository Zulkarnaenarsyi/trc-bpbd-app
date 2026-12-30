import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import {
  FieldButton,
  IdentityCard,
  RadioCard,
  StatusBadge,
} from '../src/components';
import {
  COLORS,
  LINE_HEIGHT,
  RADIUS,
  SPACING,
  STATUS_COLORS,
  TYPOGRAPHY,
  WEATHER_COLORS,
} from '../src/constants/theme';
import { REPORT_SOURCES, WEATHER_CONDITIONS } from '../src/constants/weather';
import { useAuth } from '../src/contexts/AuthContext';
import type { OfficerRoleName } from '../src/types/auth';
import type {
  OfficerIdentity,
  ReportSourceType,
  WeatherConditionCode,
} from '../src/types/report';
import { saveOutboxReport } from '../src/services/outbox';
import {
  pickOrCapturePhoto,
  type CapturedPhoto,
  type PhotoOrigin,
} from '../src/utils/media';

const ROLE_LABELS: Record<OfficerRoleName, string> = {
  officer: 'PIC Kelurahan',
  region_admin: 'Admin Wilayah',
  danton: 'Danton',
  super_admin: 'Super Admin',
};

const MAX_FUTURE_MS = 5 * 60 * 1000; // +5 menit
const MAX_PAST_MS = 12 * 60 * 60 * 1000; // -12 jam
const LATE_ENTRY_MS = 2 * 60 * 60 * 1000; // > 2 jam

function formatJakartaDate(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatJakartaTime(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function formatIsoToJakarta(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${formatJakartaDate(date)}, ${formatJakartaTime(date)} WIB`;
}

export default function LaporanCuacaScreen() {
  const router = useRouter();
  const { profile } = useAuth();

  const [nowMs] = useState<number>(() => Date.now());
  const [observedAtMs, setObservedAtMs] = useState<number>(() => Date.now());
  const [weatherCode, setWeatherCode] =
    useState<WeatherConditionCode>('light_rain');
  const [sourceType, setSourceType] =
    useState<ReportSourceType>('field_observation');
  const [timeWarning, setTimeWarning] = useState<string | null>(null);

  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  const [isLoadingPhoto, setIsLoadingPhoto] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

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

  const observedDate = useMemo(() => new Date(observedAtMs), [observedAtMs]);
  const isLateEntry = nowMs - observedAtMs > LATE_ENTRY_MS;

  const adjustTimeMinutes = (deltaMinutes: number) => {
    const nextMs = observedAtMs + deltaMinutes * 60 * 1000;
    const minMs = nowMs - MAX_PAST_MS;
    const maxMs = nowMs + MAX_FUTURE_MS;

    if (nextMs > maxMs) {
      setObservedAtMs(maxMs);
      setTimeWarning(
        'Jam kejadian maksimal 5 menit ke depan dari waktu sekarang.'
      );
      return;
    }
    if (nextMs < minMs) {
      setObservedAtMs(minMs);
      setTimeWarning(
        'Jam kejadian maksimal 12 jam ke belakang dari waktu sekarang.'
      );
      return;
    }
    setTimeWarning(null);
    setObservedAtMs(nextMs);
  };

  const resetTimeToNow = () => {
    setTimeWarning(null);
    setObservedAtMs(Date.now());
  };

  const handlePickPhoto = async (origin: PhotoOrigin) => {
    setIsLoadingPhoto(true);
    try {
      const captured = await pickOrCapturePhoto(origin, observedDate);
      if (captured) {
        setPhoto(captured);
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal memproses foto. Silakan coba lagi.';
      Alert.alert('Foto Bukti', message);
    } finally {
      setIsLoadingPhoto(false);
    }
  };

  const handleSaveDraft = async () => {
    setIsSaving(true);
    try {
      await saveOutboxReport({
        observedAt: observedDate.toISOString(),
        isLateEntry,
        weatherCode,
        sourceType,
        photo,
        officerName: identity.fullName,
        team: identity.team,
        subdistrictName: identity.subdistrictName,
        districtName: identity.districtName,
        regionName: identity.regionName,
        initialState: 'queued',
      });

      Alert.alert(
        'Tersimpan di Antrean Offline',
        'Laporan beserta foto lokal sudah disimpan di perangkat dan siap dikirim saat sinkronisasi server diaktifkan.',
        [
          {
            text: 'Lihat Daftar Laporan',
            onPress: () => router.replace('/(tabs)/laporan'),
          },
        ]
      );
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Gagal menyimpan laporan ke penyimpanan lokal.';
      Alert.alert('Gagal Menyimpan', msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Buat Laporan Cuaca',
          headerStyle: { backgroundColor: COLORS.primary },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700' },
        }}
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
      >
        <IdentityCard identity={identity} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Waktu Kejadian (WIB)</Text>
          <View style={styles.card}>
            <View style={styles.timeRow}>
              <View style={styles.timeInfo}>
                <Text style={styles.dateText}>
                  {formatJakartaDate(observedDate)}
                </Text>
                <Text style={styles.clockText}>
                  {formatJakartaTime(observedDate)} WIB
                </Text>
              </View>
              <Pressable
                style={({ pressed }) => [
                  styles.resetChip,
                  pressed && styles.pressed,
                ]}
                onPress={resetTimeToNow}
                accessibilityRole="button"
                accessibilityLabel="Atur ke waktu sekarang"
              >
                <Text style={styles.resetChipText}>Sekarang</Text>
              </Pressable>
            </View>

            <View style={styles.adjustRow}>
              <Pressable
                style={({ pressed }) => [
                  styles.adjustBtn,
                  pressed && styles.pressed,
                ]}
                onPress={() => adjustTimeMinutes(-60)}
                accessibilityRole="button"
              >
                <Text style={styles.adjustBtnText}>-1 jam</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.adjustBtn,
                  pressed && styles.pressed,
                ]}
                onPress={() => adjustTimeMinutes(-15)}
                accessibilityRole="button"
              >
                <Text style={styles.adjustBtnText}>-15 mnt</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.adjustBtn,
                  pressed && styles.pressed,
                ]}
                onPress={() => adjustTimeMinutes(15)}
                accessibilityRole="button"
              >
                <Text style={styles.adjustBtnText}>+15 mnt</Text>
              </Pressable>
            </View>

            {isLateEntry ? (
              <StatusBadge
                label="Input terlambat (lebih dari 2 jam)"
                tone="warning"
                icon="clock-alert-outline"
              />
            ) : null}

            {timeWarning ? (
              <Text style={styles.warningNote}>{timeWarning}</Text>
            ) : (
              <Text style={styles.helperNote}>
                Batas ubah jam: 12 jam ke belakang hingga 5 menit ke depan.
              </Text>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Kondisi Cuaca</Text>
          <View style={styles.stack}>
            {WEATHER_CONDITIONS.map((item) => {
              const palette = WEATHER_COLORS[item.code];
              return (
                <RadioCard
                  key={item.code}
                  label={item.labelApp}
                  icon={item.iconName}
                  selected={weatherCode === item.code}
                  onPress={() => setWeatherCode(item.code)}
                  accentColor={palette.text}
                  accentBgColor={palette.bg}
                  accentBorderColor={palette.border}
                />
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Sumber Laporan</Text>
          <View style={styles.stack}>
            {REPORT_SOURCES.map((source) => (
              <RadioCard
                key={source.code}
                label={source.label}
                description={source.description}
                icon={source.iconName}
                selected={sourceType === source.code}
                onPress={() => setSourceType(source.code)}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Foto Bukti</Text>
          <View style={styles.card}>
            {isLoadingPhoto ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator color={COLORS.primary} />
                <Text style={styles.helperNote}>
                  Memproses foto, EXIF, dan lokasi GPS...
                </Text>
              </View>
            ) : null}

            {photo ? (
              <View style={styles.photoPreviewWrap}>
                <Image
                  source={{ uri: photo.uri }}
                  style={styles.photoPreview}
                  resizeMode="cover"
                />

                {photo.photoDateMismatch ? (
                  <View style={styles.warningBanner}>
                    <Text style={styles.warningBannerTitle}>
                      Peringatan Foto Galeri
                    </Text>
                    <Text style={styles.warningBannerText}>
                      Tanggal foto berbeda dari tanggal laporan. Pastikan bukti
                      sesuai kondisi terkini.
                    </Text>
                  </View>
                ) : null}

                <View style={styles.metaBox}>
                  <Text style={styles.metaText}>
                    Sumber: {photo.origin === 'camera' ? 'Kamera' : 'Galeri'} (
                    {photo.width}×{photo.height}px)
                  </Text>
                  <Text style={styles.metaText}>
                    EXIF:{' '}
                    {photo.photoTakenAt
                      ? formatIsoToJakarta(photo.photoTakenAt)
                      : 'Tidak tersedia'}
                  </Text>
                  <Text style={styles.metaText}>
                    GPS:{' '}
                    {photo.location
                      ? `${photo.location.latitude.toFixed(5)}, ${photo.location.longitude.toFixed(5)}${photo.location.accuracy ? ` (±${Math.round(photo.location.accuracy)}m)` : ''}`
                      : photo.locationError ?? 'Tidak tersedia'}
                  </Text>
                </View>

                <FieldButton
                  label="Hapus Foto"
                  variant="danger"
                  icon="trash-can-outline"
                  onPress={() => setPhoto(null)}
                />
              </View>
            ) : (
              <Text style={styles.helperNote}>
                Ambil foto langsung dari kamera atau pilih dari galeri. GPS akan
                diambil otomatis di latar belakang.
              </Text>
            )}

            <View style={styles.stack}>
              <FieldButton
                label="Ambil Foto"
                variant="secondary"
                icon="camera-outline"
                disabled={isLoadingPhoto || isSaving}
                onPress={() => void handlePickPhoto('camera')}
              />
              <FieldButton
                label="Pilih dari Galeri"
                variant="secondary"
                icon="image-outline"
                disabled={isLoadingPhoto || isSaving}
                onPress={() => void handlePickPhoto('gallery')}
              />
            </View>
          </View>
        </View>

        <FieldButton
          label="Simpan ke Antrean Offline"
          variant="primary"
          size="hero"
          icon="check-circle-outline"
          disabled={isLoadingPhoto || isSaving}
          onPress={() => void handleSaveDraft()}
        />
      </ScrollView>
    </>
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
  section: {
    gap: SPACING.md,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.sectionTitle,
    lineHeight: LINE_HEIGHT.sectionTitle,
    fontWeight: '600',
    color: COLORS.text,
  },
  stack: {
    gap: SPACING.md,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  timeInfo: {
    flex: 1,
    gap: 2,
  },
  dateText: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    color: COLORS.textMuted,
  },
  clockText: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.text,
  },
  resetChip: {
    minHeight: 40,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetChipText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  adjustRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  adjustBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjustBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primary,
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryTint,
  },
  photoPreviewWrap: {
    gap: SPACING.md,
  },
  photoPreview: {
    width: '100%',
    height: 240,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
  },
  warningBanner: {
    backgroundColor: STATUS_COLORS.warning.bg,
    borderColor: STATUS_COLORS.warning.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 2,
  },
  warningBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: STATUS_COLORS.warning.text,
  },
  warningBannerText: {
    fontSize: 14,
    lineHeight: 20,
    color: STATUS_COLORS.warning.text,
  },
  metaBox: {
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderColor: COLORS.border,
    borderWidth: 1,
    gap: 4,
  },
  metaText: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text,
  },
  helperNote: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    color: COLORS.textMuted,
  },
  warningNote: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    fontWeight: '600',
    color: STATUS_COLORS.warning.text,
  },
  pressed: {
    opacity: 0.8,
  },
});
