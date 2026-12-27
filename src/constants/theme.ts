import type { WeatherConditionCode } from '../types/report';

export const COLORS = {
  primary: '#0B3A6E',
  primaryPressed: '#082B52',
  primarySoft: '#E8F0F8',

  // Default kontras tinggi (AA) — sesuaikan jika hex di DESIGN.md berbeda
  accent: '#C2410C',
  accentPressed: '#9A3412',
  accentSoft: '#FFF7ED',

  background: '#F4F6F9',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  border: '#CBD5E1',
  borderStrong: '#94A3B8',

  text: '#0F172A',
  textSecondary: '#334155',
  muted: '#475569',
  disabledBg: '#E2E8F0',
  disabledText: '#64748B',

  success: '#166534',
  successBg: '#DCFCE7',
  successBorder: '#86EFAC',

  warning: '#92400E',
  warningBg: '#FEF3C7',
  warningBorder: '#FCD34D',

  danger: '#B91C1C',
  dangerPressed: '#991B1B',
  dangerBg: '#FEE2E2',
  dangerBorder: '#FCA5A5',

  info: '#1E40AF',
  infoBg: '#DBEAFE',
  infoBorder: '#93C5FD',

  // Default tombol share WA — selaraskan dengan token di docs/DESIGN.md
  whatsapp: '#128C7E',
  whatsappPressed: '#0D6E63',
} as const;

export const WEATHER_COLORS: Record<
  WeatherConditionCode,
  { icon: string; bg: string; border: string }
> = {
  clear: { icon: '#B45309', bg: '#FEF3C7', border: '#D97706' },
  partly_cloudy: { icon: '#0369A1', bg: '#E0F2FE', border: '#0284C7' },
  cloudy: { icon: '#475569', bg: '#F1F5F9', border: '#64748B' },
  light_rain: { icon: '#0E7490', bg: '#ECFEFF', border: '#0891B2' },
  moderate_rain: { icon: '#1D4ED8', bg: '#EFF6FF', border: '#2563EB' },
  heavy_rain: { icon: '#0B3A6E', bg: '#DBEAFE', border: '#1D4ED8' },
  strong_wind: { icon: '#0F766E', bg: '#CCFBF1', border: '#0D9488' },
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const TOUCH = {
  minTarget: 48,
  primaryTarget: 56,
} as const;

export const TYPOGRAPHY = {
  caption: 13,
  body: 16,
  bodyLarge: 17,
  label: 16,
  title: 18,
  heading: 20,
  display: 24,
} as const;

export const LAYOUT = {
  screenPadding: 16,
  tabBarBaseHeight: 60,
  tabBarTopPadding: 6,
  minBottomPadding: 8,
} as const;