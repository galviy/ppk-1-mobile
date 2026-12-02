// Lapisan akses Cloud Firestore untuk SRS-02: CRUD kelas/peserta/sesi, presensi, dan listener real-time.
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';

import type {
  InputSesi,
  Kelas,
  Peserta,
  Presensi,
  Profil,
  Sesi,
  StatusSesi,
  TagihanDenda,
} from '@/data/models';
import { auth, db } from '@/config/firebase';
import { AppError, DuplikatError, cekKelas, cekPeserta, cekSesi } from '@/lib/validasi';
import { evaluasiLokasi, koordinatValid, type LokasiInput } from '@/lib/geo';
import {
  evaluasiKeterlambatan,
  idSesiUid,
  kebijakanDariLab,
  type StatusKehadiran,
} from '@/lib/keterlambatan';
import { kirimNotifikasiTagihanDibuat } from '@/services/notifikasi-tagihan';
import { kirimNotifikasiJadwalBerubah, kirimNotifikasiSesiDibuka } from '@/services/push-sender';


export type OnData<T> = (data: T) => void;
export type OnError = (e: unknown) => void;
export type Subscribe<T> = (onData: OnData<T>, onError: OnError) => Unsubscribe;

function kirimNotifikasiAman(task: Promise<number>): void {
  void task.catch((error) => {
    console.warn('[push] Notifikasi tidak terkirim:', error);
  });
}

// ---------- pemetaan dokumen ----------
const mapKelas = (d: DocumentSnapshot<DocumentData>): Kelas => ({
  id: d.id,
  nama: d.get('nama') ?? '',
  keterangan: d.get('keterangan') ?? '',
  pesertaUids: d.get('pesertaUids') ?? [],
  asprakUids: d.get('asprakUids') ?? undefined,
  laboratoriumId: d.get('laboratoriumId') ?? undefined,
});

const mapSesi = (d: DocumentSnapshot<DocumentData>): Sesi => ({
  id: d.id,
  kelasId: d.get('kelasId') ?? '',
  namaPraktikum: d.get('namaPraktikum') ?? '',
  tanggal: d.get('tanggal') ?? '',
  jamMulai: d.get('jamMulai') ?? '',
  jamSelesai: d.get('jamSelesai') ?? '',
  ruang: d.get('ruang') ?? '',
  status: d.get('status') ?? 'belum_dibuka',
  laboratoriumId: d.get('laboratoriumId') ?? undefined,
  dibukaPada: d.get('dibukaPada', { serverTimestamps: 'estimate' })?.toDate?.() ?? null,
  ditutupPada: d.get('ditutupPada', { serverTimestamps: 'estimate' })?.toDate?.() ?? null,
  dibukaOleh: d.get('dibukaOleh') ?? null,
  gracePeriodMenit: d.get('gracePeriodMenit') ?? undefined,
  nominalDenda: d.get('nominalDenda') ?? undefined,
});

const mapPresensi = (d: DocumentSnapshot<DocumentData>): Presensi => ({
  uid: d.id,
  nama: d.get('nama') ?? '',
  nim: d.get('nim') ?? '',
  kelasId: d.get('kelasId') ?? '',
  // 'estimate' agar tulisan lokal yang menunggu timestamp server tetap tampil
  waktu: d.get('waktu', { serverTimestamps: 'estimate' })?.toDate?.() ?? null,
  laboratoriumId: d.get('laboratoriumId') ?? undefined,
  latitude: d.get('latitude') ?? undefined,
  longitude: d.get('longitude') ?? undefined,
  jarakMeter: d.get('jarakMeter') ?? undefined,
  akurasiMeter: d.get('akurasiMeter') ?? undefined,
  statusKehadiran: d.get('statusKehadiran') ?? undefined,
  terlambatMenit: d.get('terlambatMenit') ?? undefined,
  gracePeriodMenit: d.get('gracePeriodMenit') ?? undefined,
});

