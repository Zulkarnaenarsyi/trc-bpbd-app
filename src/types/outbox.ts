import type {
  OutboxState,
  ReportSourceType,
  WeatherConditionCode,
} from './report';
import type { CapturedLocation, PhotoOrigin } from '../utils/media';

export interface OutboxPhoto {
  uri: string;
  width: number;
  height: number;
  origin: PhotoOrigin;
  photoTakenAt: string | null;
  photoDateMismatch: boolean;
}

export interface OutboxReportItem {
  id: string;
  createdAt: string;
  observedAt: string;
  isLateEntry: boolean;
  weatherCode: WeatherConditionCode;
  sourceType: ReportSourceType;
  photo: OutboxPhoto | null;
  location: CapturedLocation | null;
  locationError: string | null;
  state: OutboxState;
  retryCount: number;
  lastError: string | null;
  officerName: string;
  team: string;
  subdistrictName: string;
  districtName: string;
  regionName: string;
}
