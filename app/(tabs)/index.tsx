import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  FieldButton,
  IdentityCard,
  OutboxStatusBadge,
  RadioCard,
  StatusBadge,
} from '../../src/components';
import {
  COLORS,
  LINE_HEIGHT,
  RADIUS,
  SPACING,
  STATUS_COLORS,
  TYPOGRAPHY,
  WEATHER_COLORS,
} from '../../src/constants/theme';
import { REPORT_SOURCES, WEATHER_CONDITIONS } from '../../src/constants/weather';
import type {
  OfficerIdentity,
  OutboxState,
  ReportSourceType,
  WeatherConditionCode,
} from '../../src/types/report';

const SAMPLE_IDENTITY: OfficerIdentity = {
  fullName: 'Diki',
  team: 'A',
  regionName: 'Jakarta Selatan',
  districtName: 'Cilandak',
  subdistrictName: 'Cilandak Barat',
  roleLabel: 'PIC Kelurahan',
};

const ALL_OUTBOX_STATES: readonly OutboxState[] = [
  'draft',
  'queued',
  'uploading_photo',
  'submitting',
  'submitted',
  'failed_retryable',
  'failed_permanent',
];

export default function BerandaScreen() {
  const [selectedWeather, setSelectedWeather] =
    useState<WeatherConditionCode>('light_rain');
  const [selectedSource, setSelectedSource] =
    useState<ReportSourceType>('field_observation');
  const [lastAction, setLastAction] = useState<string | null>(null);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.infoBanner}>
        <Text style={styles.infoTitle}>Preview Komponen T-004 (Data Contoh)</Text>
        <Text style={styles.infoText}>
          Menampilkan token warna, ukuran sentuh, dan pola state dari DESIGN.md
          untuk uji visual di perangkat.
        </Text>
      </View>

      <IdentityCard identity={SAMPLE_IDENTITY} />

      <FieldButton
        label="Buat Laporan Cuaca"
        variant="accent"
        size="hero"
        icon="plus-circle-outline"
        onPress={() => setLastAction('Tombol Buat Laporan Cuaca (64dp)')}
      />

      {lastAction ? (
        <View style={styles.feedbackBox}>
          <Text style={styles.feedbackText}>Aksi terakhir: {lastAction}</Text>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Varian Tombol Lapangan (56dp)</Text>
        <View style={styles.stack}>
          <FieldButton
            label="Kirim Laporan"
            variant="primary"
            icon="send-outline"
            onPress={() => setLastAction('Tombol Kirim Laporan (primary)')}
          />
          <FieldButton
            label="Ubah Jam"
            variant="secondary"
            icon="clock-edit-outline"
            onPress={() => setLastAction('Tombol Ubah Jam (secondary)')}
          />
          <FieldButton
            label="Ambil Foto"
            variant="secondary"
            icon="camera-outline"
            onPress={() => setLastAction('Tombol Ambil Foto (secondary)')}
          />
          <FieldButton
            label="Pilih dari Galeri"
            variant="secondary"
            icon="image-outline"
            onPress={() => setLastAction('Tombol Pilih dari Galeri (secondary)')}
          />
          <FieldButton
            label="Bagikan Teks ke WhatsApp"
            variant="whatsapp"
            icon="whatsapp"
            onPress={() =>
              setLastAction('Tombol Bagikan Teks ke WhatsApp (whatsapp)')
            }
          />
          <FieldButton
            label="Hapus Draft Uji"
            variant="danger"
            icon="trash-can-outline"
            onPress={() => setLastAction('Tombol Hapus Draft Uji (danger)')}
          />
          <FieldButton
            label="Mengirim laporan..."
            variant="primary"
            loading
            onPress={() => {}}
          />
          <FieldButton
            label="Kirim Laporan"
            variant="primary"
            disabled
            onPress={() => {}}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>7 Kondisi Cuaca (Radio Card)</Text>
        <View style={styles.stack}>
          {WEATHER_CONDITIONS.map((item) => {
            const palette = WEATHER_COLORS[item.code];
            return (
              <RadioCard
                key={item.code}
                label={item.labelApp}
                icon={item.iconName}
                selected={selectedWeather === item.code}
                onPress={() => setSelectedWeather(item.code)}
                accentColor={palette.text}
                accentBgColor={palette.bg}
                accentBorderColor={palette.border}
              />
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>2 Sumber Laporan (Radio Card)</Text>
        <View style={styles.stack}>
          {REPORT_SOURCES.map((source) => (
            <RadioCard
              key={source.code}
              label={source.label}
              description={source.description}
              icon={source.iconName}
              selected={selectedSource === source.code}
              onPress={() => setSelectedSource(source.code)}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Badge Status Antrean & Peringatan</Text>
        <View style={styles.card}>
          <View style={styles.badgeWrap}>
            {ALL_OUTBOX_STATES.map((state) => (
              <OutboxStatusBadge key={state} state={state} />
            ))}
            <StatusBadge
              label="Input terlambat (lebih dari 2 jam)"
              tone="warning"
              icon="clock-alert-outline"
            />
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Pola Banner State</Text>
        <View style={styles.stack}>
          <View style={styles.warningBanner}>
            <Text style={styles.warningTitle}>Antre Offline</Text>
            <Text style={styles.warningText}>
              Tersimpan di HP, akan terkirim otomatis saat internet kembali
            </Text>
            <FieldButton
              label="Coba Kirim Sekarang"
              variant="primary"
              onPress={() => setLastAction('Tombol Coba Kirim Sekarang')}
            />
          </View>

          <View style={styles.warningBanner}>
            <Text style={styles.warningTitle}>Peringatan Foto Galeri</Text>
            <Text style={styles.warningText}>
              Tanggal foto berbeda dari tanggal laporan. Pastikan bukti sesuai
              kondisi terkini.
            </Text>
          </View>

          <View style={styles.dangerBanner}>
            <Text style={styles.dangerTitle}>Gagal Permanen / Akun Ditolak</Text>
            <Text style={styles.dangerText}>
              Email Google ini belum terdaftar. Hubungi Admin wilayah untuk
              pendaftaran.
            </Text>
          </View>
        </View>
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
  },
  badgeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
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
  feedbackBox: {
    backgroundColor: COLORS.primaryTint,
    borderColor: COLORS.primary,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  feedbackText: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    fontWeight: '600',
    color: COLORS.primary,
  },
  warningBanner: {
    backgroundColor: STATUS_COLORS.warning.bg,
    borderColor: STATUS_COLORS.warning.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  warningTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    lineHeight: LINE_HEIGHT.cardTitle,
    fontWeight: '600',
    color: STATUS_COLORS.warning.text,
  },
  warningText: {
    fontSize: TYPOGRAPHY.bodyImportant,
    lineHeight: LINE_HEIGHT.bodyImportant,
    color: STATUS_COLORS.warning.text,
  },
  dangerBanner: {
    backgroundColor: STATUS_COLORS.danger.bg,
    borderColor: STATUS_COLORS.danger.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  dangerTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    lineHeight: LINE_HEIGHT.cardTitle,
    fontWeight: '600',
    color: STATUS_COLORS.danger.text,
  },
  dangerText: {
    fontSize: TYPOGRAPHY.bodyImportant,
    lineHeight: LINE_HEIGHT.bodyImportant,
    color: STATUS_COLORS.danger.text,
  },
});