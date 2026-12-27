# AGENTS.md — Aturan Proyek Aplikasi Laporan TRC BPBD DKI Jakarta

File ini menjadi checklist aturan kerja proyek (dipakai untuk agent lokal bila digunakan maupun acuan kolaborasi bersama Gemini).

## Sumber Acuan
Sebelum mengubah kode atau skema, baca:
1. `docs/BLUEPRINT_V0.2.1.md`
2. `DECISIONS.md`
3. `TASKS.md`
4. `docs/DESIGN.md` (setelah `T-002` selesai)

## Aturan Scope & Disiplin Kerja
- Kerjakan hanya satu task kecil (`T-xxx`) per iterasi.
- Jangan mengubah scope atau keputusan yang sudah terkunci tanpa mencatat ADR baru di `DECISIONS.md`.
- Untuk file baru: tulis path lengkap dan isi file utuh. Untuk perubahan file lama: buat diff/patch kecil agar edit manual tidak tertimpa.
- Jalankan typecheck, lint, dan unit test yang relevan setelah perubahan.
- Jangan melakukan `git commit` tanpa persetujuan pemilik proyek.
- Jangan menulis tag sitasi atau placeholder data petugas asli ke dalam repo.

## Aturan Keamanan & Privasi
- Jangan pernah menaruh secret, `SUPABASE_SERVICE_ROLE_KEY`, kredensial Google Drive/Sheets, atau CSV master petugas asli ke dalam repo maupun kode aplikasi mobile.
- Role `authenticated` tidak boleh `INSERT`, `UPDATE`, atau `DELETE` langsung ke tabel `reports`, maupun `SELECT` bebas ke `officers`, `officer_roles`, dan `officer_team_history`.
- Seluruh proses login whitelist, profil, submit, feed, dan rekap wajib melalui Postgres RPC (`security definer`, `search_path` dikunci).
- Feed Laporan Hari Ini lintas wilayah tidak pernah mengembalikan `email` atau `phone`. GPS hanya dikembalikan untuk `super_admin`, serta `region_admin`/`danton` pada wilayah peran mereka.
- Email, nomor HP, dan koordinat GPS tidak pernah ditulis ke Google Sheets.

## Aturan Produk & Teknis Wajib
- Struktur repo adalah flat Expo repo dengan `npm` (tanpa workspace monorepo).
- Seluruh teks UI berbahasa Indonesia.
- Semua tanggal dan kalkulasi `report_date` memakai timezone `Asia/Jakarta` (`+07:00`).
- Form cuaca tidak memakai textbox.
- Pilihan cuaca tepat 7 kode baku; sumber laporan tepat 2 kode (`field_observation` / `Pemantauan Wilayah` dan `subdistrict_coordination` / `Koordinasi Pihak Kelurahan`).
- Kamera dan galeri sama-sama diizinkan untuk kedua sumber laporan (`photo_source` dan `photo_taken_at` dicatat).
- Admin wilayah dan Danton wajib merangkap peran `officer` sebagai PIC kelurahan pada wilayah tugasnya.
- Touch target minimal 48dp; tombol dan radio card utama minimal 56dp.