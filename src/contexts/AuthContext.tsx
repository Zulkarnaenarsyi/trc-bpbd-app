import type { Session } from '@supabase/supabase-js';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { supabase } from '../lib/supabase';
import {
  getMyProfile,
  signInWithGoogleNative,
  signOutOfficer,
} from '../services/authService';
import type { OfficerProfile } from '../types/auth';

interface AuthContextValue {
  session: Session | null;
  profile: OfficerProfile | null;
  isLoading: boolean;
  isSigningIn: boolean;
  errorMessage: string | null;
  clearError: () => void;
  signIn: () => Promise<OfficerProfile | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<OfficerProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadProfileSafe = useCallback(async () => {
    try {
      const data = await getMyProfile();
      setProfile(data);
      setErrorMessage(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal memuat profil petugas.';
      setProfile(null);
      setErrorMessage(message);
      await signOutOfficer();
      setSession(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    async function initAuth() {
      try {
        const {
          data: { session: initialSession },
        } = await supabase.auth.getSession();

        if (!mounted) return;
        setSession(initialSession);

        if (initialSession) {
          await loadProfileSafe();
        }
      } catch (err) {
        if (!mounted) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Gagal memeriksa sesi login.'
        );
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    void initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (!nextSession) {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfileSafe]);

  const signIn = useCallback(async (): Promise<OfficerProfile | null> => {
    setErrorMessage(null);
    setIsSigningIn(true);
    try {
      const claimed = await signInWithGoogleNative();
      if (claimed) {
        setProfile(claimed);
      }
      return claimed;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
      setProfile(null);
      setErrorMessage(message);
      return null;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setErrorMessage(null);
    await signOutOfficer();
    setSession(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session) return;
    await loadProfileSafe();
  }, [session, loadProfileSafe]);

  const clearError = useCallback(() => setErrorMessage(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      isLoading,
      isSigningIn,
      errorMessage,
      clearError,
      signIn,
      signOut,
      refreshProfile,
    }),
    [
      session,
      profile,
      isLoading,
      isSigningIn,
      errorMessage,
      clearError,
      signIn,
      signOut,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus dipakai di dalam <AuthProvider>.');
  }
  return ctx;
}
