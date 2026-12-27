import { ScrollView, StyleSheet, Text, View } from 'react-native';

export default function AkunScreen() {
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.card}>
        <Text style={styles.title}>Akun</Text>
        <Text style={styles.body}>
          Halaman profil penugasan terkunci, status antrean offline, dan tombol
          keluar akan dipasang setelah login Google whitelist pada T-007 dan
          T-008.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6F9',
  },
  content: {
    padding: 16,
    gap: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: '#0F172A',
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    color: '#475569',
  },
});