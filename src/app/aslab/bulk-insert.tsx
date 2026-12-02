import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';

import { db } from '../../config/firebase';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { ScreenShell } from '../../components/screen-shell';
import {
  buatTemplateCsv,
  TEMPLATE_BULK,
  type JenisBulk,
} from '../../lib/bulk-templates';
import { parseBulkCsv, type HasilParseBulk } from '../../lib/bulk-parser';
import { tambahBanyakLab } from '../../services/laboratorium';
import type { InputLab } from '../../data/lab-types';
import { useTheme } from '../../hooks/use-theme';

const JENIS: JenisBulk[] = ['laboratorium', 'praktikan', 'asprak'];

const LABEL: Record<JenisBulk, string> = {
  laboratorium: 'Laboratorium',
  praktikan: 'Praktikan',
  asprak: 'Asprak',
};

export default function AslabBulkInsertScreen() {
  const [jenis, setJenis] = useState<JenisBulk>('laboratorium');
  const [hasil, setHasil] = useState<HasilParseBulk | null>(null);
  const [loading, setLoading] = useState(false);
  const [namaFile, setNamaFile] = useState('');
  const [pesan, setPesan] = useState('');
  const theme = useTheme();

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
      Alert.alert('Gagal membuat template', String(error));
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
      setPesan('');
      setHasil(null);

      const asset = file.assets[0];
      const isi = await FileSystem.readAsStringAsync(asset.uri);
      const parsed = parseBulkCsv(isi, jenis);

      setNamaFile(asset.name);
      setHasil(parsed);

      if (parsed.errors.length > 0) {
        setPesan(parsed.errors.join('\n'));
      } else {
        setPesan(
          `CSV terbaca: ${parsed.totalBaris} baris. Valid: ${parsed.totalValid}. Tidak valid: ${parsed.totalTidakValid}.`,
        );
      }
    } catch (error) {
      Alert.alert('Gagal membaca CSV', String(error));
    } finally {
      setLoading(false);
    }
  }


  async function simpanBulk() {
    if (!hasil || !hasil.berhasil) return;

    try {
      setLoading(true);

      const barisValid = hasil.baris.filter((baris) => baris.valid);

      // IMPOR LABORATORIUM
      if (jenis === 'laboratorium') {
        const data: InputLab[] = barisValid.map((baris) => {
          const row = baris.data;

          return {
            nama: row.nama,
            kode: row.kode,
            deskripsi: row.deskripsi,
            latitude: Number(row.latitude),
            longitude: Number(row.longitude),
            radiusMeter: Number(row.radiusMeter),
            ...(row.lokasi ? { lokasi: row.lokasi } : {}),
            ...(row.mataKuliahKode
              ? { mataKuliahKode: row.mataKuliahKode }
              : {}),
            ...(row.mataKuliahNama
              ? { mataKuliahNama: row.mataKuliahNama }
              : {}),
            ...(row.gracePeriodMenit !== ''
              ? { gracePeriodMenit: Number(row.gracePeriodMenit) }
              : {}),
            ...(row.nominalDenda !== ''
              ? { nominalDenda: Number(row.nominalDenda) }
              : {}),
          };
        });

        const jumlah = await tambahBanyakLab(data);
        Alert.alert('Impor berhasil', `${jumlah} laboratorium disimpan.`);
      } else {
        // Ambil akun terdaftar untuk pencocokan email.
        const usersSnapshot = await getDocs(collection(db, 'users'));

        let jumlahBerhasil = 0;
        const gagal: string[] = [];

        for (const baris of barisValid) {
          const row = baris.data;

          try {
            const email = row.email.trim().toLowerCase();

            const akun = usersSnapshot.docs.find(
              (item) =>
                String(item.data().email ?? '').trim().toLowerCase() === email,
            );

            if (!akun) {
              throw new Error(`Akun ${email} belum terdaftar.`);
            }

            const profil = akun.data();
            const uid = akun.id;
            const batch = writeBatch(db);

            if (jenis === 'praktikan') {
              if (profil.role !== 'praktikan') {
                throw new Error(`${email} bukan akun praktikan.`);
              }

              const kelasId = row.kelasId.trim();
              const kelasRef = doc(db, 'kelas', kelasId);
              const kelasSnapshot = await getDoc(kelasRef);

              if (!kelasSnapshot.exists()) {
                throw new Error(`Kelas ${kelasId} tidak ditemukan.`);
              }

              batch.update(doc(db, 'users', uid), {
                nama: row.nama.trim(),
                nim: row.nim.trim(),
                updatedAt: serverTimestamp(),
              });

              batch.set(
                doc(db, 'kelas', kelasId, 'peserta', uid),
                {
                  nama: row.nama.trim(),
                  nim: row.nim.trim(),
                },
              );

              batch.update(kelasRef, {
                pesertaUids: arrayUnion(uid),
              });
            } else {
              if (profil.role !== 'asprak' && profil.role !== 'asisten') {
                throw new Error(`${email} bukan akun asprak.`);
              }

              const kode = row.mataKuliahKode.trim();

              // Cari laboratorium berdasarkan kode mata kuliah
              const labSnapshot = await getDocs(
                query(
                  collection(db, 'laboratorium'),
                  where('mataKuliahKode', '==', kode),
                ),
              );

              if (labSnapshot.empty) {
                throw new Error(
                  `Tidak ada laboratorium untuk mata kuliah ${kode}.`,
                );
              }

              // Perbarui profil asprak
              batch.update(doc(db, 'users', uid), {
                nama: row.nama.trim(),
                ...(row.nip ? { nip: row.nip.trim() } : {}),
                mataKuliahKode: kode,
                updatedAt: serverTimestamp(),
              });

              // Tambahkan UID asprak ke laboratorium yang cocok
              labSnapshot.docs.forEach((lab) => {
                batch.update(lab.ref, {
                  asprakUids: arrayUnion(uid),
                  updatedAt: serverTimestamp(),
                });
              });

              // Tambahkan UID asprak ke kelas yang menggunakan laboratorium tersebut
              const daftarKelas = await Promise.all(
                labSnapshot.docs.map((lab) =>
                  getDocs(
                    query(
                      collection(db, 'kelas'),
                      where('laboratoriumId', '==', lab.id),
                    ),
                  ),
                ),
              );

              daftarKelas.forEach((kelasSnapshot) => {
                kelasSnapshot.docs.forEach((kelas) => {
                  batch.update(kelas.ref, {
                    asprakUids: arrayUnion(uid),
                  });
                });
              });
            }

            await batch.commit();
            jumlahBerhasil++;
          } catch (error) {
            gagal.push(
              `Baris ${baris.nomorBaris}: ${
                error instanceof Error ? error.message : String(error)
              }`,
            );
          }
        }

        if (gagal.length > 0) {
          Alert.alert(
            'Impor selesai sebagian',
            `${jumlahBerhasil} data berhasil disimpan.\n\n${gagal.join('\n')}`,
          );
          return;
        }

        Alert.alert(
          'Impor berhasil',
          `${jumlahBerhasil} ${LABEL[jenis].toLowerCase()} berhasil disimpan.`,
        );
      }

      setHasil(null);
      setNamaFile('');
      setPesan('');
    } catch (error) {
      Alert.alert(
        'Impor gagal',
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScreenShell>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.title, { color: theme.text }]}>Bulk Insert</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Impor data dari file CSV dengan pratinjau dan validasi sebelum disimpan.
        </Text>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>1. Pilih jenis data</Text>
        <View style={styles.options}>
          {JENIS.map((item) => (
          <Pressable
            key={item}
            onPress={() => {
              setJenis(item);
              setHasil(null);
              setNamaFile('');
              setPesan('');
            }}
            style={[
              styles.option,
              {
                borderColor: theme.border,
                backgroundColor:
                  jenis === item ? theme.primaryBg : theme.surface,
              },
              jenis === item && { borderColor: theme.primary },
            ]}
          >
            <Text
              style={[
                styles.optionText,
                { color: jenis === item ? theme.primaryText : theme.text },
              ]}
            >
              {LABEL[item]}
            </Text>
          </Pressable>
          ))}
        </View>

        <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: theme.primaryText }]}>
            2. Siapkan file CSV
          </Text>
          <Text style={[styles.description, { color: theme.textSecondary }]}>{TEMPLATE_BULK[jenis].deskripsi}</Text>
          <Text style={[styles.small, { color: theme.textMuted }]}>
            Kolom: {TEMPLATE_BULK[jenis].kolom.join(', ')}
          </Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => void unduhTemplate()}
          >
            <Text style={styles.primaryText}>Unduh Template CSV</Text>
          </Pressable>
        </View>

        <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: theme.primaryText }]}>
            3. Pilih file CSV
          </Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => void pilihCsv()}
            disabled={loading}
          >
            <Text style={styles.primaryText}>Pilih File CSV</Text>
          </Pressable>

          {!!namaFile && <Text style={[styles.filename, { color: theme.text }]}>File: {namaFile}</Text>}
          {!!pesan && <Text style={[styles.description, { color: theme.textSecondary }]}>{pesan}</Text>}
        </View>

        {loading && <ActivityIndicator size="large" color={theme.primary} />}

        {hasil && (
          <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
            <Text style={[styles.sectionTitle, { color: theme.primaryText }]}>
              4. Pratinjau hasil validasi
            </Text>

            <View style={styles.stats}>
              <View style={styles.stat}>
                <Text style={[styles.statNumber, { color: theme.text }]}>
                  {hasil.totalBaris}
                </Text>
                <Text style={[styles.small, { color: theme.textMuted }]}>Total</Text>
              </View>
              <View style={styles.stat}>
                <Text
                  style={[
                    styles.statNumber,
                    { color: theme.success },
                  ]}
                >
                  {hasil.totalValid}
                </Text>
                <Text style={[styles.small, { color: theme.textMuted }]}>Valid</Text>
              </View>
              <View style={styles.stat}>
                <Text
                  style={[
                    styles.statNumber,
                    { color: theme.danger },
                  ]}
                >
                  {hasil.totalTidakValid}
                </Text>
                <Text style={[styles.small, { color: theme.textMuted }]}>Tidak valid</Text>
              </View>
            </View>

            {hasil.baris.map((baris) => (
              <View
                key={baris.nomorBaris}
                style={[
                  styles.previewRow,
                  { borderTopColor: theme.borderSubtle },
                ]}
              >
                <Text style={[styles.previewTitle, { color: theme.text }]}>
                  Baris {baris.nomorBaris} · {baris.data.nama || '(tanpa nama)'}
                </Text>
                <Text style={{ color: baris.valid ? theme.success : theme.danger }}>
                  {baris.valid ? 'Valid' : baris.errors.join(' ')}
                </Text>
              </View>
            ))}

            <Pressable
              style={[
                styles.primaryButton,
                (!hasil.berhasil || loading || hasil.totalValid === 0) &&
                  styles.disabledButton,
              ]}
              disabled={!hasil.berhasil || loading || hasil.totalValid === 0}
              onPress={() => void simpanBulk()}
            >
              <Text style={styles.primaryText}>
                Simpan {hasil.totalValid} {LABEL[jenis]}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 40,
    gap: 14,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
  },
  subtitle: {
    lineHeight: 21,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  option: {
    borderWidth: 1,
    borderRadius: 9,
    padding: 11,
  },
  optionActive: {
  },
  optionText: {
    fontWeight: '600',
  },
  optionTextActive: {
  },
  panel: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  description: {
    lineHeight: 20,
  },
  small: {
    fontSize: 12,
  },
  secondaryButton: {
    backgroundColor: '#DBEAFE',
    borderWidth: 1,
    borderColor: '#2563EB',
    borderRadius: 9,
    padding: 14,
    alignItems: 'center',
    marginTop: 6,
  },

  secondaryText: {
    color: '#1D4ED8',
    fontWeight: '700',
  },

  primaryButton: {
    backgroundColor: '#2563EB',
    borderRadius: 9,
    padding: 14,
    alignItems: 'center',
    marginTop: 6,
  },

  primaryText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.45,
  },
  filename: {
    fontWeight: '600',
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 10,
  },
  stat: {
    alignItems: 'center',
    gap: 3,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '700',
  },
  previewRow: {
    borderTopWidth: 1,
    paddingVertical: 9,
    gap: 4,
  },
  previewTitle: {
    fontWeight: '600',
  },
  warning: {
    padding: 10,
    borderRadius: 8,
    lineHeight: 20,
  },
});