# Blueprint Persiapan Aplikasi Laporan TRC BPBD DKI Jakarta

Versi: 0.2.1
Tanggal: 27 Desember 2026
Status: Disetujui untuk Tahap 1 setup repo dan desain; belum final untuk pilot
Platform: Android dan iOS (pilot awal fokus Android APK internal)
Fokus MVP: Laporan cuaca
Pengembangan berikutnya: Kebakaran, banjir, genangan, pohon tumbang, longsor, tanggul jebol, gempa bumi, logistik, dan laporan lain

## 1. Ringkasan keputusan

Keputusan utama yang dikunci:

1. Framework aplikasi: React Native dengan Expo dan TypeScript (memakai `expo-dev-client` / EAS Development Build sejak awal).
2. Struktur repo MVP: flat Expo repo di Windows dengan package manager `npm` (monorepo ditunda sampai dashboard web mulai dibangun).
3. Editor: VS Code di Windows.
4. Pendamping coding utama: workflow kolaboratif langsung bersama Gemini ($0 biaya tambahan; tanpa OpenRouter, Cline, atau kewajiban langganan GitHub Copilot Pro saat ini — keputusan biaya dapat ditinjau ulang bila workflow manual terlalu lambat).
5. Opsi cadangan (opsional): Google Antigravity tier individu bila kuotanya tersedia dan sesekali butuh bantuan edit lokal.
6. Database utama: Supabase Postgres. Seluruh mutasi laporan dan pembacaan feed/profil memakai **Postgres RPC** (`security definer`), bukan insert/select langsung dari client ke tabel inti.
7. Login dan sesi: Google Sign-In native (`signInWithIdToken`) + whitelist email petugas melalui RPC `claim_officer_profile` + penyimpanan sesi dengan pola **`LargeSecureStore`** (kunci AES di Expo Secure Store, ciphertext di AsyncStorage). Tidak ada signup bebas.
8. Foto: Supabase Storage private bucket `report-photos` (batas 1 MB, `image/jpeg`), dikompresi di HP (sisi terpanjang 1080–1280 px, kualitas JPEG ~0.65–0.7, target 150–300 KB) dengan path deterministik `{auth_user_id}/{client_report_id}.jpg` (`upsert: true` hanya saat draft; update ditolak setelah laporan `submitted`, `corrected`, atau `voided`).
9. Kebijakan sumber foto: **fleksibel** — baik `Pemantauan Wilayah` maupun `Koordinasi Pihak Kelurahan` boleh memakai **kamera maupun galeri**, dengan pencatatan `photo_source` dan `photo_taken_at` bila tersedia di EXIF galeri.
10. Google Sheets: bukan database utama, melainkan rekap dan output untuk pimpinan. Kolom `link_foto` pada pilot dikunci memakai **link file arsip Google Drive dengan akses terbatas** (rute dashboard ditunda ke fase pengembangan dashboard web). Email, nomor HP, dan koordinat GPS **tidak ditulis** ke Sheets.
11. Sinkronisasi Drive dan Sheets: dijalankan oleh **Supabase Edge Function `sync-reports`** terjadwal (batching tiap 2–5 menit, menggunakan tabel `report_sync_jobs` dan cache `drive_folders`). Apps Script bukan pekerja utama (hanya opsi tambahan bila kelak butuh export PDF).
12. Dashboard: Looker Studio untuk rekap cepat, dashboard web khusus pada fase berikutnya.
13. Offline (draft-first): foto terkompresi disalin ke penyimpanan persisten aplikasi (`documentDirectory/reports/{client_report_id}.jpg`), lalu draft disimpan ke SQLite `report_outbox` **sebelum** proses jaringan dimulai. Sinkronisasi lokal mengirim foto dulu, lalu memanggil RPC `submit_report` dengan `client_report_id` yang sama.
14. GPS: sensor perangkat (`expo-location`) diambil satu kali secara **paralel** (timeout 5 detik, tidak memblokir pilihan form maupun kompresi foto) dan diberi label **lokasi perangkat pelapor**. Koordinat EXIF foto galeri tidak dipakai sebagai GPS laporan pada MVP. Bukan tracker latar belakang.
15. Desain UI: Google Stitch untuk eksplorasi, Figma untuk mengunci desain, `DESIGN.md` untuk aturan visual, antislop untuk audit anti generik.
16. Update cuaca: data lama tidak ditimpa. Setiap submit adalah snapshot baru dengan timezone dikunci ke `Asia/Jakarta` (`+07:00`).
17. Pilot awal: fokus distribusi Android APK internal (EAS preview build) sebelum mengeluarkan biaya Apple Developer / TestFlight iOS.

Alasan paling penting: aplikasi ini dipakai 267 PIC kelurahan, butuh login terkunci per kelurahan, foto wajib, antrean offline tahan gangguan, riwayat regu, rekap harian, dan pengembangan ke banyak jenis laporan. Struktur datanya relasional, jadi database sungguhan lebih aman daripada menjadikan spreadsheet sebagai database utama.

## 2. Masalah yang diselesaikan

Petugas di lapangan harus membuat laporan cepat, termasuk saat hujan. Mengetik di layar basah itu sulit dan rawan salah.

Karena itu prinsip inputnya:

- Minim textbox, idealnya tanpa textbox untuk laporan cuaca.
- Identitas petugas, wilayah, kecamatan, kelurahan, dan regu diambil dari akun.
- Tanggal dan jam mengikuti perangkat (`Asia/Jakarta`), dengan tombol Ubah Jam untuk menyesuaikan waktu laporan sesuai aturan batas waktu (bagian 5.1).
- Kondisi cuaca dipilih dari 7 radio card besar.
- Sumber laporan dipilih dari 2 opsi besar.
- Foto wajib sebagai bukti (kamera atau galeri untuk kedua sumber laporan).
- Submit tetap bisa dilakukan saat offline, tersimpan dulu sebagai draft lokal persisten.
- Hasil akhir bisa dibagikan ke WhatsApp dengan format persis template resmi.

Target pengalaman pengguna:

Petugas membuka aplikasi, menekan Buat Laporan, memilih kondisi cuaca, memilih sumber laporan, mengambil atau memilih foto, memeriksa preview, lalu submit. Identitas dan lokasi administratif tidak perlu dipilih ulang.

## 3. Pengguna dan hak akses

### 3.1 Peran

| Peran | Cakupan | Hak utama |
| --- | --- | --- |
| Petugas atau PIC Kelurahan (`officer`) | 1 kelurahan | Membuat laporan untuk kelurahannya, melihat laporan hari itu lintas wilayah (tanpa email/HP dan tanpa GPS) |
| Admin wilayah (`region_admin` + `officer`) | 1 wilayah | Mengelola data wilayahnya, membantu koreksi data petugas, **serta wajib membuat laporan untuk kelurahan tugasnya sebagai PIC** (melihat GPS hanya untuk wilayah tugasnya) |
| Danton (`danton` + `officer`) | 1 wilayah | Memantau laporan wilayahnya, melihat rekap dan status kelurahan yang belum lapor, **serta wajib membuat laporan untuk kelurahan tugasnya sebagai PIC** (melihat GPS hanya untuk wilayah tugasnya) |
| Super admin (`super_admin`) | Semua wilayah | Mengelola master data, akun, peran, dan konfigurasi, serta melihat GPS lintas wilayah (opsional merangkap `officer` bila ditugaskan sebagai PIC) |

Catatan data awal (keputusan peran terkunci):

- Total petugas TRC disebut 267 orang (267 kelurahan unik di DKI Jakarta: 6 wilayah, 44 kecamatan, 267 kelurahan).
- Satu petugas aktif menjadi PIC untuk satu kelurahan.
- Setiap wilayah mempunyai Regu A, B, dan C (satu regu biasanya berisi sekitar 15 orang).
- Admin wilayah sekitar 3 sampai 4 orang per wilayah **juga bertugas sebagai PIC kelurahan** (wajib memiliki peran ganda `officer` + `region_admin` dan `subdistrict_id` terisi).
- Danton ada 1 per wilayah (total 6), tidak terikat regu (`team = 'none'`), dan **juga bertugas sebagai PIC kelurahan** (wajib memiliki peran ganda `officer` + `danton` dan `subdistrict_id` terisi).
- Petugas bisa pindah regu dengan periode minimal sekitar 1 bulan.

Data jumlah personel dan pemetaan kelurahan per wilayah (termasuk Kepulauan Seribu) tetap divalidasi saat import CSV agar tidak ada kelurahan ganda maupun kelurahan kosong dari total 267 kelurahan unik.

### 3.2 Aturan akun

- Tidak ada pendaftaran bebas.
- Admin menyiapkan whitelist petugas lebih dulu: nama, email Google, nomor HP (opsional), daftar peran, wilayah peran (untuk `region_admin`/`danton`), wilayah/kecamatan/kelurahan tugas (berbasis kode resmi), regu, tanggal efektif regu, dan status aktif.
- Petugas login dengan Google native; pada login pertama RPC `claim_officer_profile` menautkan email whitelist terverifikasi ke `auth.uid()`.
- Email yang tidak terdaftar ditolak dengan pesan jelas dan kontak admin, lalu aplikasi langsung melakukan sign out. (Catatan: akun Google tersebut mungkin tetap tercipta di Supabase Auth; penolakan akses sepenuhnya dijaga oleh RPC dan RLS.)
- Petugas tidak bisa mengubah wilayah, kecamatan, dan kelurahan laporannya.
- Admin wilayah dan Danton submit laporan untuk kelurahan tempat mereka sendiri ditugaskan sebagai PIC. Mereka tidak otomatis bisa membuat laporan atas nama kelurahan lain.
- Tab Laporan Hari Ini terbuka bagi semua petugas aktif **lintas seluruh wilayah** melalui RPC `get_today_reports`, tanpa mengembalikan `email` atau `phone`. Koordinat GPS hanya dikembalikan untuk `super_admin`, serta `region_admin`/`danton` khusus pada laporan di wilayah peran mereka masing-masing.
- Kalau petugas pindah regu, admin menutup riwayat regu lama dan membuka riwayat regu baru dengan tanggal mulai dalam satu transaksi (+ audit log). Laporan lama tetap menyimpan snapshot regu saat laporan dibuat.
- Kalau petugas nonaktif, akses claim profil dan submit baru langsung dicabut, tetapi laporan lamanya tetap tersimpan. Laporan offline yang terlanjur antre tetap disimpan di perangkat dengan pesan error permanen agar pengguna bisa menghubungi admin dan tetap bisa menyalin teks WhatsApp secara manual.

## 4. Scope MVP

### 4.1 Wajib ada di MVP

