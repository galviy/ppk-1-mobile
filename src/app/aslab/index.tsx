import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ScreenShell } from '@/components/screen-shell';
import { useTheme } from '@/hooks/use-theme';
import { useAslabDashboard } from '@/hooks/use-aslab-dashboard';

function formatRupiah(nilai: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(nilai);
}

export default function AslabDashboardScreen() {
  const theme = useTheme();
  const { ringkasan, loading, error } = useAslabDashboard();

  const kartu = [
    { judul: 'Laboratorium', nilai: ringkasan.jumlahLab },
    { judul: 'Kelas', nilai: ringkasan.jumlahKelas },
    { judul: 'Praktikan', nilai: ringkasan.jumlahPraktikan },
    { judul: 'Asprak', nilai: ringkasan.jumlahAsprak },
    { judul: 'Sesi berlangsung', nilai: ringkasan.sesiBerlangsung },
  ];

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.heading, { color: theme.text }]}>
          Dashboard Aslab
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Ringkasan pengelolaan laboratorium dan praktikum
        </Text>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} />
        ) : error ? (
          <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>
        ) : (
          <>
            <Text style={[styles.section, { color: theme.text }]}>
              Ringkasan operasional
            </Text>
            <View style={styles.grid}>
              {kartu.map((item) => (
                <View
                  key={item.judul}
                  style={[
                    styles.card,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.cardValue, { color: theme.primary }]}>
                    {item.nilai}
                  </Text>
                  <Text style={[styles.cardLabel, { color: theme.textSecondary }]}>
                    {item.judul}
                  </Text>
                </View>
              ))}
            </View>

            <Text style={[styles.section, { color: theme.text }]}>
              Ringkasan keuangan
            </Text>
            <View
              style={[
                styles.financeCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.financeLabel, { color: theme.textSecondary }]}>
                Total tagihan belum lunas ({ringkasan.tagihanBelumLunas})
              </Text>
              <Text style={[styles.financeValue, { color: theme.warning }]}>
                {formatRupiah(ringkasan.nominalBelumLunas)}
              </Text>

              <View style={[styles.separator, { backgroundColor: theme.border }]} />

              <Text style={[styles.financeLabel, { color: theme.textSecondary }]}>
                Total tagihan lunas ({ringkasan.tagihanLunas})
              </Text>
              <Text style={[styles.financeValue, { color: theme.success }]}>
                {formatRupiah(ringkasan.nominalLunas)}
              </Text>
            </View>

            <Text style={[styles.section, { color: theme.text }]}>
              Jadwal sesi mendatang
            </Text>
            {ringkasan.sesiMendatang.length === 0 ? (
              <Text style={[styles.empty, { color: theme.textSecondary }]}>
                Belum ada sesi mendatang.
              </Text>
            ) : (
              ringkasan.sesiMendatang.map((item) => (
                <View
                  key={item.id}
                  style={[
                    styles.session,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.sessionTitle, { color: theme.text }]}>
                    {item.namaPraktikum}
                  </Text>
                  <Text style={{ color: theme.textSecondary }}>
                    {item.tanggal} • {item.jamMulai}–{item.jamSelesai}
                  </Text>
                  <Text style={{ color: theme.textSecondary }}>
                    {item.ruang}
                  </Text>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32, gap: 12 },
  heading: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 14, marginBottom: 8 },
  section: { fontSize: 17, fontWeight: '700', marginTop: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 5,
  },
  cardValue: { fontSize: 25, fontWeight: '700' },
  cardLabel: { fontSize: 13 },
  financeCard: { borderWidth: 1, borderRadius: 12, padding: 16 },
  financeLabel: { fontSize: 13 },
  financeValue: { fontSize: 20, fontWeight: '700', marginTop: 5 },
  separator: { height: 1, marginVertical: 14 },
  session: { borderWidth: 1, borderRadius: 10, padding: 13, gap: 5 },
  sessionTitle: { fontSize: 15, fontWeight: '700' },
  empty: { padding: 12 },
  error: { padding: 12 },
});
