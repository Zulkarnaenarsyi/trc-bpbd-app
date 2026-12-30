import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  FieldButton,
  OutboxStatusBadge,
  StatusBadge,
} from '../../src/components';
import {
  COLORS,
  LINE_HEIGHT,
  RADIUS,
  SPACING,
  STATUS_COLORS,
  TYPOGRAPHY,
} from '../../src/constants/theme';
import { REPORT_SOURCES, WEATHER_CONDITIONS } from '../../src/constants/weather';
import { useAuth } from '../../src/contexts/AuthContext';
import {
  deleteOutboxReport,
  listOutboxReports,
} from '../../src/services/outbox';
import {
  fetchRecapStatus,
  fetchTodayReports,
  type RecapStatusResponse,
  type ServerReportItem,
} from '../../src/services/reports';
import { syncOutboxReport } from '../../src/services/sync';
import type { OutboxReportItem } from '../../src/types/outbox';

type ActiveView = 'server' | 'local';
type RegionScope = 'all' | 'mine';

function formatJakartaDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date) + ' WIB'
    );
  } catch {
    return iso;
  }
}

export default function LaporanScreen() {
  const router = useRouter();
  const { profile } = useAuth();

  const myRegionId = profile?.region?.id ?? null;
  const myRegionName = profile?.region?.name ?? 'Wilayah Saya';

  const [activeView, setActiveView] = useState<ActiveView>('server');
  const [regionScope, setRegionScope] = useState<RegionScope>('all');
  const [searchText, setSearchText] = useState('');
  const [showUnreported, setShowUnreported] = useState(false);

  const [items, setItems] = useState<OutboxReportItem[]>([]);
  const [serverItems, setServerItems] = useState<ServerReportItem[]>([]);
  const [recap, setRecap] = useState<RecapStatusResponse | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isLoadingServer, setIsLoadingServer] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const effectiveRegionId = regionScope === 'mine' ? myRegionId : null;

  const loadLocalItems = useCallback(async () => {
    const data = await listOutboxReports();
    setItems(data);
  }, []);

  const loadServerData = useCallback(
    async (overrideSearch?: string) => {
      setIsLoadingServer(true);
      setServerError(null);
      try {
        const query = overrideSearch !== undefined ? overrideSearch : searchText;
        const [todayRes, recapRes] = await Promise.all([
          fetchTodayReports({
            regionId: effectiveRegionId,
            search: query,
            sort: 'desc',
            limit: 30,
          }),
          fetchRecapStatus(effectiveRegionId),
        ]);
        setServerItems(todayRes.items);
        setRecap(recapRes);
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal memuat laporan dari server.';
        setServerError(msg);
      } finally {
        setIsLoadingServer(false);
      }
    },
    [effectiveRegionId, searchText]
  );

  useFocusEffect(
    useCallback(() => {
      void loadLocalItems();
      void loadServerData();
    }, [loadLocalItems, loadServerData])
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([loadLocalItems(), loadServerData()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleClearSearch = () => {
    setSearchText('');
    void loadServerData('');
  };

  const handleSend = async (item: OutboxReportItem) => {
    setSendingId(item.id);
    try {
      const result = await syncOutboxReport(item);
      await loadLocalItems();
      if (result.ok) {
        await loadServerData();
        Alert.alert(
          'Laporan Terkirim',
          'Foto dan laporan cuaca berhasil dikirim ke server Supabase.'
        );
      } else {
        Alert.alert('Gagal Mengirim', result.error ?? 'Silakan coba lagi.');
      }
    } finally {
      setSendingId(null);
    }
  };

  const handleDelete = (item: OutboxReportItem) => {
    Alert.alert(
      'Hapus Laporan Lokal?',
      'Data laporan ini akan dihapus dari antrean di HP dan tidak dapat dikembalikan.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await deleteOutboxReport(item.id);
              await loadLocalItems();
            })();
          },
        },
      ]
    );
  };

  const pendingCount = items.filter(
    (item) =>
      item.state === 'queued' ||
      item.state === 'draft' ||
      item.state === 'failed_retryable'
  ).length;

  const activeWeatherBuckets = useMemo(
    () => (recap?.weather_distribution ?? []).filter((b) => b.count > 0),
    [recap]
  );

  const filteredUnreported = useMemo(() => {
    const list = recap?.unreported_subdistricts ?? [];
    const q = searchText.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.subdistrict_name.toLowerCase().includes(q) ||
        s.district_name.toLowerCase().includes(q) ||
        s.region_name.toLowerCase().includes(q)
    );
  }, [recap, searchText]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void handleRefresh()}
          colors={[COLORS.primary]}
        />
      }
    >
      {/* Pemilih tampilan Server vs Antrean Lokal */}
      <View style={styles.segmentRow}>
        <Pressable
          style={[
            styles.segmentBtn,
            activeView === 'server' && styles.segmentBtnActive,
          ]}
          onPress={() => setActiveView('server')}
        >
          <Text
            style={[
              styles.segmentText,
              activeView === 'server' && styles.segmentTextActive,
            ]}
          >
            Server ({serverItems.length})
          </Text>
        </Pressable>
        <Pressable
          style={[
            styles.segmentBtn,
            activeView === 'local' && styles.segmentBtnActive,
          ]}
          onPress={() => setActiveView('local')}
        >
          <Text
            style={[
              styles.segmentText,
              activeView === 'local' && styles.segmentTextActive,
            ]}
          >
            Antrean ({items.length})
          </Text>
        </Pressable>
      </View>

      {activeView === 'server' ? (
        <View style={styles.stack}>
          {/* Filter Wilayah */}
          <View style={styles.chipRow}>
            <Pressable
              style={[
                styles.chip,
                regionScope === 'all' && styles.chipActive,
              ]}
              onPress={() => setRegionScope('all')}
            >
              <Text
                style={[
                  styles.chipText,
                  regionScope === 'all' && styles.chipTextActive,
                ]}
              >
                Semua DKI
              </Text>
            </Pressable>
            {myRegionId ? (
              <Pressable
                style={[
                  styles.chip,
                  regionScope === 'mine' && styles.chipActive,
                ]}
                onPress={() => setRegionScope('mine')}
              >
                <Text
                  style={[
                    styles.chipText,
                    regionScope === 'mine' && styles.chipTextActive,
                  ]}
                >
                  {myRegionName}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {/* Kotak Pencarian */}
          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              placeholder="Cari kelurahan, kecamatan, atau petugas..."
              placeholderTextColor={COLORS.textMuted}
              value={searchText}
              onChangeText={setSearchText}
              returnKeyType="search"
              onSubmitEditing={() => void loadServerData()}
            />
            {searchText.length > 0 ? (
              <Pressable
                style={styles.searchActionBtn}
                onPress={handleClearSearch}
              >
                <Text style={styles.searchActionText}>Reset</Text>
              </Pressable>
            ) : (
              <Pressable
                style={[styles.searchActionBtn, styles.searchActionPrimary]}
                onPress={() => void loadServerData()}
              >
                <Text style={styles.searchActionPrimaryText}>Cari</Text>
              </Pressable>
            )}
          </View>

          {/* Kartu Rekap */}
          {recap ? (
            <View style={styles.recapCard}>
              <Text style={styles.recapTitle}>
                Rekap Hari Ini ({recap.report_date})
              </Text>
              <View style={styles.recapStatsRow}>
                <View style={styles.recapStatBox}>
                  <Text style={styles.recapValue}>{recap.reported_count}</Text>
                  <Text style={styles.recapLabel}>Sudah Lapor</Text>
                </View>
                <View style={styles.recapStatBox}>
                  <Text style={styles.recapValue}>
                    {recap.unreported_count}
                  </Text>
                  <Text style={styles.recapLabel}>Belum Lapor</Text>
                </View>
                <View style={styles.recapStatBox}>
                  <Text style={styles.recapValue}>
                    {recap.total_subdistricts}
                  </Text>
                  <Text style={styles.recapLabel}>Total Kel.</Text>
                </View>
              </View>

              {activeWeatherBuckets.length > 0 ? (
                <View style={styles.bucketWrap}>
                  {activeWeatherBuckets.map((bucket) => (
                    <View key={bucket.code} style={styles.bucketBadge}>
                      <Text style={styles.bucketText}>
                        {bucket.label_app}: {bucket.count}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              <Pressable
                style={styles.toggleUnreportedBtn}
                onPress={() => setShowUnreported((prev) => !prev)}
              >
                <Text style={styles.toggleUnreportedText}>
                  {showUnreported
                    ? 'Sembunyikan Kelurahan Belum Lapor'
                    : `Lihat Kelurahan Belum Lapor (${filteredUnreported.length})`}
                </Text>
              </Pressable>

              {showUnreported ? (
                <View style={styles.unreportedList}>
                  {filteredUnreported.length === 0 ? (
                    <Text style={styles.metaSub}>
                      Tidak ada kelurahan yang cocok / semua sudah melapor.
                    </Text>
                  ) : (
                    filteredUnreported.slice(0, 40).map((sub) => (
                      <View
                        key={sub.subdistrict_id}
                        style={styles.unreportedRow}
                      >
                        <Text style={styles.unreportedName}>
                          {sub.subdistrict_name}
                        </Text>
                        <Text style={styles.metaSub}>
                          {sub.district_name} • {sub.region_name}
                        </Text>
                      </View>
                    ))
                  )}
                  {filteredUnreported.length > 40 ? (
                    <Text style={styles.metaSub}>
                      Menampilkan 40 dari {filteredUnreported.length} kelurahan.
                      Gunakan filter wilayah atau kotak pencarian.
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {serverError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{serverError}</Text>
            </View>
          ) : null}

          {isLoadingServer && serverItems.length === 0 ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator color={COLORS.primary} />
              <Text style={styles.metaSub}>Memuat laporan dari server...</Text>
            </View>
          ) : serverItems.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {searchText.trim()
                  ? 'Laporan Tidak Ditemukan'
                  : 'Belum Ada Laporan Hari Ini'}
              </Text>
              <Text style={styles.emptyBody}>
                {searchText.trim()
                  ? `Tidak ada laporan untuk kata kunci "${searchText.trim()}".`
                  : 'Laporan yang berhasil terkirim ke Supabase akan muncul di sini.'}
              </Text>
              {searchText.trim() ? (
                <FieldButton
                  label="Reset Pencarian"
                  variant="secondary"
                  icon="close-circle-outline"
                  onPress={handleClearSearch}
                />
              ) : (
                <FieldButton
                  label="Buat Laporan Cuaca"
                  variant="accent"
                  icon="plus-circle-outline"
                  onPress={() => router.push('/laporan-cuaca')}
                />
              )}
            </View>
          ) : (
            serverItems.map((rep) => {
              const sourceLabel =
                REPORT_SOURCES.find((s) => s.code === rep.source_type)?.label ??
                rep.source_type;

              return (
                <View key={rep.id} style={styles.itemCard}>
                  <View style={styles.badgeRow}>
                    <StatusBadge
                      label="Tercatat di Server"
                      tone="success"
                      icon="check-circle-outline"
                    />
                    {rep.is_late_entry ? (
                      <StatusBadge
                        label="Terlambat > 2 jam"
                        tone="warning"
                        icon="clock-alert-outline"
                      />
                    ) : null}
                  </View>

                  <View style={styles.bodyRow}>
                    {rep.photo_signed_url ? (
                      <Image
                        source={{ uri: rep.photo_signed_url }}
                        style={styles.thumb}
                        resizeMode="cover"
                      />
                    ) : null}
                    <View style={styles.metaCol}>
                      <Text style={styles.weatherTitle}>
                        {rep.weather_label_app ??
                          rep.weather_condition_code ??
                          'Cuaca'}
                      </Text>
                      <Text style={styles.metaText}>{sourceLabel}</Text>
                      <Text style={styles.metaText}>
                        {formatJakartaDateTime(rep.reported_at)}
                      </Text>
                      <Text style={styles.metaSub}>
                        {rep.subdistrict_name}, {rep.district_name} (
                        {rep.region_name})
                      </Text>
                      <Text style={styles.metaSub}>
                        {rep.officer_name} • Regu {rep.team}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : (
        <View style={styles.stack}>
          {pendingCount > 0 ? (
            <View style={styles.warningBanner}>
              <Text style={styles.warningTitle}>
                {pendingCount} Laporan Menunggu Kirim
              </Text>
              <Text style={styles.warningText}>
                Tekan Kirim ke Server pada kartu laporan saat koneksi internet
                tersedia.
              </Text>
            </View>
          ) : null}

          {items.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Antrean Lokal Kosong</Text>
              <Text style={styles.emptyBody}>
                Laporan cuaca yang Anda simpan offline akan muncul di sini.
              </Text>
              <FieldButton
                label="Buat Laporan Cuaca"
                variant="accent"
                icon="plus-circle-outline"
                onPress={() => router.push('/laporan-cuaca')}
              />
            </View>
          ) : (
            items.map((item) => {
              const weatherLabel =
                WEATHER_CONDITIONS.find((w) => w.code === item.weatherCode)
                  ?.labelApp ?? item.weatherCode;
              const sourceLabel =
                REPORT_SOURCES.find((s) => s.code === item.sourceType)?.label ??
                item.sourceType;
              const isSendingThis = sendingId === item.id;
              const canSend =
                item.state === 'queued' ||
                item.state === 'draft' ||
                item.state === 'failed_retryable';

              return (
                <View key={item.id} style={styles.itemCard}>
                  <View style={styles.badgeRow}>
                    <OutboxStatusBadge state={item.state} />
                    {item.isLateEntry ? (
                      <StatusBadge
                        label="Terlambat > 2 jam"
                        tone="warning"
                        icon="clock-alert-outline"
                      />
                    ) : null}
                  </View>

                  <View style={styles.bodyRow}>
                    {item.photo?.uri ? (
                      <Image
                        source={{ uri: item.photo.uri }}
                        style={styles.thumb}
                        resizeMode="cover"
                      />
                    ) : null}
                    <View style={styles.metaCol}>
                      <Text style={styles.weatherTitle}>{weatherLabel}</Text>
                      <Text style={styles.metaText}>{sourceLabel}</Text>
                      <Text style={styles.metaText}>
                        {formatJakartaDateTime(item.observedAt)}
                      </Text>
                      <Text style={styles.metaSub}>
                        {item.subdistrictName}, {item.districtName}
                      </Text>
                      {item.location ? (
                        <Text style={styles.metaSub}>
                          GPS: {item.location.latitude.toFixed(5)},{' '}
                          {item.location.longitude.toFixed(5)}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {item.photo?.photoDateMismatch ? (
                    <Text style={styles.mismatchNote}>
                      Foto galeri memiliki tanggal berbeda dari tanggal laporan.
                    </Text>
                  ) : null}

                  {item.lastError ? (
                    <View style={styles.errorBox}>
                      <Text style={styles.errorText}>{item.lastError}</Text>
                    </View>
                  ) : null}

                  {canSend ? (
                    <FieldButton
                      label={
                        item.state === 'failed_retryable'
                          ? 'Coba Kirim Ulang'
                          : 'Kirim ke Server'
                      }
                      variant="primary"
                      icon="send-outline"
                      loading={isSendingThis}
                      disabled={sendingId !== null}
                      onPress={() => void handleSend(item)}
                    />
                  ) : null}

                  <FieldButton
                    label="Hapus dari Daftar"
                    variant="danger"
                    icon="trash-can-outline"
                    disabled={isSendingThis}
                    onPress={() => handleDelete(item)}
                  />
                </View>
              );
            })
          )}
        </View>
      )}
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
    gap: SPACING.lg,
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.thumb,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
  },
  segmentText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  chipActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryTint,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  chipTextActive: {
    color: COLORS.primary,
  },
  searchRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    fontSize: 15,
    color: COLORS.text,
  },
  searchActionBtn: {
    minHeight: 48,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchActionPrimary: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary,
  },
  searchActionText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  searchActionPrimaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  recapCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  recapTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    lineHeight: LINE_HEIGHT.cardTitle,
    fontWeight: '700',
    color: COLORS.text,
  },
  recapStatsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  recapStatBox: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.thumb,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    gap: 2,
  },
  recapValue: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.primary,
  },
  recapLabel: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  bucketWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  bucketBadge: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryTint,
    borderColor: COLORS.primary,
    borderWidth: 1,
  },
  bucketText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  toggleUnreportedBtn: {
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.thumb,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    alignItems: 'center',
  },
  toggleUnreportedText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  unreportedList: {
    gap: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: SPACING.md,
  },
  unreportedRow: {
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
  },
  unreportedName: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  loadingCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  warningBanner: {
    backgroundColor: STATUS_COLORS.warning.bg,
    borderColor: STATUS_COLORS.warning.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  warningTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    lineHeight: LINE_HEIGHT.cardTitle,
    fontWeight: '700',
    color: STATUS_COLORS.warning.text,
  },
  warningText: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    color: STATUS_COLORS.warning.text,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  emptyTitle: {
    fontSize: TYPOGRAPHY.sectionTitle,
    lineHeight: LINE_HEIGHT.sectionTitle,
    fontWeight: '700',
    color: COLORS.text,
  },
  emptyBody: {
    fontSize: TYPOGRAPHY.bodyImportant,
    lineHeight: LINE_HEIGHT.bodyImportant,
    color: COLORS.textMuted,
  },
  stack: {
    gap: SPACING.md,
  },
  itemCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  bodyRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    alignItems: 'flex-start',
  },
  thumb: {
    width: 84,
    height: 84,
    borderRadius: RADIUS.thumb,
    backgroundColor: COLORS.background,
  },
  metaCol: {
    flex: 1,
    gap: 2,
  },
  weatherTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    lineHeight: LINE_HEIGHT.cardTitle,
    fontWeight: '700',
    color: COLORS.text,
  },
  metaText: {
    fontSize: 15,
    lineHeight: 21,
    color: COLORS.text,
  },
  metaSub: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    color: COLORS.textMuted,
  },
  mismatchNote: {
    fontSize: TYPOGRAPHY.meta,
    lineHeight: LINE_HEIGHT.meta,
    fontWeight: '600',
    color: STATUS_COLORS.warning.text,
  },
  errorBox: {
    backgroundColor: STATUS_COLORS.danger.bg,
    borderColor: STATUS_COLORS.danger.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  errorText: {
    fontSize: 14,
    lineHeight: 20,
    color: STATUS_COLORS.danger.text,
  },
});
