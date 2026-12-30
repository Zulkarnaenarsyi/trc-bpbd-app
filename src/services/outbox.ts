import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import type { OutboxReportItem } from '../types/outbox';
import { generateUuidV4 } from '../utils/hash';
import type {
  OutboxState,
  ReportSourceType,
  WeatherConditionCode,
} from '../types/report';
import type { CapturedPhoto } from '../utils/media';

const STORAGE_KEY = '@trc_fieldapp_outbox_v1';
const PHOTO_DIR = `${FileSystem.documentDirectory ?? ''}trc-outbox-photos/`;

function generateLocalId(): string {
  return generateUuidV4();
}

async function ensurePhotoDir(): Promise<void> {
  if (!FileSystem.documentDirectory) return;
  const info = await FileSystem.getInfoAsync(PHOTO_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(PHOTO_DIR, { intermediates: true });
  }
}

async function persistPhoto(
  id: string,
  photo: CapturedPhoto
): Promise<string> {
  if (!FileSystem.documentDirectory) return photo.uri;
  try {
    await ensurePhotoDir();
    const targetUri = `${PHOTO_DIR}${id}.jpg`;
    await FileSystem.copyAsync({
      from: photo.uri,
      to: targetUri,
    });
    return targetUri;
  } catch {
    return photo.uri;
  }
}

export async function listOutboxReports(): Promise<OutboxReportItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as OutboxReportItem[]).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  } catch {
    return [];
  }
}

async function writeOutboxList(items: OutboxReportItem[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export interface SaveOutboxInput {
  observedAt: string;
  isLateEntry: boolean;
  weatherCode: WeatherConditionCode;
  sourceType: ReportSourceType;
  photo: CapturedPhoto | null;
  officerName: string;
  team: string;
  subdistrictName: string;
  districtName: string;
  regionName: string;
  initialState?: OutboxState;
}

export async function saveOutboxReport(
  input: SaveOutboxInput
): Promise<OutboxReportItem> {
  const id = generateLocalId();
  const persistedUri = input.photo
    ? await persistPhoto(id, input.photo)
    : null;

  const item: OutboxReportItem = {
    id,
    createdAt: new Date().toISOString(),
    observedAt: input.observedAt,
    isLateEntry: input.isLateEntry,
    weatherCode: input.weatherCode,
    sourceType: input.sourceType,
    photo:
      input.photo && persistedUri
        ? {
            uri: persistedUri,
            width: input.photo.width,
            height: input.photo.height,
            origin: input.photo.origin,
            photoTakenAt: input.photo.photoTakenAt,
            photoDateMismatch: input.photo.photoDateMismatch,
          }
        : null,
    location: input.photo?.location ?? null,
    locationError: input.photo?.locationError ?? null,
    state: input.initialState ?? 'queued',
    retryCount: 0,
    lastError: null,
    officerName: input.officerName,
    team: input.team,
    subdistrictName: input.subdistrictName,
    districtName: input.districtName,
    regionName: input.regionName,
  };

  const existing = await listOutboxReports();
  await writeOutboxList([item, ...existing]);
  return item;
}

export async function deleteOutboxReport(id: string): Promise<void> {
  const existing = await listOutboxReports();
  const target = existing.find((item) => item.id === id);
  if (target?.photo?.uri) {
    try {
      await FileSystem.deleteAsync(target.photo.uri, { idempotent: true });
    } catch {
      // abaikan jika file sudah tidak ada
    }
  }
  const next = existing.filter((item) => item.id !== id);
  await writeOutboxList(next);
}

export async function updateOutboxState(
  id: string,
  state: OutboxState,
  lastError: string | null = null
): Promise<void> {
  const existing = await listOutboxReports();
  const next = existing.map((item) =>
    item.id === id
      ? {
          ...item,
          state,
          lastError,
          retryCount:
            state === 'failed_retryable' ? item.retryCount + 1 : item.retryCount,
        }
      : item
  );
  await writeOutboxList(next);
}
