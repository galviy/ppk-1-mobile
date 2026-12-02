import React, { useEffect, useState } from 'react';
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
import { useTheme } from '@/hooks/use-theme';
import {
  subscribeAsprakTerdaftar,
  pindahAsprak,
  pindahPraktikan,
} from '@/services/aslab';
import {
  subscribeKelasAsisten,
  subscribePeserta,
} from '@/services/praktikum';

export default function AslabDistribusiScreen() {
  const theme = useTheme();

  const [kelas, setKelas] = useState<Kelas[]>([]);
  const [asprak, setAsprak] = useState<Profil[]>([]);
  const [peserta, setPeserta] = useState<Peserta[]>([]);
  const [kelasAsalId, setKelasAsalId] = useState('');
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

        if (data.length > 0) {
          setKelasAsalId((old) => old || data[0].id);
          setKelasTujuanId((old) => old || data[1]?.id || '');
        }
      },
      (e) => {
        setError(e instanceof Error ? e.message : 'Gagal memuat kelas.');
        setLoading(false);
      },
    );

    const unsubAsprak = subscribeAsprakTerdaftar(
      setAsprak,
      (e) => setError(e instanceof Error ? e.message : 'Gagal memuat asprak.'),
    );

    return () => {
      unsubKelas();
      unsubAsprak();
    };
  }, []);

  useEffect(() => {
    if (!kelasAsalId) {
      setPeserta([]);
      return;
    }

    setLoadingPeserta(true);

    const unsub = subscribePeserta(
      kelasAsalId,
    )(
      (data) => {
        setPeserta(data);
        setLoadingPeserta(false);
      },
      (e) => {
        setError(e instanceof Error ? e.message : 'Gagal memuat peserta.');
        setLoadingPeserta(false);
      },
    );

    return unsub;
  }, [kelasAsalId]);

  const asal = kelas.find((item) => item.id === kelasAsalId);
  const tujuan = kelas.find((item) => item.id === kelasTujuanId);

  const anggotaAsprak = asprak.filter((item) =>
    (asal?.asprakUids ?? []).includes(item.uid),
  );

  const jalankanPindahPraktikan = (item: Peserta) => {
    if (!asal || !tujuan || proses) return;

    Alert.alert(
      'Konfirmasi pemindahan',
      `Pindahkan ${item.nama} dari ${asal.nama} ke ${tujuan.nama}?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Pindahkan',
          onPress: async () => {
            try {
              setProses(true);
              await pindahPraktikan(
                asal.id,
                tujuan.id,
                item,
                asal.laboratoriumId,
                tujuan.laboratoriumId,
              );
              Alert.alert('Berhasil', 'Praktikan berhasil dipindahkan.');
            } catch (e) {
              Alert.alert(
                'Gagal',
                e instanceof Error ? e.message : 'Pemindahan praktikan gagal.',
              );
            } finally {
              setProses(false);
            }
          },
        },
      ],
    );
  };

  const jalankanPindahAsprak = (item: Profil) => {
    if (!asal || !tujuan || proses) return;

    Alert.alert(
      'Konfirmasi pemindahan',
      `Pindahkan penugasan ${item.nama} dari ${asal.nama} ke ${tujuan.nama}?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Pindahkan',
          onPress: async () => {
            try {
              setProses(true);
              await pindahAsprak(
                asal.id,
                tujuan.id,
                item.uid,
                asal.laboratoriumId,
                tujuan.laboratoriumId,
              );
              Alert.alert('Berhasil', 'Penugasan asprak berhasil dipindahkan.');
            } catch (e) {
              Alert.alert(
                'Gagal',
                e instanceof Error ? e.message : 'Pemindahan asprak gagal.',
              );
            } finally {
              setProses(false);
            }
          },
        },
      ],
    );
  };

  const tombolKelas = (item: Kelas, dipilih: boolean, aksi: () => void) => (
    <Pressable
      key={item.id}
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
        {item.nama}
      </Text>
      <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
        {item.laboratoriumId ? 'Terhubung ke laboratorium' : 'Belum terhubung ke lab'}
      </Text>
    </Pressable>
  );

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.heading, { color: theme.text }]}>
          Distribusi & Transfer
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Pindahkan praktikan dan penugasan asprak antarkelas/laboratorium.
        </Text>

        {loading ? (
          <ActivityIndicator size="large" color={theme.primary} />
        ) : error ? (
          <Text style={{ color: theme.danger }}>{error}</Text>
        ) : kelas.length < 2 ? (
          <Text style={{ color: theme.textSecondary }}>
            Minimal harus tersedia dua kelas untuk melakukan pemindahan.
          </Text>
        ) : (
          <>
            <Text style={[styles.section, { color: theme.text }]}>
              1. Pilih kelas asal
            </Text>
            <View style={styles.classList}>
              {kelas.map((item) =>
                tombolKelas(item, kelasAsalId === item.id, () => {
                  setKelasAsalId(item.id);
                  if (kelasTujuanId === item.id) setKelasTujuanId('');
                }),
              )}
            </View>

            <Text style={[styles.section, { color: theme.text }]}>
              2. Pilih kelas tujuan
            </Text>
            <View style={styles.classList}>
              {kelas
                .filter((item) => item.id !== kelasAsalId)
                .map((item) =>
                  tombolKelas(item, kelasTujuanId === item.id, () =>
                    setKelasTujuanId(item.id),
                  ),
                )}
            </View>

            {asal && tujuan ? (
              <View
                style={[
                  styles.info,
                  { backgroundColor: theme.infoBg, borderColor: theme.infoBorder },
                ]}
              >
                <Text style={{ color: theme.infoText, fontWeight: '600' }}>
                  {asal.nama} → {tujuan.nama}
                </Text>
              </View>
            ) : null}

            <Text style={[styles.section, { color: theme.text }]}>
              3. Pemindahan praktikan
            </Text>
            {loadingPeserta ? (
              <ActivityIndicator color={theme.primary} />
            ) : peserta.length === 0 ? (
              <Text style={{ color: theme.textSecondary }}>
                Tidak ada praktikan pada kelas asal.
              </Text>
            ) : (
              peserta.map((item) => (
                <View
                  key={item.uid}
                  style={[
                    styles.person,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.personInfo}>
                    <Text style={{ color: theme.text, fontWeight: '600' }}>
                      {item.nama}
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                      {item.nim}
                    </Text>
                  </View>
                  <Pressable
                    disabled={!tujuan || proses}
                    onPress={() => jalankanPindahPraktikan(item)}
                    style={[
                      styles.action,
                      { backgroundColor: !tujuan || proses ? theme.neutralBg : theme.primary },
                    ]}
                  >
                    <Text style={{ color: !tujuan || proses ? theme.textMuted : theme.onPrimary }}>
                      Pindahkan
                    </Text>
                  </Pressable>
                </View>
              ))
            )}

            <Text style={[styles.section, { color: theme.text }]}>
              4. Pemindahan penugasan asprak
            </Text>
            {anggotaAsprak.length === 0 ? (
              <Text style={{ color: theme.textSecondary }}>
                Belum ada asprak yang ditugaskan pada kelas asal.
              </Text>
            ) : (
              anggotaAsprak.map((item) => (
                <View
                  key={item.uid}
                  style={[
                    styles.person,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.personInfo}>
                    <Text style={{ color: theme.text, fontWeight: '600' }}>
                      {item.nama}
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                      Asisten praktikum
                    </Text>
                  </View>
                  <Pressable
                    disabled={!tujuan || proses}
                    onPress={() => jalankanPindahAsprak(item)}
                    style={[
                      styles.action,
                      { backgroundColor: !tujuan || proses ? theme.neutralBg : theme.primary },
                    ]}
                  >
                    <Text style={{ color: !tujuan || proses ? theme.textMuted : theme.onPrimary }}>
                      Pindahkan
                    </Text>
                  </Pressable>
                </View>
              ))
            )}

            {proses ? (
              <ActivityIndicator color={theme.primary} style={{ marginTop: 12 }} />
            ) : null}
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
  classButton: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    minWidth: '45%',
    flexGrow: 1,
    gap: 4,
  },
  info: { borderWidth: 1, borderRadius: 10, padding: 12 },
  person: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  personInfo: { flex: 1, gap: 4 },
  action: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8 },
});
