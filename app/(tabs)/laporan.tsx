import { ScrollView, StyleSheet, Text, View } from 'react-native';

export default function LaporanScreen() {
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.card}>
        <Text style={styles.title}>Laporan Hari Ini</Text>
        <Text style={styles.body}>
          Belum ada laporan yang dimuat. Feed lintas wilayah (tanpa email, nomor
          HP, dan GPS bagi petugas biasa) akan terhubung pada T-014.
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