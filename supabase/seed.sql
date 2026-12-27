-- =============================================================================
-- TRC BPBD DKI Jakarta - T-006 Reference Seed (Non-Wilayah)
-- Acuan: BLUEPRINT_V0.2.1.md & DESIGN.md
-- Aman dijalankan berulang (idempotent).
-- Data wilayah (6 wilayah, 44 kecamatan, 267 kelurahan) ada di seed_wilayah.sql
-- hasil generator scripts/generate-region-seed.mjs dari kode resmi.
-- =============================================================================

BEGIN;

-- 1. Tujuh kondisi cuaca baku
INSERT INTO public.weather_conditions (
  code,
  label_app,
  label_report,
  icon_name,
  color_token,
  sort_order,
  is_active
)
VALUES
  ('clear',         'Cerah',                      'Cerah',                   'weather-sunny',           'clear',         1, true),
  ('partly_cloudy', 'Cerah Berawan',              'Cerah Berawan',           'weather-partly-cloudy',   'partly_cloudy', 2, true),
  ('cloudy',        'Mendung atau Berawan',       'Mendung / Berawan',       'weather-cloudy',          'cloudy',        3, true),
  ('light_rain',    'Gerimis atau Hujan Ringan',  'Hujan intensitas Ringan', 'weather-rainy',           'light_rain',    4, true),
  ('moderate_rain', 'Hujan Sedang',               'Hujan intensitas Sedang', 'weather-pouring',         'moderate_rain', 5, true),
  ('heavy_rain',    'Hujan Lebat atau Deras',     'Hujan intensitas Lebat',  'weather-lightning-rainy', 'heavy_rain',    6, true),
  ('strong_wind',   'Angin Kencang',              'Angin Kencang',           'weather-windy',           'strong_wind',   7, true)
ON CONFLICT (code) DO UPDATE SET
  label_app   = EXCLUDED.label_app,
  label_report = EXCLUDED.label_report,
  icon_name   = EXCLUDED.icon_name,
  color_token = EXCLUDED.color_token,
  sort_order  = EXCLUDED.sort_order,
  is_active   = EXCLUDED.is_active;

-- 2. Jenis laporan (MVP: hanya 'weather' yang aktif)
INSERT INTO public.report_types (
  code,
  label,
  is_active,
  schema_version
)
VALUES
  ('weather',           'Cuaca',         true,  1),
  ('fire',              'Kebakaran',     false, 1),
  ('flood',             'Banjir',        false, 1),
  ('inundation',        'Genangan',      false, 1),
  ('fallen_tree',       'Pohon Tumbang', false, 1),
  ('landslide',         'Longsor',       false, 1),
  ('embankment_breach', 'Tanggul Jebol', false, 1),
  ('earthquake',        'Gempa Bumi',    false, 1),
  ('logistics',         'Logistik',      false, 1)
ON CONFLICT (code) DO UPDATE SET
  label          = EXCLUDED.label,
  is_active      = EXCLUDED.is_active,
  schema_version = EXCLUDED.schema_version;

-- 3. Konfigurasi versi aplikasi awal (DO NOTHING agar nilai prod tidak tertimpa)
-- Sesuaikan kembali dengan app.config.ts sebelum pilot (T-022).
INSERT INTO public.app_config (
  platform,
  min_supported_version,
  latest_version,
  update_url,
  maintenance_message
)
VALUES
  ('android', '0.1.0', '0.1.0', NULL, NULL),
  ('ios',     '0.1.0', '0.1.0', NULL, NULL)
ON CONFLICT (platform) DO NOTHING;

COMMIT;
```[cite: 5, 6]

---

### 2. File Baru: `assets/master-wilayah-template.csv`

Buat folder `assets\` lalu simpan template header berikut (kolom 1–6 wajib dan selaras dengan `01_MASTER_WILAYAH` di blueprint; kolom `latitude`, `longitude`, dan `coord_source` opsional untuk titik tengah kelurahan)[cite: 5]:

```csv
region_code,region_name,district_code,district_name,subdistrict_code,subdistrict_name,latitude,longitude,coord_source