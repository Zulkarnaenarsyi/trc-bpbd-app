import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Lapor TRC',
  slug: 'trc-fieldapp',
  owner: 'trc-team',
  scheme: 'laportrc',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: 'dev.trc.fieldapp',
    supportsTablet: false,
  },
  android: {
    package: 'dev.trc.fieldapp',
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    'expo-secure-store',
    [
      'expo-image-picker',
      {
        photosPermission:
          'Lapor TRC memerlukan akses galeri untuk memilih foto bukti cuaca.',
        cameraPermission:
          'Lapor TRC memerlukan akses kamera untuk mengambil foto bukti cuaca di lokasi.',
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Lapor TRC memerlukan lokasi GPS untuk mencatat titik koordinat laporan cuaca.',
      },
    ],
    './plugins/withWorkletsStableApi',
  ],
  extra: {
    appEnv: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
    eas: {
      projectId: '92fcc0d4-d9b2-44ff-a3eb-6572aaedb4f7',
    },
  },
});
