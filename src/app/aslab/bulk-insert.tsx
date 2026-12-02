import { useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { ScreenShell } from '@/components/screen-shell';
import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import type { InputLab } from '@/data/lab-types';
import { useKelasAsisten } from '@/hooks/use-praktikum';
import { useLaboratoriumList } from '@/hooks/use-laboratorium';
import { useTheme } from '@/hooks/use-theme';
import { parseBulkCsv, validasiBarisBulk } from '@/lib/bulk-parser';
import {
  buatBarisKosong,
  buatTemplateCsv,
  TEMPLATE_BULK,
  type JenisBulk,
} from '@/lib/bulk-templates';
import {
  GRACE_PERIOD_BAWAAN_MENIT,
  NOMINAL_DENDA_BAWAAN,
} from '@/lib/keterlambatan';
import { tambahAsprakKeLab, tambahPraktikanKeLab } from '@/services/aslab';
import { tambahBanyakLab } from '@/services/laboratorium';

const JENIS: JenisBulk[] = ['laboratorium', 'praktikan', 'asprak'];

const LABEL: Record<JenisBulk, string> = {
  laboratorium: 'Laboratorium',
  praktikan: 'Praktikan',
  asprak: 'Asprak',
};

const LABEL_KOLOM: Record<string, string> = {
  nama: 'Nama',
  kode: 'Kode',
  deskripsi: 'Deskripsi',
  lokasi: 'Lokasi gedung/ruang',
  mataKuliahKode: 'Kode mata kuliah',
  mataKuliahNama: 'Nama mata kuliah',
  latitude: 'Latitude',
  longitude: 'Longitude',
  radiusMeter: 'Radius presensi (m)',
  gracePeriodMenit: 'Grace period (menit)',
  nominalDenda: 'Nominal denda (Rp)',
  email: 'Email akun',
  nim: 'NIM',
  nip: 'NIP / ID asprak',
};

const KOLOM_ANGKA = new Set(['radiusMeter', 'gracePeriodMenit', 'nominalDenda']);
const MAKS_LAB_OTOMATIS = 20;

type BarisEdit = {
  id: number;
  data: Record<string, string>;
  errors: string[];
  /** Diterima = ikut disimpan. Baris yang masih tidak valid tidak bisa diterima. */
  diterima: boolean;
  /** Pesan kegagalan dari penyimpanan terakhir (mis. akun belum terdaftar). */
  galatSimpan?: string;
};

type ParameterOtomatis = {
  kode: string;
  nama: string;
  jumlah: string;
  latitude: string;
  longitude: string;
  radiusMeter: string;
};

const OTOMATIS_AWAL: ParameterOtomatis = {
  kode: '',
  nama: '',
  jumlah: '2',
  latitude: '',
  longitude: '',
  radiusMeter: '100',
};

function barisBaru(
  jenis: JenisBulk,
  id: number,
  isian: Record<string, string> = {},
  diterimaBilaValid = false,
): BarisEdit {
  const data = { ...buatBarisKosong(jenis), ...isian };
  const errors = validasiBarisBulk(jenis, data);
  return { id, data, errors, diterima: diterimaBilaValid && errors.length === 0 };
}

const pesanError = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function AslabBulkInsertScreen() {
  const router = useRouter();
  const theme = useTheme();
  const labs = useLaboratoriumList();
  const kelas = useKelasAsisten();

  const [jenis, setJenis] = useState<JenisBulk>('laboratorium');
  const [baris, setBaris] = useState<BarisEdit[]>([]);
  const [loading, setLoading] = useState(false);
  const [namaFile, setNamaFile] = useState('');
  const [pesan, setPesan] = useState('');
  const [labTujuanId, setLabTujuanId] = useState('');
  const [kelasTujuanId, setKelasTujuanId] = useState('');
  const [otomatis, setOtomatis] = useState<ParameterOtomatis>(OTOMATIS_AWAL);
  const idBerikut = useRef(1);

  const labTujuan = labs.data.find((l) => l.id === labTujuanId);
  const kelasLab = useMemo(
    () => kelas.data.filter((k) => k.laboratoriumId === labTujuanId),
    [kelas.data, labTujuanId],
  );

  const jumlahDiterima = baris.filter((b) => b.diterima).length;
  const jumlahPerluDiperbaiki = baris.filter((b) => b.errors.length > 0).length;
  const jumlahDitolak = baris.length - jumlahDiterima - jumlahPerluDiperbaiki;

  const butuhLabTujuan = jenis !== 'laboratorium';
  const butuhPilihKelas = jenis === 'praktikan' && kelasLab.length > 1;
  const kelasEfektifId =
    jenis === 'praktikan'
      ? kelasLab.length === 1
        ? kelasLab[0].id
        : kelasTujuanId
      : '';

  const alasanTidakBisaSimpan = (() => {
    if (jumlahDiterima === 0) return 'Belum ada baris yang diterima.';
    if (butuhLabTujuan && !labTujuanId) return 'Pilih laboratorium tujuan terlebih dahulu.';
    if (butuhPilihKelas && !kelasTujuanId) return 'Pilih kelas tujuan terlebih dahulu.';
    return null;
  })();

  function gantiJenis(item: JenisBulk) {
    setJenis(item);
    setBaris([]);
    setNamaFile('');
    setPesan('');
    setLabTujuanId('');
    setKelasTujuanId('');
  }

  function tambahBaris(isian: Record<string, string> = {}, diterimaBilaValid = false) {
    setBaris((lama) => [...lama, barisBaru(jenis, idBerikut.current++, isian, diterimaBilaValid)]);
  }

  function ubahKolom(id: number, kolom: string, nilai: string) {
    setBaris((lama) =>
      lama.map((b) => {
        if (b.id !== id) return b;
        const data = { ...b.data, [kolom]: nilai };
        const errors = validasiBarisBulk(jenis, data);
        // Baris yang baru menjadi valid langsung diterima; yang rusak otomatis ditolak.
        const diterima = errors.length === 0 ? b.diterima || b.errors.length > 0 : false;
        return { ...b, data, errors, diterima, galatSimpan: undefined };
      }),
    );
  }

  function ubahTerima(id: number) {
    setBaris((lama) =>
      lama.map((b) =>
        b.id === id && b.errors.length === 0 ? { ...b, diterima: !b.diterima } : b,
      ),
    );
  }

  function hapusBaris(id: number) {
    setBaris((lama) => lama.filter((b) => b.id !== id));
  }

  function terimaSemuaValid() {
    setBaris((lama) => lama.map((b) => (b.errors.length === 0 ? { ...b, diterima: true } : b)));
  }

  function tolakSemua() {
    setBaris((lama) => lama.map((b) => ({ ...b, diterima: false })));
  }

  async function unduhTemplate() {
    try {
      const direktori = FileSystem.cacheDirectory;
      if (!direktori) {
        Alert.alert('Gagal', 'Direktori penyimpanan sementara tidak tersedia.');
        return;
      }

      const uri = `${direktori}template-${jenis}.csv`;
      await FileSystem.writeAsStringAsync(uri, buatTemplateCsv(jenis), {
        encoding: FileSystem.EncodingType.UTF8,
      });

      const tersedia = await Sharing.isAvailableAsync();
      if (!tersedia) {
        Alert.alert('Template dibuat', `File tersimpan sementara di ${uri}`);
        return;
      }

      await Sharing.shareAsync(uri, {
        mimeType: 'text/csv',
        dialogTitle: `Simpan ${TEMPLATE_BULK[jenis].nama}`,
      });
    } catch (error) {
      Alert.alert('Gagal membuat template', pesanError(error));
    }
  }

  async function pilihCsv() {
    try {
      const file = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel'],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (file.canceled || !file.assets?.[0]) return;

      setLoading(true);
      const asset = file.assets[0];
      const isi = await FileSystem.readAsStringAsync(asset.uri);
      const parsed = parseBulkCsv(isi, jenis);

      setNamaFile(asset.name);

      if (parsed.errors.length > 0) {
        setBaris([]);
        setPesan(parsed.errors.join('\n'));
        return;
      }

      // Semua baris masuk daftar: yang valid otomatis diterima, sisanya bisa diperbaiki.
      setBaris(
        parsed.baris.map((item) => ({
          id: idBerikut.current++,
          data: item.data,
          errors: item.errors,
          diterima: item.valid,
        })),
      );
      setPesan(
        `CSV terbaca: ${parsed.totalBaris} baris. Valid: ${parsed.totalValid}. Perlu diperbaiki: ${parsed.totalTidakValid}.`,
      );
    } catch (error) {
      Alert.alert('Gagal membaca CSV', pesanError(error));
    } finally {
      setLoading(false);
    }
  }

  /** Membuat beberapa laboratorium sekaligus dari satu mata kuliah (dapat diedit sebelum disimpan). */
  function buatLabDariMataKuliah() {
    const jumlah = Number(otomatis.jumlah);
    if (!otomatis.kode.trim() || !otomatis.nama.trim()) {
      Alert.alert('Data belum lengkap', 'Isi kode dan nama mata kuliah.');
      return;
    }
    if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > MAKS_LAB_OTOMATIS) {
      Alert.alert('Jumlah tidak valid', `Jumlah laboratorium harus 1–${MAKS_LAB_OTOMATIS}.`);
      return;
    }

    const kodeMk = otomatis.kode.trim();
    const namaMk = otomatis.nama.trim();
    const baru: BarisEdit[] = [];

    for (let i = 1; i <= jumlah; i++) {
      baru.push(
        barisBaru(
          'laboratorium',
          idBerikut.current++,
          {
            nama: `Lab ${namaMk} ${i}`,
            kode: `${kodeMk}-${i}`,
            mataKuliahKode: kodeMk,
            mataKuliahNama: namaMk,
            latitude: otomatis.latitude.trim(),
            longitude: otomatis.longitude.trim(),
            radiusMeter: otomatis.radiusMeter.trim(),
            gracePeriodMenit: String(GRACE_PERIOD_BAWAAN_MENIT),
            nominalDenda: String(NOMINAL_DENDA_BAWAAN),
          },
          true,
        ),
      );
    }

    setBaris((lama) => [...lama, ...baru]);
    setPesan(`${jumlah} laboratorium dibuat dari mata kuliah ${kodeMk}. Periksa lalu simpan.`);
  }

  async function simpan() {
    if (alasanTidakBisaSimpan) return;

    const terpilih = baris.filter((b) => b.diterima && b.errors.length === 0);

    try {
      setLoading(true);

      if (jenis === 'laboratorium') {
        const data: InputLab[] = terpilih.map(({ data: row }) => ({
          nama: row.nama,
          kode: row.kode,
          deskripsi: row.deskripsi,
          latitude: Number(row.latitude),
          longitude: Number(row.longitude),
          radiusMeter: Number(row.radiusMeter),
          ...(row.lokasi ? { lokasi: row.lokasi } : {}),
          ...(row.mataKuliahKode ? { mataKuliahKode: row.mataKuliahKode } : {}),
          ...(row.mataKuliahNama ? { mataKuliahNama: row.mataKuliahNama } : {}),
          ...(row.gracePeriodMenit !== ''
            ? { gracePeriodMenit: Number(row.gracePeriodMenit) }
            : {}),
          ...(row.nominalDenda !== '' ? { nominalDenda: Number(row.nominalDenda) } : {}),
        }));

        const jumlah = await tambahBanyakLab(data);
        setBaris((lama) => lama.filter((b) => !terpilih.some((t) => t.id === b.id)));
        Alert.alert('Impor berhasil', `${jumlah} laboratorium disimpan.`);
        return;
      }

      const hasil =
        jenis === 'praktikan'
          ? await tambahPraktikanKeLab(
              labTujuanId,
              kelasEfektifId || null,
              terpilih.map((b) => ({
                kunci: String(b.id),
                email: b.data.email,
                nama: b.data.nama,
                nim: b.data.nim,
              })),
            )
          : await tambahAsprakKeLab(
              labTujuanId,
              terpilih.map((b) => ({
                kunci: String(b.id),
                email: b.data.email,
                nama: b.data.nama,
                nip: b.data.nip,
              })),
            );

      const gagal = new Map(hasil.filter((h) => !h.ok).map((h) => [h.kunci, h.pesan ?? 'Gagal.']));
      const berhasil = hasil.length - gagal.size;

      // Baris yang berhasil dihapus dari daftar; yang gagal tetap ada beserta alasannya.
      setBaris((lama) =>
        lama
          .filter((b) => !terpilih.some((t) => t.id === b.id) || gagal.has(String(b.id)))
          .map((b) => (gagal.has(String(b.id)) ? { ...b, galatSimpan: gagal.get(String(b.id)) } : b)),
      );

      Alert.alert(
        gagal.size > 0 ? 'Impor selesai sebagian' : 'Impor berhasil',
        gagal.size > 0
          ? `${berhasil} ${LABEL[jenis].toLowerCase()} disimpan, ${gagal.size} gagal. Lihat alasan pada baris yang tersisa.`
          : `${berhasil} ${LABEL[jenis].toLowerCase()} disimpan ke ${labTujuan?.nama ?? 'laboratorium'}.`,
      );
    } catch (error) {
      Alert.alert('Impor gagal', pesanError(error));
    } finally {
      setLoading(false);
    }
  }

  const panel = [styles.panel, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }];

  const chip = (aktif: boolean) => [
    styles.option,
    {
      borderColor: aktif ? theme.primary : theme.border,
      backgroundColor: aktif ? theme.primaryBg : theme.surface,
    },
  ];

  return (
<ScreenShell safeBottom>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ThemedText type="linkPrimary">← Kembali</ThemedText>
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Bulk / Single Insert</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Tiga jenis data dipisah. Setiap baris dapat diterima, ditolak, diperbaiki, atau
          dilengkapi sebelum disimpan.
        </Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>1. Pilih jenis data</Text>
        <View style={styles.options}>
          {JENIS.map((item) => (
            <Pressable key={item} onPress={() => gantiJenis(item)} style={chip(jenis === item)}>
              <Text
                style={[styles.optionText, { color: jenis === item ? theme.primaryText : theme.text }]}
              >
                {LABEL[item]}
              </Text>
            </Pressable>
          ))}
        </View>

        {butuhLabTujuan ? (
          <View style={panel}>
            <Text style={[styles.sectionTitle, { color: theme.primaryText }]}>
              2. Pilih laboratorium tujuan
            </Text>
            {labs.loading ? (
              <ActivityIndicator color={theme.primary} />
            ) : labs.data.length === 0 ? (
              <Text style={{ color: theme.textSecondary }}>
                Belum ada laboratorium. Buat laboratorium terlebih dahulu.
              </Text>
            ) : (
              <View style={styles.options}>
                {labs.data.map((lab) => (
                  <Pressable
                    key={lab.id}
                    onPress={() => {
                      setLabTujuanId(lab.id);
                      setKelasTujuanId('');
                    }}
                    style={chip(labTujuanId === lab.id)}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        { color: labTujuanId === lab.id ? theme.primaryText : theme.text },
                      ]}
                    >
                      {lab.nama}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}

            {jenis === 'praktikan' && labTujuanId ? (
              kelasLab.length === 0 ? (
                <Text style={[styles.small, { color: theme.warning }]}>
                  Laboratorium ini belum terhubung ke kelas. Praktikan hanya ditambahkan ke
                  laboratorium; hubungkan kelas pada menu Ubah Laboratorium agar bisa presensi.
                </Text>
              ) : kelasLab.length === 1 ? (
                <Text style={[styles.small, { color: theme.textSecondary }]}>
                  Kelas tujuan: {kelasLab[0].nama}
                </Text>
              ) : (
                <>
                  <Text style={[styles.small, { color: theme.textSecondary }]}>
                    Laboratorium ini dipakai beberapa kelas. Pilih kelas tujuan:
                  </Text>
                  <View style={styles.options}>
                    {kelasLab.map((k) => (
                      <Pressable
                        key={k.id}
                        onPress={() => setKelasTujuanId(k.id)}
                        style={chip(kelasTujuanId === k.id)}
                      >
                        <Text
                          style={[
                            styles.optionText,
                            { color: kelasTujuanId === k.id ? theme.primaryText : theme.text },
                          ]}
                        >
                          {k.nama}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )
            ) : null}
          </View>
        ) : (
          <View style={panel}>
            <Text style={[styles.sectionTitle, { color: theme.primaryText }]}>
              2. Buat otomatis dari satu mata kuliah (opsional)
            </Text>
            <Text style={[styles.description, { color: theme.textSecondary }]}>
              Membuat beberapa laboratorium sekaligus untuk satu mata kuliah. Hasilnya masuk ke
              daftar di bawah dan masih bisa diubah.
            </Text>
            <KolomInput
              label="Kode mata kuliah"
              value={otomatis.kode}
              onChangeText={(v) => setOtomatis((o) => ({ ...o, kode: v }))}
              placeholder="SO-01"
            />
            <KolomInput
              label="Nama mata kuliah"
              value={otomatis.nama}
              onChangeText={(v) => setOtomatis((o) => ({ ...o, nama: v }))}
              placeholder="Sistem Operasi"
            />
            <KolomInput
              label={`Jumlah laboratorium (1–${MAKS_LAB_OTOMATIS})`}
              value={otomatis.jumlah}
              onChangeText={(v) => setOtomatis((o) => ({ ...o, jumlah: v }))}
              numerik
            />
            <KolomInput
              label="Latitude"
              value={otomatis.latitude}
              onChangeText={(v) => setOtomatis((o) => ({ ...o, latitude: v }))}
              placeholder="-7.0490"
            />
            <KolomInput
              label="Longitude"
              value={otomatis.longitude}
              onChangeText={(v) => setOtomatis((o) => ({ ...o, longitude: v }))}
              placeholder="110.4380"
            />
            <KolomInput
              label="Radius presensi (m)"
              value={otomatis.radiusMeter}
              onChangeText={(v) => setOtomatis((o) => ({ ...o, radiusMeter: v }))}
              numerik
            />
            <Pressable style={styles.primaryButton} onPress={buatLabDariMataKuliah}>
              <Text style={styles.primaryText}>Buat daftar laboratorium</Text>
            </Pressable>
          </View>
        )}

        <View style={panel}>
          <Text style={[styles.sectionTitle, { color: theme.primaryText }]}>
            3. Isi data
          </Text>
          <Text style={[styles.description, { color: theme.textSecondary }]}>
            {TEMPLATE_BULK[jenis].deskripsi}
          </Text>
          <Text style={[styles.small, { color: theme.textMuted }]}>
            Kolom: {TEMPLATE_BULK[jenis].kolom.join(', ')}
          </Text>

          <Pressable style={styles.primaryButton} onPress={() => void unduhTemplate()}>
            <Text style={styles.primaryText}>Unduh Template CSV</Text>
          </Pressable>
          <Pressable
            style={[styles.primaryButton, loading && styles.disabledButton]}
            onPress={() => void pilihCsv()}
            disabled={loading}
          >
            <Text style={styles.primaryText}>Pilih File CSV</Text>
          </Pressable>
          <Pressable
            style={[styles.secondaryButton, { borderColor: theme.primary }]}
            onPress={() => tambahBaris(jenis === 'laboratorium' ? defaultLabKosong() : {})}
          >
            <Text style={[styles.secondaryText, { color: theme.primaryText }]}>
              + Tambah satu baris manual
            </Text>
          </Pressable>

          {!!namaFile && <Text style={[styles.filename, { color: theme.text }]}>File: {namaFile}</Text>}
          {!!pesan && <Text style={[styles.description, { color: theme.textSecondary }]}>{pesan}</Text>}
        </View>

        {loading && <ActivityIndicator size="large" color={theme.primary} />}

        {baris.length > 0 && (
          <View style={panel}>
            <Text style={[styles.sectionTitle, { color: theme.primaryText }]}>
              4. Tinjau & atur baris
            </Text>

            <View style={styles.stats}>
              <Stat label="Diterima" nilai={jumlahDiterima} warna={theme.success} />
              <Stat label="Ditolak" nilai={jumlahDitolak} warna={theme.textMuted} />
              <Stat label="Perlu diperbaiki" nilai={jumlahPerluDiperbaiki} warna={theme.danger} />
            </View>

            <View style={styles.row}>
              <Pressable style={[styles.smallButton, { borderColor: theme.primary }]} onPress={terimaSemuaValid}>
                <Text style={{ color: theme.primaryText, fontWeight: '600' }}>Terima semua valid</Text>
              </Pressable>
              <Pressable style={[styles.smallButton, { borderColor: theme.border }]} onPress={tolakSemua}>
                <Text style={{ color: theme.text, fontWeight: '600' }}>Tolak semua</Text>
              </Pressable>
            </View>

            {baris.map((item, indeks) => {
              const perluDiperbaiki = item.errors.length > 0;
              const warnaStatus = perluDiperbaiki
                ? theme.danger
                : item.diterima
                  ? theme.success
                  : theme.textMuted;
              const labelStatus = perluDiperbaiki
                ? 'Perlu diperbaiki'
                : item.diterima
                  ? 'Diterima'
                  : 'Ditolak';

              return (
                <View
                  key={item.id}
                  style={[
                    styles.previewRow,
                    { borderColor: warnaStatus, backgroundColor: theme.background },
                  ]}
                >
                  <View style={styles.rowHeader}>
                    <Text style={[styles.previewTitle, { color: theme.text }]}>
                      {indeks + 1}. {item.data.nama || '(tanpa nama)'}
                    </Text>
                    <Text style={{ color: warnaStatus, fontWeight: '700' }}>{labelStatus}</Text>
                  </View>

                  {TEMPLATE_BULK[jenis].kolom.map((kolom) => (
                    <KolomInput
                      key={kolom}
                      label={`${LABEL_KOLOM[kolom] ?? kolom}${
                        TEMPLATE_BULK[jenis].kolomWajib.includes(kolom) ? ' *' : ''
                      }`}
                      value={item.data[kolom] ?? ''}
                      onChangeText={(v) => ubahKolom(item.id, kolom, v)}
                      numerik={KOLOM_ANGKA.has(kolom)}
                      tandaiKosong={
                        (item.data[kolom] ?? '') === '' &&
                        TEMPLATE_BULK[jenis].kolomWajib.includes(kolom)
                      }
                    />
                  ))}

                  {perluDiperbaiki ? (
                    <Text style={{ color: theme.danger, lineHeight: 19 }}>
                      {item.errors.join('\n')}
                    </Text>
                  ) : null}
                  {item.galatSimpan ? (
                    <Text style={{ color: theme.danger, lineHeight: 19 }}>
                      Gagal disimpan: {item.galatSimpan}
                    </Text>
                  ) : null}

                  <View style={styles.row}>
                    <Pressable
                      disabled={perluDiperbaiki}
                      onPress={() => ubahTerima(item.id)}
                      style={[
                        styles.smallButton,
                        {
                          borderColor: perluDiperbaiki ? theme.border : theme.primary,
                          opacity: perluDiperbaiki ? 0.45 : 1,
                        },
                      ]}
                    >
                      <Text style={{ color: theme.primaryText, fontWeight: '600' }}>
                        {item.diterima ? 'Tolak' : 'Terima'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => hapusBaris(item.id)}
                      style={[styles.smallButton, { borderColor: theme.danger }]}
                    >
                      <Text style={{ color: theme.danger, fontWeight: '600' }}>Hapus baris</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}

            {alasanTidakBisaSimpan ? (
              <Text style={[styles.small, { color: theme.textMuted }]}>{alasanTidakBisaSimpan}</Text>
            ) : null}

            <Pressable
              style={[
                styles.primaryButton,
                (loading || alasanTidakBisaSimpan !== null) && styles.disabledButton,
              ]}
              disabled={loading || alasanTidakBisaSimpan !== null}
              onPress={() => void simpan()}
            >
              <Text style={styles.primaryText}>
                Simpan {jumlahDiterima} {LABEL[jenis]}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </ScreenShell>
  );
}

/** Nilai awal baris laboratorium manual: kebijakan bawaan agar tidak perlu diisi satu per satu. */
function defaultLabKosong(): Record<string, string> {
  return {
    radiusMeter: '100',
    gracePeriodMenit: String(GRACE_PERIOD_BAWAAN_MENIT),
    nominalDenda: String(NOMINAL_DENDA_BAWAAN),
  };
}

function Stat({ label, nilai, warna }: { label: string; nilai: number; warna: string }) {
  const theme = useTheme();
  return (
    <View style={styles.stat}>
      <Text style={[styles.statNumber, { color: warna }]}>{nilai}</Text>
      <Text style={[styles.small, { color: theme.textMuted }]}>{label}</Text>
    </View>
  );
}

type KolomInputProps = {
  label: string;
  value: string;
  onChangeText: (nilai: string) => void;
  placeholder?: string;
  numerik?: boolean;
  tandaiKosong?: boolean;
};

function KolomInput({
  label,
  value,
  onChangeText,
  placeholder,
  numerik = false,
  tandaiKosong = false,
}: KolomInputProps) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.small, { color: theme.textSecondary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textMuted}
        keyboardType={numerik ? 'numeric' : 'default'}
        autoCapitalize="none"
        autoCorrect={false}
        style={[
          styles.input,
          {
            color: theme.text,
            backgroundColor: theme.background,
            borderColor: tandaiKosong ? theme.danger : theme.border,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, gap: 14 },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { lineHeight: 21 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { borderWidth: 1, borderRadius: 9, padding: 11 },
  optionText: { fontWeight: '600' },
  panel: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 10 },
  description: { lineHeight: 20 },
  small: { fontSize: 12 },
  primaryButton: {
    backgroundColor: '#2563EB',
    borderRadius: 9,
    padding: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryText: { color: '#FFFFFF', fontWeight: '700' },
  secondaryButton: {
    borderWidth: 1.5,
    borderRadius: 9,
    padding: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  secondaryText: { fontWeight: '700' },
  disabledButton: { opacity: 0.45 },
  filename: { fontWeight: '600' },
  stats: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10 },
  stat: { alignItems: 'center', gap: 3 },
  statNumber: { fontSize: 22, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  smallButton: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 9,
    paddingVertical: 10,
    alignItems: 'center',
  },
  previewRow: { borderWidth: 1.5, borderRadius: 10, padding: 12, gap: 8 },
  previewTitle: { fontWeight: '700', flex: 1 },
  field: { gap: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
});
