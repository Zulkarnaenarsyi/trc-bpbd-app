import { supabase } from '../lib/supabase';
import type { OutboxReportItem } from '../types/outbox';
import { generateUuidV4, isUuidV4, sha256Hex } from '../utils/hash';
import { updateOutboxState } from './outbox';

const MAX_PHOTO_BYTES = 1048576; // 1 MB sesuai bucket report-photos

const PERMANENT_ERROR_CODES = [
  'OFFICER_NOT_LINKED',
  'OFFICER_INACTIVE',
  'OFFICER_HAS_NO_SUBDISTRICT',
  'INVALID_REPORT_TYPE',
  'INVALID_WEATHER_CONDITION',
  'INVALID_SOURCE_TYPE',
  'INVALID_PHOTO_SOURCE',
  'INVALID_REPORTED_AT',
  'INVALID_PHOTO_HASH',
  'INVALID_PHOTO_MIME',
  'PHOTO_TOO_LARGE',
  'CLIENT_REPORT_ID_CONFLICT',
];

function isPermanentError(message: string): boolean {
  return PERMANENT_ERROR_CODES.some((code) => message.includes(code));
}

function buildGpsPayload(item: OutboxReportItem) {
  if (item.location) {
    return {
      status: 'captured',
      latitude: item.location.latitude,
      longitude: item.location.longitude,
      accuracy_m: item.location.accuracy,
      captured_at: item.location.capturedAt,
    };
  }
  const errLower = (item.locationError ?? '').toLowerCase();
  if (errLower.includes('ditolak')) {
    return { status: 'denied' };
  }
  if (errLower.includes('timeout')) {
    return { status: 'timeout' };
  }
  return { status: 'unavailable' };
}

export interface SyncResult {
  ok: boolean;
  reportId?: string;
  error?: string;
}

export async function syncOutboxReport(
  item: OutboxReportItem
): Promise<SyncResult> {
  if (!item.photo?.uri) {
    const msg = 'Foto bukti wajib ada sebelum dikirim ke server.';
    await updateOutboxState(item.id, 'failed_permanent', msg);
    return { ok: false, error: msg };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const authUserId = session?.user?.id;
  if (!authUserId) {
    const msg = 'Sesi login tidak ditemukan. Silakan login ulang.';
    await updateOutboxState(item.id, 'failed_retryable', msg);
    return { ok: false, error: msg };
  }

  // Pastikan client_report_id berformat UUID v4
  const clientReportId = isUuidV4(item.id) ? item.id : generateUuidV4();
  const storagePath = `${authUserId}/${clientReportId}.jpg`;

  try {
    await updateOutboxState(item.id, 'uploading_photo', null);

    // 1. Baca file JPEG lokal menjadi ArrayBuffer / Uint8Array
    const response = await fetch(item.photo.uri);
    const arrayBuffer = await response.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    if (bytes.byteLength === 0) {
      throw new Error('PHOTO_EMPTY: File foto lokal kosong.');
    }
    if (bytes.byteLength > MAX_PHOTO_BYTES) {
      throw new Error(
        `PHOTO_TOO_LARGE: Ukuran foto ${(bytes.byteLength / 1024).toFixed(0)} KB melebihi batas 1 MB.`
      );
    }

    const photoSha256 = sha256Hex(bytes);

    // 2. Upload ke Storage privat 'report-photos'
    const { error: uploadError } = await supabase.storage
      .from('report-photos')
      .upload(storagePath, bytes, {
        contentType: 'image/jpeg',
        upsert: true,
      });

    if (uploadError) {
      throw new Error(`Upload foto gagal: ${uploadError.message}`);
    }

    // 3. Panggil RPC submit_report
    await updateOutboxState(item.id, 'submitting', null);

    const { data, error: rpcError } = await supabase.rpc('submit_report', {
      p_client_report_id: clientReportId,
      p_report_type: 'weather',
      p_reported_at: item.observedAt,
      p_weather_condition_code: item.weatherCode,
      p_source_type: item.sourceType,
      p_photo_source: item.photo.origin,
      p_photo_taken_at: item.photo.photoTakenAt,
      p_photo_sha256: photoSha256,
      p_photo_size_bytes: bytes.byteLength,
      p_photo_mime_type: 'image/jpeg',
      p_gps: buildGpsPayload(item),
    });

    if (rpcError) {
      const detail = rpcError.details ? ` (${rpcError.details})` : '';
      throw new Error(`${rpcError.message}${detail}`);
    }

    const reportId =
      data && typeof data === 'object' && 'report_id' in data
        ? String((data as { report_id: unknown }).report_id)
        : undefined;

    await updateOutboxState(item.id, 'submitted', null);
    return { ok: true, reportId };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Gagal mengirim laporan.';
    const nextState = isPermanentError(message)
      ? 'failed_permanent'
      : 'failed_retryable';
    await updateOutboxState(item.id, nextState, message);
    return { ok: false, error: message };
  }
}