- Login Google native (`signInWithIdToken`) + claim whitelist pertama kali + penyimpanan sesi `LargeSecureStore`.
- Pemeriksaan versi minimum aplikasi (`app_config`) saat aplikasi dibuka untuk pengendalian APK internal.
- Profil petugas terkunci via RPC `get_my_profile`: nama, daftar peran, regu aktif, wilayah, kecamatan, kelurahan.
- Form laporan cuaca tanpa textbox.
- Pilihan kondisi cuaca 7 opsi.
- Pilihan sumber laporan 2 opsi (`Pemantauan Wilayah`, `Koordinasi Pihak Kelurahan`).
- Foto wajib dari **kamera atau galeri** untuk kedua sumber laporan, pencatatan `photo_source` dan `photo_taken_at` bila tersedia, peringatan non-pemblokir bila foto galeri berbeda tanggal dari hari laporan.
- Kompresi foto otomatis (1080–1280 px, kualitas JPEG ~0.65–0.7, target 150–300 KB, EXIF dibersihkan) dan simpan di folder persisten aplikasi.
- GPS perangkat paralel satu kali (timeout 5 detik, non-pemblokir, diberi label lokasi perangkat pelapor).
- Tanggal otomatis (`Asia/Jakarta`) dan jam bisa diedit sesuai aturan batas waktu.
- Draft-first SQLite `report_outbox` dengan status lengkap: `draft`, `queued`, `uploading_photo`, `submitting`, `submitted`, `failed_retryable`, `failed_permanent`.
- Submit melalui Postgres RPC `submit_report` (`security definer`, idempotent dengan deteksi konflik payload ter-normalisasi).
- Tab Laporan Hari Ini lintas wilayah melalui RPC `get_today_reports` (pagination cursor, signed URL foto batch, tanpa `email`/`phone`, GPS dibatasi sesuai peran dan wilayah).
- Search (kelurahan, kecamatan, nama PIC), filter wilayah & kecamatan, sort waktu, toggle grid dan list.
- Detail laporan.
- Share teks ke WhatsApp dan share dengan foto via native share sheet sesuai template.
- Sinkronisasi ke Google Drive (arsip terbatas, cache `drive_folders`) dan Google Sheets (`DB Rekap Sistem` & `Rekap Pimpinan`) via Edge Function `sync-reports` dan tabel `report_sync_jobs`.
- Rekap terkini per kelurahan dan rekap harian (`03_REKAP_TERKINI`, `04_REKAP_HARIAN` / `01_REKAP_TERKINI`, `02_REKAP_HARIAN`).
- Dashboard Looker Studio untuk melihat kelurahan yang sudah dan belum lapor.
- Script import master petugas (`scripts/import-officers.ts`) mode dry-run dan SOP admin pilot.

### 4.2 Belum masuk MVP

- UI admin di dalam aplikasi/web (dikelola lewat script import + SQL/SOP admin dulu).
- Jenis laporan selain cuaca.
- GPS tracker atau pelacakan lokasi terus-menerus.
- Chat di dalam aplikasi.
- Notifikasi massal kompleks.
- Edit laporan setelah terkirim oleh petugas (koreksi/void hanya oleh admin + audit log).
- Peta live tracking petugas.
- Tanda tangan digital.
- Rute link foto lewat dashboard web (menunggu dashboard web dan login pimpinan tersedia).
- Integrasi sistem eksternal selain Sheets, Drive, dan WhatsApp share.
- Distribusi iOS TestFlight (ditunda setelah pilot Android APK lulus).

Jenis laporan lain disiapkan dari struktur data, tetapi form-nya dibuat setelah laporan cuaca stabil dan dipakai petugas.

## 5. Alur laporan cuaca

### 5.1 Form

Urutan form yang direkomendasikan:

1. Kartu identitas terkunci: nama PIC, regu, kelurahan, kecamatan, wilayah.
2. Waktu laporan: tanggal (`Asia/Jakarta`) dan jam perangkat, tombol Ubah Jam.
3. Kondisi cuaca: 7 radio card besar, satu pilihan.
4. Sumber laporan: 2 radio card besar.
5. Foto bukti: tombol Ambil Foto dan Pilih dari Galeri (tersedia untuk kedua sumber), preview besar, tombol Ganti Foto, peringatan non-pemblokir bila foto galeri memiliki tanggal EXIF lebih lama dari tanggal laporan.
6. Preview singkat laporan (termasuk keterangan bila GPS diambil sebagai lokasi perangkat pelapor).
7. Tombol sticky di bawah: Kirim Laporan.

Pilihan cuaca (dikunci 7 opsi):

1. Cerah (`clear`)
2. Cerah Berawan (`partly_cloudy`)
3. Mendung atau Berawan (`cloudy`)
4. Gerimis atau Hujan Ringan (`light_rain`)
5. Hujan Sedang (`moderate_rain`)
6. Hujan Lebat atau Deras (`heavy_rain`)
7. Angin Kencang (`strong_wind`)

Pilihan sumber laporan (dikunci):

1. Pemantauan Wilayah (`field_observation`) — kamera atau galeri
2. Koordinasi Pihak Kelurahan (`subdistrict_coordination`) — kamera atau galeri

Aturan waktu laporan dan timezone (**default sementara, PENDING KONFIRMASI sebelum pilot**):

- Semua kalkulasi `report_date` dikunci pada timezone `Asia/Jakarta` (`+07:00`) di server (`(reported_at AT TIME ZONE 'Asia/Jakarta')::date`), tidak dipercaya dari client.
- `reported_at` tidak boleh lebih dari **5 menit di masa depan** dibanding waktu server.
- `reported_at` boleh mundur maksimal **12 jam** dari waktu submit, agar laporan misalnya pukul `23.50 WIB` yang baru masuk pukul `00.10 WIB` tetap tercatat pada tanggal laporan yang benar.
- Jika selisih `submitted_at` dan `reported_at` lebih dari **2 jam**, server menandai `is_late_entry = true`.
- Koreksi waktu di luar batas tersebut hanya bisa dilakukan admin dan wajib masuk `audit_logs`.

### 5.2 Urutan draft, foto, GPS, dan submit (online & offline)

Draft harus selamat di penyimpanan lokal sebelum proses jaringan apa pun dimulai:

1. Saat form dibuka, aplikasi membuat `client_report_id` (UUIDv4).
2. Aplikasi langsung memulai pengambilan GPS perangkat secara paralel di background (timeout 5 detik). GPS tidak memblokir pilihan cuaca, sumber, foto, maupun kompresi.
3. Petugas memilih cuaca, sumber laporan, dan foto (kamera atau galeri).
4. Jika foto berasal dari galeri dan memiliki EXIF tanggal pengambilan, aplikasi membaca `photo_taken_at` **sebelum** kompresi dijalankan (koordinat EXIF galeri tidak digunakan).
5. Aplikasi mengompresi foto (resize sisi terpanjang 1080–1280 px, kualitas JPEG ~0.65–0.7, EXIF dibersihkan) lalu menyalinnya ke folder persisten aplikasi: `documentDirectory/reports/{client_report_id}.jpg`.
6. Aplikasi menghitung `photo_sha256`, `photo_size_bytes`, dan `photo_mime_type` dari file terkompresi.
7. Saat petugas menekan Kirim Laporan (atau menyimpan draft), aplikasi menyimpan data lengkap ke SQLite `report_outbox` dengan status `queued` (atau `draft`) **sebelum** upload apa pun dimulai.
8. Worker sinkronisasi lokal mengunggah foto ke bucket privat `report-photos` di path `{auth_user_id}/{client_report_id}.jpg` (`upsert: true` diizinkan selama belum ada laporan `submitted`/`corrected`/`voided` untuk path tersebut).
9. Setelah foto terunggah, aplikasi memanggil RPC `submit_report` dengan `client_report_id` tersebut.
10. Jika sukses: status lokal berubah ke `submitted`, `server_report_id` dan `submitted_at` disimpan, layar sukses penuh tampil, dan job sinkronisasi Drive/Sheets otomatis dibuat di server.
11. Jika gagal karena jaringan atau error sementara: status menjadi `failed_retryable`, layar tidak boleh mengklaim terkirim (pesan: *Tersimpan di HP, akan terkirim otomatis saat internet kembali*), dan dijadwalkan retry bertahap dengan jitter.
12. Jika gagal permanen (validasi, akun nonaktif, konflik ID, dsb.): status menjadi `failed_permanent`, tampilkan pesan jelas beserta tombol kontak admin atau aksi yang relevan; data lokal **tidak** dihapus otomatis dan teks WhatsApp tetap bisa dibagikan manual.

### 5.3 Skema & aturan sinkronisasi lokal (`report_outbox` SQLite)

Kolom minimal tabel `report_outbox`:

- `client_report_id` (PK)
- `auth_user_id`
- `weather_condition_code`
- `source_type`
- `reported_at`
- `photo_local_uri`
- `photo_source` (`camera` atau `gallery`)
- `photo_taken_at` (nullable)
- `photo_sha256`
- `photo_size_bytes`
- `photo_mime_type`
- `gps_latitude` (nullable)
- `gps_longitude` (nullable)
- `gps_accuracy_m` (nullable)
- `gps_status` (`captured`, `denied`, `unavailable`, `timeout`)
- `gps_captured_at` (nullable)
- `state`: `draft`, `queued`, `uploading_photo`, `submitting`, `submitted`, `failed_retryable`, `failed_permanent`
- `attempt_count`
- `next_retry_at`
- `last_error_code`
- `last_error_message`
- `server_report_id` (nullable)
- `submitted_at` (nullable)
- `created_at`
- `updated_at`

Aturan sinkronisasi lokal:

- Pemicu sinkronisasi: saat tombol Kirim Laporan ditekan, aplikasi kembali ke foreground, koneksi internet pulih, dan tombol **Coba Kirim Sekarang** ditekan.
- Background task hanya bersifat bantuan *best effort*; jangan menjanjikan laporan pasti terkirim saat aplikasi tertutup penuh (terutama di iOS).
- Hanya satu proses sinkronisasi boleh berjalan pada satu waktu (single-flight lock).
- Retry memakai backoff bertahap dengan jitter. Error validasi dan akun nonaktif diperlakukan sebagai `failed_permanent` (tidak di-retry tanpa akhir).
- **Pergantian email/akun:** bila admin mengganti email petugas (sehingga `auth_user_id` berubah) saat masih ada item `draft`/`queued`/`failed_retryable` milik `auth_user_id` lama di HP, aplikasi mendeteksi ketidaksesuaian tersebut dan meminta konfirmasi petugas untuk menautkan ulang draft ke akun aktif saat ini (bila orang yang sama) sebelum mengunggah.
- Pembersihan lokal: file foto lokal untuk laporan berstatus `submitted` boleh dibersihkan otomatis setelah **7 hari**. Draft lama yang tidak pernah terkirim dibersihkan setelah **30 hari** dengan pemberitahuan di aplikasi.

### 5.4 Update cuaca

Contoh jam 13.00 cerah, jam 15.00 hujan. Keputusan: **buat baris baru, jangan timpa baris lama**.

Alasannya: riwayat perubahan cuaca terbaca, audit jelas, rekap terkini mengambil snapshot terakhir per kelurahan pada `report_date` (`Asia/Jakarta`), dan koreksi tidak menghilangkan data asal.

Tampilan rekap dibagi dua:
- Log laporan: semua snapshot (selain `voided`).
- Rekap terkini: satu baris terakhir per kelurahan per tanggal.

## 6. Template WhatsApp

Format baku (contoh jam 10.30 WIB):

