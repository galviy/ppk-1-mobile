import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  onSnapshot,
  query,
  where,
  writeBatch,
  getDocs,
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
