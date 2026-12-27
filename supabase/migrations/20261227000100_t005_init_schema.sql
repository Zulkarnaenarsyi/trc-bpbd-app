-- =============================================================================
-- TRC BPBD DKI Jakarta - T-005 Initial Schema, RLS, Storage, & RPC
-- Acuan: BLUEPRINT_V0.2.1.md
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- -----------------------------------------------------------------------------
-- 1. Utility trigger & error helper
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.raise_api_error(
  p_code text,
  p_detail text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION USING
    ERRCODE = 'P0001',
    MESSAGE = p_code,
    DETAIL = p_detail;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Tabel master wilayah & referensi
-- -----------------------------------------------------------------------------

CREATE TABLE public.regions (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.districts (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  region_id uuid NOT NULL REFERENCES public.regions(id) ON DELETE RESTRICT,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX districts_region_id_idx ON public.districts (region_id);

CREATE TABLE public.subdistricts (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  district_id uuid NOT NULL REFERENCES public.districts(id) ON DELETE RESTRICT,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  latitude double precision,
  longitude double precision,
  coord_source text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT subdistricts_coord_pair_chk CHECK (
    (latitude IS NULL) = (longitude IS NULL)
  ),
  CONSTRAINT subdistricts_coord_range_chk CHECK (
    latitude IS NULL
    OR (
      latitude BETWEEN -90 AND 90
      AND longitude BETWEEN -180 AND 180
    )
  )
);

CREATE INDEX subdistricts_district_id_idx ON public.subdistricts (district_id);

CREATE TABLE public.weather_conditions (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  code text NOT NULL UNIQUE,
  label_app text NOT NULL,
  label_report text NOT NULL,
  icon_name text NOT NULL,
  color_token text NOT NULL,
  sort_order integer NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT weather_conditions_code_chk CHECK (
    code IN (
      'clear',
      'partly_cloudy',
      'cloudy',
      'light_rain',
      'moderate_rain',
      'heavy_rain',
      'strong_wind'
    )
  )
);

CREATE TABLE public.report_types (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  code text NOT NULL UNIQUE,
  label text NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  schema_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT report_types_code_chk CHECK (
    code IN (
      'weather',
      'fire',
      'flood',
      'inundation',
      'fallen_tree',
      'landslide',
      'embankment_breach',
      'earthquake',
      'logistics'
    )
  )
);

-- -----------------------------------------------------------------------------
-- 3. Petugas, peran (lintas tabel wilayah), & riwayat regu
-- -----------------------------------------------------------------------------

CREATE TABLE public.officers (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  phone text,
  -- Nullable khusus akun super_admin/pengelola teknis murni tanpa tugas PIC
  subdistrict_id uuid REFERENCES public.subdistricts(id) ON DELETE RESTRICT,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT officers_email_normalized_chk CHECK (
    email = pg_catalog.lower(pg_catalog.btrim(email))
    AND email <> ''
  ),
  CONSTRAINT officers_full_name_not_empty_chk CHECK (
    pg_catalog.btrim(full_name) <> ''
  )
);

CREATE UNIQUE INDEX officers_active_subdistrict_uidx
  ON public.officers (subdistrict_id)
  WHERE is_active = true AND subdistrict_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.normalize_officer_email()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.email := pg_catalog.lower(pg_catalog.btrim(NEW.email));
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_officers_normalize_email
  BEFORE INSERT OR UPDATE OF email ON public.officers
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_officer_email();

CREATE TRIGGER trg_officers_updated_at
  BEFORE UPDATE ON public.officers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.officer_roles (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  officer_id uuid NOT NULL REFERENCES public.officers(id) ON DELETE CASCADE,
  role text NOT NULL,
  region_id uuid REFERENCES public.regions(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT officer_roles_role_chk CHECK (
    role IN ('officer', 'region_admin', 'danton', 'super_admin')
  ),
  CONSTRAINT officer_roles_region_rule_chk CHECK (
    (role IN ('region_admin', 'danton') AND region_id IS NOT NULL)
    OR (role IN ('officer', 'super_admin') AND region_id IS NULL)
  ),
  CONSTRAINT officer_roles_unique_key
    UNIQUE NULLS NOT DISTINCT (officer_id, role, region_id)
);

CREATE INDEX officer_roles_officer_id_idx ON public.officer_roles (officer_id);
CREATE INDEX officer_roles_region_id_idx ON public.officer_roles (region_id)
  WHERE region_id IS NOT NULL;

-- Catatan urutan insert: masukkan peran 'officer' sebelum 'region_admin'/'danton'.
CREATE OR REPLACE FUNCTION public.validate_officer_role_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_subdistrict_id uuid;
  v_subdistrict_region_id uuid;
  v_has_officer_role boolean;
BEGIN
  SELECT o.subdistrict_id
    INTO v_subdistrict_id
  FROM public.officers o
  WHERE o.id = NEW.officer_id;

  IF NOT FOUND THEN
    PERFORM public.raise_api_error('OFFICER_NOT_FOUND', 'officer_id tidak ditemukan.');
  END IF;

  IF NEW.role = 'officer' AND v_subdistrict_id IS NULL THEN
    PERFORM public.raise_api_error(
      'OFFICER_HAS_NO_SUBDISTRICT',
      'Peran officer wajib memiliki subdistrict_id.'
    );
  END IF;

  IF NEW.role IN ('region_admin', 'danton') THEN
    IF v_subdistrict_id IS NULL THEN
      PERFORM public.raise_api_error(
        'OFFICER_HAS_NO_SUBDISTRICT',
        'Peran region_admin/danton wajib memiliki subdistrict_id sebagai PIC kelurahan.'
      );
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.officer_roles r
      WHERE r.officer_id = NEW.officer_id
        AND r.role = 'officer'
        AND (TG_OP <> 'UPDATE' OR r.id <> NEW.id)
    )
    INTO v_has_officer_role;

    IF NOT v_has_officer_role THEN
      PERFORM public.raise_api_error(
        'MISSING_OFFICER_ROLE',
        'Peran region_admin/danton wajib didampingi peran officer terlebih dahulu.'
      );
    END IF;

    SELECT d.region_id
      INTO v_subdistrict_region_id
    FROM public.subdistricts s
    JOIN public.districts d ON d.id = s.district_id
    WHERE s.id = v_subdistrict_id;

    IF v_subdistrict_region_id IS DISTINCT FROM NEW.region_id THEN
      PERFORM public.raise_api_error(
        'ROLE_REGION_MISMATCH',
        'region_id peran harus sama dengan wilayah kelurahan tugas.'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_officer_roles_validate_assignment
  BEFORE INSERT OR UPDATE ON public.officer_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_officer_role_assignment();

CREATE OR REPLACE FUNCTION public.validate_officer_role_removal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.role = 'officer'
     AND (
       TG_OP = 'DELETE'
       OR NEW.role <> 'officer'
       OR NEW.officer_id <> OLD.officer_id
     )
  THEN
    IF EXISTS (
      SELECT 1
      FROM public.officer_roles r
      WHERE r.officer_id = OLD.officer_id
        AND r.id <> OLD.id
        AND r.role IN ('region_admin', 'danton')
    ) THEN
      PERFORM public.raise_api_error(
        'CANNOT_REMOVE_OFFICER_ROLE',
        'Hapus peran region_admin/danton terlebih dahulu sebelum melepas peran officer.'
      );
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_officer_roles_validate_removal
  BEFORE DELETE OR UPDATE OF role, officer_id ON public.officer_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_officer_role_removal();

CREATE OR REPLACE FUNCTION public.validate_officer_subdistrict_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_new_region_id uuid;
BEGIN
  IF NEW.subdistrict_id IS NOT DISTINCT FROM OLD.subdistrict_id THEN
    RETURN NEW;
  END IF;

  IF NEW.subdistrict_id IS NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.officer_roles r
      WHERE r.officer_id = NEW.id
        AND r.role IN ('officer', 'region_admin', 'danton')
    ) THEN
      PERFORM public.raise_api_error(
        'OFFICER_HAS_NO_SUBDISTRICT',
        'Petugas dengan peran officer/region_admin/danton wajib memiliki subdistrict_id.'
      );
    END IF;
    RETURN NEW;
  END IF;

  SELECT d.region_id
    INTO v_new_region_id
  FROM public.subdistricts s
  JOIN public.districts d ON d.id = s.district_id
  WHERE s.id = NEW.subdistrict_id;

  IF EXISTS (
    SELECT 1
    FROM public.officer_roles r
    WHERE r.officer_id = NEW.id
      AND r.role IN ('region_admin', 'danton')
      AND r.region_id IS DISTINCT FROM v_new_region_id
  ) THEN
    PERFORM public.raise_api_error(
      'ROLE_REGION_MISMATCH',
      'Wilayah kelurahan baru tidak cocok dengan region_id peran region_admin/danton.'
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_officers_validate_subdistrict
  BEFORE UPDATE OF subdistrict_id ON public.officers
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_officer_subdistrict_change();

CREATE TABLE public.officer_team_history (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  officer_id uuid NOT NULL REFERENCES public.officers(id) ON DELETE CASCADE,
  team text NOT NULL,
  effective_from date NOT NULL,
  -- Rentang half-open [effective_from, effective_to) agar tidak tumpang tindih maupun bolong
  effective_to date,
  changed_by uuid REFERENCES public.officers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT officer_team_history_team_chk CHECK (
    team IN ('A', 'B', 'C', 'none')
  ),
  CONSTRAINT officer_team_history_dates_chk CHECK (
    effective_to IS NULL OR effective_to > effective_from
  ),
  CONSTRAINT officer_team_history_no_overlap
    EXCLUDE USING gist (
      officer_id WITH =,
      daterange(effective_from, effective_to, '[)') WITH &&
    )
);

CREATE UNIQUE INDEX officer_team_history_open_uidx
  ON public.officer_team_history (officer_id)
  WHERE effective_to IS NULL;

-- -----------------------------------------------------------------------------
-- 4. Laporan (tanpa kolom report_time), sinkronisasi, cache Drive, audit, config
-- -----------------------------------------------------------------------------

CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  client_report_id uuid NOT NULL,
  report_type_id uuid NOT NULL REFERENCES public.report_types(id) ON DELETE RESTRICT,
  officer_id uuid NOT NULL REFERENCES public.officers(id) ON DELETE RESTRICT,
  officer_name_snapshot text NOT NULL,
  team_snapshot text NOT NULL,
  region_id uuid NOT NULL REFERENCES public.regions(id) ON DELETE RESTRICT,
  region_name_snapshot text NOT NULL,
  district_id uuid NOT NULL REFERENCES public.districts(id) ON DELETE RESTRICT,
  district_name_snapshot text NOT NULL,
  subdistrict_id uuid NOT NULL REFERENCES public.subdistricts(id) ON DELETE RESTRICT,
  subdistrict_name_snapshot text NOT NULL,
  report_date date NOT NULL,
  reported_at timestamptz NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  is_late_entry boolean NOT NULL DEFAULT false,
  -- Nullable untuk jenis non-cuaca di masa depan; wajib terisi untuk 'weather'
  weather_condition_id uuid REFERENCES public.weather_conditions(id) ON DELETE RESTRICT,
  source_type text NOT NULL,
  photo_path text NOT NULL UNIQUE,
  photo_source text NOT NULL,
  photo_taken_at timestamptz,
  photo_sha256 text NOT NULL,
  photo_mime_type text NOT NULL,
  photo_size_bytes integer NOT NULL,
  gps_latitude double precision,
  gps_longitude double precision,
  gps_accuracy_m double precision,
  gps_captured_at timestamptz,
  gps_status text NOT NULL,
  status text NOT NULL DEFAULT 'submitted',
  corrected_by uuid REFERENCES public.officers(id) ON DELETE SET NULL,
  corrected_at timestamptz,
  voided_by uuid REFERENCES public.officers(id) ON DELETE SET NULL,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT reports_officer_client_uidx UNIQUE (officer_id, client_report_id),
  CONSTRAINT reports_team_snapshot_chk CHECK (
    team_snapshot IN ('A', 'B', 'C', 'none')
  ),
  CONSTRAINT reports_source_type_chk CHECK (
    source_type IN ('field_observation', 'subdistrict_coordination')
  ),
  CONSTRAINT reports_photo_source_chk CHECK (
    photo_source IN ('camera', 'gallery')
  ),
  CONSTRAINT reports_photo_sha256_chk CHECK (
    photo_sha256 ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT reports_photo_mime_chk CHECK (
    photo_mime_type = 'image/jpeg'
  ),
  CONSTRAINT reports_photo_size_chk CHECK (
    photo_size_bytes > 0 AND photo_size_bytes <= 1048576
  ),
  CONSTRAINT reports_gps_status_chk CHECK (
    gps_status IN ('captured', 'denied', 'unavailable', 'timeout')
  ),
  CONSTRAINT reports_gps_pair_chk CHECK (
    (gps_latitude IS NULL AND gps_longitude IS NULL)
    OR (
      gps_latitude IS NOT NULL
      AND gps_longitude IS NOT NULL
      AND gps_latitude BETWEEN -90 AND 90
      AND gps_longitude BETWEEN -180 AND 180
    )
  ),
  CONSTRAINT reports_gps_status_consistency_chk CHECK (
    (gps_status = 'captured' AND gps_latitude IS NOT NULL AND gps_longitude IS NOT NULL)
    OR (gps_status <> 'captured' AND gps_latitude IS NULL AND gps_longitude IS NULL)
  ),
  CONSTRAINT reports_gps_accuracy_chk CHECK (
    gps_accuracy_m IS NULL OR gps_accuracy_m >= 0
  ),
  CONSTRAINT reports_status_chk CHECK (
    status IN ('submitted', 'corrected', 'voided')
  ),
  CONSTRAINT reports_voided_at_chk CHECK (
    status <> 'voided' OR voided_at IS NOT NULL
  )
);

CREATE INDEX reports_date_subdistrict_reported_idx
  ON public.reports (report_date, subdistrict_id, reported_at DESC, id DESC);

CREATE INDEX reports_date_region_idx
  ON public.reports (report_date, region_id, reported_at DESC, id DESC);

CREATE INDEX reports_date_district_active_idx
  ON public.reports (report_date, district_id, reported_at DESC, id DESC)
  WHERE status <> 'voided';

CREATE INDEX reports_date_reported_active_idx
  ON public.reports (report_date, reported_at DESC, id DESC)
  WHERE status <> 'voided';

CREATE TRIGGER trg_reports_updated_at
  BEFORE UPDATE ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.report_sync_jobs (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  destination text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  attempt_count integer NOT NULL DEFAULT 0,
  next_retry_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  locked_at timestamptz,
  external_id text,
  external_url text,
  last_error text,
  synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT report_sync_jobs_destination_chk CHECK (
    destination IN ('google_drive', 'google_sheets')
  ),
  CONSTRAINT report_sync_jobs_status_chk CHECK (
    status IN ('pending', 'processing', 'synced', 'failed')
  ),
  CONSTRAINT report_sync_jobs_attempt_chk CHECK (
    attempt_count >= 0
  ),
  CONSTRAINT report_sync_jobs_report_dest_uidx UNIQUE (report_id, destination)
);

CREATE INDEX report_sync_jobs_status_retry_idx
  ON public.report_sync_jobs (status, next_retry_at);

CREATE TRIGGER trg_report_sync_jobs_updated_at
  BEFORE UPDATE ON public.report_sync_jobs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.drive_folders (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  folder_key text NOT NULL UNIQUE,
  drive_folder_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  actor_officer_id uuid REFERENCES public.officers(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  -- text agar bisa mencatat UUID maupun key non-UUID seperti app_config.platform
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX audit_logs_entity_created_idx
  ON public.audit_logs (entity_type, entity_id, created_at DESC);

CREATE TABLE public.app_config (
  platform text PRIMARY KEY,
  min_supported_version text NOT NULL,
  latest_version text NOT NULL,
  update_url text,
  maintenance_message text,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT app_config_platform_chk CHECK (
    platform IN ('android', 'ios')
  )
);

CREATE TRIGGER trg_app_config_updated_at
  BEFORE UPDATE ON public.app_config
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Helper security definer untuk RLS, Storage, dan profil
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_active_officer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.officers o
      WHERE o.auth_user_id = auth.uid()
        AND o.is_active = true
    );
$$;

CREATE OR REPLACE FUNCTION public.can_overwrite_own_draft_photo(p_photo_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND public.is_active_officer()
    AND pg_catalog.split_part(p_photo_path, '/', 1) = auth.uid()::text
    AND NOT EXISTS (
      SELECT 1
      FROM public.reports r
      WHERE r.photo_path = p_photo_path
        AND r.status IN ('submitted', 'corrected', 'voided')
    );
$$;

CREATE OR REPLACE FUNCTION public.build_officer_profile_json(p_officer_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT pg_catalog.jsonb_build_object(
    'officer_id', o.id,
    'full_name', o.full_name,
    'email', o.email,
    'is_active', o.is_active,
    'roles', COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'role', rl.role,
          'region_id', rl.region_id,
          'region_code', rg_role.code,
          'region_name', rg_role.name
        )
        ORDER BY rl.role, rg_role.sort_order NULLS FIRST
      )
      FROM public.officer_roles rl
      LEFT JOIN public.regions rg_role ON rg_role.id = rl.region_id
      WHERE rl.officer_id = o.id
    ), '[]'::jsonb),
    'team', th.team,
    'team_effective_from', th.effective_from,
    'region', CASE
      WHEN rg.id IS NOT NULL THEN pg_catalog.jsonb_build_object(
        'id', rg.id,
        'code', rg.code,
        'name', rg.name
      )
      ELSE NULL
    END,
    'district', CASE
      WHEN d.id IS NOT NULL THEN pg_catalog.jsonb_build_object(
        'id', d.id,
        'code', d.code,
        'name', d.name
      )
      ELSE NULL
    END,
    'subdistrict', CASE
      WHEN s.id IS NOT NULL THEN pg_catalog.jsonb_build_object(
        'id', s.id,
        'code', s.code,
        'name', s.name
      )
      ELSE NULL
    END
  )
  FROM public.officers o
  LEFT JOIN public.subdistricts s ON s.id = o.subdistrict_id
  LEFT JOIN public.districts d ON d.id = s.district_id
  LEFT JOIN public.regions rg ON rg.id = d.region_id
  LEFT JOIN LATERAL (
    SELECT h.team, h.effective_from
    FROM public.officer_team_history h
    WHERE h.officer_id = o.id
      AND h.effective_to IS NULL
    LIMIT 1
  ) th ON true
  WHERE o.id = p_officer_id;
$$;

-- -----------------------------------------------------------------------------
-- 6. RPC security definer (API kontrak Blueprint v0.2.1 Bagian 17)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.claim_officer_profile()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_email text;
  v_confirmed_at timestamptz;
  v_officer public.officers%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    PERFORM public.raise_api_error('UNAUTHENTICATED', 'Sesi login tidak ditemukan.');
  END IF;

  SELECT pg_catalog.lower(pg_catalog.btrim(u.email)), u.email_confirmed_at
    INTO v_email, v_confirmed_at
  FROM auth.users u
  WHERE u.id = v_uid;

  IF v_email IS NULL OR v_email = '' OR v_confirmed_at IS NULL THEN
    PERFORM public.raise_api_error(
      'EMAIL_NOT_VERIFIED',
      'Email akun belum terverifikasi oleh penyedia autentikasi.'
    );
  END IF;

  SELECT o.*
    INTO v_officer
  FROM public.officers o
  WHERE o.email = v_email
  FOR UPDATE;

  IF NOT FOUND THEN
    PERFORM public.raise_api_error(
      'OFFICER_NOT_WHITELISTED',
      'Email Google ini belum terdaftar pada whitelist petugas.'
    );
  END IF;

  IF NOT v_officer.is_active THEN
    PERFORM public.raise_api_error(
      'OFFICER_INACTIVE',
      'Akun petugas sedang nonaktif. Hubungi admin wilayah.'
    );
  END IF;

  IF v_officer.auth_user_id IS NOT NULL AND v_officer.auth_user_id <> v_uid THEN
    PERFORM public.raise_api_error(
      'OFFICER_ALREADY_LINKED',
      'Email whitelist ini sudah tertaut ke akun Google lain.'
    );
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.officers o2
    WHERE o2.auth_user_id = v_uid
      AND o2.id <> v_officer.id
  ) THEN
    PERFORM public.raise_api_error(
      'OFFICER_ALREADY_LINKED',
      'Akun Google ini sudah tertaut ke data petugas lain.'
    );
  END IF;

  IF v_officer.auth_user_id IS NULL THEN
    UPDATE public.officers
      SET auth_user_id = v_uid
    WHERE id = v_officer.id;

    INSERT INTO public.audit_logs (
      actor_officer_id,
      action,
      entity_type,
      entity_id,
      before_data,
      after_data
    )
    VALUES (
      v_officer.id,
      'claim_officer_profile',
      'officers',
      v_officer.id::text,
      pg_catalog.jsonb_build_object('auth_user_id', NULL),
      pg_catalog.jsonb_build_object('auth_user_id', v_uid)
    );
  END IF;

  RETURN public.build_officer_profile_json(v_officer.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_officer public.officers%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    PERFORM public.raise_api_error('UNAUTHENTICATED', 'Sesi login tidak ditemukan.');
  END IF;

  SELECT o.*
    INTO v_officer
  FROM public.officers o
  WHERE o.auth_user_id = v_uid;

  IF NOT FOUND THEN
    PERFORM public.raise_api_error(
      'OFFICER_NOT_LINKED',
      'Akun Google belum ditautkan ke data petugas.'
    );
  END IF;

  IF NOT v_officer.is_active THEN
    PERFORM public.raise_api_error(
      'OFFICER_INACTIVE',
      'Akun petugas sedang nonaktif.'
    );
  END IF;

  RETURN public.build_officer_profile_json(v_officer.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_report(
  p_client_report_id uuid,
  p_report_type text,
  p_reported_at timestamptz,
  p_weather_condition_code text,
  p_source_type text,
  p_photo_source text,
  p_photo_taken_at timestamptz DEFAULT NULL,
  p_photo_sha256 text DEFAULT NULL,
  p_photo_size_bytes integer DEFAULT NULL,
  p_photo_mime_type text DEFAULT NULL,
  p_gps jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_now timestamptz;
  v_officer public.officers%ROWTYPE;
  v_region_id uuid;
  v_region_name text;
  v_district_id uuid;
  v_district_name text;
  v_subdistrict_id uuid;
  v_subdistrict_name text;
  v_team_snapshot text;
  v_report_type_id uuid;
  v_weather_condition_id uuid;
  v_photo_sha256 text;
  v_photo_path text;
  v_storage_meta jsonb;
  v_storage_size bigint;
  v_storage_mime text;
  v_gps_status text := 'unavailable';
  v_gps_lat double precision;
  v_gps_lng double precision;
  v_gps_accuracy double precision;
  v_gps_captured_at timestamptz;
  v_report_date date;
  v_is_late_entry boolean;
  v_existing public.reports%ROWTYPE;
  v_inserted public.reports%ROWTYPE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    PERFORM public.raise_api_error('UNAUTHENTICATED', 'Sesi login tidak ditemukan.');
  END IF;

  IF p_client_report_id IS NULL THEN
    PERFORM public.raise_api_error(
      'INVALID_CLIENT_REPORT_ID',
      'client_report_id wajib diisi.'
    );
  END IF;

  SELECT o.*
    INTO v_officer
  FROM public.officers o
  WHERE o.auth_user_id = v_uid;

  IF NOT FOUND THEN
    PERFORM public.raise_api_error(
      'OFFICER_NOT_LINKED',
      'Akun Google belum tertaut ke data petugas.'
    );
  END IF;

  IF NOT v_officer.is_active THEN
    PERFORM public.raise_api_error(
      'OFFICER_INACTIVE',
      'Akun petugas sedang nonaktif.'
    );
  END IF;

  IF v_officer.subdistrict_id IS NULL THEN
    PERFORM public.raise_api_error(
      'OFFICER_HAS_NO_SUBDISTRICT',
      'Petugas tidak memiliki kelurahan tugas.'
    );
  END IF;

  -- Validasi domain input dasar
  IF p_report_type IS NULL OR p_report_type <> 'weather' THEN
    PERFORM public.raise_api_error(
      'INVALID_REPORT_TYPE',
      'Pada MVP hanya report_type weather yang diizinkan.'
    );
  END IF;

  SELECT rt.id
    INTO v_report_type_id
  FROM public.report_types rt
  WHERE rt.code = p_report_type
    AND rt.is_active = true;

  IF NOT FOUND THEN
    PERFORM public.raise_api_error(
      'INVALID_REPORT_TYPE',
      'Jenis laporan tidak aktif atau belum di-seed.'
    );
  END IF;

  SELECT wc.id
    INTO v_weather_condition_id
  FROM public.weather_conditions wc
  WHERE wc.code = p_weather_condition_code
    AND wc.is_active = true;

  IF NOT FOUND THEN
    PERFORM public.raise_api_error(
      'INVALID_WEATHER_CONDITION',
      'Kode kondisi cuaca tidak valid.'
    );
  END IF;

  IF p_source_type IS NULL
     OR p_source_type NOT IN ('field_observation', 'subdistrict_coordination')
  THEN
    PERFORM public.raise_api_error(
      'INVALID_SOURCE_TYPE',
      'source_type tidak valid.'
    );
  END IF;

  IF p_photo_source IS NULL OR p_photo_source NOT IN ('camera', 'gallery') THEN
    PERFORM public.raise_api_error(
      'INVALID_PHOTO_SOURCE',
      'photo_source harus camera atau gallery.'
    );
  END IF;

  IF p_reported_at IS NULL THEN
    PERFORM public.raise_api_error(
      'INVALID_REPORTED_AT',
      'reported_at wajib diisi.'
    );
  END IF;

  v_photo_sha256 := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_photo_sha256, '')));
  IF v_photo_sha256 !~ '^[0-9a-f]{64}$' THEN
    PERFORM public.raise_api_error(
      'INVALID_PHOTO_HASH',
      'photo_sha256 harus berupa hash SHA-256 hex 64 karakter.'
    );
  END IF;

  IF p_photo_mime_type IS NULL OR p_photo_mime_type <> 'image/jpeg' THEN
    PERFORM public.raise_api_error(
      'INVALID_PHOTO_MIME',
      'Format foto harus image/jpeg.'
    );
  END IF;

  IF p_photo_size_bytes IS NULL
     OR p_photo_size_bytes <= 0
     OR p_photo_size_bytes > 1048576
  THEN
    PERFORM public.raise_api_error(
      'PHOTO_TOO_LARGE',
      'Ukuran foto harus antara 1 byte dan 1 MB (1048576 byte).'
    );
  END IF;

  -- Cek idempotency ter-normalisasi sebelum validasi jendela waktu 12 jam,
  -- agar retry tertunda dari laporan yang sudah sukses tetap dianggap sukses.
  SELECT r.*
    INTO v_existing
  FROM public.reports r
  WHERE r.officer_id = v_officer.id
    AND r.client_report_id = p_client_report_id;

  IF FOUND THEN
    IF v_existing.report_type_id = v_report_type_id
       AND v_existing.weather_condition_id IS NOT DISTINCT FROM v_weather_condition_id
       AND v_existing.source_type = p_source_type
       AND v_existing.photo_source = p_photo_source
       AND v_existing.photo_sha256 = v_photo_sha256
       AND v_existing.reported_at = p_reported_at
    THEN
      RETURN pg_catalog.jsonb_build_object(
        'report_id', v_existing.id,
        'status', v_existing.status,
        'is_late_entry', v_existing.is_late_entry,
        'submitted_at', v_existing.submitted_at
      );
    ELSE
      PERFORM public.raise_api_error(
        'CLIENT_REPORT_ID_CONFLICT',
        'client_report_id sudah digunakan dengan isi laporan berbeda.'
      );
    END IF;
  END IF;

  -- Validasi jendela waktu (default sementara: +5 menit s.d. -12 jam)
  v_now := pg_catalog.now();
  IF p_reported_at > v_now + interval '5 minutes'
     OR p_reported_at < v_now - interval '12 hours'
  THEN
    PERFORM public.raise_api_error(
      'INVALID_REPORTED_AT',
      'Waktu laporan di luar batas (+5 menit ke depan hingga -12 jam ke belakang).'
    );
  END IF;

  v_is_late_entry := (v_now - p_reported_at) > interval '2 hours';
  v_report_date := (p_reported_at AT TIME ZONE 'Asia/Jakarta')::date;

  -- Validasi GPS opsional (label: lokasi perangkat pelapor)
  IF p_gps IS NOT NULL AND pg_catalog.jsonb_typeof(p_gps) = 'object' THEN
    v_gps_status := COALESCE(NULLIF(pg_catalog.btrim(p_gps ->> 'status'), ''), 'unavailable');
    IF v_gps_status NOT IN ('captured', 'denied', 'unavailable', 'timeout') THEN
      PERFORM public.raise_api_error('INVALID_GPS', 'Status GPS tidak valid.');
    END IF;

    IF v_gps_status = 'captured' THEN
      BEGIN
        v_gps_lat := (p_gps ->> 'latitude')::double precision;
        v_gps_lng := (p_gps ->> 'longitude')::double precision;
        v_gps_accuracy := NULLIF(p_gps ->> 'accuracy_m', '')::double precision;
        v_gps_captured_at := NULLIF(p_gps ->> 'captured_at', '')::timestamptz;
      EXCEPTION WHEN data_exception THEN
        PERFORM public.raise_api_error('INVALID_GPS', 'Format nilai GPS tidak valid.');
      END;

      IF v_gps_lat IS NULL
         OR v_gps_lng IS NULL
         OR v_gps_lat NOT BETWEEN -90 AND 90
         OR v_gps_lng NOT BETWEEN -180 AND 180
         OR (v_gps_accuracy IS NOT NULL AND v_gps_accuracy < 0)
      THEN
        PERFORM public.raise_api_error('INVALID_GPS', 'Koordinat atau akurasi GPS di luar rentang.');
      END IF;
    END IF;
  END IF;

  -- Path foto diturunkan di server; periksa objek di Storage privat
  v_photo_path := v_uid::text || '/' || p_client_report_id::text || '.jpg';

  SELECT obj.metadata
    INTO v_storage_meta
  FROM storage.objects obj
  WHERE obj.bucket_id = 'report-photos'
    AND obj.name = v_photo_path;

  IF NOT FOUND THEN
    PERFORM public.raise_api_error(
      'PHOTO_NOT_FOUND',
      'Objek foto belum ditemukan di Storage report-photos.'
    );
  END IF;

  BEGIN
    v_storage_size := (v_storage_meta ->> 'size')::bigint;
  EXCEPTION WHEN data_exception THEN
    v_storage_size := NULL;
  END;

  v_storage_mime := v_storage_meta ->> 'mimetype';

  IF v_storage_size IS NULL OR v_storage_size <= 0 OR v_storage_size > 1048576 THEN
    PERFORM public.raise_api_error(
      'PHOTO_TOO_LARGE',
      'Ukuran objek foto di Storage tidak valid atau melebihi 1 MB.'
    );
  END IF;

  IF COALESCE(v_storage_mime, '') <> 'image/jpeg' THEN
    PERFORM public.raise_api_error(
      'INVALID_PHOTO_MIME',
      'Metadata MIME objek foto di Storage bukan image/jpeg.'
    );
  END IF;

  -- Ambil snapshot wilayah & regu aktif dari server
  SELECT
    rg.id,
    rg.name,
    d.id,
    d.name,
    s.id,
    s.name
  INTO
    v_region_id,
    v_region_name,
    v_district_id,
    v_district_name,
    v_subdistrict_id,
    v_subdistrict_name
  FROM public.subdistricts s
  JOIN public.districts d ON d.id = s.district_id
  JOIN public.regions rg ON rg.id = d.region_id
  WHERE s.id = v_officer.subdistrict_id;

  SELECT h.team
    INTO v_team_snapshot
  FROM public.officer_team_history h
  WHERE h.officer_id = v_officer.id
    AND h.effective_to IS NULL
  LIMIT 1;

  v_team_snapshot := COALESCE(v_team_snapshot, 'none');

  INSERT INTO public.reports (
    client_report_id,
    report_type_id,
    officer_id,
    officer_name_snapshot,
    team_snapshot,
    region_id,
    region_name_snapshot,
    district_id,
    district_name_snapshot,
    subdistrict_id,
    subdistrict_name_snapshot,
    report_date,
    reported_at,
    submitted_at,
    is_late_entry,
    weather_condition_id,
    source_type,
    photo_path,
    photo_source,
    photo_taken_at,
    photo_sha256,
    photo_mime_type,
    photo_size_bytes,
    gps_latitude,
    gps_longitude,
    gps_accuracy_m,
    gps_captured_at,
    gps_status,
    status
  )
  VALUES (
    p_client_report_id,
    v_report_type_id,
    v_officer.id,
    v_officer.full_name,
    v_team_snapshot,
    v_region_id,
    v_region_name,
    v_district_id,
    v_district_name,
    v_subdistrict_id,
    v_subdistrict_name,
    v_report_date,
    p_reported_at,
    v_now,
    v_is_late_entry,
    v_weather_condition_id,
    p_source_type,
    v_photo_path,
    p_photo_source,
    p_photo_taken_at,
    v_photo_sha256,
    'image/jpeg',
    v_storage_size::integer,
    v_gps_lat,
    v_gps_lng,
    v_gps_accuracy,
    v_gps_captured_at,
    v_gps_status,
    'submitted'
  )
  ON CONFLICT (officer_id, client_report_id) DO NOTHING
  RETURNING * INTO v_inserted;

  -- Tangani race condition double-tap
  IF NOT FOUND THEN
    SELECT r.*
      INTO v_existing
    FROM public.reports r
    WHERE r.officer_id = v_officer.id
      AND r.client_report_id = p_client_report_id;

    IF v_existing.report_type_id = v_report_type_id
       AND v_existing.weather_condition_id IS NOT DISTINCT FROM v_weather_condition_id
       AND v_existing.source_type = p_source_type
       AND v_existing.photo_source = p_photo_source
       AND v_existing.photo_sha256 = v_photo_sha256
       AND v_existing.reported_at = p_reported_at
    THEN
      RETURN pg_catalog.jsonb_build_object(
        'report_id', v_existing.id,
        'status', v_existing.status,
        'is_late_entry', v_existing.is_late_entry,
        'submitted_at', v_existing.submitted_at
      );
    ELSE
      PERFORM public.raise_api_error(
        'CLIENT_REPORT_ID_CONFLICT',
        'client_report_id sudah digunakan dengan isi laporan berbeda.'
      );
    END IF;
  END IF;

  INSERT INTO public.report_sync_jobs (report_id, destination, status)
  VALUES
    (v_inserted.id, 'google_drive', 'pending'),
    (v_inserted.id, 'google_sheets', 'pending')
  ON CONFLICT (report_id, destination) DO NOTHING;

  RETURN pg_catalog.jsonb_build_object(
    'report_id', v_inserted.id,
    'status', v_inserted.status,
    'is_late_entry', v_inserted.is_late_entry,
    'submitted_at', v_inserted.submitted_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_today_reports(
  p_report_date date DEFAULT NULL,
  p_region_id uuid DEFAULT NULL,
  p_district_id uuid DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_sort text DEFAULT 'desc',
  p_cursor_reported_at timestamptz DEFAULT NULL,
  p_cursor_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_officer public.officers%ROWTYPE;
  v_is_super_admin boolean := false;
  v_gps_region_ids uuid[] := ARRAY[]::uuid[];
  v_date date;
  v_sort text;
  v_limit integer;
  v_search text;
  v_search_pattern text;
  v_items jsonb := '[]'::jsonb;
  v_has_more boolean := false;
  v_next_cursor jsonb := NULL;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    PERFORM public.raise_api_error('UNAUTHENTICATED', 'Sesi login tidak ditemukan.');
  END IF;

  SELECT o.*
    INTO v_officer
  FROM public.officers o
  WHERE o.auth_user_id = v_uid;

  IF NOT FOUND THEN
    PERFORM public.raise_api_error(
      'OFFICER_NOT_LINKED',
      'Akun Google belum tertaut ke data petugas.'
    );
  END IF;

  IF NOT v_officer.is_active THEN
    PERFORM public.raise_api_error('OFFICER_INACTIVE', 'Akun petugas sedang nonaktif.');
  END IF;

  v_date := COALESCE(p_report_date, (pg_catalog.now() AT TIME ZONE 'Asia/Jakarta')::date);
  v_sort := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_sort, 'desc')));
  IF v_sort NOT IN ('asc', 'desc') THEN
    PERFORM public.raise_api_error('INVALID_SORT', 'p_sort harus asc atau desc.');
  END IF;

  IF (p_cursor_reported_at IS NULL) <> (p_cursor_id IS NULL) THEN
    PERFORM public.raise_api_error(
      'INVALID_CURSOR',
      'p_cursor_reported_at dan p_cursor_id harus diisi bersamaan.'
    );
  END IF;

  v_limit := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);

  v_search := NULLIF(pg_catalog.btrim(COALESCE(p_search, '')), '');
  IF v_search IS NOT NULL THEN
    v_search_pattern := '%' || pg_catalog.replace(
      pg_catalog.replace(
        pg_catalog.replace(v_search, '\', '\\'),
        '%', '\%'
      ),
      '_', '\_'
    ) || '%';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.officer_roles rl
    WHERE rl.officer_id = v_officer.id
      AND rl.role = 'super_admin'
  )
  INTO v_is_super_admin;

  SELECT COALESCE(pg_catalog.array_agg(DISTINCT rl.region_id), ARRAY[]::uuid[])
    INTO v_gps_region_ids
  FROM public.officer_roles rl
  WHERE rl.officer_id = v_officer.id
    AND rl.role IN ('region_admin', 'danton')
    AND rl.region_id IS NOT NULL;

  WITH filtered AS (
    SELECT
      r.id,
      r.client_report_id,
      r.report_date,
      r.reported_at,
      r.submitted_at,
      r.is_late_entry,
      r.status,
      r.officer_name_snapshot,
      r.team_snapshot,
      r.region_id,
      r.region_name_snapshot,
      r.district_id,
      r.district_name_snapshot,
      r.subdistrict_id,
      r.subdistrict_name_snapshot,
      wc.code AS weather_condition_code,
      wc.label_app AS weather_label_app,
      wc.label_report AS weather_label_report,
      wc.icon_name AS weather_icon_name,
      wc.color_token AS weather_color_token,
      r.source_type,
      r.photo_path,
      r.photo_source,
      r.photo_taken_at,
      (v_is_super_admin OR r.region_id = ANY(v_gps_region_ids)) AS can_see_gps,
      r.gps_latitude,
      r.gps_longitude,
      r.gps_accuracy_m,
      r.gps_captured_at,
      r.gps_status
    FROM public.reports r
    LEFT JOIN public.weather_conditions wc ON wc.id = r.weather_condition_id
    WHERE r.report_date = v_date
      AND r.status <> 'voided'
      AND (p_region_id IS NULL OR r.region_id = p_region_id)
      AND (p_district_id IS NULL OR r.district_id = p_district_id)
      AND (
        v_search_pattern IS NULL
        OR r.subdistrict_name_snapshot ILIKE v_search_pattern ESCAPE '\'
        OR r.district_name_snapshot ILIKE v_search_pattern ESCAPE '\'
        OR r.officer_name_snapshot ILIKE v_search_pattern ESCAPE '\'
      )
      AND (
        p_cursor_reported_at IS NULL
        OR (v_sort = 'desc' AND (r.reported_at, r.id) < (p_cursor_reported_at, p_cursor_id))
        OR (v_sort = 'asc' AND (r.reported_at, r.id) > (p_cursor_reported_at, p_cursor_id))
      )
    ORDER BY
      CASE WHEN v_sort = 'asc' THEN r.reported_at END ASC,
      CASE WHEN v_sort = 'asc' THEN r.id END ASC,
      CASE WHEN v_sort = 'desc' THEN r.reported_at END DESC,
      CASE WHEN v_sort = 'desc' THEN r.id END DESC
    LIMIT v_limit + 1
  ),
  numbered AS (
    SELECT f.*, pg_catalog.row_number() OVER () AS rn
    FROM filtered f
  ),
  page AS (
    SELECT * FROM numbered WHERE rn <= v_limit
  )
  SELECT
    EXISTS (SELECT 1 FROM numbered WHERE rn > v_limit),
    COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', p.id,
          'client_report_id', p.client_report_id,
          'report_date', p.report_date,
          'reported_at', p.reported_at,
          'submitted_at', p.submitted_at,
          'is_late_entry', p.is_late_entry,
          'status', p.status,
          'officer_name', p.officer_name_snapshot,
          'team', p.team_snapshot,
          'region_id', p.region_id,
          'region_name', p.region_name_snapshot,
          'district_id', p.district_id,
          'district_name', p.district_name_snapshot,
          'subdistrict_id', p.subdistrict_id,
          'subdistrict_name', p.subdistrict_name_snapshot,
          'weather_condition_code', p.weather_condition_code,
          'weather_label_app', p.weather_label_app,
          'weather_label_report', p.weather_label_report,
          'weather_icon_name', p.weather_icon_name,
          'weather_color_token', p.weather_color_token,
          'source_type', p.source_type,
          'photo_path', p.photo_path,
          'photo_source', p.photo_source,
          'photo_taken_at', p.photo_taken_at,
          'gps_latitude', CASE WHEN p.can_see_gps THEN p.gps_latitude ELSE NULL END,
          'gps_longitude', CASE WHEN p.can_see_gps THEN p.gps_longitude ELSE NULL END,
          'gps_accuracy_m', CASE WHEN p.can_see_gps THEN p.gps_accuracy_m ELSE NULL END,
          'gps_captured_at', CASE WHEN p.can_see_gps THEN p.gps_captured_at ELSE NULL END,
          'gps_status', CASE WHEN p.can_see_gps THEN p.gps_status ELSE NULL END
        )
        ORDER BY p.rn ASC
      )
      FROM page p
    ), '[]'::jsonb),
    (
      SELECT pg_catalog.jsonb_build_object(
        'reported_at', p.reported_at,
        'id', p.id
      )
      FROM page p
      ORDER BY p.rn DESC
      LIMIT 1
    )
  INTO v_has_more, v_items, v_next_cursor;

  IF NOT v_has_more THEN
    v_next_cursor := NULL;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'report_date', v_date,
    'items', v_items,
    'next_cursor', v_next_cursor,
    'has_more', v_has_more
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_recap_status(
  p_report_date date DEFAULT NULL,
  p_region_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_officer public.officers%ROWTYPE;
  v_date date;
  v_total integer := 0;
  v_reported integer := 0;
  v_weather_distribution jsonb := '[]'::jsonb;
  v_unreported jsonb := '[]'::jsonb;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    PERFORM public.raise_api_error('UNAUTHENTICATED', 'Sesi login tidak ditemukan.');
  END IF;

  SELECT o.*
    INTO v_officer
  FROM public.officers o
  WHERE o.auth_user_id = v_uid;

  IF NOT FOUND THEN
    PERFORM public.raise_api_error(
      'OFFICER_NOT_LINKED',
      'Akun Google belum tertaut ke data petugas.'
    );
  END IF;

  IF NOT v_officer.is_active THEN
    PERFORM public.raise_api_error('OFFICER_INACTIVE', 'Akun petugas sedang nonaktif.');
  END IF;

  v_date := COALESCE(p_report_date, (pg_catalog.now() AT TIME ZONE 'Asia/Jakarta')::date);

  WITH scoped_subdistricts AS (
    SELECT
      s.id AS subdistrict_id,
      s.code AS subdistrict_code,
      s.name AS subdistrict_name,
      d.id AS district_id,
      d.name AS district_name,
      rg.id AS region_id,
      rg.name AS region_name,
      rg.sort_order AS region_sort_order
    FROM public.subdistricts s
    JOIN public.districts d ON d.id = s.district_id
    JOIN public.regions rg ON rg.id = d.region_id
    WHERE p_region_id IS NULL OR rg.id = p_region_id
  ),
  latest_reports AS (
    SELECT DISTINCT ON (r.subdistrict_id)
      r.subdistrict_id,
      r.weather_condition_id
    FROM public.reports r
    JOIN scoped_subdistricts ss ON ss.subdistrict_id = r.subdistrict_id
    WHERE r.report_date = v_date
      AND r.status <> 'voided'
    ORDER BY r.subdistrict_id, r.reported_at DESC, r.submitted_at DESC, r.id DESC
  )
  SELECT
    (SELECT pg_catalog.count(*)::integer FROM scoped_subdistricts),
    (SELECT pg_catalog.count(*)::integer FROM latest_reports),
    COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'code', wc.code,
          'label_app', wc.label_app,
          'count', dist.cnt
        )
        ORDER BY wc.sort_order
      )
      FROM public.weather_conditions wc
      JOIN LATERAL (
        SELECT pg_catalog.count(*)::integer AS cnt
        FROM latest_reports lr
        WHERE lr.weather_condition_id = wc.id
      ) dist ON true
      WHERE wc.is_active = true
    ), '[]'::jsonb),
    COALESCE((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'subdistrict_id', ss.subdistrict_id,
          'subdistrict_code', ss.subdistrict_code,
          'subdistrict_name', ss.subdistrict_name,
          'district_id', ss.district_id,
          'district_name', ss.district_name,
          'region_id', ss.region_id,
          'region_name', ss.region_name
        )
        ORDER BY ss.region_sort_order, ss.district_name, ss.subdistrict_name
      )
      FROM scoped_subdistricts ss
      WHERE NOT EXISTS (
        SELECT 1
        FROM latest_reports lr
        WHERE lr.subdistrict_id = ss.subdistrict_id
      )
    ), '[]'::jsonb)
  INTO v_total, v_reported, v_weather_distribution, v_unreported;

  RETURN pg_catalog.jsonb_build_object(
    'report_date', v_date,
    'region_id', p_region_id,
    'total_subdistricts', v_total,
    'reported_count', v_reported,
    'unreported_count', GREATEST(v_total - v_reported, 0),
    'weather_distribution', v_weather_distribution,
    'unreported_subdistricts', v_unreported
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. Row Level Security & Grant Privileges
-- -----------------------------------------------------------------------------

ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subdistricts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weather_conditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.officers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.officer_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.officer_team_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_sync_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drive_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;

-- Cabut semua akses langsung dari PUBLIC, anon, authenticated
REVOKE ALL ON TABLE
  public.regions,
  public.districts,
  public.subdistricts,
  public.weather_conditions,
  public.report_types,
  public.officers,
  public.officer_roles,
  public.officer_team_history,
  public.reports,
  public.report_sync_jobs,
  public.drive_folders,
  public.audit_logs,
  public.app_config
FROM PUBLIC, anon, authenticated;

-- Master wilayah & cuaca: read-only bagi petugas aktif
GRANT SELECT ON TABLE
  public.regions,
  public.districts,
  public.subdistricts,
  public.weather_conditions,
  public.report_types
TO authenticated;

CREATE POLICY regions_select_active_officer
  ON public.regions FOR SELECT TO authenticated
  USING (public.is_active_officer());

CREATE POLICY districts_select_active_officer
  ON public.districts FOR SELECT TO authenticated
  USING (public.is_active_officer());

CREATE POLICY subdistricts_select_active_officer
  ON public.subdistricts FOR SELECT TO authenticated
  USING (public.is_active_officer());

CREATE POLICY weather_conditions_select_active_officer
  ON public.weather_conditions FOR SELECT TO authenticated
  USING (public.is_active_officer());

CREATE POLICY report_types_select_active_officer
  ON public.report_types FOR SELECT TO authenticated
  USING (public.is_active_officer());

-- app_config: dapat dibaca pra-login (untuk cek versi APK minimum)
GRANT SELECT ON TABLE public.app_config TO anon, authenticated;

CREATE POLICY app_config_select_public
  ON public.app_config FOR SELECT TO anon, authenticated
  USING (true);

-- Kunci akses eksekusi semua fungsi
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.raise_api_error(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.normalize_officer_email() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_officer_role_assignment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_officer_role_removal() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_officer_subdistrict_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_active_officer() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_overwrite_own_draft_photo(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.build_officer_profile_json(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_officer_profile() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_report(uuid, text, timestamptz, text, text, text, timestamptz, text, integer, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_today_reports(date, uuid, uuid, text, text, timestamptz, uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_recap_status(date, uuid) FROM PUBLIC, anon, authenticated;

-- Grant hanya yang dibutuhkan aplikasi (authenticated)
GRANT EXECUTE ON FUNCTION public.is_active_officer() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_overwrite_own_draft_photo(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_officer_profile() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_report(uuid, text, timestamptz, text, text, text, timestamptz, text, integer, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_today_reports(date, uuid, uuid, text, text, timestamptz, uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_recap_status(date, uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 8. Storage bucket privat 'report-photos' & policy
-- -----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'report-photos',
  'report-photos',
  false,
  1048576,
  ARRAY['image/jpeg']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 1048576,
  allowed_mime_types = ARRAY['image/jpeg'];

CREATE POLICY report_photos_insert_own_draft
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'report-photos'
    AND public.can_overwrite_own_draft_photo(name)
    AND name ~ ('^' || auth.uid()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
  );

CREATE POLICY report_photos_select_active_officer
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'report-photos'
    AND public.is_active_officer()
  );

CREATE POLICY report_photos_update_own_draft
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'report-photos'
    AND public.can_overwrite_own_draft_photo(name)
    AND name ~ ('^' || auth.uid()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
  )
  WITH CHECK (
    bucket_id = 'report-photos'
    AND public.can_overwrite_own_draft_photo(name)
    AND name ~ ('^' || auth.uid()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
  );
-- Sengaja tidak membuat policy DELETE untuk client.