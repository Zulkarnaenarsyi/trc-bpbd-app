# TASKS.md — Backlog Eksekusi Proyek

Status: `[ ]` belum, `[/]` sebagian/deviasi/belum terverifikasi, `[x]` selesai berdasarkan bukti repo atau live.
Baseline: `docs/BLUEPRINT_V0.2.1.md`. Urutan solo: selesaikan mobile inti (`T-005` s.d. `T-015`) sebelum menyalakan penuh `T-016` dan `T-023`.

## Tahap 1 — Setup Repo & Desain
- [x] **T-001**: Buat repo datar, dokumen dasar (`README.md`, `AGENTS.md`, `TASKS.md`, `DECISIONS.md`, `.env.example`, `.gitignore`, `assets/master-petugas-template.csv`), dan simpan `docs/BLUEPRINT_V0.2.1.md`.
- [/] **T-002**: Eksplorasi arah visual di Google Stitch, kunci di Figma, tulis `docs/DESIGN.md`, dan siapkan checklist audit antislop.
- [x] **T-003**: Scaffold Expo TypeScript (flat repo, `npm`), navigasi 3 tab (Beranda, Laporan, Akun), dan konfigurasi `expo-dev-client`.
  - AC wajib: sertakan `package.json`, `tsconfig.json`, `app.config.ts` (atau `app.json`), dan `eas.json`; kunci package name Android & bundle identifier iOS sejak awal.
- [/] **T-004**: Buat design token dan komponen dasar (tombol ≥56dp, radio card, kartu identitas terkunci, status badge) sesuai `docs/DESIGN.md`.

## Tahap 2 — Fondasi Backend & Auth
- [/] **T-005**: Migration SQL master data, `officers`, `officer_roles`, `officer_team_history`, `reports` (tanpa `report_time`), `report_sync_jobs`, `drive_folders`, `app_config`, `audit_logs`, seluruh RPC `security definer`, RLS, dan policy bucket `report-photos`.
  - AC wajib (`IMP-001`, `IMP-002`): gunakan **deferred constraint trigger** untuk validasi peran ganda/wilayah yang mencakup insert tak berurutan, perubahan `officers.subdistrict_id`, dan delete peran `officer`; beri `PRIMARY KEY`/`UNIQUE` constraint pada `app_config.platform`; kunci policy `UPDATE` Storage pasca-`submitted`/`corrected`/`voided`.
- [x] **T-006**: Seed 6 wilayah, 44 kecamatan, 267 kelurahan (kode resmi), 7 kondisi cuaca, dan jenis laporan awal.
- [/] **T-007**: Login Google native (`signInWithIdToken`), RPC `claim_officer_profile`, `LargeSecureStore`, checklist OAuth, dan EAS Development Build.
  - AC wajib (`IMP-003`): sertakan library AES & random values yang kompatibel untuk `LargeSecureStore`; uji tutup-buka app, refresh token, dan logout; cek nonce sesuai dokumentasi library.
- [x] **T-008**: Halaman profil terkunci (`get_my_profile`).

## Tahap 3 — Form, Foto, GPS & Offline
- [/] **T-009**: Form laporan cuaca tanpa submit server (7 opsi cuaca, 2 sumber: `Pemantauan Wilayah` & `Koordinasi Pihak Kelurahan`, kamera/galeri fleksibel, tanpa textbox, ubah jam `Asia/Jakarta`).
- [/] **T-010**: Kamera, galeri (baca EXIF `photo_taken_at` + peringatan non-pemblokir tanggal lama), GPS paralel (timeout 5 detik), kompresi 1080–1280 px (bersih EXIF, 150–300 KB), simpan ke `documentDirectory/reports/`.
  - AC wajib (`IMP-004`, `IMP-005`): hitung SHA-256 dari **byte biner asli** (`Uint8Array`), **bukan** Base64 string via `digestStringAsync`; bila GPS berumur >2 menit saat tekan Kirim, ambil ulang paralel timeout 5 detik.
- [/] **T-011**: SQLite `report_outbox` lengkap (draft-first, state machine, single-flight lock, backoff + jitter, pembersihan lokal 7/30 hari).
  - AC wajib (`IMP-006`): draft milik `auth_user_id` lama **tidak boleh** ditampilkan ke akun baru; hanya tawarkan penautan ulang setelah server memastikan petugas/`officer_id` yang sama; jika berbeda orang, draft lama tetap terkunci.
- [/] **T-012**: RPC `submit_report` idempotent ter-normalisasi, aturan waktu `Asia/Jakarta`, dan error code lengkap.
- [/] **T-013**: Upload foto privat `{auth_user_id}/{client_report_id}.jpg`, kunci overwrite pasca-`submitted`, dan integrasi pemicu sinkronisasi lokal.

## Tahap 4 — Laporan Hari Ini & WhatsApp
- [/] **T-014**: RPC `get_today_reports` (pagination cursor, signed URL batch, tanpa email/HP, pembatasan GPS sesuai wilayah peran) & UI Tab Laporan Hari Ini lintas wilayah.
- [/] **T-015**: Detail laporan, generator template WhatsApp (+ unit test 4 batas jam salam & 7 cuaca), tombol bagikan teks WA dan bagikan dengan foto.

