export type TeamCode = 'A' | 'B' | 'C' | 'none';

export type WeatherConditionCode =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'light_rain'
  | 'moderate_rain'
  | 'heavy_rain'
  | 'strong_wind';

export type ReportSourceType =
  | 'field_observation'
  | 'subdistrict_coordination';

export type PhotoSource = 'camera' | 'gallery';

export type GpsStatus = 'captured' | 'denied' | 'unavailable' | 'timeout';

export type OutboxState =
  | 'draft'
  | 'queued'
  | 'uploading_photo'
  | 'submitting'
  | 'submitted'
  | 'failed_retryable'
  | 'failed_permanent';

export type OfficerIdentity = {
  fullName: string;
  team: TeamCode;
  regionName: string;
  districtName: string;
  subdistrictName: string;
  roleLabel?: string;
};