const mapTagihan = (d: DocumentSnapshot<DocumentData>): TagihanDenda => ({
  id: d.id,
  uid: d.get('uid') ?? '',
  nama: d.get('nama') ?? '',
  nim: d.get('nim') ?? '',
  sesiId: d.get('sesiId') ?? '',
  namaPraktikum: d.get('namaPraktikum') ?? '',
  tanggalSesi: d.get('tanggalSesi') ?? '',
  laboratoriumId: d.get('laboratoriumId') ?? '',
  namaLab: d.get('namaLab') ?? '',
  kelasId: d.get('kelasId') ?? '',
  presensiUid: d.get('presensiUid') ?? '',
  waktuPresensi: d.get('waktuPresensi', { serverTimestamps: 'estimate' })?.toDate?.() ?? null,
  terlambatMenit: d.get('terlambatMenit') ?? 0,
  nominal: d.get('nominal') ?? 0,
  statusPembayaran: d.get('statusPembayaran') ?? 'unpaid',
  lastOrderId: d.get('lastOrderId') ?? null,
  dibuatPada: d.get('dibuatPada', { serverTimestamps: 'estimate' })?.toDate?.() ?? null,
  dibayarPada: d.get('dibayarPada', { serverTimestamps: 'estimate' })?.toDate?.() ?? null,
  updatedAt: d.get('updatedAt', { serverTimestamps: 'estimate' })?.toDate?.() ?? null,
});

const urutSesi = (a: Sesi, b: Sesi) =>
  `${a.tanggal} ${a.jamMulai}`.localeCompare(`${b.tanggal} ${b.jamMulai}`);
const urutNama = <T extends { nama: string }>(a: T, b: T) => a.nama.localeCompare(b.nama);

// ---------- listener real-time ----------
export const subscribeKelasAsisten: Subscribe<Kelas[]> = (ok, err) =>
  onSnapshot(
    collection(db, 'kelas'),
    (s) => ok(s.docs.map(mapKelas).sort(urutNama)),
    err,
  );

export const subscribeKelasSaya = (uid: string): Subscribe<Kelas[]> => (ok, err) =>
  onSnapshot(
    query(collection(db, 'kelas'), where('pesertaUids', 'array-contains', uid)),
    (s) => ok(s.docs.map(mapKelas).sort(urutNama)),
    err,
  );

export const subscribePeserta = (kelasId: string): Subscribe<Peserta[]> => (ok, err) =>
  onSnapshot(
    collection(db, 'kelas', kelasId, 'peserta'),
    (s) =>
      ok(
        s.docs
          .map((d) => ({ uid: d.id, nama: d.get('nama') ?? '', nim: d.get('nim') ?? '' }))
          .sort(urutNama),
      ),
    err,
  );

/** Praktikan yang sudah registrasi (dibaca asisten untuk memilih peserta kelas). */
export const subscribePraktikanTerdaftar: Subscribe<Profil[]> = (ok, err) =>
  onSnapshot(
    query(collection(db, 'users'), where('role', '==', 'praktikan')),
    (s) =>
      ok(
        s.docs
          .map((d) => ({
            uid: d.id,
            nama: d.get('nama') ?? '',
            nim: d.get('nim') ?? '',
            role: 'praktikan' as const,
          }))
          .sort(urutNama),
      ),
    err,
  );

export const subscribeSesiById = (id: string): Subscribe<Sesi | null> => (ok, err) =>
  onSnapshot(doc(db, 'sesi', id), (d) => ok(d.exists() ? mapSesi(d) : null), err);

export const subscribeKelasById = (id: string): Subscribe<Kelas | null> => (ok, err) =>
  onSnapshot(doc(db, 'kelas', id), (d) => ok(d.exists() ? mapKelas(d) : null), err);

export const subscribeSesiAsisten: Subscribe<Sesi[]> = (ok, err) =>
  onSnapshot(collection(db, 'sesi'), (s) => ok(s.docs.map(mapSesi).sort(urutSesi)), err);