## Tahap 5 — Sinkronisasi Drive/Sheets, Dashboard & Operasional
- [/] **T-016**: Edge Function `sync-reports` untuk Drive dan Sheets (batching 2–5 menit, tanpa GPS/email/HP di Sheets).
  - AC wajib (`IMP-007`, `IMP-008`, `IMP-009`): anti-race `drive_folders` (single instance / advisory lock per `folder_key` / handle konflik + query ulang); verifikasi Shared Drive Workspace dulu (bila cadangan Gmail pribadi, OAuth consent screen wajib keluar dari mode *Testing*); proses inisialisasi/rebuild harian memastikan 267 kelurahan muncul termasuk status `Belum Lapor`.
  - [x] **T-016A**: Claim job atomik dan upsert `02_LAPORAN_LOG` kolom A:O tanpa GPS/email/HP. Terverifikasi live 30 Desember 2026: job Sheets `synced`, requeue job yang sama tetap menghasilkan satu baris pada range `A2:O2`, dan kolom P kosong.
  - [ ] **Cleanup Sheets lama**: Bersihkan atau migrasikan tab lama yang masih memuat GPS historis setelah memastikan tidak ada data yang perlu dipertahankan.
  - [ ] **T-016B**: Hierarki Drive Tahun/Bulan/Tanggal/Wilayah, nama file deterministik, anti-race `drive_folders`, dan idempotency Apps Script berdasarkan `report_id`; sumber Apps Script juga harus masuk repo.
  - [ ] **T-016C**: Rebuild rekap 267 kelurahan termasuk status `Belum Lapor` dan verifikasi output rekap terkait.
- [ ] **T-017**: `03_REKAP_TERKINI`, `04_REKAP_HARIAN`, file `Rekap Pimpinan`, dan Looker Studio (pastikan seluruh 267 kelurahan terinisialisasi tiap hari).
- [ ] **T-018**: Test menyeluruh (offline, duplikasi, konflik ID, hash file biner cocok server, GPS segar >2 menit, privasi outbox lintas akun, timezone dekat tengah malam, deferred trigger, RLS, Storage, dan sinkronisasi Sheets/Drive).
- [ ] **T-021**: Script `scripts/import-officers.ts` mode `--dry-run` (memakai `tsx` — `IMP-010`) dan SOP admin pilot (termasuk ganti email, pindah regu, nonaktifkan akun, koreksi/void).
- [ ] **T-022**: Pemeriksaan versi minimum (`app_config`), monitoring job macet (>15 menit) / gagal (>5 kali), backup, dan uji restore sebelum pilot.
- [ ] **T-023**: Job pembersihan orphan Storage (>30 hari tak dirujuk `reports`) dan laporan admin (tidak memblokir uji mobile awal).

## Tahap 6 — Pilot & Rollout
- [ ] **T-019**: Build Android APK pilot (EAS preview build) — jalan setelah seluruh pertanyaan pending pemblokir pilot di Blueprint v0.2.1 terjawab.
- [ ] **T-020**: Evaluasi pilot → setup Apple Developer & Build iOS TestFlight.

## Audit Status 30 Desember 2026

Baseline audit: commit `2a633d1` pada branch `dev`, working tree bersih, dan `npm run typecheck` lolos.

- Selesai berdasarkan bukti saat ini: `T-001`, `T-003`, `T-006`, dan `T-008`.
- `T-002` dan `T-004` sebagian: `docs/DESIGN.md` masih v0.1 draft pra-Figma dan checklist antislop belum diaudit pada UI live.
- Ada layout tab ganda di `app/(tabs)/_layout.tsx` dan `app/tabs/_layout.tsx`; route sisa scaffold harus dibersihkan setelah dipastikan tidak dipakai.
- `T-005` sebagian: migration inti lengkap, tetapi setup `pg_cron`/`pg_net` live belum tercatat sebagai migration yang reproducible.
- `T-007` sebagian: login Google, `claim_officer_profile`, `LargeSecureStore`, dan checklist OAuth ada; bukti EAS Development Build belum diaudit.
- `T-009` sebagian: form laporan cuaca tidak memakai `TextInput`, tetapi audit UI terhadap `docs/DESIGN.md` belum selesai.
- `T-010` sebagian: kamera, galeri, EXIF, GPS paralel, dan kompresi ada; timeout GPS saat ini 8 detik dan folder lokal `trc-outbox-photos/`, berbeda dari task.
- `T-011` menyimpang: outbox memakai AsyncStorage JSON satu key, bukan SQLite `report_outbox`; belum ada single-flight lock, backoff + jitter, cleanup 7/30 hari, dan pemicu sinkronisasi otomatis.
- `T-012` sebagian: RPC `submit_report` live dan dipanggil aplikasi; pengujian idempotency, error code, dan timezone belum terdokumentasi.
- `T-013` sebagian: upload ke bucket privat berjalan dengan `upsert: true`; path final, penolakan overwrite pasca-`submitted`, dan pemicu otomatis wajib diuji.
- `T-014` sebagian: RPC laporan hari ini, rekap status, pencarian UI, dan signed URL batch 3600 detik ada; pagination, privasi GPS, dan state UI belum diaudit menyeluruh.
- `T-015` sebagian: konstanta salam WhatsApp ada; detail laporan, generator template, tombol bagikan teks/foto, dan unit test belum terbukti.
- `T-016` sebagian: `T-016A` selesai dan terverifikasi live untuk claim atomik serta upsert Sheets A:O tanpa GPS/email/HP; cleanup tab Sheets lama, hierarki Drive/anti-race `drive_folders` (`T-016B`/`IMP-007`), dan rebuild rekap 267 kelurahan (`T-016C`/`IMP-009`) belum selesai.
- Belum ada file test dan script `lint`/`test` di `package.json`.
- Urutan penutupan berikutnya: cleanup tab Sheets lama, `T-016B`, reproducibility migration operasional, penutupan deviasi `T-011`/`T-013`/`T-015`, audit antislop, lalu `T-016C`/`T-017`.