```text
*Laporan Cuaca*
*Selamat Pagi Pimpinan, Izin Melaporkan Update Cuaca Terkini Di Lokasi :*

Hari/Tgl : Kamis, 26 November 2026
Wilayah : Jakarta Selatan
Kecamatan : Cilandak
Kelurahan : Cilandak Barat
Waktu : 10.30 WIB
Cuaca : Hujan intensitas Ringan
PIC : Diki

Demikian laporan disampaikan mohon arahan dan petunjuk lebih lanjut.

Terima Kasih
```

Aturan rentang jam salam (**dikunci**, zona `Asia/Jakarta`):

| Rentang Jam (WIB) | Salam |
| --- | --- |
| `04.00 – 10.59` | `Selamat Pagi Pimpinan` |
| `11.00 – 14.59` | `Selamat Siang Pimpinan` |
| `15.00 – 17.59` | `Selamat Sore Pimpinan` |
| `18.00 – 03.59` | `Selamat Malam Pimpinan` |

*(Jika kelak pimpinan menerbitkan redaksi jam salam resmi yang berbeda, cukup perbarui satu file constants dan unit test.)*

Mapping 1-ke-1 dari 7 kode cuaca ke label laporan WhatsApp (redaksi final tetap diverifikasi pada daftar pertanyaan sebelum pilot):

| Kode | Label Aplikasi (`label_app`) | Label WhatsApp (`label_report`) |
| --- | --- | --- |
| `clear` | Cerah | Cerah |
| `partly_cloudy` | Cerah Berawan | Cerah Berawan |
| `cloudy` | Mendung atau Berawan | Mendung / Berawan |
| `light_rain` | Gerimis atau Hujan Ringan | Hujan intensitas Ringan |
| `moderate_rain` | Hujan Sedang | Hujan intensitas Sedang |
| `heavy_rain` | Hujan Lebat atau Deras | Hujan intensitas Lebat |
| `strong_wind` | Angin Kencang | Angin Kencang |

Aturan tambahan generator template:

- Nama hari dan tanggal memakai Bahasa Indonesia (`Asia/Jakarta`), diturunkan dari `reported_at`.
- Jam memakai format `10.30 WIB` (titik sebagai pemisah jam dan menit).
- PIC hanya nama petugas, kecuali format resmi nanti meminta jabatan atau regu.
- Unit test wajib mencakup keempat batas jam salam (termasuk perbatasan `03.59` ↔ `04.00`, `10.59` ↔ `11.00`, `14.59` ↔ `15.00`, `17.59` ↔ `18.00`, `23.59` ↔ `00.00`) serta seluruh 7 kode cuaca.
- Sediakan dua tombol: **Bagikan Teks ke WhatsApp** (tautan `wa.me`) dan **Bagikan dengan Foto** (native share sheet OS).

## 7. Desain UI dan antislop

### 7.1 Arah visual

Aplikasi ini alat kerja lapangan, bukan aplikasi marketing:

- Bersih, tegas, operasional, kontras tinggi untuk outdoor.
- Tombol dan radio card besar, minimal 48dp, target utama 56dp.
- Teks penting minimal 16sp.
- Warna dasar putih atau abu sangat muda; utama biru tua; aksen oranye keselamatan.
- Warna cuaca hanya pendukung, selalu disertai ikon dan label teks.
- Tanpa gradient ungu, glassmorphism, bayangan berlebihan, emoji dekoratif, atau kartu melayang tanpa fungsi.
- Mode hujan: aksi utama besar, jarak antar tombol longgar, tidak ada target kecil yang berdekatan.

### 7.2 Struktur navigasi

Bottom navigation 3 tab: **Beranda**, **Laporan**, **Akun**.

Tombol **Buat Laporan Cuaca** menonjol dan berlabel jelas di Beranda (jangan ikon plus tanpa label).

- **Beranda:** sapaan & identitas PIC, status laporan terakhir hari ini, tombol besar Buat Laporan Cuaca, indikator jumlah antrean offline / gagal permanen bila ada, ringkasan wilayah hari ini secukupnya.
- **Tab Laporan:** laporan semua petugas aktif **lintas seluruh wilayah** pada hari berjalan (via RPC `get_today_reports`, tanpa `email`/`phone`, GPS terbatas peran & wilayah), search (kelurahan, kecamatan, nama PIC), filter wilayah & kecamatan, sort terbaru/terlama, toggle grid & list, pagination cursor. Card berisi foto (signed URL batch), kelurahan, kecamatan, cuaca, jam (`Asia/Jakarta`), dan PIC.
- **Detail laporan:** foto besar, semua field laporan (koordinat GPS diberi label lokasi perangkat pelapor dan hanya tampil untuk `super_admin` serta `region_admin`/`danton` pada wilayah tugasnya), status sinkronisasi, tanda `is_late_entry` bila terlambat >2 jam, `photo_source` (`Kamera`/`Galeri`), tombol Bagikan Teks ke WhatsApp, dan tombol Bagikan dengan Foto.

### 7.3 Workflow desain & antislop

1. Finalisasi flow dan daftar screen.
2. Generate arah visual di Google Stitch → pilih satu → rapikan di Figma (component, auto layout, spacing, prototype).
3. Tulis `DESIGN.md` dari keputusan Figma.
4. Pasang antislop sebagai filter dan audit (bukan pengganti Figma maupun `DESIGN.md`).
5. Mulai coding UI berdasarkan Figma dan `DESIGN.md`.

### 7.4 Isi `DESIGN.md` minimal

Tujuan pengguna & kondisi lapangan, warna token (primary, accent, background, surface, text, muted, success, warning, danger, dan 7 warna cuaca), font & skala teks, spacing (4/8/12/16/24/32), radius, ukuran tombol/radio card, aturan ikon, aturan foto & rasio thumbnail, state kosong/loading/offline/gagal permanen/sukses, larangan visual, dan contoh copy tombol baku.

## 8. Stack teknologi

### 8.1 Aplikasi mobile

Expo React Native + TypeScript dalam **flat repo** dengan `npm` (stabil di Windows tanpa konflik Metro workspace). Memakai **EAS Development Build (`expo-dev-client`)** sejak awal integrasi login karena Google Sign-In native dan fitur share foto tertentu tidak berjalan penuh di Expo Go standar.

Alternatif Flutter tidak dipilih karena penyesuaian toolchain Dart dan workflow iOS. Rust tidak direkomendasikan untuk UI aplikasi ini.

Library ditambahkan bertahap sesuai task:

- Expo Router (navigasi).
- Component custom berbasis token `DESIGN.md` (atau React Native Paper bila perlu).
- Zustand (state ringan).
- TanStack Query (data server, cache, dan cursor pagination).
- Expo SQLite (`report_outbox` offline).
- Expo File System (folder persisten `documentDirectory/reports/`).
- Expo Crypto (hitung SHA-256 file terkompresi).
- Expo Camera dan Expo Image Picker (baca EXIF `photo_taken_at` galeri bila tersedia).
- Expo Image Manipulator (resize 1080–1280 px, kualitas JPEG ~0.65–0.7, bersih EXIF).
- Expo Location (GPS perangkat paralel satu kali, timeout 5 detik).
- Expo Secure Store + `@react-native-async-storage/async-storage` (pola `LargeSecureStore` untuk sesi Supabase).
- `@react-native-google-signin/google-signin` (login Google native).
- Zod (validasi skema).
- Jest / `jest-expo` (unit test template WA, timezone, normalisasi, dan validasi).

### 8.2 Backend

Supabase:

- Postgres untuk data relasional, constraint ketat, dan RPC `security definer`.
- Supabase Auth untuk login Google via `signInWithIdToken`.
- Row Level Security (RLS) ketat di semua tabel publik.
- Storage private bucket `report-photos` (batas 1 MB, `image/jpeg`, path `{auth_user_id}/{client_report_id}.jpg`).
- Edge Function **`sync-reports`** untuk sinkronisasi terjadwal Google Drive dan Google Sheets (bukan untuk submit utama).
- Job pembersihan orphan Storage berkala (`T-023`).
- Database migration tersimpan di Git.

Perkiraan storage foto:

- Target kompresi 1080–1280 px, JPEG ~0.65–0.7 → rata-rata ~150–300 KB per foto (asumsi tengah ~225 KB).
- 267 foto/hari × 225 KB ≈ **60 MB/hari** → 30 hari ≈ **1,8 GB**; bila 3× lapor/hari ≈ **5,4 GB/bulan**.
- Free tier Supabase (DB 500 MB, storage 1 GB, project bisa pause) hanya untuk development dan pilot kecil. Anggaran Supabase Pro dan retensi foto diputuskan sebelum rollout penuh.

### 8.3 Posisi Google Apps Script dan Firebase

- **Apps Script:** bukan backend utama dan **bukan** pekerja sinkronisasi utama. Hanya opsi tambahan nanti untuk export PDF bila diperlukan.
- **Firebase:** tidak dipakai sebagai backend utama agar tidak mencampur stack; query relasional, constraint, dan rekap SQL lebih natural di Postgres.

## 9. Model data

### 9.1 Tabel utama

#### `regions`
- `id`, `code` (unik, kode resmi), `name`, `sort_order`.
- Isi: 6 wilayah (Jakarta Pusat, Jakarta Utara, Jakarta Barat, Jakarta Selatan, Jakarta Timur, Kepulauan Seribu).

#### `districts`
- `id`, `region_id`, `code` (unik, kode resmi), `name`.
- Isi: 44 kecamatan.

#### `subdistricts`
- `id`, `district_id`, `code` (unik, kode resmi), `name`, `latitude` (opsional, sumber dicatat), `longitude` (opsional).
- Isi: 267 kelurahan (titik tengah untuk peta rekap, bukan lokasi petugas).

#### `officers`
- `id` (uuid)
- `auth_user_id` (uuid, nullable, **unik bila terisi**)
- `full_name`
- `email` (**unik setelah dinormalisasi huruf kecil**)
- `phone` (nullable, tidak pernah diekspos ke feed maupun Sheets)
- `subdistrict_id` (nullable di skema **khusus** untuk akun `super_admin`/pengelola teknis murni tanpa kelurahan tugas; **wajib terisi** untuk setiap `officer`, `region_admin`, dan `danton` karena ketiganya bertugas sebagai PIC kelurahan)
- `is_active`
- `created_at`, `updated_at`

Constraint tambahan: **unique partial index** pada `subdistrict_id` untuk `is_active = true AND subdistrict_id IS NOT NULL` (satu kelurahan hanya punya satu PIC aktif).

#### `officer_roles`
- `officer_id`
- `role`: `officer`, `region_admin`, `danton`, `super_admin`
- `region_id` (nullable)

Constraint:
- Unik pada kombinasi `(officer_id, role, region_id)` (perlakukan `NULL` secara konsisten, misalnya `NULLS NOT DISTINCT`).
- `region_admin` dan `danton` **wajib** memiliki `region_id`.
- `officer` dan `super_admin` **tidak** memakai `region_id` (`region_id IS NULL`).
- **Trigger lintas tabel (`BEFORE INSERT OR UPDATE`):** memvalidasi bahwa setiap `region_admin` dan `danton` juga memiliki peran `officer` dan `subdistrict_id`, serta wilayah dari kelurahan tugasnya **harus sama** dengan `officer_roles.region_id` (divalidasi juga di `scripts/import-officers.ts`).

