import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import type { ReportSourceType, WeatherConditionCode } from '../types/report';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export type WeatherConditionOption = {
  code: WeatherConditionCode;
  labelApp: string;
  labelReport: string;
  iconName: IconName;
};

export type ReportSourceOption = {
  code: ReportSourceType;
  label: string;
  description: string;
  iconName: IconName;
};

export type GreetingRule = {
  startMinute: number;
  endMinute: number;
  greeting: string;
};

export const TIMEZONE = 'Asia/Jakarta' as const;

export const REPORT_TIME_RULES = {
  maxFutureMinutes: 5,
  maxPastHours: 12,
  lateEntryHours: 2,
} as const;

export const WEATHER_CONDITIONS: readonly WeatherConditionOption[] = [
  {
    code: 'clear',
    labelApp: 'Cerah',
    labelReport: 'Cerah',
    iconName: 'weather-sunny',
  },
  {
    code: 'partly_cloudy',
    labelApp: 'Cerah Berawan',
    labelReport: 'Cerah Berawan',
    iconName: 'weather-partly-cloudy',
  },
  {
    code: 'cloudy',
    labelApp: 'Mendung atau Berawan',
    labelReport: 'Mendung / Berawan',
    iconName: 'weather-cloudy',
  },
  {
    code: 'light_rain',
    labelApp: 'Gerimis atau Hujan Ringan',
    labelReport: 'Hujan intensitas Ringan',
    iconName: 'weather-rainy',
  },
  {
    code: 'moderate_rain',
    labelApp: 'Hujan Sedang',
    labelReport: 'Hujan intensitas Sedang',
    iconName: 'weather-pouring',
  },
  {
    code: 'heavy_rain',
    labelApp: 'Hujan Lebat atau Deras',
    labelReport: 'Hujan intensitas Lebat',
    iconName: 'weather-lightning-rainy',
  },
  {
    code: 'strong_wind',
    labelApp: 'Angin Kencang',
    labelReport: 'Angin Kencang',
    iconName: 'weather-windy',
  },
] as const;

export const REPORT_SOURCES: readonly ReportSourceOption[] = [
  {
    code: 'field_observation',
    label: 'Pemantauan Wilayah',
    description: 'Foto dari kamera atau galeri',
    iconName: 'map-marker-outline',
  },
  {
    code: 'subdistrict_coordination',
    label: 'Koordinasi Pihak Kelurahan',
    description: 'Foto dari kamera atau galeri',
    iconName: 'account-group-outline',
  },
] as const;

// Rentang menit WIB (00:00 = 0, 23:59 = 1439)
export const WHATSAPP_GREETINGS: readonly GreetingRule[] = [
  { startMinute: 4 * 60, endMinute: 10 * 60 + 59, greeting: 'Selamat Pagi Pimpinan' },
  { startMinute: 11 * 60, endMinute: 14 * 60 + 59, greeting: 'Selamat Siang Pimpinan' },
  { startMinute: 15 * 60, endMinute: 17 * 60 + 59, greeting: 'Selamat Sore Pimpinan' },
  { startMinute: 18 * 60, endMinute: 3 * 60 + 59, greeting: 'Selamat Malam Pimpinan' },
] as const;