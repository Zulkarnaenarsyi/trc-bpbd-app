import type { WeatherConditionCode } from '../types/report';

export const COLORS = {
  primary: '#0B3A6E',
  primaryPressed: '#082B52',
  primaryTint: '#E8F0FA',

  accent: '#C2410C',
  accentPressed: '#9A3412',
  accentTint: '#FFEDD5',

  background: '#F4F6F9',
  surface: '#FFFFFF',
  surfaceLocked: '#E9EEF5',
  surfaceMuted: '#F1F5F9',

  border: '#CBD5E1',
  borderStrong: '#94A3B8',

  text: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#475569',

  disabledBg: '#E2E8F0',
  disabledText: '#64748B',

  whatsapp: '#15803D',
  whatsappPressed: '#166534',

  danger: '#B91C1C',
  dangerPressed: '#991B1B',
} as const;

export const STATUS_COLORS = {
  success: {
    bg: '#DCFCE7',
    border: '#15803D',
    text: '#14532D',
  },
  warning: {
    bg: '#FEF3C7',
    border: '#B45309',
    text: '#78350F',
  },
  danger: {
    bg: '#FEE2E2',
    border: '#B91C1C',
    text: '#7F1D1D',
  },
  info: {
    bg: '#E0F2FE',
    border: '#0369A1',
    text: '#0C4A6E',
  },
} as const;

export const WEATHER_COLORS: Record<
  WeatherConditionCode,
  { bg: string; text: string; border: string }
> = {
  clear: { bg: '#FEF9C3', text: '#854D0E', border: '#EAB308' },
  partly_cloudy: { bg: '#F1F5F9', text: '#334155', border: '#94A3B8' },
  cloudy: { bg: '#E2E8F0', text: '#1E293B', border: '#64748B' },
  light_rain: { bg: '#E0F2FE', text: '#075985', border: '#38BDF8' },
  moderate_rain: { bg: '#DBEAFE', text: '#1E40AF', border: '#3B82F6' },
  heavy_rain: { bg: '#CBD5E1', text: '#0F172A', border: '#1E3A8A' },
  strong_wind: { bg: '#CCFBF1', text: '#115E59', border: '#0D9488' },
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
  thumb: 10,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const TOUCH = {
  minTarget: 48,
  primaryTarget: 56,
  heroTarget: 64,
} as const;

export const TYPOGRAPHY = {
  badge: 13,
  meta: 14,
  bodyImportant: 16,
  buttonLabel: 16,
  cardTitle: 16,
  sectionTitle: 17,
  screenTitle: 20,
} as const;

export const LINE_HEIGHT = {
  badge: 16,
  meta: 20,
  bodyImportant: 24,
  buttonLabel: 22,
  cardTitle: 22,
  sectionTitle: 24,
  screenTitle: 26,
} as const;

export const LAYOUT = {
  screenPadding: 16,
  tabBarBaseHeight: 60,
  tabBarTopPadding: 6,
  minBottomPadding: 8,
} as const;