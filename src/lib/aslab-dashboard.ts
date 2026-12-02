import type { Kelas, Sesi, TagihanDenda } from '@/data/models';
import type { Laboratorium } from '@/data/lab-types';

export type RingkasanAslab = {
  jumlahLab: number;
  jumlahKelas: number;
  jumlahPraktikan: number;
  jumlahAsprak: number;
  sesiBerlangsung: number;
  sesiMendatang: Sesi[];
  tagihanBelumLunas: number;
  tagihanLunas: number;
  nominalBelumLunas: number;
  nominalLunas: number;
};

export function hitungRingkasanAslab(
  labs: Laboratorium[],
  kelas: Kelas[],
  sesi: Sesi[],
  tagihan: TagihanDenda[],
): RingkasanAslab {
  const praktikan = new Set<string>();
  const asprak = new Set<string>();

  kelas.forEach((item) => {
    (item.pesertaUids ?? []).forEach((uid) => praktikan.add(uid));
    (item.asprakUids ?? []).forEach((uid) => asprak.add(uid));
  });

  const sesiBerlangsung = sesi.filter((item) => item.status === 'dibuka').length;

  const sesiMendatang = [...sesi]
    .filter((item) => item.status === 'belum_dibuka')
    .sort((a, b) =>
      `${a.tanggal} ${a.jamMulai}`.localeCompare(`${b.tanggal} ${b.jamMulai}`),
    )
    .slice(0, 5);

  const lunas = tagihan.filter((item) =>
    ['paid', 'success', 'lunas'].includes(String(item.statusPembayaran).toLowerCase()),
  );

  const belumLunas = tagihan.filter((item) => !lunas.includes(item));

  return {
    jumlahLab: labs.length,
    jumlahKelas: kelas.length,
    jumlahPraktikan: praktikan.size,
    jumlahAsprak: asprak.size,
    sesiBerlangsung,
    sesiMendatang,
    tagihanBelumLunas: belumLunas.length,
    tagihanLunas: lunas.length,
    nominalBelumLunas: belumLunas.reduce((total, item) => total + item.nominal, 0),
    nominalLunas: lunas.reduce((total, item) => total + item.nominal, 0),
  };
}
