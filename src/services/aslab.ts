import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';

import type { UserProfile } from '@/data/types';

import { db } from '@/config/firebase';
import type { Profil, Peserta } from '@/data/models';
import type { TagihanDenda } from '@/data/models';
import { AppError } from '@/lib/validasi';
import type { Subscribe } from '@/services/praktikum';

export const subscribeTagihanAslab: Subscribe<TagihanDenda[]> = (ok, err) =>
  onSnapshot(
    collection(db, 'tagihan'),
    (snapshot) => {
      const data = snapshot.docs.map((d) => {
        const v = d.data();
        return {
          id: d.id,
          uid: v.uid ?? '',
          nama: v.nama ?? '',
          nim: v.nim ?? '',
          sesiId: v.sesiId ?? '',
          namaPraktikum: v.namaPraktikum ?? '',
          tanggalSesi: v.tanggalSesi ?? '',
          laboratoriumId: v.laboratoriumId ?? '',
          namaLab: v.namaLab ?? '',
          kelasId: v.kelasId ?? '',
          presensiUid: v.presensiUid ?? '',
          waktuPresensi: v.waktuPresensi?.toDate?.() ?? null,
          terlambatMenit: Number(v.terlambatMenit ?? 0),
          nominal: Number(v.nominal ?? 0),
          statusPembayaran: v.statusPembayaran ?? 'unpaid',
          lastOrderId: v.lastOrderId ?? null,
          dibuatPada: v.dibuatPada?.toDate?.() ?? null,
          dibayarPada: v.dibayarPada?.toDate?.() ?? null,
          updatedAt: v.updatedAt?.toDate?.() ?? null,
        } as TagihanDenda;
      });
      ok(data);
    },
    err,
  );

export const subscribeAsprakTerdaftar: Subscribe<Profil[]> = (ok, err) =>
  onSnapshot(
    query(collection(db, 'users'), where('role', '==', 'asprak')),
    (snapshot) =>
      ok(
        snapshot.docs.map((d) => ({
          uid: d.id,
          nama: d.get('nama') ?? '',
          nim: d.get('nim') ?? undefined,
          role: 'asprak' as const,
          mataKuliahKode: d.get('mataKuliahKode') ?? undefined,
        })),
      ),
    err,
  );

/** Memindahkan praktikan beserta dokumen peserta dan relasi laboratoriumnya. */
export async function pindahPraktikan(
  kelasAsalId: string,
  kelasTujuanId: string,
  peserta: Peserta,
  labAsalId?: string,
  labTujuanId?: string,
) {
  if (kelasAsalId === kelasTujuanId) {
    throw new AppError('Kelas asal dan tujuan tidak boleh sama.');
  }

  const batch = writeBatch(db);

  batch.delete(doc(db, 'kelas', kelasAsalId, 'peserta', peserta.uid));
  batch.update(doc(db, 'kelas', kelasAsalId), {
    pesertaUids: arrayRemove(peserta.uid),
  });
  batch.set(doc(db, 'kelas', kelasTujuanId, 'peserta', peserta.uid), {
    nama: peserta.nama,
    nim: peserta.nim,
  });
  batch.update(doc(db, 'kelas', kelasTujuanId), {
    pesertaUids: arrayUnion(peserta.uid),
  });

  if (labAsalId && labTujuanId && labAsalId !== labTujuanId) {
    batch.update(doc(db, 'laboratorium', labAsalId), {
      praktikanUids: arrayRemove(peserta.uid),
    });
    batch.update(doc(db, 'laboratorium', labTujuanId), {
      praktikanUids: arrayUnion(peserta.uid),
    });
  }

  await batch.commit();
}

/** Memindahkan penugasan asprak dari kelas/lab asal ke kelas/lab tujuan. */
export async function pindahAsprak(
  kelasAsalId: string,
  kelasTujuanId: string,
  asprakUid: string,
  labAsalId?: string,
  labTujuanId?: string,
) {
  if (kelasAsalId === kelasTujuanId) {
    throw new AppError('Kelas asal dan tujuan tidak boleh sama.');
  }

  const batch = writeBatch(db);

  batch.update(doc(db, 'kelas', kelasAsalId), {
    asprakUids: arrayRemove(asprakUid),
  });
  batch.update(doc(db, 'kelas', kelasTujuanId), {
    asprakUids: arrayUnion(asprakUid),
  });

  if (labAsalId && labTujuanId && labAsalId !== labTujuanId) {
    batch.update(doc(db, 'laboratorium', labAsalId), {
      asprakUids: arrayRemove(asprakUid),
    });
    batch.update(doc(db, 'laboratorium', labTujuanId), {
      asprakUids: arrayUnion(asprakUid),
    });
  }

  await batch.commit();
}

// ---------------------------------------------------------------------------
// Insert praktikan / asprak ke laboratorium tertentu (SRS-S4-03 poin 1).
// Dipakai oleh bulk insert (satu baris per entri) maupun insert tunggal.
// ---------------------------------------------------------------------------

