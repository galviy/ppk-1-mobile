// Badge status kehadiran Sprint 4. Sementara; SRS-S4-01 (P1) memperluas StatusBadge untuk status yang sama
// (tepat_waktu, terlambat, excused_absence) — setelah PR P1 masuk, komponen ini bisa diganti.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export type JenisKehadiran = 'tepat_waktu' | 'terlambat' | 'excused_absence' | 'belum_hadir';

const GAYA: Record<JenisKehadiran, { label: string; bg: string; fg: string }> = {
  tepat_waktu: { label: 'Hadir (Tepat Waktu)', bg: '#DCFCE7', fg: '#15803D' },
  terlambat: { label: 'Hadir (Terlambat)', bg: '#FEF3C7', fg: '#B45309' },
  excused_absence: { label: 'Tidak Hadir (Izin)', bg: '#DBEAFE', fg: '#1D4ED8' },
  belum_hadir: { label: 'Belum Hadir', bg: '#E2E8F0', fg: '#475569' },
};

export function KehadiranBadge({ jenis }: { jenis: JenisKehadiran }) {
  const g = GAYA[jenis];
  return (
    <View style={[styles.badge, { backgroundColor: g.bg }]}>
      <Text style={[styles.text, { color: g.fg }]}>{g.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  text: { fontSize: 12, fontWeight: '700' },
});
