# DESIGN.md — Pedoman Visual & UI Lapangan TRC BPBD DKI Jakarta

Versi: 0.1 (Draft pra-Figma untuk `T-002`)
Acuan: `docs/BLUEPRINT_V0.2.1.md`

## 1. Tujuan Pengguna & Konteks Pemakaian

Aplikasi ini adalah **alat kerja operasional lapangan** untuk 267 PIC kelurahan TRC BPBD DKI Jakarta (termasuk Admin wilayah dan Danton yang merangkap PIC), bukan aplikasi promosi atau media sosial.

Kondisi penggunaan yang wajib diakomodasi:
- Di luar ruangan di bawah terik matahari (butuh kontras tinggi).
- Saat hujan dengan layar basah atau tangan basah/lembap (butuh target sentuh besar dan jarak longgar).
- HP Android kelas bawah dengan layar kecil atau font sistem diperbesar (layout tidak boleh pecah atau terpotong).
- Koneksi sinyal lemah atau offline (status antrean lokal harus tegas dan jujur).
- Form laporan cuaca **tanpa textbox** — mengutamakan pilihan kartu radio besar.

## 2. Token Warna

### 2.1 Warna Dasar & Aksi
| Token | Hex | Kegunaan | Catatan Kontras |
| --- | --- | --- | --- |
| `primary` | `#0B3A6E` | Header, tombol kirim, tab/border aktif | Teks putih `#FFFFFF` (~11.3:1) |
| `primaryPressed` | `#082B52` | State tekan tombol primary | Teks putih |
| `primaryTint` | `#E8F0FA` | Latar kartu/radio terpilih | Teks `#0B3A6E` |
| `accent` | `#C2410C` | Tombol utama **Buat Laporan Cuaca** (oranye keselamatan) | Teks putih `#FFFFFF` (~5.2:1) |
| `accentPressed` | `#9A3412` | State tekan tombol accent | Teks putih |
| `accentTint` | `#FFEDD5` | Banner peringatan ringan / status penting | Teks `#9A3412` |
| `background` | `#F4F6F9` | Latar layar utama | Kontras tegas dengan kartu putih |
| `surface` | `#FFFFFF` | Kartu, bottom nav, sheet | Border `border` |
| `surfaceLocked` | `#E9EEF5` | Kartu identitas terkunci (read-only) | Selalu disetai ikon gembok |
| `border` | `#CBD5E1` | Border kartu & tombol outlined | Minimal 1px (2px saat dipilih) |
| `text` | `#0F172A` | Teks utama, judul, nilai data | Kontras tinggi di atas putih/abu muda |
| `textMuted` | `#475569` | Label pendukung, metadata waktu | Tetap ≥4.5:1 |
| `whatsapp` | `#15803D` | Tombol Bagikan Teks ke WhatsApp (hijau kontras outdoor) | Teks putih `#FFFFFF` (~5.0:1; hindari `#25D366` karena kontras rendah) |
| `whatsappPressed` | `#166534` | State tekan tombol WhatsApp | Teks putih `#FFFFFF` |

### 2.2 Warna Status Sistem
| Token | Latar Tint | Border / Aksen | Teks | Penggunaan |
| --- | --- | --- | --- | --- |
| `success` | `#DCFCE7` | `#15803D` | `#14532D` | Terkirim, sudah lapor |
| `warning` | `#FEF3C7` | `#B45309` | `#78350F` | Antre offline, `is_late_entry`, peringatan foto galeri lama |
| `danger` | `#FEE2E2` | `#B91C1C` | `#7F1D1D` | Gagal permanen, akun ditolak/nonaktif |
| `info` | `#E0F2FE` | `#0369A1` | `#0C4A6E` | Sedang mengunggah / info netral |

### 2.3 Warna Pendukung 7 Kondisi Cuaca
Warna cuaca **tidak boleh** dipakai sendirian — wajib selalu disertai **ikon dan label teks**.

