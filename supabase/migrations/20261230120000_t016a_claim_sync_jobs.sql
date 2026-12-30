-- T-016A: claim, complete, dan fail report_sync_jobs secara atomik.
-- Worker memakai service_role. RPC ini tidak dibuka untuk anon/authenticated.

CREATE OR REPLACE FUNCTION public.claim_report_sync_jobs(
  p_limit integer DEFAULT 20
)
RETURNS TABLE (
  id uuid,
  report_id uuid,
  destination text,
  status text,
  attempt_count integer,
  external_id text,
  external_url text,
  drive_external_url text,
  locked_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  WITH candidates AS (
    SELECT
      j.id,
      CASE WHEN j.destination = 'google_drive' THEN 0 ELSE 1 END AS priority,
      j.created_at
    FROM public.report_sync_jobs AS j
    WHERE j.attempt_count < 5
      AND (
        (
          j.status IN ('pending', 'failed')
          AND j.next_retry_at <= pg_catalog.now()
        )
        OR (
          j.status = 'processing'
          AND j.locked_at IS NOT NULL
          AND j.locked_at < pg_catalog.now() - pg_catalog.make_interval(mins => 10)
        )
      )
      AND (
        j.destination = 'google_drive'
        OR EXISTS (
          SELECT 1
          FROM public.report_sync_jobs AS drive_job
          WHERE drive_job.report_id = j.report_id
            AND drive_job.destination = 'google_drive'
            AND drive_job.status = 'synced'
            AND drive_job.external_url IS NOT NULL
            AND drive_job.external_url <> ''
        )
      )
    ORDER BY priority, j.next_retry_at, j.created_at, j.id
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50)
    FOR UPDATE OF j SKIP LOCKED
  ),
  claimed AS (
    UPDATE public.report_sync_jobs AS j
    SET
      status = 'processing',
      locked_at = pg_catalog.now(),
      attempt_count = j.attempt_count + 1,
      updated_at = pg_catalog.now()
    FROM candidates AS c
    WHERE j.id = c.id
    RETURNING
      j.id,
      j.report_id,
      j.destination,
      j.status,
      j.attempt_count,
      j.external_id,
      j.external_url,
      j.locked_at,
      c.priority,
      c.created_at
  )
  SELECT
    c.id,
    c.report_id,
    c.destination,
    c.status,
    c.attempt_count,
    c.external_id,
    c.external_url,
    (
      SELECT drive_job.external_url
      FROM public.report_sync_jobs AS drive_job
      WHERE drive_job.report_id = c.report_id
        AND drive_job.destination = 'google_drive'
      LIMIT 1
    ) AS drive_external_url,
    c.locked_at
  FROM claimed AS c
  ORDER BY c.priority, c.created_at, c.id;
$$;

CREATE OR REPLACE FUNCTION public.complete_report_sync_job(
  p_job_id uuid,
  p_external_id text,
  p_external_url text
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  WITH updated AS (
    UPDATE public.report_sync_jobs AS j
    SET
      status = 'synced',
      external_id = p_external_id,
      external_url = p_external_url,
      last_error = NULL,
      synced_at = pg_catalog.now(),
      locked_at = NULL,
      updated_at = pg_catalog.now()
    WHERE j.id = p_job_id
      AND j.status = 'processing'
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM updated);
$$;

CREATE OR REPLACE FUNCTION public.fail_report_sync_job(
  p_job_id uuid,
  p_error text
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
  WITH updated AS (
    UPDATE public.report_sync_jobs AS j
    SET
      status = 'failed',
      last_error = LEFT(COALESCE(p_error, 'Unknown sync error'), 2000),
      locked_at = NULL,
      next_retry_at = pg_catalog.now() + pg_catalog.make_interval(
        mins => LEAST(
          30,
          POWER(2, GREATEST(j.attempt_count - 1, 0))::integer
        )
      ),
      updated_at = pg_catalog.now()
    WHERE j.id = p_job_id
      AND j.status = 'processing'
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM updated);
$$;

REVOKE ALL ON FUNCTION public.claim_report_sync_jobs(integer)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_report_sync_job(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_report_sync_job(uuid, text)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_report_sync_jobs(integer)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_report_sync_job(uuid, text, text)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_report_sync_job(uuid, text)
  TO service_role;
