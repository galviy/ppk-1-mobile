import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ScreenShell } from '@/components/screen-shell';
import type { Kelas, Peserta, Profil } from '@/data/models';
import { useLaboratoriumList } from '@/hooks/use-laboratorium';
import { useTheme } from '@/hooks/use-theme';
import {
  pindahAsprak,
  pindahPraktikan,
  subscribeAsprakTerdaftar,
} from '@/services/aslab';
import { subscribeKelasAsisten, subscribePeserta } from '@/services/praktikum';

const pesan = (e: unknown, cadangan: string) =>
  e instanceof Error ? e.message : cadangan;

export default function AslabDistribusiScreen() {
  const theme = useTheme();
  const labs = useLaboratoriumList();

  const [kelas, setKelas] = useState<Kelas[]>([]);
  const [asprak, setAsprak] = useState<Profil[]>([]);
  const [peserta, setPeserta] = useState<Peserta[]>([]);
  const [labAsalId, setLabAsalId] = useState('');
  const [kelasAsalId, setKelasAsalId] = useState('');
  const [labTujuanId, setLabTujuanId] = useState('');
  const [kelasTujuanId, setKelasTujuanId] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingPeserta, setLoadingPeserta] = useState(false);
  const [proses, setProses] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubKelas = subscribeKelasAsisten(
      (data) => {
        setKelas(data);
        setLoading(false);
      },
      (e) => {
        setError(pesan(e, 'Gagal memuat kelas.'));
        setLoading(false);
      },
    );
    const unsubAsprak = subscribeAsprakTerdaftar(
      setAsprak,
      (e) => setError(pesan(e, 'Gagal memuat asprak.')),
    );
    return () => {
      unsubKelas();
      unsubAsprak();
    };
  }, []);

  // Hanya laboratorium yang punya kelas yang bisa jadi asal/tujuan,
  // karena keanggotaan praktikan disimpan per kelas.
  const labBerkelas = useMemo(
    () => labs.data.filter((lab) => kelas.some((k) => k.laboratoriumId === lab.id)),
    [labs.data, kelas],
  );

  const kelasAsalOpsi = kelas.filter((k) => k.laboratoriumId === labAsalId);
  const kelasTujuanOpsi = kelas.filter((k) => k.laboratoriumId === labTujuanId);

  // Bila lab hanya punya satu kelas, kelas itu dipakai otomatis.
  const kelasAsal =
    kelasAsalOpsi.length === 1
      ? kelasAsalOpsi[0]
      : kelasAsalOpsi.find((k) => k.id === kelasAsalId);
  const kelasTujuan =
    kelasTujuanOpsi.length === 1
      ? kelasTujuanOpsi[0]
      : kelasTujuanOpsi.find((k) => k.id === kelasTujuanId);

  const labAsal = labs.data.find((l) => l.id === labAsalId);
  const labTujuan = labs.data.find((l) => l.id === labTujuanId);
  const labSama = !!labAsalId && labAsalId === labTujuanId;
  const siap = !!kelasAsal && !!kelasTujuan && !labSama;

  useEffect(() => {
    if (!kelasAsal?.id) {
      setPeserta([]);
      return;
    }
    setLoadingPeserta(true);
    const unsub = subscribePeserta(kelasAsal.id)(
      (data) => {
        setPeserta(data);
        setLoadingPeserta(false);
      },
      (e) => {
        setError(pesan(e, 'Gagal memuat peserta.'));
        setLoadingPeserta(false);
      },
    );
    return unsub;
  }, [kelasAsal?.id]);

  const anggotaAsprak = asprak.filter((a) =>
    (kelasAsal?.asprakUids ?? []).includes(a.uid),
  );

  const konfirmasi = (judul: string, isi: string, aksi: () => Promise<void>) =>
    Alert.alert(judul, isi, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Pindahkan',
        onPress: async () => {
          try {
            setProses(true);
            await aksi();
            Alert.alert('Berhasil', 'Pemindahan berhasil.');
          } catch (e) {
            Alert.alert('Gagal', pesan(e, 'Pemindahan gagal.'));
          } finally {
            setProses(false);
          }
        },
      },
    ]);

  const pindahkanPraktikan = (item: Peserta) => {
    if (!siap || !kelasAsal || !kelasTujuan || proses) return;
    konfirmasi(
      'Konfirmasi pemindahan',
      `Pindahkan ${item.nama} dari ${labAsal?.nama} ke ${labTujuan?.nama} (kelas ${kelasTujuan.nama})?`,
      () =>
        pindahPraktikan(kelasAsal.id, kelasTujuan.id, item, labAsalId, labTujuanId),
    );
  };

  const pindahkanAsprak = (item: Profil) => {
    if (!siap || !kelasAsal || !kelasTujuan || proses) return;
    konfirmasi(
      'Konfirmasi pemindahan',
      `Pindahkan penugasan ${item.nama} dari ${labAsal?.nama} ke ${labTujuan?.nama}? Jadwal praktikum tidak ikut berpindah.`,
      () => pindahAsprak(kelasAsal.id, kelasTujuan.id, item.uid, labAsalId, labTujuanId),
    );
  };

  const chip = (label: string, dipilih: boolean, aksi: () => void, key: string) => (
    <Pressable
      key={key}
      onPress={aksi}
      style={[
        styles.classButton,
        {
          backgroundColor: dipilih ? theme.primaryBg : theme.surface,
          borderColor: dipilih ? theme.primary : theme.border,
        },
      ]}
    >
      <Text
        style={{
          color: dipilih ? theme.primaryText : theme.text,
          fontWeight: dipilih ? '700' : '500',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  const baris = (
    kunci: string,
    nama: string,
    sub: string,
    aksi: () => void,
  ) => (
    <View
      key={kunci}
      style={[styles.person, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <View style={styles.personInfo}>
        <Text style={{ color: theme.text, fontWeight: '600' }}>{nama}</Text>
        <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{sub}</Text>
      </View>
      <Pressable
        disabled={!siap || proses}
        onPress={aksi}
        style={[
          styles.action,
          { backgroundColor: !siap || proses ? theme.neutralBg : theme.primary },
        ]}
      >
        <Text style={{ color: !siap || proses ? theme.textMuted : theme.onPrimary }}>
          Pindahkan
        </Text>
      </Pressable>
    </View>
  );

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.heading, { color: theme.text }]}>Distribusi & Transfer</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Pindahkan praktikan dan penugasan asprak antar laboratorium. Jadwal praktikum tidak berubah.
        </Text>

        {loading || labs.loading ? (
          <ActivityIndicator size="large" color={theme.primary} />
        ) : error ? (
          <Text style={{ color: theme.danger }}>{error}</Text>
        ) : labBerkelas.length < 2 ? (
          <Text style={{ color: theme.textSecondary }}>
            Minimal harus ada dua laboratorium yang sudah terhubung ke kelas.
          </Text>
        ) : (
          <>
            <Text style={[styles.section, { color: theme.text }]}>1. Laboratorium asal</Text>
            <View style={styles.classList}>
              {labBerkelas.map((lab) =>
                chip(lab.nama, labAsalId === lab.id, () => {
                  setLabAsalId(lab.id);
                  setKelasAsalId('');
                }, lab.id),
              )}
            </View>
            {kelasAsalOpsi.length > 1 ? (
              <>
                <Text style={{ color: theme.textSecondary }}>Pilih kelas asal:</Text>
                <View style={styles.classList}>
                  {kelasAsalOpsi.map((k) =>
                    chip(k.nama, kelasAsal?.id === k.id, () => setKelasAsalId(k.id), k.id),
                  )}
                </View>
              </>
            ) : null}

            <Text style={[styles.section, { color: theme.text }]}>2. Laboratorium tujuan</Text>
            <View style={styles.classList}>
              {labBerkelas.map((lab) =>
                chip(lab.nama, labTujuanId === lab.id, () => {
                  setLabTujuanId(lab.id);
                  setKelasTujuanId('');
                }, lab.id),
              )}
            </View>
            {kelasTujuanOpsi.length > 1 ? (
              <>
                <Text style={{ color: theme.textSecondary }}>Pilih kelas tujuan:</Text>
                <View style={styles.classList}>
                  {kelasTujuanOpsi.map((k) =>
                    chip(k.nama, kelasTujuan?.id === k.id, () => setKelasTujuanId(k.id), k.id),
                  )}
                </View>
              </>
            ) : null}

            {labSama ? (
              <Text style={{ color: theme.danger }}>
                Laboratorium asal dan tujuan tidak boleh sama.
              </Text>
            ) : siap ? (
              <View
                style={[styles.info, { backgroundColor: theme.infoBg, borderColor: theme.infoBorder }]}
              >
                <Text style={{ color: theme.infoText, fontWeight: '600' }}>
                  {labAsal?.nama} ({kelasAsal?.nama}) → {labTujuan?.nama} ({kelasTujuan?.nama})
                </Text>
              </View>
            ) : null}

            <Text style={[styles.section, { color: theme.text }]}>3. Pemindahan praktikan</Text>
            {!kelasAsal ? (
              <Text style={{ color: theme.textSecondary }}>Pilih laboratorium asal terlebih dahulu.</Text>
            ) : loadingPeserta ? (
              <ActivityIndicator color={theme.primary} />
            ) : peserta.length === 0 ? (
              <Text style={{ color: theme.textSecondary }}>Tidak ada praktikan pada kelas asal.</Text>
            ) : (
              peserta.map((p) =>
                baris(p.uid, p.nama, p.nim, () => pindahkanPraktikan(p)),
              )
            )}

            <Text style={[styles.section, { color: theme.text }]}>4. Pemindahan penugasan asprak</Text>
            {anggotaAsprak.length === 0 ? (
              <Text style={{ color: theme.textSecondary }}>
                Belum ada asprak yang ditugaskan pada kelas asal.
              </Text>
            ) : (
              anggotaAsprak.map((a) =>
                baris(a.uid, a.nama, 'Asisten praktikum', () => pindahkanAsprak(a)),
              )
            )}

            {proses ? <ActivityIndicator color={theme.primary} style={{ marginTop: 12 }} /> : null}
          </>
        )}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32, gap: 12 },
  heading: { fontSize: 23, fontWeight: '700' },
  subtitle: { fontSize: 13, marginBottom: 8 },
  section: { fontSize: 16, fontWeight: '700', marginTop: 12 },
  classList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  classButton: { borderWidth: 1, borderRadius: 10, padding: 10, minWidth: '45%', flexGrow: 1 },
  info: { borderWidth: 1, borderRadius: 10, padding: 12 },
  person: { borderWidth: 1, borderRadius: 10, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  personInfo: { flex: 1, gap: 4 },
  action: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8 },
});