| Kode | Label Aplikasi | Latar Badge | Teks & Ikon | Border |
| --- | --- | --- | --- | --- |
| `clear` | Cerah | `#FEF9C3` | `#854D0E` | `#EAB308` |
| `partly_cloudy` | Cerah Berawan | `#F1F5F9` | `#334155` | `#94A3B8` |
| `cloudy` | Mendung atau Berawan | `#E2E8F0` | `#1E293B` | `#64748B` |
| `light_rain` | Gerimis atau Hujan Ringan | `#E0F2FE` | `#075985` | `#38BDF8` |
| `moderate_rain` | Hujan Sedang | `#DBEAFE` | `#1E40AF` | `#3B82F6` |
| `heavy_rain` | Hujan Lebat atau Deras | `#CBD5E1` | `#0F172A` | `#1E3A8A` |
| `strong_wind` | Angin Kencang | `#CCFBF1` | `#115E59` | `#0D9488` |

## 3. Tipografi

Gunakan font sistem perangkat (Roboto di Android, SF Pro di iOS) atau Inter agar rendering cepat, hemat ukuran APK, dan tajam pada Android kelas bawah.

| Peran | Ukuran | Weight | Line Height | Catatan |
| --- | --- | --- | --- | --- |
| `screenTitle` | `20sp` | Bold (700) | `26sp` | Header layar |
| `sectionTitle` | `17sp` | SemiBold (600) | `24sp` | Judul bagian form |
| `bodyImportant` | `16sp` | Regular/Medium | `24sp` | **Batas bawah teks penting & pilihan** |
| `buttonLabel` | `16sp` | Bold (700) | `22sp` | Label CTA utama |
| `cardTitle` | `16sp` | SemiBold (600) | `22sp` | Nama kelurahan, label radio cuaca |
| `meta` | `14sp` | Regular/Medium | `20sp` | Jam, wilayah, sumber (bukan untuk aksi utama) |
| `badge` | `12sp`–`13sp` | SemiBold (600) | `16sp` | Hanya untuk status ringkas |

Wajib mendukung pembesaran font sistem (`allowFontScaling` aktif) dengan layout tinggi dinamis (`minHeight`, bukan fixed `height`).

## 4. Spacing, Radius, dan Dimensi Sentuh

- **Spacing grid:** `4`, `8`, `12`, `16`, `24`, `32` dp.
  - Padding horizontal layar: `16dp`.
  - Jarak antar kartu / bagian form: `16dp`–`24dp`.
  - Jarak antar tombol atau radio card yang berdekatan (mode hujan): minimal **`12dp`**.
- **Radius:**
  - Tombol & radio card: `12dp`.
  - Kartu konten: `12dp`.
  - Thumbnail foto: `10dp`.
  - Badge status: `8dp` (atau `999dp` hanya untuk pill status pendek).
- **Ukuran sentuh minimum:**
  - Semua elemen interaktif (ikon tutup, toggle grid/list, filter chip): minimal **`48dp × 48dp`**.
  - Tombol utama, CTA sticky, radio card cuaca, radio card sumber, tombol Ambil Foto / Pilih dari Galeri: minimal tinggi **`56dp`**.
  - Tombol Buat Laporan Cuaca di Beranda: tinggi **`64dp`**.
- **Elevation / bayangan:** utamakan border tegas `1dp`–`2dp` (`border` / `primary`) di atas `background`. Hindari drop shadow tebal.

## 5. Aturan Ikon & Foto

- **Ikon:** pakai **satu keluarga** saja (`MaterialCommunityIcons` dari `@expo/vector-icons` karena lengkap untuk ikon cuaca dan operasional). Ukuran standar `24dp` di tombol/radio, `20dp` di tab/metadata.
- **Mapping ikon 7 cuaca (referensi awal):**
  - `clear` → `weather-sunny`
  - `partly_cloudy` → `weather-partly-cloudy`
  - `cloudy` → `weather-cloudy`
  - `light_rain` → `weather-rainy`
  - `moderate_rain` → `weather-pouring`
  - `heavy_rain` → `weather-lightning-rainy`
  - `strong_wind` → `weather-windy`
- **Foto & Rasio:**
  - Preview form & detail laporan: rasio **`4:3`**, `resizeMode="cover"`, ketuk untuk lihat penuh.
  - Thumbnail di list Laporan Hari Ini: kotak `80×80dp` atau `96×72dp` (`4:3`).
  - Thumbnail di grid Laporan Hari Ini: rasio **`4:3`** (2 kolom).
  - Saat URL gambar kedaluwarsa atau gagal muat: tampilkan placeholder netral + tombol ulangi, bukan kotak putih kosong.

