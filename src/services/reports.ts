import { supabase } from '../lib/supabase';

export interface ServerReportItem {
  id: string;
  client_report_id: string;
  report_date: string;
  reported_at: string;
  submitted_at: string;
  is_late_entry: boolean;
  status: string;
  officer_name: string;
  team: string;
  region_id: string;
  region_name: string;
  district_id: string;
  district_name: string;
  subdistrict_id: string;
  subdistrict_name: string;
  weather_condition_code: string | null;
  weather_label_app: string | null;
  weather_label_report: string | null;
  weather_icon_name: string | null;
  weather_color_token: string | null;
  source_type: string;
  photo_path: string;
  photo_source: string;
  photo_taken_at: string | null;
  gps_latitude: number | null;
  gps_longitude: number | null;
  gps_accuracy_m: number | null;
  gps_captured_at: string | null;
  gps_status: string | null;
  photo_signed_url?: string | null;
}

export interface TodayReportsResponse {
  report_date: string;
  items: ServerReportItem[];
  next_cursor: { reported_at: string; id: string } | null;
  has_more: boolean;
}

export interface RecapWeatherBucket {
  code: string;
  label_app: string;
  count: number;
}

export interface RecapUnreportedSubdistrict {
  subdistrict_id: string;
  subdistrict_code: string;
  subdistrict_name: string;
  district_id: string;
  district_name: string;
  region_id: string;
  region_name: string;
}

export interface RecapStatusResponse {
  report_date: string;
  region_id: string | null;
  total_subdistricts: number;
  reported_count: number;
  unreported_count: number;
  weather_distribution: RecapWeatherBucket[];
  unreported_subdistricts: RecapUnreportedSubdistrict[];
}

export interface FetchTodayReportsOptions {
  regionId?: string | null;
  search?: string | null;
  sort?: 'asc' | 'desc';
  limit?: number;
}

export async function fetchTodayReports(
  options: FetchTodayReportsOptions = {}
): Promise<TodayReportsResponse> {
  const { regionId = null, search = null, sort = 'desc', limit = 30 } = options;
  const trimmedSearch = search?.trim() ? search.trim() : null;

  const { data, error } = await supabase.rpc('get_today_reports', {
    p_report_date: null,
    p_region_id: regionId,
    p_district_id: null,
    p_search: trimmedSearch,
    p_sort: sort,
    p_cursor_reported_at: null,
    p_cursor_id: null,
    p_limit: limit,
  });

  if (error) {
    throw new Error(error.message);
  }

  const parsed = data as TodayReportsResponse;
  const paths = parsed.items.map((item) => item.photo_path).filter(Boolean);

  if (paths.length > 0) {
    const { data: signedList } = await supabase.storage
      .from('report-photos')
      .createSignedUrls(paths, 3600);

    const urlMap = new Map<string, string>();
    if (Array.isArray(signedList)) {
      for (const entry of signedList) {
        if (entry.path && entry.signedUrl) {
          urlMap.set(entry.path, entry.signedUrl);
        }
      }
    }

    parsed.items = parsed.items.map((item) => ({
      ...item,
      photo_signed_url: urlMap.get(item.photo_path) ?? null,
    }));
  }

  return parsed;
}

export async function fetchRecapStatus(
  regionId: string | null = null
): Promise<RecapStatusResponse> {
  const { data, error } = await supabase.rpc('get_recap_status', {
    p_report_date: null,
    p_region_id: regionId,
  });

  if (error) {
    throw new Error(error.message);
  }

  return data as RecapStatusResponse;
}
