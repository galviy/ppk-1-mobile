// Tab "Rekap" (asprak) — FR-S4-02.4 / 02.9: hadir tepat waktu, hadir terlambat (durasi + status denda),
// izin disetujui (excused absence), dan belum hadir, semuanya real-time dari Firestore.
// statusKehadiran dibaca eksklusif dari presensi/{uid}; pelunasan denda TIDAK mengubah status kehadiran.
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { LoadingRow, Notice } from '@/components/notice';
import { KehadiranBadge, type JenisKehadiran } from '@/components/presensi/kehadiran-badge';
import { ScreenShell } from '@/components/screen-shell';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import type { Izin } from '@/data/izin-types';
import type { Peserta, Presensi, StatusPembayaran, TagihanDenda } from '@/data/models';
import { useIzinSesi } from '@/hooks/use-izin';
import { usePeserta, usePresensiSesi, useSesiAsprak, useTagihanSesi } from '@/hooks/use-praktikum';
import { jamDetik } from '@/lib/format';
import { formatRupiah } from '@/lib/keterlambatan';
import { useTheme } from '../../hooks/use-theme';

const LABEL_DENDA: Record<StatusPembayaran, string> = {
  unpaid: 'Belum dibayar',
  pending: 'Menunggu pembayaran',
  success: 'Lunas',
  failed: 'Gagal',
};

type Baris =
  | { jenis: 'hadir'; kunci: string; presensi: Presensi; tagihan?: TagihanDenda }
  | { jenis: 'izin'; kunci: string; izin: Izin }
  | { jenis: 'belum'; kunci: string; peserta: Peserta };

export default function AsprakRekapScreen() {
  return <ScreenShell>{() => <Isi />}</ScreenShell>;
}

function Isi() {
  const theme = useTheme();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ sesiId?: string }>();
  const asprak = useSesiAsprak(user?.uid ?? null);

  // sesi terpilih disimpan di param rute; default sesi pertama milik asprak
  const sesi = asprak.sesi.find((s) => s.id === params.sesiId) ?? asprak.sesi[0];
  const kelasSesi = asprak.kelas.find((k) => k.id === sesi?.kelasId);
  const presensi = usePresensiSesi(sesi?.id ?? null);
  const peserta = usePeserta(sesi?.kelasId ?? null);
  const izin = useIzinSesi(sesi?.id ?? null, sesi?.kelasId ?? null);
  const tagihan = useTagihanSesi(sesi?.id ?? null, sesi?.kelasId ?? null);

  const { baris, hitung } = useMemo(() => {
    const hadirUid = new Set(presensi.data.map((p) => p.uid));
    // izin diterima = excused absence; presensi tetap acuan bila (tidak seharusnya) keduanya ada
    const izinDiterima = izin.data.filter((i) => i.status === 'diterima' && !hadirUid.has(i.uid));
    const izinUid = new Set(izinDiterima.map((i) => i.uid));
    const belum = peserta.data.filter((p) => !hadirUid.has(p.uid) && !izinUid.has(p.uid));
    const terlambat = presensi.data.filter((p) => p.statusKehadiran === 'terlambat').length;

    const rows: Baris[] = [
      ...presensi.data.map((p): Baris => ({ jenis: 'hadir', kunci: `h-${p.uid}`, presensi: p, tagihan: tagihan.data[p.uid] })),
      ...izinDiterima.map((i): Baris => ({ jenis: 'izin', kunci: `i-${i.id}`, izin: i })),
      ...belum.map((p): Baris => ({ jenis: 'belum', kunci: `b-${p.uid}`, peserta: p })),
    ];
    return {
      baris: rows,
      hitung: {
        tepatWaktu: presensi.data.length - terlambat,
        terlambat,
        izin: izinDiterima.length,
        belum: belum.length,
        // total = semua orang yang tampil di daftar (peserta, sudah presensi, izin) agar angka & daftar konsisten
        total: new Set([...peserta.data.map((p) => p.uid), ...hadirUid, ...izinUid]).size,
      },
    };
  }, [presensi.data, izin.data, peserta.data, tagihan.data]);

  const error = asprak.error ?? presensi.error ?? peserta.error ?? izin.error;

  return (
    <View style={styles.content}>
      <ThemedText type="subtitle" style={styles.pageTitle}>Rekap Presensi</ThemedText>
      <Notice
        data={error ? { tipe: 'err', teks: error } : null}
        onRetry={() => { asprak.retry(); presensi.retry(); peserta.retry(); izin.retry(); }}
      />

      {asprak.loading ? (
        <LoadingRow />
      ) : !sesi ? (
        <EmptyState title="Belum ada sesi" message="Sesi pada kelas yang Anda tangani akan tampil di sini." />
      ) : (
        <>
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {asprak.sesi.map((s) => {
                const aktif = s.id === sesi.id;
                const nk = asprak.kelas.find((k) => k.id === s.kelasId)?.nama ?? '—';
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => router.setParams({ sesiId: s.id })}
                    style={[
                      styles.chip,
                      { backgroundColor: aktif ? theme.primary : theme.secondaryBg },
                    ]}>
                    <Text
                      style={[
                        styles.chipText,
                        { color: aktif ? theme.onPrimary : theme.secondaryText },
                      ]}>
                      {s.namaPraktikum.split(' — ')[0]} • {nk}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <FlatList
            data={baris}
            keyExtractor={(b) => b.kunci}
            contentContainerStyle={styles.list}
            ListHeaderComponent={
              <Card style={styles.summary}>
                <View style={styles.summaryTop}>
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{sesi.namaPraktikum}</ThemedText>
                    <ThemedText themeColor="textSecondary" style={styles.small}>
                      {kelasSesi?.nama ?? 'Kelas dihapus'} • {sesi.tanggal}
                    </ThemedText>
                  </View>
                  <StatusBadge status={sesi.status} />
                </View>
                <View style={styles.tiles}>
                  <Tile angka={hitung.tepatWaktu} label="Tepat waktu" warna={theme.success} />
                  <Tile angka={hitung.terlambat} label="Terlambat" warna={theme.warning} />
                  <Tile angka={hitung.izin} label="Izin" warna={theme.info} />
                  <Tile angka={hitung.belum} label="Belum hadir" warna={theme.textSecondary} />
                </View>
                <ThemedText themeColor="textSecondary" style={styles.small}>
                  {presensi.loading ? '…' : `${presensi.data.length}/${hitung.total} praktikan sudah presensi`}
                </ThemedText>
                {tagihan.error ? (
                  <ThemedText style={[styles.peringatan, { color: theme.warning }]}>Status denda belum dapat dimuat: {tagihan.error}</ThemedText>
                ) : null}
              </Card>
            }
            ListEmptyComponent={
              presensi.loading || peserta.loading ? (
                <LoadingRow />
              ) : (
                <EmptyState title="Belum ada data kehadiran" message="Praktikan yang presensi, izin, atau belum hadir akan tampil di sini otomatis." />
              )
            }
            renderItem={({ item }) => <KartuBaris baris={item} />}
          />
        </>
      )}
    </View>
  );
}

function Tile({ angka, label, warna }: { angka: number; label: string; warna: string }) {
  return (
    <View style={styles.tile}>
      <ThemedText style={[styles.tileAngka, { color: warna }]}>{angka}</ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.tileLabel}>{label}</ThemedText>
    </View>
  );
}

