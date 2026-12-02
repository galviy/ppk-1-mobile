// Riwayat kehadiran praktikan sendiri (real-time) — FR-S4-02.9 / 02.10.
// statusKehadiran dibaca dari presensi/{uid}: melunasi denda TIDAK mengubahnya menjadi tepat waktu.
// Izin yang diterima tampil sebagai "Tidak Hadir (Izin / Excused Absence)" dengan denda Rp0.
import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { LoadingRow, Notice } from '@/components/notice';
import { KehadiranBadge } from '@/components/presensi/kehadiran-badge';
import { ScreenShell } from '@/components/screen-shell';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Spacing } from '@/constants/theme';
import type { Presensi, Profil, Sesi, StatusPembayaran, TagihanDenda } from '@/data/models';
import { useIzinSaya } from '@/hooks/use-izin';
import { useJadwalPraktikan, usePresensiSaya, useTagihanSaya } from '@/hooks/use-praktikum';
import { jamDetik, tanggalPendek } from '@/lib/format';
import { formatRupiah } from '@/lib/keterlambatan';
import { useTheme } from '../../hooks/use-theme';

const LABEL_DENDA: Record<StatusPembayaran, string> = {
  unpaid: 'Belum dibayar',
  pending: 'Menunggu pembayaran',
  success: 'Lunas',
  failed: 'Gagal — bayar ulang',
};

type Item =
  | { jenis: 'hadir'; sesi: Sesi; presensi: Presensi; tagihan?: TagihanDenda }
  | { jenis: 'izin'; sesi: Sesi };

export default function PraktikanRiwayatScreen() {
  return <ScreenShell>{(profil) => <Isi profil={profil} />}</ScreenShell>;
}

function Isi({ profil }: { profil: Profil }) {
  const theme = useTheme();
  const jadwal = useJadwalPraktikan(profil.uid);
  const hadir = usePresensiSaya(jadwal.sesi.map((s) => s.id), profil.uid);
  const izin = useIzinSaya(profil.uid);
  const tagihan = useTagihanSaya(profil.uid);

  const riwayat: Item[] = jadwal.sesi
    .map((s): Item | null => {
      const p = hadir.data[s.id];
      if (p) return { jenis: 'hadir', sesi: s, presensi: p, tagihan: tagihan.data[s.id] };
      // izin diterima = tidak hadir dengan izin; tidak pernah dihitung sebagai hadir
      if (izin.bySesiId[s.id]?.status === 'diterima') return { jenis: 'izin', sesi: s };
      return null;
    })
    .filter((x): x is Item => x !== null)
    .sort((a, b) =>
      `${b.sesi.tanggal} ${b.sesi.jamMulai}`.localeCompare(`${a.sesi.tanggal} ${a.sesi.jamMulai}`),
    );

  const error = jadwal.error ?? hadir.error ?? izin.error;
  const loading = jadwal.loading || hadir.loading || izin.loading;

  return (
    <View style={styles.content}>
      <View style={styles.title}>
        <ThemedText type="subtitle" style={styles.pageTitle}>Riwayat Kehadiran</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.small}>{riwayat.length} sesi tercatat</ThemedText>
      </View>
      <Notice
        data={error ? { tipe: 'err', teks: error } : null}
        onRetry={() => { jadwal.retry(); hadir.retry(); izin.retry(); }}
      />

      {loading ? (
        <LoadingRow />
      ) : (
        <FlatList
          data={riwayat}
          keyExtractor={(r) => r.sesi.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<EmptyState title="Belum ada riwayat" message="Kehadiran dan izin Anda akan tercatat di sini." />}
          renderItem={({ item }) => {
            if (item.jenis === 'izin') {
              return (
                <Card style={styles.card}>
                  <ThemedText type="smallBold">{item.sesi.namaPraktikum}</ThemedText>
                  <KehadiranBadge jenis="excused_absence" />
                  <ThemedText themeColor="textSecondary" style={styles.small}>
                    {item.sesi.tanggal} • Tidak Hadir (Izin / Excused Absence) • Denda Rp0
                  </ThemedText>
                </Card>
              );
            }
            const { presensi: p, tagihan: t } = item;
            const terlambat = p.statusKehadiran === 'terlambat';
            return (
              <Card style={styles.card}>
                <ThemedText type="smallBold">{item.sesi.namaPraktikum}</ThemedText>
                <KehadiranBadge jenis={terlambat ? 'terlambat' : 'tepat_waktu'} />
                <ThemedText themeColor="textSecondary" style={styles.small}>
                  {p.waktu ? `${tanggalPendek(p.waktu)} ${jamDetik(p.waktu)}` : '…'}
                  {terlambat ? ` • terlambat ${p.terlambatMenit ?? 0} menit` : ''}
                </ThemedText>
                {terlambat ? (
                  <ThemedText style={[styles.denda, { color: theme.warning }]}>
                    {t ? `Denda ${formatRupiah(t.nominal)} — ${LABEL_DENDA[t.statusPembayaran]}` : 'Denda: tagihan belum tersedia'}
                  </ThemedText>
                ) : null}
                {terlambat && t?.statusPembayaran === 'success' ? (
                  <ThemedText themeColor="textSecondary" style={styles.small}>
                    Denda sudah lunas; status kehadiran tetap tercatat Hadir (Terlambat).
                  </ThemedText>
                ) : null}
              </Card>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: Spacing.four },
  title: { paddingVertical: Spacing.three },
  pageTitle: { fontSize: 22, lineHeight: 28 },
  small: { fontSize: 13 },
  list: { paddingBottom: Spacing.four, flexGrow: 1, gap: 8 },
  card: { gap: 4 },
  denda: { fontSize: 13, fontWeight: '600' },
});
