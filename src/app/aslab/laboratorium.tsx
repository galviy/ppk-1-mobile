
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { FormSheet } from '@/components/form-sheet';
import { LoadingRow, Notice, type NoticeData } from '@/components/notice';
import { ScreenShell } from '@/components/screen-shell';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { EmptyState } from '@/components/ui/empty-state';
import { InputField } from '@/components/ui/input-field';
import { PrimaryButton } from '@/components/ui/primary-button';
import { PermissionNotice } from '@/components/device/PermissionNotice';

import { Spacing } from '@/constants/theme';
import type { FormLab, Laboratorium } from '@/data/lab-types';
import { useLaboratoriumList } from '@/hooks/use-laboratorium';
import { useKelasAsisten } from '@/hooks/use-praktikum';
import { useCurrentLocation } from '@/hooks/use-location';
import { useAuth } from '@/context/AuthContext';

import {
  GRACE_PERIOD_BAWAAN_MENIT,
  NOMINAL_DENDA_BAWAAN,
} from '@/lib/keterlambatan';
import { pesanError } from '@/lib/validasi';
import { parseInputLab } from '@/lib/validasi-lab';
import { hapusLab, tambahLab, ubahLab } from '@/services/laboratorium';

type FormState = FormLab & {
  id?: string;
  lokasi: string;
  mataKuliahKode: string;
  mataKuliahNama: string;
  gracePeriodMenit: string;
  nominalDenda: string;
  kelasIds: string[];
};

const FORM_KOSONG: FormState = {
  nama: '',
  kode: '',
  deskripsi: '',
  lokasi: '',
  mataKuliahKode: '',
  mataKuliahNama: '',
  latitude: '',
  longitude: '',
  radiusMeter: '100',
  gracePeriodMenit: String(GRACE_PERIOD_BAWAAN_MENIT),
  nominalDenda: String(NOMINAL_DENDA_BAWAAN),
  kelasIds: [],
};

export default function AslabLaboratoriumScreen() {
  return <ScreenShell>{() => <Isi />}</ScreenShell>;
}