## 6. Pola State Wajib

Setiap layar data dan alur kirim wajib merancang state berikut:
1. **Loading:** skeleton atau `ActivityIndicator` dengan teks pendek (`Memuat laporan...`).
2. **Kosong:** pesan lugas (`Belum ada laporan pada hari ini` / `Tidak ada hasil yang cocok`).
3. **Offline / Antre:** banner `warning` tegas; **dilarang** menampilkan pesan "Terkirim" sebelum server mengonfirmasi.
4. **Gagal Permanen:** banner `danger` jelas berisi alasan singkat + aksi hubungi admin; data lokal tidak terhapus dan tombol share teks WA tetap tersedia.
5. **Sukses:** layar penuh konfirmasi `success` + 2 tombol share WhatsApp + tombol kembali ke Beranda.
6. **Peringatan Non-Pemblokir:** badge/kotak `warning` untuk foto galeri beda tanggal & penanda `Input Terlambat (>2 jam)` (`is_late_entry`).

## 7. Larangan Visual

- Tidak memakai gradient ungu, gradient dekoratif, atau efek neon.
- Tidak memakai glassmorphism / blur berlebihan.
- Tidak memakai emoji dekoratif di judul, tombol, maupun badge status.
- Tidak memakai tombol ikon-saja tanpa label untuk aksi utama lapangan (misal tombol FAB `+` polos).
- Tidak memakai teks `<14sp` untuk informasi penting maupun aksi utama.
- Tidak memakai textbox pada form laporan cuaca.
- Tidak menampilkan `email`, `phone`, maupun GPS petugas lain di kartu Tab Laporan Hari Ini.

## 8. Copy Baku (Bahasa Indonesia)

| Konteks | Teks Baku |
| --- | --- |
| Tab navigasi | `Beranda`, `Laporan`, `Akun` |
| CTA utama Beranda | `Buat Laporan Cuaca` |
| Ubah jam form | `Ubah Jam` |
| Sumber laporan | `Pemantauan Wilayah`, `Koordinasi Pihak Kelurahan` |
| Sumber foto | `Ambil Foto`, `Pilih dari Galeri`, `Ganti Foto` |
| Submit form | `Kirim Laporan` |
| Label GPS | `Lokasi perangkat pelapor` |
| Sukses online | `Laporan terkirim` |
| Tersimpan offline | `Tersimpan di HP, akan terkirim otomatis saat internet kembali` |
| Retry manual | `Coba Kirim Sekarang` |
| Share WhatsApp | `Bagikan Teks ke WhatsApp`, `Bagikan dengan Foto` |
| Peringatan galeri lama | `Tanggal foto berbeda dari tanggal laporan. Pastikan bukti sesuai kondisi terkini.` |
| Penanda terlambat | `Input terlambat (lebih dari 2 jam)` |
| Whitelist ditolak | `Email Google ini belum terdaftar. Hubungi Admin wilayah untuk pendaftaran.` |

## 9. Checklist Audit Antislop (Dipakai Saat Review UI)

Sebelum layar UI dianggap selesai (`T-004`, `T-009`, `T-014`, `T-015`), pastikan:
- [ ] Nol gradient ungu, nol glassmorphism, nol bayangan berlebihan, nol emoji dekoratif.
- [ ] Semua tombol/radio utama memiliki `minHeight >= 56dp` dan jarak antar target `>= 12dp`.
- [ ] Semua teks penting `>= 16sp` dan tetap rapi saat font sistem diperbesar.
- [ ] Kontras teks memenuhi outdoor readability (utama ≥4.5:1; navy/oranye dengan putih jelas).
- [ ] Semua 7 warna cuaca selalu didampingi ikon + label teks.
- [ ] Tidak ada copy berbunga-bunga atau placeholder generik berbahasa Inggris.
- [ ] Tidak ada textbox di form laporan cuaca.
- [ ] Tidak ada data sensitif (`email`, `phone`, GPS non-berwenang) yang bocor ke tampilan UI.
- [ ] State offline, gagal permanen, kosong, dan loading semuanya tersedia.