#### `officer_team_history`
- `id`, `officer_id`, `team` (`A`, `B`, `C`, `none`), `effective_from`, `effective_to` (nullable), `changed_by`, `created_at`.
- Danton memakai `team = 'none'`.
- Constraint: hanya boleh ada **satu riwayat terbuka** (`effective_to IS NULL`) per `officer_id`, dan rentang tanggal tidak boleh tumpang tindih (exclude constraint). Perubahan regu dilakukan dalam satu transaksi: tutup lama, buka baru, tulis `audit_logs`.

#### `weather_conditions`
- `id`, `code` (unik, 7 kode baku: `clear`, `partly_cloudy`, `cloudy`, `light_rain`, `moderate_rain`, `heavy_rain`, `strong_wind`), `label_app`, `label_report`, `icon_name`, `color_token`, `sort_order`, `is_active`.

#### `report_types`
- `id`, `code` (unik: `weather`, `fire`, `flood`, `inundation`, `fallen_tree`, `landslide`, `embankment_breach`, `earthquake`, `logistics`), `label`, `is_active`, `schema_version`.

#### `reports`
- `id` (uuid)
- `client_report_id` (uuid dari HP)
- `report_type_id`
- `officer_id`
- `officer_name_snapshot`
- `team_snapshot`
- `region_id`, `region_name_snapshot`
- `district_id`, `district_name_snapshot`
- `subdistrict_id`, `subdistrict_name_snapshot`
- `report_date` (date, diisi server dari `(reported_at AT TIME ZONE 'Asia/Jakarta')::date`, tidak dipercaya dari client)
- `reported_at` (timestamptz)
- `submitted_at` (timestamptz, waktu server)
- `is_late_entry` (boolean, `true` bila `submitted_at - reported_at > interval '2 hours'`)
- `weather_condition_id` (nullable untuk jenis non-cuaca nanti; wajib terisi untuk laporan cuaca)
- `source_type`: `field_observation` atau `subdistrict_coordination`
- `photo_path` (unik, deterministik dari server: `{auth_user_id}/{client_report_id}.jpg`)
- `photo_source`: `camera` atau `gallery`
- `photo_taken_at` (timestamptz nullable, dari EXIF galeri bila tersedia)
- `photo_sha256` (text)
- `photo_mime_type` (`image/jpeg`)
- `photo_size_bytes` (integer, ≤ 1 MB)
- `gps_latitude` (nullable, rentang -90 s.d. 90)
- `gps_longitude` (nullable, rentang -180 s.d. 180)
- `gps_accuracy_m` (nullable)
- `gps_captured_at` (nullable)
- `gps_status`: `captured`, `denied`, `unavailable`, `timeout`
- `status`: `submitted`, `corrected`, `voided`
- `corrected_by` (nullable), `corrected_at` (nullable)
- `voided_by` (nullable), `voided_at` (nullable), `void_reason` (nullable)
- `created_at`, `updated_at`

Catatan: kolom terpisah `report_time` **dihapus**; jam laporan diturunkan langsung dari `reported_at` dalam timezone `Asia/Jakarta` saat ditampilkan atau disinkronkan ke Sheets.

Constraint & index tambahan:
- Unik pada `(officer_id, client_report_id)`.
- Unik pada `photo_path`.
- Index pada `(report_date, subdistrict_id, reported_at DESC)` dan `(report_date, region_id)`.
- Check: `gps_latitude` dan `gps_longitude` harus sama-sama `NULL` atau sama-sama terisi dalam rentang valid.
- Check daftar nilai baku pada `source_type`, `photo_source`, `gps_status`, `status`.

#### `report_sync_jobs` (menggantikan `report_sync_logs`)
- `id`, `report_id`, `destination` (`google_drive` atau `google_sheets`)
- `status` (`pending`, `processing`, `synced`, `failed`)
- `attempt_count`, `next_retry_at`, `locked_at`
- `external_id` (misal `drive_file_id`), `external_url` (link Drive akses terbatas)
- `last_error`, `synced_at`, `created_at`, `updated_at`
- Constraint: unik pada `(report_id, destination)`; index pada `(status, next_retry_at)`.
- Job otomatis dibuat setelah laporan masuk, maupun saat koreksi/void. Job `google_sheets` menunggu `google_drive` berstatus `synced` agar `link_foto` tersedia.

#### `drive_folders` (cache folder Drive)
- `id`, `folder_key` (unik, contoh `2026/12/27/31.74`), `drive_folder_id`, `created_at`.
- Dipakai worker `sync-reports` untuk mencegah pembuatan folder tanggal/wilayah ganda saat eksekusi berulang atau paralel.

#### `audit_logs`
- `id`, `actor_officer_id`, `action`, `entity_type`, `entity_id`, `before_data` (jsonb), `after_data` (jsonb), `created_at`.

#### `app_config`
- `id` / `platform` (`android`, `ios`)
- `min_supported_version`
- `latest_version`
- `update_url`
- `maintenance_message` (nullable)
- `updated_at`
- Dapat dibaca saat aplikasi dibuka (termasuk pra-login untuk mencegah versi APK rusak lanjut berjalan), hanya dapat diubah oleh `super_admin` / service role.

### 9.2 Hak akses tabel & RPC

- Role `authenticated` **tidak boleh** `INSERT`, `UPDATE`, atau `DELETE` langsung ke tabel `reports`.
- Role `authenticated` **tidak boleh** `SELECT` bebas ke tabel `officers`, `officer_roles`, dan `officer_team_history`.
- Semua operasi inti melalui RPC `security definer` (`search_path` dikunci): `claim_officer_profile`, `get_my_profile`, `submit_report`, `get_today_reports`, dan `get_recap_status`.
- Master wilayah (`regions`, `districts`, `subdistricts`) dan `weather_conditions` boleh dibaca oleh user terautentikasi aktif.
- Jika kelak dibuat view pembantu, wajib memakai `security_invoker = true` dengan grant terbatas (bukan view publik yang melewati RLS).

### 9.3 Persiapan jenis laporan lain

Pola jangka panjang memakai `reports` untuk field umum dan tabel detail per jenis laporan (`fire_report_details`, `flood_report_details`, dll.). Untuk MVP cuaca, `weather_condition_id` tetap di `reports` dan dicatat sebagai ADR.

## 10. Google Sheets, Drive, dan dashboard

### 10.1 Pilihan `link_foto` dan mekanisme worker

- Pilihan final untuk pilot: **link file arsip Google Drive dengan akses terbatas** (tidak memakai signed URL sementara Supabase, dan rute dashboard web ditunda ke fase setelah dashboard web dibangun).
- Pekerja sinkronisasi: **Supabase Edge Function `sync-reports`** terjadwal setiap **2–5 menit** (menghindari batas tulis API Google Sheets bila 267 petugas submit berdekatan di jam yang sama).

Alur kerja `sync-reports`:
1. Mengambil batch job yang jatuh tempo dari `report_sync_jobs` dengan lock baris (`locked_at` / `FOR UPDATE SKIP LOCKED`) agar tidak diproses ganda.
2. Untuk job `google_drive`: mengambil atau membuat folder `Tahun/Bulan/Tanggal/Wilayah` memanfaatkan cache tabel `drive_folders`; mengecek apakah file dengan `report_id` sudah ada sebelum upload (nama file deterministik memuat `report_id`); mengunduh foto dari `report-photos` lalu upload ke Drive; menyimpan `drive_file_id` ke `external_id` dan link Drive ke `external_url`.
3. Untuk job `google_sheets` (hanya berjalan setelah job Drive untuk laporan yang sama berstatus `synced`): melakukan batch upsert baris `02_LAPORAN_LOG` berdasarkan `report_id`, lalu **membangun ulang sekali per kombinasi `(report_date, region_id)` yang terdampak** baris `03_REKAP_TERKINI` (di `DB Rekap Sistem` / `01_REKAP_TERKINI` di `Rekap Pimpinan`) dan `04_REKAP_HARIAN` (`02_REKAP_HARIAN`) langsung dari query database. Distribusi 7 cuaca dihitung dari snapshot terakhir setiap kelurahan.
4. Koreksi atau void laporan memicu ulang job sinkronisasi terkait.
5. Error dijadwalkan retry bertahap. Job `pending` lebih dari **15 menit** atau `failed` lebih dari **5 kali** memicu peringatan operasional ke admin.

### 10.2 Kredensial Google & catatan kuota Drive

- Simpan kredensial Google di Edge Function secrets (tidak masuk repo maupun aplikasi mobile). Folder Drive tidak dibuka publik; dibagikan hanya ke akun worker dan akun/grup pimpinan berwenang dengan scope API seminimal mungkin.
- **Catatan kuota penyimpanan:** Google Service Account tidak memiliki kuota penyimpanan My Drive pribadi yang normal. Sebelum membangun `sync-reports`, verifikasi jenis akun pemilik Drive:
  - Jika memakai **Google Workspace (Shared Drive dinas)**: gunakan Google Service Account yang diberi akses ke Shared Drive tersebut.
  - Jika memakai **akun Gmail pribadi khusus proyek (`@gmail.com`)**: gunakan kredensial **OAuth refresh token** milik akun khusus proyek tersebut (disimpan aman di Edge Function secrets) atau pindahkan penyimpanan ke Shared Drive Workspace agar upload tidak gagal karena error kuota.

### 10.3 Pembagian file dan tab Sheets

File 1 — **`DB Rekap Sistem`** (akses terbatas admin & sistem):
- `00_README`: tujuan, tanggal update terakhir, keterangan tiap tab, larangan edit manual.
- `01_MASTER_WILAYAH`: `region_code, region_name, district_code, district_name, subdistrict_code, subdistrict_name`.
- `02_LAPORAN_LOG`: `report_id, tanggal_laporan, jam_laporan, waktu_submit, is_late_entry, wilayah, kecamatan, kelurahan, cuaca, sumber_laporan, sumber_foto, pic, regu, link_foto, status` (**tanpa** kolom GPS, email, maupun nomor HP).
- `03_REKAP_TERKINI`: kunci `(tanggal, subdistrict_code)` — `tanggal, wilayah, kecamatan, kelurahan, cuaca_terakhir, jam_terakhir, pic, regu, sumber_laporan, link_foto, status_lapor`.
- `04_REKAP_HARIAN`: kunci `(tanggal, region_code)` — `tanggal, wilayah, total_kelurahan, sudah_lapor, belum_lapor, cerah, cerah_berawan, mendung_berawan, gerimis_hujan_ringan, hujan_sedang, hujan_lebat, angin_kencang`.
- `05_SYNC_LOG`: ringkasan operasional saja (sumber kebenaran status tetap tabel `report_sync_jobs`).

File 2 — **`Rekap Pimpinan`** (bersih, view-only untuk pimpinan):
- `00_README`
- `01_REKAP_TERKINI`
- `02_REKAP_HARIAN`

Aturan tambahan:
- **GPS, email, dan nomor HP tidak pernah ditulis ke Sheets.**
- File log diarsipkan per tahun agar jumlah baris tidak membebani performa Sheets.

