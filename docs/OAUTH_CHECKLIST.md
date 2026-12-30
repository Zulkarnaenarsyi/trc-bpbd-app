# Checklist OAuth Google Sign-In Native (T-007)

Package Name Android & Bundle ID iOS terkunci: `dev.trc.fieldapp`

## 1. Google Cloud Console
- [ ] Buat/pilih Google Cloud Project khusus aplikasi Laporan TRC.
- [ ] Aktifkan **OAuth consent screen** (isi nama aplikasi: `Lapor TRC`).
- [ ] Buat **OAuth Web Client ID** (Application type: Web application).
  - Salin ke `.env`: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
  - Masukkan Client ID & Client Secret ini ke **Supabase → Authentication → Providers → Google**.
- [ ] Buat **OAuth Android Client ID**:
  - Package name: `dev.trc.fieldapp`
  - SHA-1 certificate fingerprint: ambil dari keystore EAS (`eas credentials -p android`).
- [ ] *(Saat siap iOS nanti)* Buat **OAuth iOS Client ID**:
  - Bundle ID: `dev.trc.fieldapp`
  - Salin ke `.env`: `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`.

## 2. Supabase Auth
- [ ] Buka **Authentication → Providers → Google** → Aktifkan.
- [ ] Masukkan Web Client ID & Client Secret dari Google Cloud.
- [ ] Pastikan **Skip nonce check** hanya diaktifkan bila memang diperlukan oleh versi library (catatan keputusan wajib ditulis di `DECISIONS.md` bila diubah).

## 3. Verifikasi EAS Development Build
- [ ] Setiap kali konfigurasi plugin/OAuth native berubah, jalankan `eas build --profile development --platform android` ulang.
- [ ] Uji 4 skenario di HP Android:
  1. Email whitelist → sukses claim & tampil profil.
  2. Email non-whitelist → ditolak & otomatis sign out.
  3. Tutup penuh aplikasi & buka lagi → sesi `LargeSecureStore` tetap aktif.
  4. Logout → sesi bersih & bisa login kembali.