/** Satu listener per kelas (filter kesetaraan) agar sesuai Security Rules; hasil digabung. */
export const subscribeSesiKelasList = (kelasIds: string[]): Subscribe<Sesi[]> => (ok, err) => {
  if (kelasIds.length === 0) {
    queueMicrotask(() => ok([]));
    return () => {};
  }
  const per = new Map<string, Sesi[]>();
  const unsubs = kelasIds.map((id) =>
    onSnapshot(
      query(collection(db, 'sesi'), where('kelasId', '==', id)),
      (s) => {
        per.set(id, s.docs.map(mapSesi));
        if (per.size === kelasIds.length) ok([...per.values()].flat().sort(urutSesi));
      },
      err,
    ),
  );
  return () => unsubs.forEach((u) => u());
};

export const subscribePresensiSesi = (sesiId: string): Subscribe<Presensi[]> => (ok, err) =>
  onSnapshot(
    collection(db, 'sesi', sesiId, 'presensi'),
    (s) =>
      ok(
        s.docs
          .map(mapPresensi)
          .sort((a, b) => (b.waktu?.getTime() ?? Infinity) - (a.waktu?.getTime() ?? Infinity)),
      ),
    err,
  );

/** Presensi milik praktikan pada banyak sesi: { [sesiId]: Presensi } (hanya sesi yang sudah dihadiri). */
export const subscribePresensiSaya =
  (sesiIds: string[], uid: string): Subscribe<Record<string, Presensi>> =>
  (ok, err) => {
    if (sesiIds.length === 0) {
      queueMicrotask(() => ok({}));
      return () => {};
    }
    const hasil = new Map<string, Presensi | null>();
    const unsubs = sesiIds.map((id) =>
      onSnapshot(
        doc(db, 'sesi', id, 'presensi', uid),
        (d) => {
          hasil.set(id, d.exists() ? mapPresensi(d) : null);
          if (hasil.size === sesiIds.length) {
            const out: Record<string, Presensi> = {};
            hasil.forEach((p, k) => {
              if (p) out[k] = p;
            });
            ok(out);
          }
        },
        err,
      ),
    );
    return () => unsubs.forEach((u) => u());
  };

// ---------- listener khusus Asprak (SRS-S4-02 / FR-S4-02.1) ----------
/** Kelas tempat uid tercantum pada asprakUids (penugasan oleh Aslab; real-time). */
export const subscribeKelasAsprak = (uid: string): Subscribe<Kelas[]> => (ok, err) =>
  onSnapshot(
    query(collection(db, 'kelas'), where('asprakUids', 'array-contains', uid)),
    (s) => ok(s.docs.map(mapKelas).sort(urutNama)),
    err,
  );

/** Sesi pada kelas-kelas tanggung jawab Asprak (satu listener per kelas, sesuai Rules). */
export const subscribeSesiAsprak = (kelasIds: string[]): Subscribe<Sesi[]> => subscribeSesiKelasList(kelasIds);

/**
 * Tagihan denda satu sesi, dipetakan per uid praktikan (dibaca Asprak/Aslab terkait).
 * Difilter juga dengan `kelasId` agar aturan baca "uid asprak ada di kelas.asprakUids" dapat dibuktikan
 * Firestore dari batasan query (Security Rules bukan filter).
 */
export const subscribeTagihanSesi =
  (sesiId: string, kelasId: string): Subscribe<Record<string, TagihanDenda>> =>
  (ok, err) =>
  onSnapshot(
    query(collection(db, 'tagihan'), where('sesiId', '==', sesiId), where('kelasId', '==', kelasId)),
    (s) => ok(Object.fromEntries(s.docs.map((d) => [d.get('uid') ?? d.id, mapTagihan(d)]))),
    err,
  );

/** Tagihan denda milik praktikan yang login, dipetakan per sesiId. */
export const subscribeTagihanSaya = (uid: string): Subscribe<Record<string, TagihanDenda>> => (ok, err) =>
  onSnapshot(
    query(collection(db, 'tagihan'), where('uid', '==', uid)),
    (s) => ok(Object.fromEntries(s.docs.map((d) => [d.get('sesiId') ?? d.id, mapTagihan(d)]))),
    err,
  );

// ---------- CRUD kelas ----------
export async function tambahKelas(i: { nama: string; keterangan: string }) {
  const msg = cekKelas(i);
  if (msg) throw new AppError(msg);
  await addDoc(collection(db, 'kelas'), {
    nama: i.nama.trim(),
    keterangan: i.keterangan.trim(),
    pesertaUids: [],
    createdAt: serverTimestamp(),
  });
}

