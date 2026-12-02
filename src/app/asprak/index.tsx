// Tab "Sesi" (asprak): CRUD jadwal/sesi + buka/tutup, real-time dari Firestore.
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { InputField } from '@/components/ui/input-field';
import { FormSheet } from '@/components/form-sheet';
import { LoadingRow, Notice, type NoticeData } from '@/components/notice';
import { ScreenShell } from '@/components/screen-shell';
import { SesiAksi } from '@/components/sesi-aksi';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBadge } from '@/components/ui/status-badge';
import { Spacing } from '@/constants/theme';
import type { Laboratorium } from '@/data/lab-types';
import type { InputSesi, Sesi } from '@/data/models';
import { useAuth } from '@/context/AuthContext';
import { useSesiAsprak } from '@/hooks/use-praktikum';
import { formatRupiah, kebijakanDariLab } from '@/lib/keterlambatan';
import { useLaboratoriumList } from '@/hooks/use-laboratorium';
import { cekSesi, pesanError } from '@/lib/validasi';
import { hapusSesi, tambahSesi, ubahSesi } from '@/services/praktikum';
import { useTheme } from '../../hooks/use-theme';

type FormState = InputSesi & { id?: string };
const hariIni = () => new Date().toISOString().slice(0, 10);
const formKosong = (kelasId = ''): FormState => ({
  kelasId, namaPraktikum: '', tanggal: hariIni(), jamMulai: '13:00', jamSelesai: '15:00', ruang: '', laboratoriumId: '',
});

export default function AsistenSesiScreen() {
  return <ScreenShell>{() => <Isi />}</ScreenShell>;
}

