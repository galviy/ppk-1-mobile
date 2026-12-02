import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ScreenShell } from '@/components/screen-shell';
import { StatusBadge } from '@/components/ui/status-badge';
import type { Sesi } from '@/data/models';
import { useAslabDashboard } from '@/hooks/use-aslab-dashboard';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import {
  hitungDashboardAslab,
  type PeriodeDashboard,
  type StatusLabDashboard,
} from '@/lib/aslab-dashboard';
import { tanggalDariIso } from '@/lib/format';

const BATAS_RIWAYAT = 20;

const PERIODE: { nilai: PeriodeDashboard; label: string }[] = [
  { nilai: 'hari', label: 'Hari ini' },
  { nilai: 'minggu', label: 'Minggu ini' },
  { nilai: 'bulan', label: 'Bulan ini' },
];

const LABEL_STATUS_LAB: Record<StatusLabDashboard, string> = {
  berlangsung: 'Sedang berlangsung',
  terjadwal: 'Terjadwal',
  selesai: 'Selesai',
  tidak_ada_sesi: 'Tidak ada sesi',
};

function formatRupiah(nilai: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(nilai);
}

export default function AslabDashboardScreen() {
  const theme = useTheme();
  const { labs, kelas, sesi, tagihan, loading, error } = useAslabDashboard();
  const [periode, setPeriode] = useState<PeriodeDashboard>('minggu');
  const sekarang = useNow(60_000);

  const dashboard = useMemo(
    () => hitungDashboardAslab(labs, kelas, sesi, tagihan, periode, sekarang),
    [labs, kelas, sesi, tagihan, periode, sekarang],
  );

  const { ringkasan, keuangan } = dashboard;

  const namaLab = useMemo(
    () => Object.fromEntries(labs.map((lab) => [lab.id, lab])),
    [labs],
  );

  const kartu = [
    { judul: 'Laboratorium', nilai: ringkasan.jumlahLab },
    { judul: 'Kelas', nilai: ringkasan.jumlahKelas },
    { judul: 'Praktikan', nilai: ringkasan.jumlahPraktikan },
    { judul: 'Asprak', nilai: ringkasan.jumlahAsprak },
    { judul: 'Sesi berlangsung', nilai: dashboard.sesiBerlangsung.length },
  ];

  const warnaStatusLab = (status: StatusLabDashboard) =>
    status === 'berlangsung'
      ? theme.success
      : status === 'terjadwal'
        ? theme.warning
        : theme.textMuted;

  const baris = (item: Sesi) => {
    const lab = item.laboratoriumId ? namaLab[item.laboratoriumId] : undefined;
    const lokasi = [lab?.nama, lab?.lokasi || item.ruang].filter(Boolean).join(' • ');

    return (
      <View
        key={item.id}
        style={[styles.session, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        <View style={styles.rowBetween}>
          <Text style={[styles.sessionTitle, { color: theme.text }]}>{item.namaPraktikum}</Text>
          <StatusBadge status={item.status} />
        </View>
        <Text style={{ color: theme.textSecondary }}>
          {tanggalDariIso(item.tanggal)} • {item.jamMulai}–{item.jamSelesai}
        </Text>
        {lokasi ? <Text style={{ color: theme.textSecondary }}>{lokasi}</Text> : null}
      </View>
    );
  };

  const kosong = (teks: string) => (
    <Text style={[styles.empty, { color: theme.textSecondary }]}>{teks}</Text>
  );

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.heading, { color: theme.text }]}>Dashboard Aslab</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Ringkasan pengelolaan laboratorium dan praktikum
        </Text>

        <View style={styles.chips}>
          {PERIODE.map((item) => {
            const aktif = periode === item.nilai;
            return (
              <Pressable
                key={item.nilai}
                onPress={() => setPeriode(item.nilai)}
                accessibilityRole="button"
                accessibilityState={{ selected: aktif }}
                style={[
                  styles.chip,
                  {
                    borderColor: aktif ? theme.primary : theme.border,
                    backgroundColor: aktif ? theme.primaryBg : theme.surface,
                  },
                ]}
              >
                <Text
                  style={{
                    color: aktif ? theme.primaryText : theme.text,
                    fontWeight: aktif ? '700' : '500',
                  }}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.small, { color: theme.textSecondary }]}>
          Periode: {tanggalDariIso(dashboard.rentang.mulai)}
          {dashboard.rentang.mulai !== dashboard.rentang.akhir
            ? ` – ${tanggalDariIso(dashboard.rentang.akhir)}`
            : ''}
        </Text>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} />
        ) : error ? (
          <Text style={[styles.error, { color: theme.danger }]}>{error}</Text>
        ) : (
          <>
            <Text style={[styles.section, { color: theme.text }]}>Ringkasan operasional</Text>
            <View style={styles.grid}>
              {kartu.map((item) => (
                <View
                  key={item.judul}
                  style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <Text style={[styles.cardValue, { color: theme.primary }]}>{item.nilai}</Text>
                  <Text style={[styles.cardLabel, { color: theme.textSecondary }]}>{item.judul}</Text>
                </View>
              ))}
            </View>

            <Text style={[styles.section, { color: theme.text }]}>Status tiap laboratorium</Text>
            {dashboard.perLab.length === 0
              ? kosong('Belum ada laboratorium.')
              : dashboard.perLab.map((item) => (
                  <View
                    key={item.lab.id}
                    style={[styles.session, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={[styles.sessionTitle, { color: theme.text }]}>
                        {item.lab.nama} ({item.lab.kode})
                      </Text>
                      <Text style={{ color: warnaStatusLab(item.status), fontWeight: '700' }}>
                        {LABEL_STATUS_LAB[item.status]}
                      </Text>
                    </View>
                    <Text style={{ color: theme.textSecondary }}>
                      {item.lab.lokasi ||
                        `${item.lab.latitude.toFixed(5)}, ${item.lab.longitude.toFixed(5)}`}
                      {item.lab.mataKuliahNama ? ` • ${item.lab.mataKuliahNama}` : ''}
                    </Text>
                    <Text style={{ color: theme.textSecondary }}>
                      {item.jumlahPraktikan} praktikan • {item.jumlahSesi} sesi pada periode ini
                    </Text>
                    {item.sesiBerlangsung.map((s) => (
                      <Text key={s.id} style={{ color: theme.success }}>
                        Berlangsung: {s.namaPraktikum} ({s.jamMulai}–{s.jamSelesai})
                      </Text>
                    ))}
                    {item.sesiBerikutnya ? (
                      <Text style={{ color: theme.textSecondary }}>
                        Berikutnya: {item.sesiBerikutnya.namaPraktikum},{' '}
                        {tanggalDariIso(item.sesiBerikutnya.tanggal)} {item.sesiBerikutnya.jamMulai}
                      </Text>
                    ) : null}
                  </View>
                ))}

            <Text style={[styles.section, { color: theme.text }]}>Sedang berlangsung</Text>
            {dashboard.sesiBerlangsung.length === 0
              ? kosong('Tidak ada sesi yang sedang berlangsung.')
              : dashboard.sesiBerlangsung.map(baris)}

            <Text style={[styles.section, { color: theme.text }]}>Jadwal mendatang</Text>
            {dashboard.sesiMendatang.length === 0
              ? kosong('Belum ada sesi mendatang pada periode ini.')
              : dashboard.sesiMendatang.slice(0, BATAS_RIWAYAT).map(baris)}

            <Text style={[styles.section, { color: theme.text }]}>Riwayat kegiatan laboratorium</Text>
            {dashboard.riwayatKegiatan.length === 0
              ? kosong('Belum ada kegiatan selesai pada periode ini.')
              : dashboard.riwayatKegiatan.slice(0, BATAS_RIWAYAT).map(baris)}

            <Text style={[styles.section, { color: theme.text }]}>Keuangan denda</Text>
            <View style={[styles.financeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.financeLabel, { color: theme.textSecondary }]}>
                Belum lunas ({keuangan.jumlahBelumLunas})
              </Text>
              <Text style={[styles.financeValue, { color: theme.warning }]}>
                {formatRupiah(keuangan.nominalBelumLunas)}
              </Text>

              <View style={[styles.separator, { backgroundColor: theme.border }]} />

              <Text style={[styles.financeLabel, { color: theme.textSecondary }]}>
                Lunas ({keuangan.jumlahLunas})
              </Text>
              <Text style={[styles.financeValue, { color: theme.success }]}>
                {formatRupiah(keuangan.nominalLunas)}
              </Text>
            </View>

            <Text style={[styles.section, { color: theme.text }]}>Riwayat keuangan denda</Text>
            {keuangan.riwayat.length === 0
              ? kosong('Belum ada tagihan denda pada periode ini.')
              : keuangan.riwayat.slice(0, BATAS_RIWAYAT).map((item) => (
                  <View
                    key={item.id}
                    style={[styles.session, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={[styles.sessionTitle, { color: theme.text }]}>
                        {item.nama || 'Praktikan'}
                        {item.nim ? ` (${item.nim})` : ''}
                      </Text>
                      <StatusBadge status={item.statusPembayaran} />
                    </View>
                    <Text style={{ color: theme.textSecondary }}>
                      {item.namaPraktikum || 'Praktikum'}
                      {item.namaLab ? ` • ${item.namaLab}` : ''}
                    </Text>
                    <Text style={{ color: theme.textSecondary }}>
                      Terlambat {item.terlambatMenit} menit •{' '}
                      {item.dibuatPada
                        ? item.dibuatPada.toLocaleDateString('id-ID')
                        : tanggalDariIso(item.tanggalSesi)}
                    </Text>
                    <Text style={{ color: theme.text, fontWeight: '700' }}>
                      {formatRupiah(item.nominal)}
                    </Text>
                  </View>
                ))}
          </>
        )}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32, gap: 12 },
  heading: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 14, marginBottom: 4 },
  small: { fontSize: 12 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderRadius: 9999, paddingHorizontal: 14, paddingVertical: 8 },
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
  sessionTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  empty: { padding: 12 },
  error: { padding: 12 },
});