export async function ubahKelas(id: string, i: { nama: string; keterangan: string }) {
  const msg = cekKelas(i);
  if (msg) throw new AppError(msg);
  await updateDoc(doc(db, 'kelas', id), { nama: i.nama.trim(), keterangan: i.keterangan.trim() });
}

export async function hapusKelas(id: string) {
  const masihAda = await getDocs(query(collection(db, 'sesi'), where('kelasId', '==', id), limit(1)));
  if (!masihAda.empty) throw new AppError('Kelas masih memiliki sesi. Hapus sesinya terlebih dahulu.');
  const peserta = await getDocs(collection(db, 'kelas', id, 'peserta'));
  const batch = writeBatch(db);
  peserta.forEach((p) => batch.delete(p.ref));
  batch.delete(doc(db, 'kelas', id));
  await batch.commit();
}

// ---------- CRUD peserta ----------
export async function tambahPeserta(kelasId: string, p: Peserta) {
  const msg = cekPeserta(p);
  if (msg) throw new AppError(msg);
  const batch = writeBatch(db);
  batch.set(doc(db, 'kelas', kelasId, 'peserta', p.uid), {
    nama: p.nama.trim(),
    nim: p.nim.trim(),
  });
  batch.update(doc(db, 'kelas', kelasId), { pesertaUids: arrayUnion(p.uid) });
  await batch.commit();
}

export async function ubahPeserta(kelasId: string, uid: string, i: { nama: string; nim: string }) {
  const msg = cekPeserta(i);
  if (msg) throw new AppError(msg);
  await updateDoc(doc(db, 'kelas', kelasId, 'peserta', uid), {
    nama: i.nama.trim(),
    nim: i.nim.trim(),
  });
}

export async function hapusPeserta(kelasId: string, uid: string) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'kelas', kelasId, 'peserta', uid));
  batch.update(doc(db, 'kelas', kelasId), { pesertaUids: arrayRemove(uid) });
  await batch.commit();
}

// ---------- CRUD jadwal/sesi ----------
const bersihkan = (i: InputSesi): InputSesi => ({
  kelasId: i.kelasId,
  namaPraktikum: i.namaPraktikum.trim(),
  tanggal: i.tanggal.trim(),
  jamMulai: i.jamMulai.trim(),
  jamSelesai: i.jamSelesai.trim(),
  ruang: i.ruang.trim(),
  laboratoriumId: i.laboratoriumId.trim(),
});

export async function tambahSesi(i: InputSesi) {
  const msg = cekSesi(i);
  if (msg) throw new AppError(msg);
  await addDoc(collection(db, 'sesi'), {
    ...bersihkan(i),
    status: 'belum_dibuka',
    createdAt: serverTimestamp(),
  });
}

export async function ubahSesi(id: string, i: InputSesi) {
  const msg = cekSesi(i);
  if (msg) throw new AppError(msg);
  const sesiRef = doc(db, 'sesi', id);
  const sebelum = await getDoc(sesiRef);
  const data = bersihkan(i);
  await updateDoc(sesiRef, data);

  const labBaru = (data as InputSesi & { laboratoriumId?: string }).laboratoriumId ?? null;
  const berubah =
    sebelum.get('tanggal') !== data.tanggal ||
    sebelum.get('jamMulai') !== data.jamMulai ||
    sebelum.get('jamSelesai') !== data.jamSelesai ||
    (sebelum.get('laboratoriumId') ?? null) !== labBaru;

  if (sebelum.exists() && berubah) {
    kirimNotifikasiAman(
      kirimNotifikasiJadwalBerubah({
        sesiId: id,
        kelasId: data.kelasId,
        namaPraktikum: data.namaPraktikum,
        tanggal: data.tanggal,
        jamMulai: data.jamMulai,
        jamSelesai: data.jamSelesai,
      }),
    );
  }
}