export type HasilInsertBaris = {
  /** Penanda baris pemanggil (mis. nomor baris pada daftar pratinjau). */
  kunci: string;
  ok: boolean;
  pesan?: string;
};

export type BarisPraktikan = { kunci: string; email: string; nama: string; nim: string };
export type BarisAsprak = { kunci: string; email: string; nama: string; nip?: string };

const pesanGalat = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Mencari akun berdasarkan email (tanpa membaca seluruh koleksi `users`). */
async function cariAkunByEmail(emailMentah: string) {
  const email = emailMentah.trim();
  const kandidat = [...new Set([email, email.toLowerCase()])];

  for (const nilai of kandidat) {
    const hasil = await getDocs(
      query(collection(db, 'users'), where('email', '==', nilai), limit(1)),
    );
    if (!hasil.empty) return hasil.docs[0];
  }
  return null;
}

/**
 * Menambahkan praktikan ke laboratorium tertentu (dan ke kelas tujuan bila ada).
 * Idempoten: `arrayUnion` + dokumen peserta berkunci uid, jadi mengulang tidak menggandakan data.
 * Kegagalan satu baris tidak membatalkan baris lain.
 */
export async function tambahPraktikanKeLab(
  labId: string,
  kelasId: string | null,
  daftar: BarisPraktikan[],
): Promise<HasilInsertBaris[]> {
  const labRef = doc(db, 'laboratorium', labId);
  const labSnap = await getDoc(labRef);
  if (!labSnap.exists()) throw new AppError('Laboratorium tujuan tidak ditemukan.');

  const kelasRef = kelasId ? doc(db, 'kelas', kelasId) : null;
  if (kelasRef) {
    const kelasSnap = await getDoc(kelasRef);
    if (!kelasSnap.exists()) throw new AppError('Kelas tujuan tidak ditemukan.');
  }

  const hasil: HasilInsertBaris[] = [];

  for (const baris of daftar) {
    try {
      const akun = await cariAkunByEmail(baris.email);
      if (!akun) throw new AppError(`Akun ${baris.email} belum terdaftar.`);
      if (akun.get('role') !== 'praktikan') {
        throw new AppError(`${baris.email} bukan akun praktikan.`);
      }

      const uid = akun.id;
      const batch = writeBatch(db);

      batch.update(doc(db, 'users', uid), {
        nama: baris.nama.trim(),
        nim: baris.nim.trim(),
        updatedAt: serverTimestamp(),
      });
      batch.update(labRef, {
        praktikanUids: arrayUnion(uid),
        updatedAt: serverTimestamp(),
      });
      if (kelasRef && kelasId) {
        batch.set(doc(db, 'kelas', kelasId, 'peserta', uid), {
          nama: baris.nama.trim(),
          nim: baris.nim.trim(),
        });
        batch.update(kelasRef, { pesertaUids: arrayUnion(uid) });
      }

      await batch.commit();
      hasil.push({ kunci: baris.kunci, ok: true });
    } catch (e) {
      hasil.push({ kunci: baris.kunci, ok: false, pesan: pesanGalat(e) });
    }
  }

  return hasil;
}

/**
 * Menambahkan asprak ke laboratorium tertentu beserta kelas yang terhubung ke lab tersebut.
 * Tidak mengubah jadwal praktikum; hanya penugasan asprak.
 */
export async function tambahAsprakKeLab(
  labId: string,
  daftar: BarisAsprak[],
): Promise<HasilInsertBaris[]> {
  const labRef = doc(db, 'laboratorium', labId);
  const labSnap = await getDoc(labRef);
  if (!labSnap.exists()) throw new AppError('Laboratorium tujuan tidak ditemukan.');

  const mataKuliahKode = String(labSnap.get('mataKuliahKode') ?? '').trim();
  const kelasLab = await getDocs(
    query(collection(db, 'kelas'), where('laboratoriumId', '==', labId)),
  );

  const hasil: HasilInsertBaris[] = [];

  for (const baris of daftar) {
    try {
      const akun = await cariAkunByEmail(baris.email);
      if (!akun) throw new AppError(`Akun ${baris.email} belum terdaftar.`);
      const role = akun.get('role');
      if (role !== 'asprak' && role !== 'asisten') {
        throw new AppError(`${baris.email} bukan akun asprak.`);
      }

      const uid = akun.id;
      const batch = writeBatch(db);

      batch.update(doc(db, 'users', uid), {
        nama: baris.nama.trim(),
        ...(baris.nip?.trim() ? { nip: baris.nip.trim() } : {}),
        ...(mataKuliahKode ? { mataKuliahKode } : {}),
        updatedAt: serverTimestamp(),
      });
      batch.update(labRef, {
        asprakUids: arrayUnion(uid),
        updatedAt: serverTimestamp(),
      });
      kelasLab.docs.forEach((kelas) => {
        batch.update(kelas.ref, { asprakUids: arrayUnion(uid) });
      });

      await batch.commit();
      hasil.push({ kunci: baris.kunci, ok: true });
    } catch (e) {
      hasil.push({ kunci: baris.kunci, ok: false, pesan: pesanGalat(e) });
    }
  }

  return hasil;
}
