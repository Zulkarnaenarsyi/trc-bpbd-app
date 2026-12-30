import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';

export type PhotoOrigin = 'camera' | 'gallery';

export interface CapturedLocation {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  capturedAt: string;
}

export interface CapturedPhoto {
  uri: string;
  width: number;
  height: number;
  origin: PhotoOrigin;
  photoTakenAt: string | null;
  photoDateMismatch: boolean;
  location: CapturedLocation | null;
  locationError: string | null;
}

/**
 * Mengubah string EXIF "YYYY:MM:DD HH:MM:SS" menjadi objek Date lokal (WIB / perangkat).
 */
export function parseExifDateTime(raw: unknown): Date | null {
  if (typeof raw !== 'string') return null;
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(
    raw.trim()
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);

  const parsed = new Date(year, month, day, hour, minute, second);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getJakartaDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Ambil lokasi GPS saat ini tanpa memblokir alur laporan jika izin ditolak atau timeout.
 */
async function captureCurrentLocation(): Promise<{
  location: CapturedLocation | null;
  error: string | null;
}> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return {
        location: null,
        error: 'Izin lokasi ditolak. Laporan tetap dapat dilanjutkan tanpa GPS.',
      };
    }

    const pos = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('GPS timeout')), 8000)
      ),
    ]);

    return {
      location: {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy ?? null,
        capturedAt: new Date(pos.timestamp).toISOString(),
      },
      error: null,
    };
  } catch {
    return {
      location: null,
      error: 'Koordinat GPS belum diperoleh. Pastikan GPS aktif jika diperlukan.',
    };
  }
}

/**
 * Kompres foto agar hemat kuota lapangan (maks lebar 1280px, JPEG quality 0.7).
 */
async function compressPhoto(uri: string): Promise<{
  uri: string;
  width: number;
  height: number;
}> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 1280 } }],
    { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
  );
  return {
    uri: result.uri,
    width: result.width,
    height: result.height,
  };
}

export async function pickOrCapturePhoto(
  origin: PhotoOrigin,
  reportDate: Date
): Promise<CapturedPhoto | null> {
  const perm =
    origin === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!perm.granted) {
    throw new Error(
      origin === 'camera'
        ? 'Izin kamera diperlukan untuk mengambil foto bukti cuaca.'
        : 'Izin galeri diperlukan untuk memilih foto bukti cuaca.'
    );
  }

  // Mulai pengambilan GPS paralel saat kamera/galeri dibuka
  const locationPromise = captureCurrentLocation();

  const pickerOptions: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.9,
    exif: true,
    allowsEditing: false,
  };

  const result =
    origin === 'camera'
      ? await ImagePicker.launchCameraAsync(pickerOptions)
      : await ImagePicker.launchImageLibraryAsync(pickerOptions);

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  const exif = asset.exif ?? {};
  const exifDate =
    parseExifDateTime(exif.DateTimeOriginal) ??
    parseExifDateTime(exif.DateTimeDigitized) ??
    parseExifDateTime(exif.DateTime);

  const photoDateMismatch =
    origin === 'gallery' && exifDate !== null
      ? getJakartaDateKey(exifDate) !== getJakartaDateKey(reportDate)
      : false;

  const [compressed, locResult] = await Promise.all([
    compressPhoto(asset.uri),
    locationPromise,
  ]);

  return {
    uri: compressed.uri,
    width: compressed.width,
    height: compressed.height,
    origin,
    photoTakenAt: exifDate ? exifDate.toISOString() : null,
    photoDateMismatch,
    location: locResult.location,
    locationError: locResult.error,
  };
}