### 10.4 Struktur Drive

```text
TRC BPBD Laporan/
  2026/
    12/
      27/
        Jakarta Selatan/
          Cilandak_Cilandak-Barat_1030_report-id.jpg
```

Folder tidak dibuka publik. Retensi file Drive ditentukan sebelum rollout penuh.

### 10.5 Dashboard

- Fase cepat: Looker Studio membaca `01_REKAP_TERKINI` dan `02_REKAP_HARIAN` (scorecard sudah lapor dari 267, bar chart 7 kondisi cuaca dari snapshot terakhir, tabel per wilayah, filter tanggal & wilayah).
- Fase berikutnya: dashboard web terpisah membaca Supabase langsung (peta kelurahan, foto signed URL langsung, export Excel/PDF bersih).

## 11. GPS dan baterai

- Tidak ada tracker atau background location.
- Izin lokasi diminta sekali saat pertama dibutuhkan dengan penjelasan singkat.
- GPS perangkat dari `expo-location` diambil **secara paralel** (timeout 5 detik), tidak memblokir pilihan form maupun proses kompresi foto.
- Koordinat diberi label eksplisit sebagai **lokasi perangkat pelapor**, bukan otomatis lokasi objek foto.
- Jika foto berasal dari galeri, aplikasi boleh membaca `photo_taken_at` dari EXIF sebelum kompresi (bila tersedia); **koordinat EXIF foto galeri tidak dipakai sebagai GPS laporan pada MVP** agar tidak mencampur lokasi perangkat dengan lokasi foto kiriman.
- File foto hasil kompresi dibersihkan dari seluruh metadata EXIF.
- Jika izin ditolak atau GPS gagal, laporan tetap bisa submit dengan `gps_status` yang jelas (`denied`, `unavailable`, `timeout`).
- Akses koordinat dibatasi ketat di RPC `get_today_reports`: `officer` biasa tidak menerima GPS; `region_admin` dan `danton` hanya menerima GPS untuk laporan di wilayah peran mereka; `super_admin` dapat melihat semua wilayah.

## 12. Workflow AI dan biaya

Kondisi saat ini: Windows + VS Code, tanpa OpenRouter, Cline, maupun kewajiban langganan GitHub Copilot Pro.

### 12.1 Workflow utama ($0 biaya tambahan)

Kolaborasi langsung terstruktur bersama **Gemini** ($0 biaya tambahan di atas waktu kerja pemilik proyek, kuota layanan, dan biaya infrastruktur/produksi mendatang):

- **Trade-off jujur:** hemat biaya di awal, tetapi pemilik proyek tetap menyalin kode, menjaga sinkronisasi versi file, dan menjalankan perintah secara manual.
- **Aturan sesi agar tidak salah versi:** setiap sesi baru wajib melampirkan blueprint terbaru beserta file relevan (atau arsip repo) dan menyebut versi/commit yang sedang dibahas.
- **Format output kode:** untuk file baru, Gemini memberikan isi file utuh; untuk perubahan file lama, berikan patch/diff kecil agar edit manual tidak tertimpa.
- **Verifikasi:** pemilik proyek menjalankan typecheck, lint, dan test di terminal VS Code, lalu menempel log error apa adanya bila gagal.
- `AGENTS.md` berfungsi sebagai aturan untuk agent lokal (jika dipakai) sekaligus checklist aturan proyek saat bekerja via chat Gemini.

### 12.2 Cadangan opsional

- **Google Antigravity tier individu:** opsi cadangan/agent lokal bila kuotanya sedang tersedia (jangan diasumsikan selalu cukup untuk deadline ketat).
- Agent coding berbayar (seperti Copilot Pro) dicatat sebagai **keputusan biaya saat ini** yang boleh ditinjau ulang apabila workflow manual terasa terlalu lambat.

### 12.3 Contoh instruksi task (`T-009`)

```text
Konteks:
Blueprint v0.2.1, PRD.md, ARCHITECTURE.md, DESIGN.md, dan TASKS.md (commit/versi: ...).
Task saat ini hanya T-009.

Tujuan:
Buat form laporan cuaca (tanpa submit server) sesuai DESIGN.md.

Batasan:
- Jangan ubah skema database.
- Jangan tambah library baru tanpa alasan.
- 7 pilihan cuaca dan 2 pilihan sumber (Pemantauan Wilayah, Koordinasi Pihak Kelurahan) dari constants.
- Kamera dan galeri tersedia untuk kedua sumber laporan.
- Tombol dan radio card minimal 56dp, tanpa textbox.

Acceptance criteria:
- 7 pilihan cuaca tampil sebagai radio card.
- 2 pilihan sumber tampil.
- Tombol kirim nonaktif sebelum cuaca, sumber, dan foto dipilih.
- Typecheck dan test lulus.

Output yang diharapkan:
- Untuk file baru: path + isi file utuh. Untuk file lama: diff/patch kecil.
- Perintah verifikasi di terminal.
- Tunggu konfirmasi & hasil test sebelum lanjut ke T-010.
```

## 13. File dan folder project (Flat Expo Repo)

Menggunakan struktur **flat Expo repo** agar Metro bundler di Windows stabil dan minim konflik sejak hari pertama.

```text
trc-bpbd-app/
  app/                      # Expo Router screens (tabs, auth, laporan, detail)
  src/
    components/             # UI component sesuai DESIGN.md
    constants/              # 7 cuaca, 2 sumber, rentang jam salam, token warna
    lib/                    # supabase, LargeSecureStore, sqlite outbox, compression, gps, sha256, share
    services/               # API/RPC layer & sync queue
    templates/              # generator template WhatsApp
    types/                  # TypeScript types
    validation/             # Zod schemas
  __tests__/                # unit test (template WA, timezone, normalisasi, validasi)
  scripts/
    import-officers.ts      # import master petugas + mode --dry-run (lokal admin)
  supabase/
    migrations/
    functions/
      sync-reports/         # Edge Function sinkronisasi Drive & Sheets
    seed.sql
  docs/
    PRD.md
    ARCHITECTURE.md
    DATA_MODEL.md
    API_CONTRACT.md
    DESIGN.md
    ROADMAP.md
    DECISIONS.md
    TEST_PLAN.md
    OPERATIONS.md
  assets/
    master-wilayah.csv
    master-petugas-template.csv
  AGENTS.md
  TASKS.md
  README.md
  .env.example
  .gitignore
```

### 13.1 Isi `AGENTS.md` minimal

- Baca `PRD.md`, `ARCHITECTURE.md`, `DESIGN.md`, dan `TASKS.md` sebelum mengubah code.
- Jangan mengubah scope tanpa mencatat keputusan di `DECISIONS.md`.
- Jangan menaruh secret, service role key, atau CSV petugas asli di repo/code.
- Jangan insert/update/delete langsung ke tabel `reports`; wajib lewat RPC `submit_report`.
- Jangan memakai textbox untuk form cuaca; kamera dan galeri boleh untuk kedua sumber.
- Semua teks UI Bahasa Indonesia; timezone selalu `Asia/Jakarta`.
- Touch target minimal 48dp (aksi utama 56dp).
- Jalankan typecheck dan test setelah perubahan.
- Jangan commit tanpa persetujuan pemilik project.

## 14. Software yang disiapkan di Windows

- VS Code, Git for Windows, Node.js LTS + `npm`.
- Android Studio untuk SDK & emulator (opsional bila langsung pakai HP fisik).
- JDK sesuai kebutuhan React Native / Android Studio (bila build lokal).
- Expo CLI & EAS CLI via `npx` (atau install global EAS CLI untuk development build & APK pilot).
- Supabase CLI.
- Browser untuk Figma, Google Stitch, Supabase, GitHub, dan Google Cloud Console.
- HP Android fisik untuk tes kamera, galeri, GPS, offline, share WA, dan layar basah.
- Aplikasi spreadsheet untuk validasi master data CSV.

Docker tidak wajib untuk MVP. iPhone fisik / TestFlight ditunda ke tahap setelah pilot Android APK.

## 15. Akun dan checklist OAuth yang disiapkan

### 15.1 Akun

- GitHub (repo private).
- Expo dan EAS.
- Supabase.
- Google Cloud project khusus project (untuk OAuth Google Sign-In dan API Drive/Sheets).
- Akun Google pemilik Sheets & Drive (idealnya akun dinas Google Workspace Shared Drive atau akun Google khusus proyek, bukan akun pribadi yang rawan hilang akses).
- Figma, Google Stitch, Looker Studio.
- **Tahap lanjut (setelah pilot Android APK):** Google Play Console (sekali bayar) dan Apple Developer Program (tahunan).

Semua akun penting dicatat pemilik dan pemulihan aksesnya di `OPERATIONS.md` tanpa menulis password atau secret.

### 15.2 Checklist OAuth Google Sign-In native

- Package name Android dan bundle identifier iOS **dikunci sejak awal** (walaupun pilot fokus Android).
- Google Cloud project khusus proyek.
- OAuth **Web Client ID** (dipakai Supabase Auth & konfigurasi `@react-native-google-signin/google-signin`).
- OAuth **Android Client ID** dengan package name dan **SHA-1 dari keystore EAS** yang benar.
- OAuth **iOS Client ID** dan reversed client ID untuk bundle iOS.
- Ikuti dokumentasi versi library terpasang terkait **nonce**; jangan mematikan pemeriksaan keamanan nonce tanpa catatan keputusan di `DECISIONS.md`.
- Setiap perubahan konfigurasi OAuth native mengharuskan **EAS Development Build baru**.

## 16. Git dan GitHub

- Repo private, branch `main` (stabil), `dev` (integrasi), `feat/...` atau `fix/...` per task.
- Commit kecil dan deskriptif, tag versi rilis (contoh `v0.1.0-pilot`).
- `.env` tidak masuk Git; `.env.example` hanya berisi nama variabel.
- Service role key, kredensial Google Drive/Sheets, private key, dan token tidak pernah masuk aplikasi mobile maupun repo.
- Master petugas asli (email & nomor HP) tidak disimpan di Git; repo hanya menyimpan `master-petugas-template.csv`.

## 17. API / RPC contract

### 17.1 `claim_officer_profile` (RPC)

Dipanggil setelah Google Sign-In native dan `signInWithIdToken` berhasil:
- Mengambil `auth.uid()`, email, dan status verifikasi email langsung dari JWT (bukan parameter client).
- Menormalisasi email ke huruf kecil, lalu mencari baris `officers`.
- Jika tidak ada: error `OFFICER_NOT_WHITELISTED` → aplikasi sign out & tampilkan kontak admin.
- Jika `is_active = false`: error `OFFICER_INACTIVE`.
- Jika `auth_user_id` masih `NULL`: tautkan ke `auth.uid()` dan catat di `audit_logs`.
- Jika `auth_user_id` sudah sama: kembalikan profil.
- Jika `auth_user_id` sudah terisi akun lain: error `OFFICER_ALREADY_LINKED`.
- Output: nama, daftar peran + wilayah peran, regu aktif, wilayah, kecamatan, kelurahan, status aktif.

