import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Lapor TRC',
  slug: 'trc-fieldapp',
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
  plugins: ['expo-router', 'expo-status-bar'],
  extra: {
    appEnv: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
  },
});