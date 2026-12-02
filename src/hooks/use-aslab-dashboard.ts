import { useEffect, useMemo, useState } from 'react';

import type { Kelas, Sesi, TagihanDenda } from '@/data/models';
import type { Laboratorium } from '@/data/lab-types';
import { useAuth } from '@/context/AuthContext';
import { batasiKeLabAslab, hitungRingkasanAslab } from '@/lib/aslab-dashboard';
import { subscribeLabList } from '@/services/laboratorium';
import {
  subscribeKelasAsisten,
  subscribeSesiAsisten,
} from '@/services/praktikum';
import { subscribeTagihanAslab } from '@/services/aslab';

const KOSONG_LAB: Laboratorium[] = [];
const KOSONG_KELAS: Kelas[] = [];
const KOSONG_SESI: Sesi[] = [];
const KOSONG_TAGIHAN: TagihanDenda[] = [];

export function useAslabDashboard() {
  const { user } = useAuth();
  const [labs, setLabs] = useState(KOSONG_LAB);
  const [kelas, setKelas] = useState(KOSONG_KELAS);
  const [sesi, setSesi] = useState(KOSONG_SESI);
  const [tagihan, setTagihan] = useState(KOSONG_TAGIHAN);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let aktif = true;
    const selesai = new Set<string>();

    const tandaiSelesai = (key: string) => {
      selesai.add(key);
      if (selesai.size === 4 && aktif) setLoading(false);
    };

    const gagal = (e: unknown) => {
      if (!aktif) return;
      setError(e instanceof Error ? e.message : 'Gagal memuat dashboard.');
      setLoading(false);
    };

    const unsubLab = subscribeLabList(
      (data) => {
        if (!aktif) return;
        setLabs(data);
        tandaiSelesai('lab');
      },
      gagal,
    );

    const unsubKelas = subscribeKelasAsisten(
      (data) => {
        if (!aktif) return;
        setKelas(data);
        tandaiSelesai('kelas');
      },
      gagal,
    );

    const unsubSesi = subscribeSesiAsisten(
      (data) => {
        if (!aktif) return;
        setSesi(data);
        tandaiSelesai('sesi');
      },
      gagal,
    );

    const unsubTagihan = subscribeTagihanAslab(
      (data) => {
        if (!aktif) return;
        setTagihan(data);
        tandaiSelesai('tagihan');
      },
      gagal,
    );

    return () => {
      aktif = false;
      unsubLab();
      unsubKelas();
      unsubSesi();
      unsubTagihan();
    };
  }, []);

  const lingkup = useMemo(
    () => batasiKeLabAslab({ labs, kelas, sesi, tagihan }, user?.uid ?? null),
    [labs, kelas, sesi, tagihan, user?.uid],
  );

  const ringkasan = useMemo(
    () =>
      hitungRingkasanAslab(lingkup.labs, lingkup.kelas, lingkup.sesi, lingkup.tagihan),
    [lingkup],
  );

  return {
    ...lingkup,
    ringkasan,
    loading,
    error,
  };
}