### 17.2 `get_my_profile` (RPC)

Mengembalikan profil aktif pemanggil berdasarkan `auth.uid()`.

### 17.3 `submit_report` (RPC `security definer`)

Request:

```json
{
  "client_report_id": "uuid-dari-hp",
  "report_type": "weather",
  "reported_at": "2026-11-26T10:30:00+07:00",
  "weather_condition_code": "light_rain",
  "source_type": "field_observation",
  "photo_source": "camera",
  "photo_taken_at": "2026-11-26T10:29:40+07:00",
  "photo_sha256": "hash-file-foto-terkompresi",
  "photo_size_bytes": 225000,
  "photo_mime_type": "image/jpeg",
  "gps": {
    "latitude": -6.2,
    "longitude": 106.8,
    "accuracy_m": 12,
    "status": "captured",
    "captured_at": "2026-11-26T10:29:45+07:00"
  }
}
```

Aturan wajib di server:
1. Identitas dari `auth.uid()`, tolak jika belum tertaut / nonaktif / tidak memiliki `subdistrict_id`.
2. Ambil nama PIC, regu aktif, wilayah, kecamatan, dan kelurahan dari data server (client tidak dipercaya).
3. Validasi `report_type` (`weather` pada MVP), `weather_condition_code` (7 kode baku), `source_type` (`field_observation` / `subdistrict_coordination`), `photo_source` (`camera` / `gallery`), dan batas `reported_at` (+5 menit masa depan, -12 jam mundur; `is_late_entry` bila >2 jam).
4. Turunkan `photo_path` di server: `{auth_user_id}/{client_report_id}.jpg` (client tidak mengirim `photo_path`).
5. Periksa objek foto benar-benar ada di bucket `report-photos`, ukuran ≤ 1 MB, dan metadata MIME `image/jpeg`. *(Catatan jujur: pemeriksaan metadata MIME bukan inspeksi magic-byte kriptografis, namun memadai sebagai perlindungan dasar bagi pengguna whitelist internal.)*
6. Isi `report_date` dari `(reported_at AT TIME ZONE 'Asia/Jakarta')::date` dan `submitted_at` dari waktu server.
7. Simpan snapshot nama PIC, regu, wilayah, kecamatan, dan kelurahan.
8. **Idempotency ter-normalisasi:** jika `(officer_id, client_report_id)` sudah ada, bandingkan nilai ter-normalisasi (`reported_at` sebagai epoch/timestamptz, `weather_condition_code`, `source_type`, `photo_source`, `photo_sha256`, bukan string JSON mentah). Bila sama → kembalikan laporan lama sebagai sukses; bila berbeda → error `CLIENT_REPORT_ID_CONFLICT`.
9. Buat job `report_sync_jobs` (`google_drive` & `google_sheets`).

Daftar error code minimal:
- `OFFICER_NOT_LINKED`
- `OFFICER_INACTIVE`
- `OFFICER_HAS_NO_SUBDISTRICT`
- `INVALID_REPORT_TYPE`
- `INVALID_WEATHER_CONDITION`
- `INVALID_SOURCE_TYPE`
- `INVALID_PHOTO_SOURCE`
- `PHOTO_NOT_FOUND`
- `PHOTO_TOO_LARGE`
- `INVALID_PHOTO_MIME`
- `INVALID_REPORTED_AT`
- `CLIENT_REPORT_ID_CONFLICT`

Response sukses:

```json
{
  "report_id": "uuid-server",
  "status": "submitted",
  "is_late_entry": false,
  "submitted_at": "2026-11-26T10:31:05+07:00"
}
```

### 17.4 `get_today_reports` (RPC)

Parameter: `p_report_date` (default hari ini `Asia/Jakarta`), `p_region_id`, `p_district_id`, `p_search` (kelurahan, kecamatan, nama PIC), `p_sort`, `p_cursor_reported_at`, `p_cursor_id`, `p_limit`.

Aturan:
- Hanya petugas aktif; terbuka lintas wilayah.
- Laporan `voided` tidak ditampilkan secara default.
- Tidak pernah mengembalikan `email` atau `phone`.
- Mengembalikan `photo_path` (aplikasi membuat signed URL batch berumur pendek dan me-refresh saat kedaluwarsa).
- GPS hanya dikembalikan untuk `super_admin`, atau `region_admin`/`danton` pada wilayah tugas perannya. `officer` biasa tidak menerima GPS.
- Pagination memakai cursor stabil `(reported_at, id)`.

### 17.5 `get_recap_status` (RPC)

Parameter: `p_report_date` (`Asia/Jakarta`) dan `p_region_id` (opsional).
Output: total kelurahan, sudah lapor, belum lapor, distribusi 7 kondisi cuaca (dihitung dari **snapshot terakhir** per kelurahan pada tanggal tersebut), dan daftar kelurahan yang belum lapor.

## 18. Security, Storage, dan SOP Admin

### 18.1 Policy Storage `report-photos`

Bucket privat, batas file 1 MB, hanya `image/jpeg`, path `{auth_user_id}/{client_report_id}.jpg`.

- **Insert:** petugas aktif hanya boleh upload ke folder pertamanya (`auth.uid()`).
- **Select:** petugas aktif boleh membaca foto laporan untuk kebutuhan feed lintas wilayah (keputusan sadar).
- **Update:** pemilik hanya boleh menimpa foto draft miliknya sendiri. Jika sudah ada baris `reports` berstatus `submitted`, `corrected`, atau `voided` dengan `photo_path` tersebut, update **ditolak**.
- **Delete:** client tidak boleh delete. Pembersihan hanya lewat job worker/admin.

Catatan orphan file:
- Path deterministik dan `upsert: true` mencegah file **dobel**, tetapi **tidak** menjamin nol orphan file (misal upload sukses namun laporan tidak pernah di-submit).
- Job pembersihan berkala (`T-023`) mendeteksi objek Storage berumur >30 hari yang tidak dirujuk tabel `reports`, mencatat ke log admin, dan hanya menghapus otomatis setelah masa retensi orphan disetujui.

### 18.2 Penyimpanan sesi & perlindungan data

- `LargeSecureStore`: kunci AES disimpan di Expo Secure Store, ciphertext sesi di AsyncStorage (menghindari batas ~2048 byte Secure Store).
- RLS aktif di semua tabel publik; tanpa akses mutasi langsung ke `reports` maupun baca bebas ke `officers`/`officer_roles`/`officer_team_history`.
- Secret (service role, kredensial Google Drive/Sheets) hanya di Edge Function secrets / mesin admin / EAS secrets.
- Audit log untuk semua perubahan master data, peran, regu, ganti email, koreksi laporan, dan void laporan.
- Backup database berkala dan uji restore (`T-022`) sebelum pilot.

### 18.3 SOP admin pilot (tanpa UI admin di MVP)

Seluruh aksi administratif dijalankan melalui script lokal (`scripts/import-officers.ts` mode `--dry-run` dulu) atau query transaksi terkontrol di komputer admin (service role key tidak pernah masuk repo/aplikasi):

- **Tambah petugas / rollout:** validasi CSV (email unik & valid, kode wilayah/kecamatan/kelurahan cocok, satu kelurahan satu PIC aktif, peran `region_admin`/`danton` wajib berpasangan dengan `officer` dan `region_id` sama dengan wilayah kelurahan tugas, regu `A`/`B`/`C`/`none`, tanggal efektif terisi). Pemeriksaan **dua orang** untuk import rollout penuh.
- **Nonaktifkan petugas:** set `is_active = false` + catat `audit_logs`.
- **Ganti email petugas:** verifikasi email baru → dalam satu transaksi ubah email whitelist (lowercase), kosongkan `auth_user_id` lama, catat `audit_logs` → petugas login ulang untuk claim.
- **Pindah regu:** tutup `effective_to` riwayat lama, buka riwayat baru, catat `audit_logs` dalam satu transaksi.
- **Koreksi / void laporan:** isi `corrected_by`/`corrected_at` atau `voided_by`/`voided_at`/`void_reason`, catat `audit_logs`, dan buat ulang job `report_sync_jobs`.

## 19. Roadmap

### Fase 0: Persiapan
- Finalisasi Blueprint v0.2.1 (dokumen ini).
- Validasi master wilayah (kode resmi) & template CSV multi-role.
- Buat repo private (flat repo), dokumen proyek, dan `AGENTS.md` (`T-001`).
- Google Stitch → Figma → `DESIGN.md` (`T-002`) → pasang antislop.
- Siapkan akun GitHub, Expo/EAS, Supabase, Google Cloud (OAuth + cek jenis Drive: Workspace Shared Drive vs Gmail pribadi).

### Fase 1: Fondasi aplikasi & keamanan
- Scaffold Expo TypeScript flat repo, navigasi 3 tab, `expo-dev-client` (`T-003`), design token & komponen (`T-004`).
- Migration SQL lengkap: master data, petugas, peran + trigger lintas tabel, riwayat regu, laporan, `report_sync_jobs`, `drive_folders`, `app_config`, RPC (`claim_officer_profile`, `get_my_profile`, `submit_report`, `get_today_reports`, `get_recap_status`), RLS, dan policy Storage (`T-005`).
- Seed 6 wilayah, 44 kecamatan, 267 kelurahan (kode resmi), 7 kondisi cuaca (`T-006`).
- Login Google native, `claim_officer_profile`, `LargeSecureStore`, checklist OAuth, dan EAS Development Build (`T-007`), halaman profil terkunci (`T-008`).

### Fase 2: Form dan offline (prioritas uji mobile solo)
- Form cuaca (`T-009`), kamera/galeri fleksibel + EXIF `photo_taken_at` + GPS paralel + kompresi 1080–1280 px (`T-010`).
- SQLite `report_outbox` draft-first (`T-011`), RPC `submit_report` (`T-012`), upload foto `{auth_user_id}/{client_report_id}.jpg` & kunci overwrite (`T-013`).

### Fase 3: Laporan hari ini dan WhatsApp
- Tab Laporan Hari Ini lintas wilayah + cursor pagination + signed URL batch + pembatasan GPS wilayah (`T-014`).
- Detail laporan, generator template WA (+ unit test 4 rentang jam & 7 cuaca), share teks dan foto (`T-015`).

### Fase 4: Sinkronisasi Drive/Sheets & dashboard
- Edge Function `sync-reports` (batching 2–5 menit, `drive_folders` cache, Drive dulu lalu Sheets tanpa GPS/email/HP) (`T-016`).
- Rekap terkini, rekap harian, `Rekap Pimpinan`, dan Looker Studio (`T-017`).

### Fase 5: Kesiapan operasional & pilot Android APK
- Test menyeluruh (`T-018`).
- Script `import-officers.ts --dry-run` + SOP admin pilot (`T-021`).
- Cek versi minimum (`app_config`), monitoring job macet/gagal, backup & uji restore (`T-022`).
- Job pembersihan orphan Storage (`T-023` — dijalankan sebelum rollout penuh, **tidak menghambat** smoke test mobile awal).
- Build **Android APK internal** via EAS preview build (`T-019`) dan pilot di satu wilayah/beberapa kecamatan (setelah pertanyaan pemblokir pilot terjawab).