function Isi() {
  const theme = useTheme();
  const { user } = useAuth();
  // FR-S4-02.1: hanya kelas/sesi tempat uid tercantum di asprakUids (real-time)
  const asprak = useSesiAsprak(user?.uid ?? null);
  const kelas = { data: asprak.kelas, loading: asprak.loading, error: asprak.error, retry: asprak.retry };
  const sesi = { data: asprak.sesi, loading: asprak.loading, error: asprak.error, retry: asprak.retry };
  const laboratorium = useLaboratoriumList();
  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hapus, setHapus] = useState<Sesi | null>(null);
  const [notice, setNotice] = useState<NoticeData>(null);

  const namaKelas = useMemo(
    () => Object.fromEntries(kelas.data.map((k) => [k.id, k.nama])) as Record<string, string>,
    [kelas.data],
  );

  const bukaForm = (f: FormState) => {
    setFormError(null);
    setForm(f);
  };

  const simpan = async () => {
    if (!form) return;
    const msg = cekSesi(form);
    if (msg) return setFormError(msg);
    const labTerpilih = laboratorium.data.find((lab) => lab.id === form.laboratoriumId);
    if (!labTerpilih) return setFormError('Pilih laboratorium yang tersedia terlebih dahulu.');
    setBusy(true);
    try {
      const dataSimpan: InputSesi = { ...form, ruang: labTerpilih.nama };
      if (form.id) await ubahSesi(form.id, dataSimpan);
      else await tambahSesi(dataSimpan);
      setForm(null);
      setNotice({ tipe: 'ok', teks: form.id ? 'Sesi diperbarui.' : 'Sesi ditambahkan.' });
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
      await hapusSesi(target.id);
      setNotice({ tipe: 'ok', teks: 'Sesi dihapus.' });
    } catch (e) {
      setNotice({ tipe: 'err', teks: pesanError(e) });
    }
  };

  const set = (k: keyof FormState) => (v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const error = kelas.error ?? sesi.error ?? laboratorium.error;

  return (
    <View style={styles.content}>
      <View style={styles.titleRow}>
        <View style={styles.flex}>
          <ThemedText type="subtitle" style={styles.pageTitle}>Jadwal & Sesi</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.small}>Kelola sesi pada kelas yang menjadi tanggung jawab Anda</ThemedText>
        </View>
        <PrimaryButton
          label="+ Sesi"
          disabled={kelas.data.length === 0}
          onPress={() => bukaForm(formKosong(kelas.data[0]?.id))}
          style={styles.addBtn}
        />
      </View>

      <Notice
        data={notice ?? (error ? { tipe: 'err', teks: error } : null)}
        onRetry={notice ? undefined : () => { kelas.retry(); sesi.retry(); laboratorium.retry(); }}
      />

      {sesi.loading || kelas.loading || laboratorium.loading ? (
        <LoadingRow />
      ) : (
        <FlatList
          data={sesi.data}
          keyExtractor={(s) => s.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            kelas.data.length === 0 ? (
              <EmptyState title="Belum ada kelas yang ditugaskan" message="Hubungi Aslab untuk penugasan kelas atau laboratorium Anda." />
            ) : (
              <EmptyState title="Belum ada sesi" message="Tekan + Sesi untuk menambahkan jadwal praktikum." />
            )
          }
          renderItem={({ item }) => (
            <KartuSesi
              sesi={item}
              namaKelas={namaKelas[item.kelasId] ?? 'Kelas dihapus'}
              lab={laboratorium.data.find((l) => l.id === item.laboratoriumId)}
              onEdit={() => bukaForm({ ...item, laboratoriumId: item.laboratoriumId ?? '' })}
              onHapus={() => setHapus(item)}
              onResult={(tipe, teks) => setNotice({ tipe, teks })}
            />
          )}
        />
      )}

      <FormSheet
        visible={form !== null}
        title={form?.id ? 'Ubah Sesi' : 'Tambah Sesi'}
        error={formError}
        busy={busy}
        onCancel={() => setForm(null)}
        onSubmit={() => void simpan()}>
        <ThemedText type="small" themeColor="textSecondary">Kelas</ThemedText>
        <View style={styles.chips}>
          {kelas.data.map((k) => {
            const aktif = form?.kelasId === k.id;
            return (
              <Pressable
                key={k.id}
                onPress={() => set('kelasId')(k.id)}
                style={[styles.chip, { backgroundColor: aktif ? theme.primary : theme.secondaryBg }]}>
                <Text style={[styles.chipText, { color: aktif ? theme.onPrimary : theme.secondaryText }]}>{k.nama}</Text>
              </Pressable>
            );
          })}
        </View>
        <ThemedText type="small" themeColor="textSecondary">Laboratorium</ThemedText>
        {laboratorium.data.length === 0 ? (
          <ThemedText type="small" style={{ color: theme.danger }}>Belum ada laboratorium. Tambahkan data laboratorium terlebih dahulu.</ThemedText>
        ) : (
          <View style={styles.chips}>
            {laboratorium.data.map((lab) => {
              const aktif = form?.laboratoriumId === lab.id;
              return (
                <Pressable
                  key={lab.id}
                  onPress={() => setForm((f) => f ? { ...f, laboratoriumId: lab.id, ruang: lab.nama } : f)}
                  style={[styles.chip, { backgroundColor: aktif ? theme.primary : theme.secondaryBg }]}
                >
                  <Text style={[styles.chipText, { color: aktif ? theme.onPrimary : theme.secondaryText }]}>{lab.nama}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <InputField label="Nama praktikum" value={form?.namaPraktikum ?? ''} onChangeText={set('namaPraktikum')} placeholder="Modul 1 — Siklus Hidup" />
        <InputField label="Tanggal (YYYY-MM-DD)" value={form?.tanggal ?? ''} onChangeText={set('tanggal')} autoCapitalize="none" />
        <View style={styles.row}>
          <View style={styles.flex}><InputField label="Jam mulai" value={form?.jamMulai ?? ''} onChangeText={set('jamMulai')} placeholder="13:00" /></View>
          <View style={styles.flex}><InputField label="Jam selesai" value={form?.jamSelesai ?? ''} onChangeText={set('jamSelesai')} placeholder="15:00" /></View>
        </View>
        <InputField
          label="Ruang (mengikuti laboratorium)"
          value={form?.ruang ?? ''}
          onChangeText={() => {}}
          disabled
        />
      </FormSheet>

      <ConfirmModal
        visible={hapus !== null}
        title="Hapus sesi ini?"
        message={`${hapus?.namaPraktikum ?? ''} beserta seluruh data presensinya akan dihapus permanen.`}
        confirmLabel="Ya, Hapus"
        variant="danger"
        onCancel={() => setHapus(null)}
        onConfirm={() => void konfirmasiHapus()}
      />
    </View>
  );
}

function KartuSesi({
  sesi, namaKelas, lab, onEdit, onHapus, onResult,
}: {
  sesi: Sesi; namaKelas: string; lab?: Laboratorium; onEdit: () => void; onHapus: () => void;
  onResult: (tipe: 'ok' | 'err', teks: string) => void;
}) {
  // snapshot saat sesi dibuka lebih utama; sebelum itu tampilkan pengaturan lab (diatur Aslab)
  const kebijakan =
    typeof sesi.gracePeriodMenit === 'number'
      ? { gracePeriodMenit: sesi.gracePeriodMenit, nominalDenda: sesi.nominalDenda ?? 0 }
      : kebijakanDariLab(lab ?? {});
  return (
    <Card style={styles.card}>
      <Pressable
        onPress={() => router.push({ pathname: '/sesi/[id]', params: { id: sesi.id } })}
        style={styles.cardTop}>
        <View style={styles.flex}>
          <ThemedText type="smallBold" style={styles.cardTitle}>{sesi.namaPraktikum}</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.small}>{namaKelas} • {sesi.tanggal}</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.small}>
            {sesi.jamMulai} - {sesi.jamSelesai} WIB{sesi.ruang ? ` • ${sesi.ruang}` : ''}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.small}>
            Kebijakan (read-only): toleransi {kebijakan.gracePeriodMenit} menit • denda {formatRupiah(kebijakan.nominalDenda)}
          </ThemedText>
        </View>
        <StatusBadge status={sesi.status} />
      </Pressable>

      <SesiAksi sesi={sesi} namaKelas={namaKelas} onResult={onResult} />

      <View style={styles.row}>
        <PrimaryButton label="Ubah" variant="outline" onPress={onEdit} style={styles.smallBtn} />
        <PrimaryButton label="Hapus" variant="danger" onPress={onHapus} style={styles.smallBtn} />
        <PrimaryButton
          label="Rekap"
          variant="secondary"
          onPress={() => router.navigate({ pathname: '/asprak/rekap', params: { sesiId: sesi.id } })}
          style={styles.smallBtn}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flex: 1, paddingHorizontal: Spacing.four },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: Spacing.three },
  pageTitle: { fontSize: 22, lineHeight: 28 },
  small: { fontSize: 13 },
  addBtn: { paddingVertical: 10 },
  list: { paddingBottom: Spacing.four, flexGrow: 1 },
  card: { gap: 12 },
  cardTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  cardTitle: { fontSize: 16 },
  row: { flexDirection: 'row', gap: 8 },
  smallBtn: { flex: 1, paddingVertical: 9 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20 },
  chipText: { fontSize: 13, fontWeight: '600' },
});