function Isi() {
  const router = useRouter();
  const labs = useLaboratoriumList();
  const kelas = useKelasAsisten();
  const { user, firebaseUser } = useAuth();

  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hapus, setHapus] = useState<Laboratorium | null>(null);
  const [notice, setNotice] = useState<NoticeData>(null);
  const [ambilLokasi, setAmbilLokasi] = useState(false);

  const isiKoordinat = useCallback(
    (latitude: number, longitude: number) => {
      setForm((f) =>
        f
          ? {
              ...f,
              latitude: String(latitude),
              longitude: String(longitude),
            }
          : f,
      );

      setAmbilLokasi(false);
      setFormError(null);
    },
    [],
  );

  const set = (k: keyof FormState) => (v: string) => {
    setForm((f) => (f ? { ...f, [k]: v } : f));
    setFormError(null);
  };

  const simpan = async () => {
    if (!form) return;

    // Validasi enam field utama
    const { input, error } = parseInputLab(form);

    if (error) {
      setFormError(error);
      return;
    }

    // Validasi grace period
    const gracePeriodMenit = Number(
      form.gracePeriodMenit.replace(',', '.'),
    );

    if (
      !Number.isInteger(gracePeriodMenit) ||
      gracePeriodMenit < 0 ||
      gracePeriodMenit > 120
    ) {
      setFormError('Grace period harus berupa bilangan bulat 0–120 menit.');
      return;
    }

    // Validasi nominal denda
    const nominalDenda = Number(
      form.nominalDenda.replace(',', '.'),
    );

    if (
      !Number.isSafeInteger(nominalDenda) ||
      nominalDenda < 0
    ) {
      setFormError('Nominal denda harus berupa bilangan bulat minimal 0.');
      return;
    }

    // Data laboratorium
    const data = {
      ...input,
      lokasi: form.lokasi.trim(),
      mataKuliahKode: form.mataKuliahKode.trim(),
      mataKuliahNama: form.mataKuliahNama.trim(),
      gracePeriodMenit,
      nominalDenda,
    };

    setBusy(true);

    try {
      if (form.id) {
        await ubahLab(form.id, data, form.kelasIds);
      } else {
        await tambahLab(data, form.kelasIds);
      }

      setForm(null);
      setNotice({
        tipe: 'ok',
        teks: form.id
          ? 'Laboratorium diperbarui.'
          : 'Laboratorium ditambahkan.',
      });
    } catch (e) {
      setFormError(pesanError(e));
    } finally {
      setBusy(false);
    }
  };

  const konfirmasiHapus = async () => {
    if (!hapus) return;

    const target = hapus;
    setHapus(null);

    try {
      await hapusLab(target.id);
      setNotice({
        tipe: 'ok',
        teks: 'Laboratorium dihapus.',
      });
    } catch (e) {
      setNotice({
        tipe: 'err',
        teks: pesanError(e),
      });
    }
  };

  const bukaForm = (lab?: Laboratorium) => {
    setFormError(null);
    setAmbilLokasi(false);

    if (lab && kelas.loading) {
      setNotice({
        tipe: 'err',
        teks: 'Tunggu sampai daftar kelas selesai dimuat.',
      });
      return;
    }

    setForm(
      lab
        ? {
            id: lab.id,
            nama: lab.nama,
            kode: lab.kode,
            deskripsi: lab.deskripsi,
            lokasi: lab.lokasi ?? '',
            mataKuliahKode: lab.mataKuliahKode ?? '',
            mataKuliahNama: lab.mataKuliahNama ?? '',
            latitude: String(lab.latitude),
            longitude: String(lab.longitude),
            radiusMeter: String(lab.radiusMeter),
            gracePeriodMenit: String(
              lab.gracePeriodMenit ?? GRACE_PERIOD_BAWAAN_MENIT
            ),
            nominalDenda: String(
              lab.nominalDenda ?? NOMINAL_DENDA_BAWAAN
            ),

            // Mengambil kelas yang sudah terhubung ke lab ini
            kelasIds: kelas.data
              .filter((k) => k.laboratoriumId === lab.id)
              .map((k) => k.id),
          }
        : { ...FORM_KOSONG },
    );
  };

  return (
    <View style={styles.content}>
      <View style={styles.titleRow}>
        <View style={styles.flex}>
          <ThemedText type="subtitle" style={styles.pageTitle}>
            Kelola Laboratorium
          </ThemedText>

          <ThemedText themeColor="textSecondary" style={styles.small}>
            Kelola lokasi, presensi, dan pengaturan denda
          </ThemedText>
        </View>

        <PrimaryButton
          label="+ Lab"
          onPress={() => bukaForm()}
          style={styles.addBtn}
        />
      </View>

      <PrimaryButton
        label="Bulk Insert / Impor CSV"
        variant="primary"
        onPress={() => router.push('/aslab/bulk-insert')}
        style={styles.bulkBtn}
      />

      <Notice
        data={
          notice ??
          (labs.error
            ? { tipe: 'err', teks: labs.error }
            : null)
        }
      />

      {labs.error && !notice ? (
        <PrimaryButton
          label="Coba lagi"
          variant="outline"
          onPress={labs.retry}
        />
      ) : null}

      {labs.loading ? (
        <LoadingRow />
      ) : (
        <FlatList
          data={labs.data.filter((l) => !l.aslabUid || l.aslabUid === user?.uid)}
          keyExtractor={(l) => l.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              title="Belum ada laboratorium"
              message="Tekan + Lab untuk menambahkan laboratorium pertama."
            />
          }
          renderItem={({ item }) => (
            <Card style={styles.card}>
              <ThemedText type="smallBold" style={styles.cardTitle}>
                {item.nama} ({item.kode})
              </ThemedText>

              {item.deskripsi ? (
                <ThemedText
                  themeColor="textSecondary"
                  style={styles.small}
                >
                  {item.deskripsi}
                </ThemedText>
              ) : null}

              {item.lokasi ? (
                <ThemedText style={styles.small}>
                  Lokasi: {item.lokasi}
                </ThemedText>
              ) : null}

              {item.mataKuliahNama ? (
                <ThemedText style={styles.small}>
                  Mata kuliah: {item.mataKuliahNama}
                  {item.mataKuliahKode
                    ? ` (${item.mataKuliahKode})`
                    : ''}
                </ThemedText>
              ) : null}

              <ThemedText
                themeColor="textSecondary"
                style={styles.small}
              >
                Koordinat: {item.latitude.toFixed(6)},{' '}
                {item.longitude.toFixed(6)}
              </ThemedText>

              <ThemedText
                themeColor="textSecondary"
                style={styles.small}
              >
                Radius: {item.radiusMeter} m
                {' · '}
                Grace period: {item.gracePeriodMenit ?? 0} menit
              </ThemedText>

              <ThemedText
                themeColor="textSecondary"
                style={styles.small}
              >
                Denda: Rp
                {(item.nominalDenda ?? 0).toLocaleString('id-ID')}
              </ThemedText>

              <View style={styles.row}>
                <PrimaryButton
                  label="Ubah"
                  variant="outline"
                  style={styles.smallBtn}
                  onPress={() => bukaForm(item)}
                />

                <PrimaryButton
                  label="Hapus"
                  variant="danger"
                  style={styles.smallBtn}
                  onPress={() => setHapus(item)}
                />
              </View>
            </Card>
          )}
        />
      )}

      <FormSheet
        visible={form !== null}
        title={form?.id ? 'Ubah Laboratorium' : 'Tambah Laboratorium'}
        error={formError}
        busy={busy}
        onCancel={() => {
          setForm(null);
          setAmbilLokasi(false);
        }}
        onSubmit={() => void simpan()}
      >
        <ThemedText type="smallBold">
          Informasi Laboratorium
        </ThemedText>

        <InputField
          label="Nama"
          value={form?.nama ?? ''}
          placeholder="Lab Rekayasa Perangkat Lunak"
          onChangeText={set('nama')}
        />

        <InputField
          label="Kode"
          value={form?.kode ?? ''}
          placeholder="LAB-RPL"
          autoCapitalize="characters"
          onChangeText={set('kode')}
        />

        <InputField
          label="Deskripsi (opsional)"
          value={form?.deskripsi ?? ''}
          onChangeText={set('deskripsi')}
        />

        <InputField
          label="Lokasi gedung/ruang"
          value={form?.lokasi ?? ''}
          placeholder="Gedung C, Lantai 2"
          onChangeText={set('lokasi')}
        />

        <ThemedText type="smallBold">
          Informasi Mata Kuliah
        </ThemedText>

        <InputField
          label="Kode mata kuliah"
          value={form?.mataKuliahKode ?? ''}
          placeholder="PRAK-101"
          onChangeText={set('mataKuliahKode')}
        />

        <InputField
          label="Nama mata kuliah"
          value={form?.mataKuliahNama ?? ''}
          placeholder="Praktikum Pemrograman"
          onChangeText={set('mataKuliahNama')}
        />

        {/* Pilihan kelas untuk laboratorium */}
        <ThemedText type="smallBold">
          Kelas yang Menggunakan Laboratorium
        </ThemedText>

        <ThemedText
          themeColor="textSecondary"
          style={styles.small}
        >
          Pilih satu atau beberapa kelas. Satu laboratorium
          dapat digunakan oleh beberapa kelas.
        </ThemedText>

        {kelas.loading ? (
          <LoadingRow />
        ) : kelas.error ? (
          <Notice
            data={{
              tipe: 'err',
              teks: kelas.error,
            }}
          />
        ) : kelas.data.length === 0 ? (
          <ThemedText
            themeColor="textSecondary"
            style={styles.small}
          >
            Belum ada kelas. Buat kelas terlebih dahulu.
          </ThemedText>
        ) : (
          <View style={styles.kelasList}>
            {kelas.data.map((item) => {
              const aktif =
                form?.kelasIds.includes(item.id) ?? false;

              return (
                <PrimaryButton
                  key={item.id}
                  label={`${aktif ? '✓ ' : ''}${item.nama}${
                    item.laboratoriumId &&
                    item.laboratoriumId !== form?.id
                      ? ' (terhubung ke lab lain)'
                      : ''
                  }`}
                  variant={aktif ? 'primary' : 'outline'}
                  onPress={() => {
                    setForm((f) =>
                      f
                        ? {
                            ...f,
                            kelasIds: aktif
                              ? f.kelasIds.filter(
                                  (id) => id !== item.id,
                                )
                              : [...f.kelasIds, item.id],
                          }
                        : f,
                    );
                  }}
                />
              );
            })}
          </View>
        )}

        <ThemedText type="smallBold">
          Lokasi dan Presensi
        </ThemedText>

        <PrimaryButton
          label="Gunakan lokasi saya"
          variant="outline"
          onPress={() => setAmbilLokasi(true)}
          style={styles.locationBtn}
        />

        {ambilLokasi && (
          <AmbilLokasiLab
            onLokasi={isiKoordinat}
            onTutup={() => setAmbilLokasi(false)}
          />
        )}

        <InputField
          label="Latitude"
          value={form?.latitude ?? ''}
          placeholder="-7.049"
          keyboardType="numeric"
          helperText="-90 sampai 90"
          onChangeText={set('latitude')}
        />

        <InputField
          label="Longitude"
          value={form?.longitude ?? ''}
          placeholder="110.438"
          keyboardType="numeric"
          helperText="-180 sampai 180"
          onChangeText={set('longitude')}
        />

        <InputField
          label="Radius presensi (meter)"
          value={form?.radiusMeter ?? ''}
          placeholder="100"
          keyboardType="numeric"
          helperText="10 sampai 500 meter"
          onChangeText={set('radiusMeter')}
        />

        <ThemedText type="smallBold">
          Pengaturan Keterlambatan dan Denda
        </ThemedText>

        <InputField
          label="Grace period (menit)"
          value={form?.gracePeriodMenit ?? String(GRACE_PERIOD_BAWAAN_MENIT)}
          placeholder={String(GRACE_PERIOD_BAWAAN_MENIT)}
          keyboardType="numeric"
          helperText="0 sampai 120 menit"
          onChangeText={set('gracePeriodMenit')}
        />

        <InputField
          label="Nominal denda (Rupiah)"
          value={form?.nominalDenda ?? String(NOMINAL_DENDA_BAWAAN)}
          placeholder={String(NOMINAL_DENDA_BAWAAN)}
          keyboardType="numeric"
          helperText="Masukkan nominal bilangan bulat, tanpa titik atau koma"
          onChangeText={set('nominalDenda')}
        />
      </FormSheet>

      <ConfirmModal
        visible={hapus !== null}
        title="Hapus laboratorium ini?"
        message={`${hapus?.nama ?? ''} akan dihapus. Laboratorium yang masih dipakai sesi tidak dapat dihapus.`}
        confirmLabel="Ya, Hapus"
        variant="danger"
        onCancel={() => setHapus(null)}
        onConfirm={() => void konfirmasiHapus()}
      />
    </View>
  );
}