### Fase 6: Rollout 267 kelurahan dan iOS
- Import master petugas final (verifikasi dua orang).
- Upgrade Supabase Pro sesuai kebutuhan storage & retensi foto.
- Aktifkan Apple Developer & TestFlight iOS (`T-020`) serta Play Store sesuai keputusan distribusi.

### Fase 7: Jenis laporan berikutnya
- Pilih satu jenis laporan berikutnya, pisahkan tabel detail, form schema, template WA, dan rekapnya.

## 20. Backlog task

1. `T-001`: Buat repo datar, dokumen dasar, dan `AGENTS.md`.
2. `T-002`: Finalisasi `DESIGN.md` dari Figma.
3. `T-003`: Scaffold Expo TypeScript (flat repo), navigasi 3 tab, dan konfigurasi `expo-dev-client`.
4. `T-004`: Buat design token dan component tombol, radio card, kartu identitas, dan status badge.
5. `T-005`: Migration master data, petugas, peran (+ trigger lintas tabel wilayah), riwayat regu, laporan (tanpa `report_time`), `report_sync_jobs`, `drive_folders`, `app_config`, seluruh RPC (`security definer`), RLS, dan policy Storage.
6. `T-006`: Seed 6 wilayah, 44 kecamatan, 267 kelurahan (kode resmi), dan 7 kondisi cuaca.
7. `T-007`: Login Google native (`signInWithIdToken`), `claim_officer_profile`, `LargeSecureStore`, checklist OAuth, dan EAS Development Build.
8. `T-008`: Halaman profil terkunci (`get_my_profile`).
9. `T-009`: Form cuaca tanpa submit server (7 opsi cuaca, 2 sumber terkunci, kamera/galeri fleksibel, tanpa textbox, ubah jam).
10. `T-010`: Kamera, galeri (EXIF `photo_taken_at` + peringatan non-pemblokir beda tanggal), GPS paralel non-EXIF, kompresi 1080–1280 px (bersih EXIF, 150–300 KB), salin ke folder persisten.
11. `T-011`: SQLite `report_outbox` lengkap (draft-first, state machine, single-flight lock, backoff + jitter, deteksi ganti `auth_user_id`, pembersihan lokal 7/30 hari).
12. `T-012`: RPC `submit_report` idempotent ter-normalisasi, aturan waktu `Asia/Jakarta`, dan error code.
13. `T-013`: Upload foto privat `{auth_user_id}/{client_report_id}.jpg`, kunci overwrite setelah `submitted`/`corrected`/`voided`, dan integrasi pemicu sinkronisasi lokal.
14. `T-014`: RPC `get_today_reports` (pagination cursor, signed URL batch, tanpa email/HP, pembatasan GPS per wilayah peran) & UI Tab Laporan Hari Ini.
15. `T-015`: Detail laporan, generator template WhatsApp (+ unit test 4 batas jam salam & 7 cuaca), share teks dan foto.
16. `T-016`: Edge Function `sync-reports` untuk Drive (cek akun Workspace vs Gmail, cache `drive_folders`) dan Sheets (batching 2–5 menit, tanpa GPS/email/HP).
17. `T-017`: Rekap terkini, rekap harian, file `Rekap Pimpinan`, dan Looker Studio.
18. `T-018`: Test offline, duplikasi, konflik ID, pendeteksian orphan, timezone dekat tengah malam, auth claim, RLS, Storage, dan sinkronisasi Sheets.
19. `T-019`: Build Android APK pilot (EAS preview build).
20. `T-020`: Evaluasi pilot → setup Apple Developer & Build iOS TestFlight.
21. `T-021`: Script import master petugas (`scripts/import-officers.ts`) mode dry-run dan SOP admin pilot.
22. `T-022`: Pemeriksaan versi minimum (`app_config`), monitoring error/job macet, backup, dan uji restore sebelum pilot.
23. `T-023`: Job pembersihan orphan Storage (>30 hari tak dirujuk) dan laporan hasil pembersihan.

Urutan gerbang kerja:
- `T-001` s.d. `T-004` boleh langsung jalan.
- `T-005`, `T-007`, `T-012`, dan `T-013` terbuka untuk dikerjakan karena aturan v0.2.1 sudah terkunci.
- Untuk efisiensi solo, selesaikan dulu alur mobile inti (`T-005` s.d. `T-015`) sebelum menyalakan penuh `T-016` dan `T-023`.
- Pilot (`T-019`) hanya jalan setelah pertanyaan pending yang memengaruhi pilot (bagian 26) dijawab.

## 21. Test plan

### Auth dan akun
- Email whitelist login pertama berhasil menautkan `auth_user_id` dan tercatat di `audit_logs`.
- Email tidak terdaftar ditolak (`OFFICER_NOT_WHITELISTED`) dan aplikasi sign out.
- Email whitelist yang sudah tertaut ke akun Google lain ditolak (`OFFICER_ALREADY_LINKED`).
- Petugas nonaktif tidak bisa claim profil dan tidak bisa submit (`OFFICER_INACTIVE`).
- Ganti email lewat SOP admin berhasil, tercatat di `audit_logs`, dan outbox offline tertunda mendeteksi perubahan `auth_user_id`.
- Sesi (`LargeSecureStore`) tetap aktif setelah aplikasi ditutup penuh dan dibuka kembali; token refresh dan logout bekerja bersih.

### Submit, draft-first, dan offline
- Aplikasi dimatikan setelah foto dipilih → draft tetap ada di SQLite dan file persisten saat dibuka lagi.
- Aplikasi dimatikan setelah foto terunggah tetapi sebelum RPC `submit_report` selesai → retry tidak membuat laporan ganda maupun file ganda.
- Tombol kirim ditekan berkali-kali → hanya satu laporan masuk.
- Beberapa laporan antre terkirim berurutan tanpa saling menimpa.
- Retry dengan perbedaan format timestamp (`+07:00` vs `Z`) dianggap idempotent sukses; pemakaian ulang `client_report_id` dengan isi berbeda ditolak (`CLIENT_REPORT_ID_CONFLICT`).
- Laporan `23.50 WIB` yang baru disubmit `00.10 WIB` masuk `report_date` hari sebelumnya; selisih >2 jam ditandai `is_late_entry = true`.
- Waktu perangkat >5 menit di masa depan atau >12 jam di masa lalu ditolak (`INVALID_REPORTED_AT`).
- Petugas dinonaktifkan saat laporan masih antre → error permanen (`failed_permanent`), data lokal tidak dihapus, teks WA tetap bisa dibagikan manual.
- Foto draft boleh diganti; foto laporan `submitted`/`corrected`/`voided` tidak boleh ditimpa.
- Kamera & galeri berjalan untuk **kedua** sumber laporan; foto galeri tanggal lama memunculkan peringatan non-pemblokir; EXIF terhapus dari hasil kompresi; GPS diberi label lokasi perangkat pelapor.
- Tidak ada file dobel di Storage; objek orphan >30 hari terdeteksi oleh job pembersihan (`T-023`).
- Share WhatsApp cocok 100% dengan 4 batas jam salam (`03.59/04.00`, `10.59/11.00`, `14.59/15.00`, `17.59/18.00`) dan 7 kode cuaca.

### Security dan privasi
- User aplikasi tidak bisa insert/update/delete langsung ke `reports` maupun membaca bebas `officers`/`officer_roles`/`officer_team_history`.
- User tidak bisa membaca email dan nomor HP petugas lain.
- `officer` biasa tidak menerima GPS dari `get_today_reports`.
- `region_admin` dan `danton` hanya menerima GPS dari laporan di wilayah tugas perannya (bukan wilayah lain).
- Petugas tidak bisa upload ke folder `{auth_user_id}` user lain.
- Signed URL foto kedaluwarsa tidak bisa dibuka lagi; refresh URL batch di aplikasi bekerja.
- Trigger/import menolak `region_admin`/`danton` yang wilayah perannya tidak cocok dengan wilayah kelurahan tugas atau tidak memiliki `subdistrict_id`.
- Secret service account/OAuth Drive dan service role tidak ada di bundle aplikasi maupun repo.

### Sheets dan Drive
- Retry job Drive tidak membuat file maupun folder dobel (`drive_folders` cache + cek `report_id`).
- Retry job Sheets tidak membuat baris log dobel.
- Link foto di Sheets tetap bisa dibuka akun berwenang setelah beberapa hari dan ditolak untuk akun tak berwenang.
- `03_REKAP_TERKINI` dan `04_REKAP_HARIAN` hanya memakai snapshot terakhir per kelurahan.
- Koreksi dan void laporan memperbarui log dan rekap.
- GPS, email, dan nomor HP tidak pernah muncul di Sheets.

### Operasional & perangkat lapangan
- Import CSV `--dry-run` mendeteksi email dobel, kode wilayah salah, wilayah peran tidak cocok, dan kelurahan dengan dua PIC aktif.
- Aplikasi di bawah `min_supported_version` diminta update.
- Backup database berhasil direstore ke project uji.
- Job sinkronisasi macet (>15 menit) atau gagal (>5 kali) terdeteksi admin.
- Uji HP Android kelas bawah/RAM kecil, layar basah, font diperbesar, sinyal putus-nyambung, dan izin kamera/galeri/lokasi ditolak.

## 22. Biaya yang perlu disiapkan

Harga dapat berubah, cek ulang sebelum membayar.

| Item | Perkiraan | Tahap |
| --- | --- | --- |
| Gemini (kolaborasi coding utama) | $0 biaya tambahan | Sekarang (bukan $0 total; waktu kerja, kuota, dan biaya infra tetap ada) |
| Google Antigravity individu (opsional) | $0 (jika kuota tersedia) | Cadangan opsional |
| Supabase Free | $0 | Development & pilot kecil (storage 1 GB) |
| EAS Build Free tier | $0 (kuota gratis) | Development build & Android APK pilot |
| Supabase Pro | Mulai ~$25/bln | Rollout penuh / storage >1 GB |
| Google Play Console | Sekali bayar | Tahap lanjut (jika distribusi via Play Store) |
| Apple Developer Program | Tahunan | Tahap lanjut (setelah pilot Android APK selesai) |
| Domain dashboard | Tahunan | Opsional (bisa subdomain instansi) |

## 23. Data yang harus disiapkan

- Daftar resmi 6 wilayah, 44 kecamatan, 267 kelurahan beserta **kode resmi**.
- Daftar 267 PIC sesuai format CSV multi-role baru (admin wilayah & danton wajib berpasangan dengan `officer` dan `subdistrict_id` tugasnya).
- Aturan pindah regu dan persetujuannya.
- Jam wajib laporan dan berapa kali laporan cuaca per hari.
- Redaksi final 7 label cuaca WA bila berbeda dari default.
- Standar isi foto bukti dan kebijakan foto galeri hari sebelumnya (peringatan saja atau dibatasi).
- Konfirmasi aturan batas waktu default sementara (+5 menit masa depan, -12 jam mundur, >2 jam `is_late_entry`).
- Pemilik akun Google (dan kepastian Workspace Shared Drive vs Gmail pribadi khusus proyek), Supabase, Expo, dan GitHub.
- Format PDF rekap pimpinan & kanal alert operasional job gagal.
- Retensi foto (Storage & Drive), laporan, dan orphan file.
- Daftar HP Android terlemah petugas untuk standar uji & perkiraan jumlah pengguna iPhone.

