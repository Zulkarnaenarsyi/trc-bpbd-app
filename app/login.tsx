import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../src/contexts/AuthContext';

export default function LoginScreen() {
  const { signIn, isSigningIn, errorMessage, clearError } = useAuth();

  const handlePressGoogle = async () => {
    clearError();
    await signIn();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.headerBlock}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>BPBD DKI JAKARTA</Text>
          </View>
          <Text style={styles.title}>Lapor TRC</Text>
          <Text style={styles.subtitle}>
            Aplikasi laporan cuaca lapangan untuk PIC kelurahan terdaftar.
          </Text>
        </View>

        {errorMessage ? (
          <View style={styles.errorBox} accessibilityRole="alert">
            <Text style={styles.errorTitle}>Tidak Dapat Masuk</Text>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        <View style={styles.actionBlock}>
          <Pressable
            style={({ pressed }) => [
              styles.googleButton,
              pressed && styles.googleButtonPressed,
              isSigningIn && styles.googleButtonDisabled,
            ]}
            onPress={() => void handlePressGoogle()}
            disabled={isSigningIn}
            accessibilityRole="button"
            accessibilityLabel="Masuk dengan Akun Google"
          >
            {isSigningIn ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.googleButtonText}>
                Masuk dengan Akun Google
              </Text>
            )}
          </Pressable>

          <Text style={styles.helperText}>
            Gunakan email Google yang sudah didaftarkan admin wilayah. Jika
            akses ditolak, hubungi admin wilayah Anda.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4F6F9',
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingVertical: 32,
    justifyContent: 'space-between',
  },
  headerBlock: {
    marginTop: 24,
    gap: 12,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#EA580C',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  title: {
    color: '#0F2942',
    fontSize: 32,
    fontWeight: '800',
  },
  subtitle: {
    color: '#334155',
    fontSize: 16,
    lineHeight: 24,
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderColor: '#DC2626',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 6,
  },
  errorTitle: {
    color: '#991B1B',
    fontSize: 16,
    fontWeight: '700',
  },
  errorText: {
    color: '#7F1D1D',
    fontSize: 15,
    lineHeight: 22,
  },
  actionBlock: {
    gap: 16,
    marginBottom: 16,
  },
  googleButton: {
    minHeight: 56,
    borderRadius: 12,
    backgroundColor: '#0F2942',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  googleButtonPressed: {
    opacity: 0.88,
  },
  googleButtonDisabled: {
    opacity: 0.6,
  },
  googleButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  helperText: {
    color: '#475569',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
