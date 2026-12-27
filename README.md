# Aplikasi Laporan TRC BPBD DKI Jakarta

Aplikasi mobile lintas platform (Android & iOS; pilot awal fokus Android APK internal) untuk pelaporan cuaca cepat di lapangan oleh 267 PIC kelurahan TRC BPBD DKI Jakarta.

## Dokumen Utama
- `docs/BLUEPRINT_V0.2.1.md` — Acuan tunggal arsitektur & produk (baseline v0.2.1).
- `AGENTS.md` — Aturan kerja proyek dan batasan keamanan.
- `DECISIONS.md` — Keputusan terkunci (ADR) dan catatan implementasi teknis.
- `TASKS.md` — Backlog eksekusi (`T-001` s.d. `T-023`).
- `docs/DESIGN.md` — Token visual & pedoman UI lapangan (dibuat pada `T-002`).

## Stack Utama
- Mobile: React Native + Expo + TypeScript (`expo-dev-client`, flat repo, `npm`).
- Backend: Supabase (Postgres RPC `security definer`, Auth Google Sign-In native, Storage privat, Edge Function `sync-reports`).
- Offline: Draft-first SQLite `report_outbox` + folder foto persisten.
- Rekap: Google Drive (arsip terbatas), Google Sheets (`DB Rekap Sistem` & `Rekap Pimpinan`), Looker Studio.

## Struktur Direktori
- `app/` — Layar Expo Router.
- `src/` — Komponen, constants, utilitas (`lib/`), layer RPC (`services/`), template WA, types, validasi.
- `__tests__/` — Unit test.
- `scripts/` — Script admin lokal (mis. `import-officers.ts`).
- `supabase/` — Migrations, Edge Function `sync-reports`, `seed.sql`.
- `docs/` — Dokumentasi proyek.
- `assets/` — Master wilayah resmi dan template CSV petugas (tanpa data asli).

File scaffold root (`package.json`, `tsconfig.json`, `app.config.ts`, `eas.json`) akan dibuat pada Task `T-003`.

## Setup Lokal
1. Salin `.env.example` menjadi `.env` (hanya isi variabel `EXPO_PUBLIC_*`).
2. Jangan pernah menyimpan `SUPABASE_SERVICE_ROLE_KEY`, kredensial Google Drive/Sheets, atau CSV master petugas asli di dalam repo.