export async function hapusSesi(id: string) {
  const presensi = await getDocs(collection(db, 'sesi', id, 'presensi'));
  const batch = writeBatch(db); // batas 500 operasi per batch; cukup untuk satu kelas praktikum
  presensi.forEach((p) => batch.delete(p.ref));
  batch.delete(doc(db, 'sesi', id));
  await batch.commit();
}

/**
 * Buka/tutup sesi (FR-S4-02.3). Saat DIBUKA, dalam satu transaksi disimpan:
 *   status 'dibuka', dibukaPada (server), dibukaOleh (uid asprak), dan SNAPSHOT kebijakan lab
 *   (gracePeriodMenit & nominalDenda) agar perubahan kebijakan lab tidak mengubah sesi lampau.
 * Saat DITUTUP: status 'ditutup' + ditutupPada (server). Transisi hanya belum_dibuka -> dibuka -> ditutup.
 */
export async function setStatusSesi(id: string, status: StatusSesi) {
  const sesiRef = doc(db, 'sesi', id);
  const uid = auth.currentUser?.uid ?? null;
  let notifikasi: { kelasId: string; namaPraktikum?: string } | null = null;

  await runTransaction(db, async (tx) => {
    notifikasi = null; // callback dapat dijalankan ulang oleh Firestore
    const sesi = await tx.get(sesiRef);
    if (!sesi.exists()) throw new AppError('Sesi tidak ditemukan.');
    const sebelum = (sesi.get('status') ?? 'belum_dibuka') as StatusSesi;

    if (status === 'dibuka') {
      if (sebelum === 'dibuka') return; // idempoten
      if (sebelum === 'ditutup') throw new AppError('Sesi yang sudah ditutup tidak dapat dibuka kembali.');

      const labId: unknown = sesi.get('laboratoriumId');
      const labSnap =
        typeof labId === 'string' && labId ? await tx.get(doc(db, 'laboratorium', labId)) : null;
      const kebijakan = kebijakanDariLab(labSnap?.exists() ? (labSnap.data() ?? {}) : {});

      tx.update(sesiRef, {
        status: 'dibuka',
        dibukaPada: serverTimestamp(),
        dibukaOleh: uid,
        gracePeriodMenit: kebijakan.gracePeriodMenit,
        nominalDenda: kebijakan.nominalDenda,
      });
      notifikasi = {
        kelasId: sesi.get('kelasId') ?? '',
        namaPraktikum: sesi.get('namaPraktikum') ?? undefined,
      };
      return;
    }

    if (status === 'ditutup') {
      if (sebelum === 'ditutup') return; // idempoten
      if (sebelum !== 'dibuka') throw new AppError('Hanya sesi yang sedang dibuka yang dapat ditutup.');
      tx.update(sesiRef, { status: 'ditutup', ditutupPada: serverTimestamp() });
      return;
    }

    throw new AppError('Status sesi tidak valid.');
  });

  // best-effort: kegagalan push tidak pernah membatalkan operasi utama
  const n = notifikasi as { kelasId: string; namaPraktikum?: string } | null;
  if (n) kirimNotifikasiAman(kirimNotifikasiSesiDibuka({ sesiId: id, ...n }));
}

// ---------- presensi (atomik: lokasi + grace period + tagihan denda) ----------
export type HasilPresensi = {
  statusKehadiran: StatusKehadiran;
  terlambatMenit: number;
  gracePeriodMenit: number;
  /** ID tagihan bila terlambat dan nominal > 0; null bila tepat waktu. */
  tagihanId: string | null;
  nominalDenda: number;
};

/**
 * Presensi berbasis lokasi + keterlambatan (FR-S4-02.7/02.8). Dalam SATU runTransaction:
 *  1. sesi 'dibuka', punya lab, dan lokasi dalam radius (divalidasi ulang dari data Firestore);
 *  2. praktikan belum presensi (ID dokumen = UID);
 *  3. status keterlambatan dihitung dari sesi.dibukaPada + sesi.gracePeriodMenit;
 *  4. presensi ditulis lengkap (statusKehadiran, terlambatMenit, gracePeriodMenit);
 *  5. bila terlambat & nominalDenda > 0, TEPAT SATU tagihan `tagihan/{sesiId}_{uid}` berstatus 'unpaid'
 *     dibuat pada transaksi yang sama (ID deterministik => tidak pernah ganda).
 * Izin berstatus 'diterima' dicek di awal (UX); penegakan atomik ada di Security Rules (SRS-S4-04),
 * karena membaca izin yang belum ada tidak diizinkan Rules milik praktikan dalam transaksi.
 */
