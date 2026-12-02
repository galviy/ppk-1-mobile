// Hook listener real-time: state { data, loading, error, retry } yang selalu mengikuti Firestore.
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { Kelas, Peserta, Presensi, Profil, Sesi, TagihanDenda } from '@/data/models';
import { pesanError } from '@/lib/validasi';
import {
  subscribeKelasAsisten,
  subscribeKelasAsprak,
  subscribeSesiAsprak,
  setStatusSesi,
  subscribeTagihanSaya,
  subscribeTagihanSesi,
  subscribeKelasSaya,
  subscribePeserta,
  subscribePraktikanTerdaftar,
  subscribePresensiSaya,
  subscribePresensiSesi,
  subscribeKelasById,
  subscribeSesiAsisten,
  subscribeSesiById,
  subscribeSesiKelasList,
  type Subscribe,
} from '@/services/praktikum';

export type Live<T> = { data: T; loading: boolean; error: string | null; retry: () => void };

const KOSONG = { kelas: [] as Kelas[], sesi: [] as Sesi[], peserta: [] as Peserta[],
  presensi: [] as Presensi[], profil: [] as Profil[], map: {} as Record<string, Presensi>,
  tagihan: {} as Record<string, TagihanDenda> };

/**
 * `subscribe` harus stabil (modul-level atau useMemo); null = belum perlu berlangganan.
 * `retry` memaksa listener dibuat ulang setelah error koneksi/permission (FR-04.12).
 */
export function useLive<T>(subscribe: Subscribe<T> | null, initial: T): Live<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    src: unknown;
    attempt: number;
    data: T;
    loading: boolean;
    error: string | null;
  }>({ src: null, attempt: -1, data: initial, loading: true, error: null });

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!subscribe) return;
    let aktif = true;

    const unsubscribe = subscribe(
      (data) => {
        if (aktif) setState({ src: subscribe, attempt, data, loading: false, error: null });
      },
      (e) => {
        if (aktif) {
          setState({ src: subscribe, attempt, data: initial, loading: false, error: pesanError(e) });
        }
      },
    );

    return () => {
      aktif = false;
      unsubscribe();
    };
  }, [subscribe, initial, attempt]);

  if (!subscribe) return { data: initial, loading: false, error: null, retry };
  if (state.src === subscribe && state.attempt === attempt) {
    return { data: state.data, loading: state.loading, error: state.error, retry };
  }
  return { data: initial, loading: true, error: null, retry };
}

export const useKelasAsisten = () => useLive(subscribeKelasAsisten, KOSONG.kelas);
export const useSesiAsisten = () => useLive(subscribeSesiAsisten, KOSONG.sesi);
export const usePraktikanTerdaftar = () => useLive(subscribePraktikanTerdaftar, KOSONG.profil);

export function usePeserta(kelasId: string | null) {
  const sub = useMemo(() => (kelasId ? subscribePeserta(kelasId) : null), [kelasId]);
  return useLive(sub, KOSONG.peserta);
}

export function usePresensiSesi(sesiId: string | null) {
  const sub = useMemo(() => (sesiId ? subscribePresensiSesi(sesiId) : null), [sesiId]);
  return useLive(sub, KOSONG.presensi);
}

/** Jadwal praktikan: kelas yang diikuti + sesi di kelas tersebut. */
export function useJadwalPraktikan(uid: string) {
  const subKelas = useMemo(() => subscribeKelasSaya(uid), [uid]);
  const kelas = useLive(subKelas, KOSONG.kelas);
  const idsKey = kelas.data.map((k) => k.id).sort().join(',');
  const subSesi = useMemo(
    () => (kelas.loading ? null : subscribeSesiKelasList(idsKey ? idsKey.split(',') : [])),
    [kelas.loading, idsKey],
  );
  const sesi = useLive(subSesi, KOSONG.sesi);
  return {
    kelas: kelas.data,
    sesi: sesi.data,
    loading: kelas.loading || sesi.loading,
    error: kelas.error ?? sesi.error,
    retry: () => {
      kelas.retry();
      sesi.retry();
    },
  };
}

export function usePresensiSaya(sesiIds: string[], uid: string | null) {
  const key = sesiIds.join(',');
  const sub = useMemo(
    () => (uid ? subscribePresensiSaya(key ? key.split(',') : [], uid) : null),
    [key, uid],
  );
  return useLive(sub, KOSONG.map);
}

export function useSesiDetail(id: string | null) {
  const sub = useMemo(() => (id ? subscribeSesiById(id) : null), [id]);
  return useLive<Sesi | null>(sub, null);
}

export function useKelasDetail(id: string | null) {
  const sub = useMemo(() => (id ? subscribeKelasById(id) : null), [id]);
  return useLive<Kelas | null>(sub, null);
}

/**
 * Asprak (FR-S4-02.1): hanya kelas tempat uid tercantum di asprakUids, beserta sesinya.
 * Perubahan penugasan oleh Aslab langsung tercermin (real-time).
 */

export function useSesiAsprak(uid: string | null) {
  const subKelas = useMemo(() => (uid ? subscribeKelasAsprak(uid) : null), [uid]);
  const kelas = useLive(subKelas, KOSONG.kelas);
  const idsKey = kelas.data.map((k) => k.id).sort().join(',');

  const subSesi = useMemo(
    () => (!uid || kelas.loading ? null : subscribeSesiAsprak(idsKey ? idsKey.split(',') : [])),
    [uid, kelas.loading, idsKey],
  );

  const sesi = useLive(subSesi, KOSONG.sesi);

  // Penutupan otomatis sesi yang sudah melewati jam selesai.
  useEffect(() => {
    if (!uid || kelas.loading || sesi.loading) return;

    const periksaSesi = () => {
      const sekarang = Date.now();

      sesi.data.forEach((item) => {
        if (item.status !== 'dibuka') return;

        const waktuSelesai = new Date(
          `${item.tanggal}T${item.jamSelesai}:00`,
        ).getTime();

        if (
          !Number.isNaN(waktuSelesai) &&
          sekarang >= waktuSelesai
        ) {
          void setStatusSesi(item.id, 'ditutup').catch((error) => {
            console.warn(
              `[otomatis tutup] Gagal menutup sesi ${item.id}:`,
              error,
            );
          });
        }
      });
    };

    // Periksa langsung ketika hook aktif.
    periksaSesi();

    // Periksa kembali setiap satu menit.
    const interval = setInterval(periksaSesi, 60_000);

    return () => clearInterval(interval);
  }, [uid, kelas.loading, sesi.loading, sesi.data]);

  return {
    kelas: kelas.data,
    sesi: sesi.data,
    loading: kelas.loading || sesi.loading,
    error: kelas.error ?? sesi.error,
    retry: () => {
      kelas.retry();
      sesi.retry();
    },
  };
}


/** Tagihan denda satu sesi per uid praktikan (rekap Asprak). */
export function useTagihanSesi(sesiId: string | null, kelasId: string | null) {
  const sub = useMemo(
    () => (sesiId && kelasId ? subscribeTagihanSesi(sesiId, kelasId) : null),
    [sesiId, kelasId],
  );
  return useLive(sub, KOSONG.tagihan);
}

/** Tagihan denda milik praktikan, per sesiId (riwayat kehadiran). */
export function useTagihanSaya(uid: string | null) {
  const sub = useMemo(() => (uid ? subscribeTagihanSaya(uid) : null), [uid]);
  return useLive(sub, KOSONG.tagihan);
}