Template CSV master petugas (kode pada contoh hanya ilustrasi format; seed final wajib memakai kode resmi):

```csv
full_name,email,phone,roles,role_region_code,region_code,district_code,subdistrict_code,team,team_effective_from,is_active
Diki,contoh.diki@gmail.com,,officer,,31.71,31.71.06,31.71.06.1001,A,2026-12-27,true
Contoh Admin,contoh.admin@gmail.com,,officer;region_admin,31.71,31.71,31.71.01,31.71.01.1001,B,2026-12-27,true
Contoh Danton,contoh.danton@gmail.com,,officer;danton,31.71,31.71,31.71.02,31.71.02.1002,none,2026-12-27,true
```

## 24. Risiko dan mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Submit massal di jam yang sama | Antrean API Sheets / folder Drive dobel | Database Postgres terpisah, batching `sync-reports` tiap 2–5 menit, rebuild per `(date, region)`, cache `drive_folders` |
| Error kuota Google Service Account pada Drive pribadi | Upload arsip foto gagal | Verifikasi akun sejak awal: Shared Drive Workspace untuk Service Account, atau OAuth refresh token untuk Gmail khusus proyek |
| Foto terlalu besar / orphan file | Storage 1 GB cepat penuh | Resize 1080–1280 px (150–300 KB), kunci overwrite setelah `submitted`, job deteksi/pembersihan orphan (`T-023`) |
| Draft hilang / cache OS terhapus saat offline | Laporan gagal terkirim | Salin ke `documentDirectory/reports/` + simpan SQLite `report_outbox` sebelum jaringan |
| Sesi Supabase terpotong batas Secure Store (~2048 byte) | Login sering lepas | Pola `LargeSecureStore` (AES key di Secure Store, ciphertext di AsyncStorage) |
| Salah tanggal dekat tengah malam / konflik retry | Rekap meleset / gagal palsu | `report_date` server `Asia/Jakarta`, default mundur 12 jam, perbandingan payload idempotent ter-normalisasi |
| Ganti email saat ada outbox offline tertunda | Gagal prefix RLS saat upload | Deteksi perubahan `auth_user_id` di outbox sebelum upload |
| Kebocoran kontak/GPS lintas wilayah | Risiko privasi petugas | RPC `get_today_reports` tanpa email/HP; GPS dibatasi ke wilayah peran; tanpa GPS di Sheets |
| Konflik monorepo di Windows / beban solo | Setup lambat | Flat Expo repo (`npm`); selesaikan mobile inti dulu sebelum worker penuh & `T-023` |

## 25. Keputusan FAQ (sudah terkunci)

1. Offline: draft-first di SQLite `report_outbox` + file lokal persisten.
2. Foto: wajib, kompresi 1080–1280 px (150–300 KB, bersih EXIF), path `{auth_user_id}/{client_report_id}.jpg`, kunci overwrite setelah `submitted`.
3. Sumber foto: **fleksibel** — kamera dan galeri sama-sama diizinkan untuk `Pemantauan Wilayah` maupun `Koordinasi Pihak Kelurahan` (`photo_source` dan `photo_taken_at` tetap dicatat).
4. Submit & baca data: melalui Postgres RPC (`submit_report`, `claim_officer_profile`, `get_my_profile`, `get_today_reports`, `get_recap_status`), bukan insert/select bebas ke tabel inti.
5. Admin wilayah & Danton: **dikunci sebagai PIC kelurahan** (wajib peran ganda bersama `officer` dan `subdistrict_id` pada wilayah tugasnya; tidak lagi diperdebatkan).
6. Tab Laporan Hari Ini: lintas seluruh wilayah bagi petugas aktif (tanpa `email`/`phone`; GPS hanya untuk `super_admin` dan `region_admin`/`danton` pada wilayah tugas perannya).
7. Pindah regu: riwayat `officer_team_history` non-overlap, perubahan transaksional + audit log.
8. GPS: paralel 5 detik (`expo-location`), diberi label lokasi perangkat pelapor, tidak memakai koordinat EXIF galeri di MVP.
9. Pilihan cuaca: 7 opsi baku, mapping 1-ke-1 ke label WA.
10. Label sumber laporan kedua: **Koordinasi Pihak Kelurahan**.
11. Rentang jam salam WA (`Asia/Jakarta`): Pagi `04.00–10.59`, Siang `11.00–14.59`, Sore `15.00–17.59`, Malam `18.00–03.59` WIB.
12. Update cuaca: snapshot baru, rekap terkini mengambil laporan terakhir.
13. Sheets & Drive: `sync-reports` (Edge Function) sebagai worker utama; `link_foto` pilot = **link arsip Drive akses terbatas**; tanpa GPS/email/HP di Sheets.
14. Workflow AI & rilis awal: dipandu Gemini ($0 biaya tambahan saat ini), flat Expo repo (`npm`), `expo-dev-client`, `LargeSecureStore`, pilot **Android APK internal** sebelum iOS.
15. Antislop: filter audit setelah `DESIGN.md`.

## 26. Pertanyaan yang masih harus dijawab sebelum pilot

*(Tidak menghalangi `T-001` s.d. `T-004` maupun fondasi desain, tetapi wajib dijawab sebelum pilot `T-019`.)*

1. Laporan cuaca wajib berapa kali sehari dan pada jam berapa saja?
2. Apakah aturan waktu **default sementara** (maksimal +5 menit masa depan, maksimal -12 jam mundur, `is_late_entry = true` jika selisih >2 jam) sudah cocok?
3. Apakah foto galeri dari hari sebelumnya cukup diberi **peringatan non-pemblokir** (default sementara), atau perlu dibatasi?
4. Apakah redaksi 7 mapping `label_report` WhatsApp default sudah sesuai format resmi?
5. Standar isi foto bukti (langit, jalan, genangan, atau bebas sesuai lokasi)?
6. Siapa pemilik jangka panjang akun Google (termasuk kepastian **Google Workspace Shared Drive** vs **Gmail pribadi khusus proyek**), Supabase, Expo, dan GitHub?
7. Anggaran produksi bulanan (termasuk kesiapan upgrade Supabase Pro saat storage >1 GB)?
8. Retensi foto (Storage & Drive), laporan di database, dan masa retensi orphan file (default sementara deteksi >30 hari)?
9. Kanal alert operasional bila job sinkronisasi gagal >5 kali atau pending >15 menit?
10. Perkiraan jumlah petugas pengguna iPhone (untuk prioritas TestFlight)?
11. Format PDF rekap pimpinan (dan apakah export PDF dibuat lewat Apps Script atau dashboard web nanti)?
12. Jalur distribusi Android setelah pilot (Play Store, APK internal, atau keduanya)?

## 27. Langkah berikutnya

1. Simpan Blueprint v0.2.1 ini sebagai acuan tunggal.
2. Masuk **Tahap 1 (`T-001`)**: cek environment Windows (Node.js LTS, Git, VS Code) → buat folder `trc-bpbd-app` (flat repo) → buat `AGENTS.md`, `TASKS.md`, `DECISIONS.md`, `.env.example`, dan `.gitignore`.
3. Lanjutkan `T-002` (Google Stitch → Figma → `DESIGN.md`), `T-003` (scaffold Expo + `expo-dev-client`), dan `T-004` (design token & komponen).
4. Setelah itu masuk `T-005` s.d. `T-015` (database, RPC, login `LargeSecureStore`, draft-first offline, feed, WhatsApp), baru `T-016` s.d. `T-023` dan pilot `T-019`.

## Lampiran A: Ringkasan kebutuhan awal

Aplikasi smartphone multiplatform Android dan iOS untuk input laporan TRC BPBD DKI Jakarta. Awalnya laporan cuaca, kemudian dikembangkan ke kebakaran, banjir, genangan, pohon tumbang, longsor, tanggul jebol, gempa bumi, logistik, dan lain-lain. Input minim textbox karena mengetik saat hujan sulit; data wilayah berjenjang dan identitas otomatis dari login Google whitelist; foto wajib dengan penyimpanan terpisah; rekap ke Google Sheets/Looker Studio dan share WhatsApp sesuai template. Pemilik proyek memakai Windows dan VS Code, tanpa OpenRouter dan Cline.

## Lampiran B: Catatan perubahan v0.2 → v0.2.1 (27 Desember 2026)

- **Submit & keamanan database:** mengunci mutasi melalui Postgres RPC `submit_report` (`security definer`), menutup akses langsung `authenticated` ke tabel inti, menambah `claim_officer_profile`, `get_my_profile`, `get_today_reports`, dan `get_recap_status`, daftar error code, serta idempotency ter-normalisasi.
- **Sesi & OAuth:** menambahkan pola `LargeSecureStore` (AES key di Secure Store + ciphertext di AsyncStorage), checklist OAuth native, dan SOP ganti email (+ deteksi perubahan `auth_user_id` pada outbox offline).
- **Draft-first offline, GPS, & foto:** mengganti path Storage menjadi `{auth_user_id}/{client_report_id}.jpg` dengan kunci overwrite pasca-`submitted`; menghapus alasan keliru EXIF-GPS; GPS perangkat berjalan paralel non-pemblokir; mengunci kebijakan kamera & galeri **fleksibel** untuk kedua sumber laporan (dengan pencatatan `photo_source`/`photo_taken_at`); menambah skema lengkap `report_outbox`, retensi lokal 7/30 hari, dan koreksi klaim orphan file (`T-023`).
- **Peran & privasi:** mengunci **Admin wilayah dan Danton sebagai PIC kelurahan** (trigger lintas tabel wilayah peran + `subdistrict_id` wajib; `subdistrict_id` nullable khusus `super_admin`/pengelola teknis); membatasi GPS di RPC feed hanya pada wilayah peran Admin/Danton.
- **Timezone & waktu:** menghapus kolom duplikat `report_time`; mengganti batas edit jam dengan default sementara (+5 menit masa depan, -12 jam mundur, `is_late_entry > 2 jam`).
- **Template WA:** mengunci rentang salam `04.00–10.59` Pagi, `11.00–14.59` Siang, `15.00–17.59` Sore, `18.00–03.59` Malam WIB.
- **Drive & Sheets:** mengunci worker ke Edge Function `sync-reports` (batching 2–5 menit + cache `drive_folders`), mengganti `report_sync_logs` menjadi `report_sync_jobs`, mengunci `link_foto` pilot ke **arsip Google Drive akses terbatas**, menghapus GPS/email/HP dari Sheets, dan menambah catatan verifikasi kuota Google Service Account (Shared Drive vs OAuth Gmail khusus proyek).
- **Data, operasional, & backlog:** menambah `app_config`, CSV multi-role berkode resmi, `scripts/import-officers.ts` dry-run, SOP admin pilot, task `T-021`/`T-022`/`T-023`, urutan eksekusi solo, pembaruan test plan, serta menghapus detail saldo OpenRouter dan mempertegas biaya Gemini sebagai **$0 biaya tambahan**.