function KartuBaris({ baris }: { baris: Baris }) {
  const theme = useTheme();
  if (baris.jenis === 'hadir') {
    const { presensi: p, tagihan: t } = baris;
    const terlambat = p.statusKehadiran === 'terlambat';
    const jenis: JenisKehadiran = terlambat ? 'terlambat' : 'tepat_waktu';
    return (
      <Card style={styles.entry}>
        <ThemedText type="smallBold">{p.nim ? `${p.nim} • ` : ''}{p.nama}</ThemedText>
        <KehadiranBadge jenis={jenis} />
        <ThemedText themeColor="textSecondary" style={styles.small}>
          masuk {p.waktu ? jamDetik(p.waktu) : '…'}
          {terlambat ? ` • terlambat ${p.terlambatMenit ?? 0} menit` : ''}
        </ThemedText>
        {terlambat ? (
          <ThemedText style={[styles.denda, { color: theme.warning }]}>
            {t ? `Denda ${formatRupiah(t.nominal)} — ${LABEL_DENDA[t.statusPembayaran]}` : 'Denda: tagihan belum tersedia'}
          </ThemedText>
        ) : null}
      </Card>
    );
  }
  if (baris.jenis === 'izin') {
    return (
      <Card style={styles.entry}>
        <ThemedText type="smallBold">{baris.izin.nama}</ThemedText>
        <KehadiranBadge jenis="excused_absence" />
        <ThemedText themeColor="textSecondary" style={styles.small}>
          Tidak hadir dengan izin (excused absence) • bebas denda (Rp0)
        </ThemedText>
      </Card>
    );
  }
  return (
    <Card style={styles.entry}>
      <ThemedText type="smallBold">{baris.peserta.nim} • {baris.peserta.nama}</ThemedText>
      <KehadiranBadge jenis="belum_hadir" />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flex: 1, paddingHorizontal: Spacing.four },
  pageTitle: { fontSize: 22, lineHeight: 28, paddingVertical: Spacing.three },
  small: { fontSize: 13 },
  chipRow: { gap: 8, paddingBottom: Spacing.three },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20 },
  chipText: { fontSize: 13, fontWeight: '600' },
  list: { paddingBottom: Spacing.four, flexGrow: 1, gap: 8 },
  summary: { gap: 8, marginBottom: Spacing.two },
  summaryTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  tileAngka: { fontSize: 24, fontWeight: '700', lineHeight: 30 },
  tileLabel: { fontSize: 11 },
  peringatan: { fontSize: 12 },
  entry: { gap: 4 },
  denda: { fontSize: 13, fontWeight: '600' },
});