export async function catatPresensi(
  sesiId: string,
  profil: Profil,
  lokasi: LokasiInput,
): Promise<HasilPresensi> {
  if (!koordinatValid(lokasi)) throw new AppError('Koordinat lokasi tidak valid.');
  if (lokasi.mocked === true) throw new AppError('Lokasi palsu (mock location) terdeteksi.');
  if (
    lokasi.akurasiMeter === null ||
    !Number.isFinite(lokasi.akurasiMeter) ||
    lokasi.akurasiMeter < 0 ||
    lokasi.akurasiMeter > 100
  ) {
    throw new AppError('Akurasi GPS harus 100 meter atau lebih baik. Tekan Coba lagi di area terbuka.');
  }

  // Izin yang sudah diterima = tidak hadir dengan izin (excused absence): presensi tidak boleh dibuat.
  try {
    const izin = await getDoc(doc(db, 'izin', idSesiUid(sesiId, profil.uid)));
    if (izin.exists() && izin.get('status') === 'diterima') {
      throw new AppError('Izin Anda untuk sesi ini sudah disetujui, sehingga presensi tidak diperlukan.');
    }
  } catch (e) {
    if (e instanceof AppError) throw e;
    const code = (e as { code?: string } | null)?.code ?? '';
    if (!code.includes('permission-denied')) throw e; // dokumen izin belum ada: Rules menolak baca -> abaikan
  }

  const sesiRef = doc(db, 'sesi', sesiId);
  const presRef = doc(db, 'sesi', sesiId, 'presensi', profil.uid);
  const tagihanId = idSesiUid(sesiId, profil.uid);
  const tagihanRef = doc(db, 'tagihan', tagihanId);
  let hasil!: HasilPresensi;
  let infoTagihan: { namaPraktikum: string; nominal: number } | null = null;

  await runTransaction(db, async (tx) => {
    infoTagihan = null; // callback dapat dijalankan ulang oleh Firestore
    // Semua pembacaan harus dilakukan sebelum penulisan transaksi.
    const sesiSnap = await tx.get(sesiRef);

    if (!sesiSnap.exists()) {
      throw new AppError('Sesi tidak ditemukan.');
    }

    if (sesiSnap.get('status') !== 'dibuka') {
      throw new AppError('Sesi belum dibuka atau sudah ditutup.');
    }

    // Validasi batas waktu presensi berdasarkan tanggal dan jam selesai sesi.
    const tanggal = sesiSnap.get('tanggal');
    const jamSelesai = sesiSnap.get('jamSelesai');

    if (typeof tanggal !== 'string' || typeof jamSelesai !== 'string') {
      throw new AppError('Informasi waktu sesi tidak valid. Hubungi asisten.');
    }

    const waktuSelesai = new Date(`${tanggal}T${jamSelesai}:00`);

    if (Number.isNaN(waktuSelesai.getTime())) {
      throw new AppError('Format waktu selesai sesi tidak valid.');
    }

    if (Date.now() >= waktuSelesai.getTime()) {
      throw new AppError('Waktu presensi sudah berakhir.');
    }

    const laboratoriumId = sesiSnap.get('laboratoriumId');
    if (typeof laboratoriumId !== 'string' || !laboratoriumId.trim()) {
      throw new AppError('Sesi belum ditautkan ke lab, hubungi asisten.');
    }

    const labSnap = await tx.get(doc(db, 'laboratorium', laboratoriumId));
    if (!labSnap.exists()) {
      throw new AppError('Laboratorium sesi sudah tidak tersedia. Hubungi asisten.');
    }

    const labGeo = {
      latitude: labSnap.get('latitude'),
      longitude: labSnap.get('longitude'),
      radiusMeter: labSnap.get('radiusMeter'),
    };
    if (
      !koordinatValid(labGeo) ||
      typeof labGeo.radiusMeter !== 'number' ||
      !Number.isFinite(labGeo.radiusMeter) ||
      labGeo.radiusMeter <= 0
    ) {
      throw new AppError('Koordinat atau radius laboratorium tidak valid. Hubungi asisten.');
    }

    const evaluasi = evaluasiLokasi(lokasi, labGeo);
    if (!evaluasi.boleh) {
      throw new AppError(evaluasi.alasan ?? 'Lokasi tidak memenuhi syarat presensi.');
    }

    const presensiSnap = await tx.get(presRef);
    if (presensiSnap.exists()) {
      throw new DuplikatError('Anda sudah presensi pada sesi ini.');
    }

    // ---- grace period: acuan waktu mulai = dibukaPada (snapshot kebijakan di sesi) ----
    const dibukaPada: Date | null = sesiSnap.get('dibukaPada')?.toDate?.() ?? null;
    const grace: unknown = sesiSnap.get('gracePeriodMenit');
    const nominalSesi: unknown = sesiSnap.get('nominalDenda');
    const punyaKebijakan = dibukaPada !== null && typeof grace === 'number';
    // Sesi yang dibuka sebelum Sprint 4 tidak punya snapshot: dianggap tepat waktu, tanpa denda.
    const keterlambatan = punyaKebijakan
      ? evaluasiKeterlambatan(new Date(), dibukaPada, grace)
      : { status: 'tepat_waktu' as const, terlambatMenit: 0 };
    const gracePeriodMenit = punyaKebijakan ? grace : 0;
    const nominalDenda = typeof nominalSesi === 'number' && nominalSesi > 0 ? Math.round(nominalSesi) : 0;
    const buatTagihan = keterlambatan.status === 'terlambat' && nominalDenda > 0;

    tx.set(presRef, {
      uid: profil.uid,
      nama: profil.nama,
      nim: profil.nim ?? '',
      kelasId: sesiSnap.get('kelasId'),
      waktu: serverTimestamp(),
      laboratoriumId,
      latitude: lokasi.latitude,
      longitude: lokasi.longitude,
      jarakMeter: evaluasi.jarakMeter,
      akurasiMeter: lokasi.akurasiMeter,
      statusKehadiran: keterlambatan.status,
      terlambatMenit: keterlambatan.terlambatMenit,
      gracePeriodMenit,
    });

    if (buatTagihan) {
      const namaPraktikum: string = sesiSnap.get('namaPraktikum') ?? '';
      tx.set(tagihanRef, {
        id: tagihanId,
        uid: profil.uid,
        nama: profil.nama,
        nim: profil.nim ?? '',
        sesiId,
        namaPraktikum,
        tanggalSesi: sesiSnap.get('tanggal') ?? '',
        laboratoriumId,
        namaLab: labSnap.get('nama') ?? '',
        kelasId: sesiSnap.get('kelasId') ?? '',
        presensiUid: profil.uid,
        waktuPresensi: serverTimestamp(),
        terlambatMenit: keterlambatan.terlambatMenit,
        nominal: nominalDenda,
        statusPembayaran: 'unpaid',
        lastOrderId: null,
        dibuatPada: serverTimestamp(),
        dibayarPada: null,
        updatedAt: serverTimestamp(),
      });
      infoTagihan = { namaPraktikum, nominal: nominalDenda };
    }

    hasil = {
      statusKehadiran: keterlambatan.status,
      terlambatMenit: keterlambatan.terlambatMenit,
      gracePeriodMenit,
      tagihanId: buatTagihan ? tagihanId : null,
      nominalDenda: buatTagihan ? nominalDenda : 0,
    };
  });

  const info = infoTagihan as { namaPraktikum: string; nominal: number } | null;
  if (info) {
    kirimNotifikasiAman(
      kirimNotifikasiTagihanDibuat({
        tagihanId,
        uid: profil.uid,
        sesiId,
        nominal: info.nominal,
        namaPraktikum: info.namaPraktikum,
      }),
    );
  }
  return hasil;
}