type AmbilLokasiLabProps = {
  onLokasi: (latitude: number, longitude: number) => void;
  onTutup: () => void;
};

function AmbilLokasiLab({
  onLokasi,
}: AmbilLokasiLabProps) {
  const {
    lokasi,
    statusIzin,
    gpsAktif,
    loading,
    error,
    refresh,
  } = useCurrentLocation();

  useEffect(() => {
    if (lokasi && !lokasi.mocked) {
      onLokasi(lokasi.latitude, lokasi.longitude);
    }
  }, [lokasi, onLokasi]);

  if (
    statusIzin === 'ditolak' ||
    statusIzin === 'ditolak-permanen'
  ) {
    return (
      <PermissionNotice
        jenis="lokasi"
        onRetry={refresh}
      />
    );
  }

  if (gpsAktif === false) {
    return (
      <PermissionNotice
        jenis="gps"
        onRetry={refresh}
      />
    );
  }

  if (lokasi?.mocked) {
    return (
      <PermissionNotice
        jenis="lokasi-belum-ada"
        judul="Lokasi Tidak Dapat Digunakan"
        pesan="Perangkat mendeteksi lokasi simulasi. Gunakan lokasi perangkat yang sebenarnya."
        onRetry={refresh}
      />
    );
  }

  if (error) {
    return (
      <PermissionNotice
        jenis="lokasi-belum-ada"
        onRetry={refresh}
      />
    );
  }

  if (loading || !lokasi) {
    return <LoadingRow />;
  }

  return null;
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.four,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: Spacing.three,
  },
  pageTitle: {
    fontSize: 22,
    lineHeight: 28,
  },
  small: {
    fontSize: 13,
  },
  addBtn: {
    paddingVertical: 10,
  },
  bulkBtn: {
    marginBottom: Spacing.three,
  },
  locationBtn: {
    alignSelf: 'flex-start',
  },
  list: {
    paddingBottom: Spacing.four,
    flexGrow: 1,
  },
  card: {
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  smallBtn: {
    flex: 1,
    paddingVertical: 9,
  },
  kelasList: {
    gap: 8,
  },
});
