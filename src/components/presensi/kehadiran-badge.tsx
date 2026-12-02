// Badge status kehadiran Sprint 4. Sementara; SRS-S4-01 (P1) memperluas StatusBadge untuk status yang sama
// (tepat_waktu, terlambat, excused_absence) — setelah PR P1 masuk, komponen ini bisa diganti.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../hooks/use-theme';

export type JenisKehadiran = 'tepat_waktu' | 'terlambat' | 'excused_absence' | 'belum_hadir';

export function KehadiranBadge({ jenis }: { jenis: JenisKehadiran }) {
  const theme = useTheme();
  const palette: Record<JenisKehadiran, { label: string; bg: string; border: string; fg: string }> = {
    tepat_waktu: {
      label: 'Hadir (Tepat Waktu)',
      bg: theme.successBg,
      border: theme.successBorder,
      fg: theme.successText,
    },
    terlambat: {
      label: 'Hadir (Terlambat)',
      bg: theme.warningBg,
      border: theme.warningBorder,
      fg: theme.warningText,
    },
    excused_absence: {
      label: 'Tidak Hadir (Izin)',
      bg: theme.infoBg,
      border: theme.infoBorder,
      fg: theme.infoText,
    },
    belum_hadir: {
      label: 'Belum Hadir',
      bg: theme.neutralBg,
      border: theme.neutralBorder,
      fg: theme.neutralText,
    },
  };
  const g = palette[jenis];
  return (
    <View style={[styles.badge, { backgroundColor: g.bg, borderColor: g.border }]}>
      <View style={[styles.dot, { backgroundColor: g.fg }]} />
      <Text style={[styles.text, { color: g.fg }]}>{g.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
    gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: { fontSize: 12, fontWeight: '600' },
});
