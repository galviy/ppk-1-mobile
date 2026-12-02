// Indikator waktu mulai, batas toleransi, dan status keterlambatan di halaman presensi (FR-S4-02.6).
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import type { Laboratorium } from '@/data/lab-types';
import type { Sesi } from '@/data/models';
import { jamDetik } from '@/lib/format';
import { formatRupiah, hitungBatasToleransiMs, kebijakanDariLab } from '@/lib/keterlambatan';
import { useTheme } from '../../hooks/use-theme';

type Props = { sesi: Sesi; lab: Laboratorium | null; now: Date };

function format(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function InfoToleransi({ sesi, lab, now }: Props) {
  const theme = useTheme();
  // snapshot kebijakan di sesi (sejak dibuka) lebih utama daripada pengaturan lab saat ini
  const kebijakan =
    typeof sesi.gracePeriodMenit === 'number'
      ? { gracePeriodMenit: sesi.gracePeriodMenit, nominalDenda: sesi.nominalDenda ?? 0 }
      : kebijakanDariLab(lab ?? {});
  const denda = formatRupiah(kebijakan.nominalDenda);

  let status: { teks: string; warna: string } | null = null;
  let baris: { label: string; nilai: string }[] = [
    { label: 'Toleransi', nilai: `${kebijakan.gracePeriodMenit} menit` },
    { label: 'Denda bila terlambat', nilai: denda },
  ];

  if (sesi.status === 'belum_dibuka') {
    status = {
      teks: 'Waktu mulai dihitung sejak sesi dibuka oleh asprak.',
      warna: theme.textSecondary,
    };
  } else if (sesi.status === 'dibuka') {
    if (sesi.dibukaPada && typeof sesi.gracePeriodMenit === 'number') {
      const batasMs = hitungBatasToleransiMs(sesi.dibukaPada, sesi.gracePeriodMenit);
      baris = [
        { label: 'Sesi dibuka', nilai: `${jamDetik(sesi.dibukaPada).slice(0, 5)} WIB` },
        { label: 'Batas toleransi', nilai: `${jamDetik(new Date(batasMs)).slice(0, 5)} WIB (${sesi.gracePeriodMenit} menit)` },
        { label: 'Denda bila terlambat', nilai: denda },
      ];
      const sisa = batasMs - now.getTime();
      status =
        sisa >= 0
          ? { teks: `Masih dalam masa toleransi — sisa ${format(sisa)}`, warna: theme.success }
          : {
              teks: `Melewati toleransi. Presensi akan dicatat terlambat dan menimbulkan denda ${denda}.`,
              warna: theme.danger,
            };
    } else {
      status = {
        teks: 'Sesi ini dibuka sebelum aturan keterlambatan berlaku: tidak ada denda.',
        warna: theme.textSecondary,
      };
    }
  }

  if (sesi.status === 'ditutup') return null;

  return (
    <Card style={styles.card}>
      <ThemedText type="smallBold">Toleransi keterlambatan</ThemedText>
      {baris.map((b) => (
        <View key={b.label} style={styles.row}>
          <ThemedText themeColor="textSecondary" style={styles.kecil}>{b.label}</ThemedText>
          <ThemedText style={[styles.kecil, styles.nilai]}>{b.nilai}</ThemedText>
        </View>
      ))}
      {status ? <ThemedText style={[styles.status, { color: status.warna }]}>{status.teks}</ThemedText> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  kecil: { fontSize: 13 },
  nilai: { fontWeight: '600', textAlign: 'right', flexShrink: 1 },
  status: { fontSize: 13, fontWeight: '700', marginTop: 4 },
});
