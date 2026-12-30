import {
  GoogleSignin,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { supabase } from '../lib/supabase';
import type { OfficerProfile } from '../types/auth';

const ERROR_MESSAGES: Record<string, string> = {
  OFFICER_NOT_WHITELISTED:
    'Email Google ini belum terdaftar pada whitelist petugas TRC BPBD DKI Jakarta. Hubungi admin wilayah Anda.',
  OFFICER_INACTIVE:
    'Akun petugas Anda sedang nonaktif. Silakan hubungi admin wilayah.',
  OFFICER_ALREADY_LINKED:
    'Akun ini sudah tertaut ke akun Google lain. Hubungi admin untuk bantuan ganti email.',
  EMAIL_NOT_VERIFIED:
    'Email Google Anda belum terverifikasi. Pastikan menggunakan akun Google aktif.',
  OFFICER_NOT_LINKED:
    'Akun Google belum tertaut ke profil petugas. Silakan login ulang.',
  UNAUTHENTICATED:
    'Sesi login berakhir. Silakan masuk kembali dengan akun Google.',
};

export function configureGoogleSignIn(): void {
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

  if (!webClientId) {
    throw new Error(
      'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID belum diisi di file .env.'
    );
  }

  GoogleSignin.configure({
    webClientId,
    iosClientId: iosClientId || undefined,
    offlineAccess: false,
    scopes: ['profile', 'email'],
  });
}

function mapAuthError(err: unknown): Error {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : 'Terjadi kesalahan saat masuk.';

  for (const [code, message] of Object.entries(ERROR_MESSAGES)) {
    if (rawMessage.includes(code)) {
      const mapped = new Error(message);
      mapped.name = code;
      return mapped;
    }
  }

  return new Error(rawMessage);
}

export async function claimOfficerProfile(): Promise<OfficerProfile> {
  const { data, error } = await supabase.rpc('claim_officer_profile');
  if (error) {
    throw mapAuthError(error);
  }
  return data as OfficerProfile;
}

export async function getMyProfile(): Promise<OfficerProfile> {
  const { data, error } = await supabase.rpc('get_my_profile');
  if (error) {
    throw mapAuthError(error);
  }
  return data as OfficerProfile;
}

export async function signInWithGoogleNative(): Promise<OfficerProfile | null> {
  try {
    configureGoogleSignIn();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

    const response = await GoogleSignin.signIn();
    const idToken = response.data?.idToken ?? null;

    if (!idToken) {
      throw new Error('Token login Google (idToken) tidak ditemukan.');
    }

    const { error: authError } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });

    if (authError) {
      throw mapAuthError(authError);
    }

    // Validasi whitelist & tautkan auth_user_id melalui RPC server
    try {
      return await claimOfficerProfile();
    } catch (claimErr) {
      // Langsung sign out jika ditolak whitelist/nonaktif/already linked
      await signOutOfficer();
      throw claimErr;
    }
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: unknown }).code === statusCodes.SIGN_IN_CANCELLED
    ) {
      return null;
    }
    throw mapAuthError(err);
  }
}

export async function signOutOfficer(): Promise<void> {
  try {
    await GoogleSignin.signOut();
  } catch {
    // Abaikan error Google signOut jika belum ada sesi Google di perangkat
  }
  await supabase.auth.signOut();
}
