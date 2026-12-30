-- Edge Function memakai service_role. Role ini melewati RLS,
-- tetapi tetap membutuhkan privilege tabel secara eksplisit.
GRANT SELECT ON TABLE public.weather_conditions TO service_role;
