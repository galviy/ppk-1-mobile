
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
  where,
  type DocumentData,
  type DocumentSnapshot,
} from 'firebase/firestore';

import { db } from '@/config/firebase';
import type { InputLab, Laboratorium } from '@/data/lab-types';
import { cekLab } from '@/lib/validasi-lab';
import { AppError } from '@/lib/validasi';
import type { Subscribe } from '@/services/praktikum';

// Membaca array string dari Firestore
const ambilStringArray = (value: unknown): string[] | undefined => {
  if (!Array.isArray(value)) return undefined;

  return value.filter(
    (item): item is string => typeof item === 'string'
  );
};

// Mengubah dokumen Firestore menjadi objek Laboratorium
const mapLab = (
  d: DocumentSnapshot<DocumentData>
): Laboratorium => {
  const data = d.data() ?? {};

  return {
    id: d.id,
    nama: data.nama ?? '',
    kode: data.kode ?? '',
    deskripsi: data.deskripsi ?? '',
    latitude: Number(data.latitude ?? 0),
    longitude: Number(data.longitude ?? 0),
    radiusMeter: Number(data.radiusMeter ?? 100),

    lokasi: data.lokasi,
    mataKuliahKode: data.mataKuliahKode,
    mataKuliahNama: data.mataKuliahNama,

    gracePeriodMenit:
      data.gracePeriodMenit !== undefined
        ? Number(data.gracePeriodMenit)
        : undefined,

    nominalDenda:
      data.nominalDenda !== undefined
        ? Number(data.nominalDenda)
        : undefined,

    aslabUid: data.aslabUid,
    asprakUids: ambilStringArray(data.asprakUids),
    praktikanUids: ambilStringArray(data.praktikanUids),
    defaultKelasId: data.defaultKelasId,
  };
};

// Membersihkan input sebelum disimpan
const bersihkan = (i: InputLab): InputLab => ({
  nama: i.nama.trim(),
  kode: i.kode.trim(),
  deskripsi: i.deskripsi.trim(),
  latitude: i.latitude,
  longitude: i.longitude,
  radiusMeter: i.radiusMeter,

  ...(i.lokasi !== undefined
    ? { lokasi: i.lokasi.trim() }
    : {}),

  ...(i.mataKuliahKode !== undefined
    ? { mataKuliahKode: i.mataKuliahKode.trim() }
    : {}),

  ...(i.mataKuliahNama !== undefined
    ? { mataKuliahNama: i.mataKuliahNama.trim() }
    : {}),

  ...(i.gracePeriodMenit !== undefined
    ? { gracePeriodMenit: i.gracePeriodMenit }
    : {}),

  ...(i.nominalDenda !== undefined
    ? { nominalDenda: i.nominalDenda }
    : {}),

  ...(i.aslabUid !== undefined
    ? { aslabUid: i.aslabUid }
    : {}),

  ...(i.asprakUids !== undefined
    ? { asprakUids: [...i.asprakUids] }
    : {}),

  ...(i.praktikanUids !== undefined
    ? { praktikanUids: [...i.praktikanUids] }
    : {}),

  ...(i.defaultKelasId !== undefined
    ? { defaultKelasId: i.defaultKelasId }
    : {}),
});

// Listener real-time seluruh laboratorium
export const subscribeLabList: Subscribe<Laboratorium[]> = (
  ok,
  err
) =>
  onSnapshot(
    collection(db, 'laboratorium'),
    (s) =>
      ok(
        s.docs
          .map(mapLab)
          .sort((a, b) => a.nama.localeCompare(b.nama))
      ),
    err
  );

// Listener real-time satu laboratorium
export const subscribeLabById =
  (id: string): Subscribe<Laboratorium | null> =>
  (ok, err) =>
    onSnapshot(
      doc(db, 'laboratorium', id),
      (d) => ok(d.exists() ? mapLab(d) : null),
      err
    );

// Menambahkan laboratorium
export async function tambahLab(i: InputLab) {
  const msg = cekLab(i);
  if (msg) throw new AppError(msg);

  const dataLab = {
    ...bersihkan(i),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await addDoc(collection(db, 'laboratorium'), dataLab);
}

// Mengubah laboratorium
export async function ubahLab(id: string, i: InputLab) {
  const msg = cekLab(i);
  if (msg) throw new AppError(msg);

  await updateDoc(doc(db, 'laboratorium', id), {
    ...bersihkan(i),
    updatedAt: serverTimestamp(),
  });
}

// Menghapus laboratorium yang belum digunakan sesi
export async function hapusLab(id: string) {
  const dipakai = await getDocs(
    query(
      collection(db, 'sesi'),
      where('laboratoriumId', '==', id),
      limit(1)
    )
  );

  if (!dipakai.empty) {
    throw new AppError(
      'Laboratorium masih dipakai oleh sesi praktikum. Ubah atau hapus sesinya terlebih dahulu.'
    );
  }

  await deleteDoc(doc(db, 'laboratorium', id));
}

/** Menyimpan banyak laboratorium dengan batch Firestore (maksimal 450 per batch). */
export async function tambahBanyakLab(daftar: InputLab[]): Promise<number> {
  if (daftar.length === 0) {
    throw new AppError('Tidak ada data laboratorium untuk disimpan.');
  }

  // Validasi seluruh data sebelum mulai menyimpan.
  for (let i = 0; i < daftar.length; i++) {
    const pesan = cekLab(daftar[i]);
    if (pesan) {
      throw new AppError(`Baris ${i + 2}: ${pesan}`);
    }
  }

  const ukuranBatch = 450;

  for (let awal = 0; awal < daftar.length; awal += ukuranBatch) {
    const potongan = daftar.slice(awal, awal + ukuranBatch);
    const batch = writeBatch(db);

    for (const input of potongan) {
      const referensi = doc(collection(db, 'laboratorium'));
      batch.set(referensi, {
        ...bersihkan(input),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  }

  return daftar.length;
}


