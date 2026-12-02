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

const STATUS_LUNAS = ['paid', 'success', 'lunas'];

const adalahLunas = (item: TagihanDenda) =>
  STATUS_LUNAS.includes(String(item.statusPembayaran).toLowerCase());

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

  const lunas = tagihan.filter(adalahLunas);
  const belumLunas = tagihan.filter((item) => !adalahLunas(item));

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

// ---------------------------------------------------------------------------
// Dashboard dengan filter periode (hari / minggu / bulan) — SRS-S4-03 poin 2.
// ---------------------------------------------------------------------------

export type PeriodeDashboard = 'hari' | 'minggu' | 'bulan';

export type RentangTanggal = {
  /** YYYY-MM-DD (inklusif) */
  mulai: string;
  /** YYYY-MM-DD (inklusif) */
  akhir: string;
};

export type StatusLabDashboard =
  | 'berlangsung'
  | 'terjadwal'
  | 'selesai'
  | 'tidak_ada_sesi';

export type RingkasanLab = {
  lab: Laboratorium;
  status: StatusLabDashboard;
  /** Sesi yang sedang dibuka di lab ini. */
  sesiBerlangsung: Sesi[];
  /** Sesi terdekat yang belum dibuka (pada periode terpilih). */
  sesiBerikutnya: Sesi | null;
  /** Jumlah sesi lab ini pada periode terpilih. */
  jumlahSesi: number;
  jumlahPraktikan: number;
};

export type RingkasanKeuangan = {
  jumlahLunas: number;
  jumlahBelumLunas: number;
  nominalLunas: number;
  nominalBelumLunas: number;
  /** Tagihan pada periode terpilih, terbaru lebih dulu. */
  riwayat: TagihanDenda[];
};

export type DashboardAslab = {
  periode: PeriodeDashboard;
  rentang: RentangTanggal;
  /** Hitungan global (tidak terpengaruh filter): lab, kelas, praktikan, asprak. */
  ringkasan: RingkasanAslab;
  perLab: RingkasanLab[];
  /** Sesi berstatus `dibuka` saat ini (selalu ditampilkan, tidak difilter periode). */
  sesiBerlangsung: Sesi[];
  /** Sesi `belum_dibuka` yang tanggalnya hari ini atau setelahnya, dalam periode. */
  sesiMendatang: Sesi[];
  /** Sesi `ditutup` dalam periode, terbaru lebih dulu. */
  riwayatKegiatan: Sesi[];
  keuangan: RingkasanKeuangan;
};

const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

export function kunciTanggal(date: Date): string {
  const tahun = String(date.getFullYear()).padStart(4, '0');
  const bulan = String(date.getMonth() + 1).padStart(2, '0');
  const hari = String(date.getDate()).padStart(2, '0');
  return `${tahun}-${bulan}-${hari}`;
}

/**
 * Rentang tanggal lokal untuk periode:
 * - hari   : hari ini
 * - minggu : Senin–Minggu pada minggu berjalan
 * - bulan  : tanggal 1 s.d. akhir bulan berjalan
 */
export function rentangPeriode(
  periode: PeriodeDashboard,
  sekarang: Date = new Date(),
): RentangTanggal {
  const tahun = sekarang.getFullYear();
  const bulan = sekarang.getMonth();
  const hari = sekarang.getDate();

  if (periode === 'hari') {
    const kunci = kunciTanggal(new Date(tahun, bulan, hari));
    return { mulai: kunci, akhir: kunci };
  }

  if (periode === 'minggu') {
    const urutanHari = (sekarang.getDay() + 6) % 7; // Senin = 0
    return {
      mulai: kunciTanggal(new Date(tahun, bulan, hari - urutanHari)),
      akhir: kunciTanggal(new Date(tahun, bulan, hari - urutanHari + 6)),
    };
  }

  return {
    mulai: kunciTanggal(new Date(tahun, bulan, 1)),
    akhir: kunciTanggal(new Date(tahun, bulan + 1, 0)),
  };
}

export function dalamRentang(tanggal: string, rentang: RentangTanggal): boolean {
  return (
    POLA_TANGGAL.test(tanggal) &&
    tanggal >= rentang.mulai &&
    tanggal <= rentang.akhir
  );
}

const urutSesiAsc = (a: Sesi, b: Sesi) =>
  `${a.tanggal} ${a.jamMulai}`.localeCompare(`${b.tanggal} ${b.jamMulai}`);

const urutSesiDesc = (a: Sesi, b: Sesi) => urutSesiAsc(b, a);

/** Tanggal acuan tagihan: saat dibuat, atau tanggal sesi bila belum ada. */
function tanggalTagihan(item: TagihanDenda): string {
  return item.dibuatPada ? kunciTanggal(item.dibuatPada) : item.tanggalSesi;
}

function hitungPraktikanLab(lab: Laboratorium, kelas: Kelas[]): number {
  const uids = new Set<string>(lab.praktikanUids ?? []);
  kelas
    .filter((item) => item.laboratoriumId === lab.id)
    .forEach((item) => (item.pesertaUids ?? []).forEach((uid) => uids.add(uid)));
  return uids.size;
}

export function hitungDashboardAslab(
  labs: Laboratorium[],
  kelas: Kelas[],
  sesi: Sesi[],
  tagihan: TagihanDenda[],
  periode: PeriodeDashboard,
  sekarang: Date = new Date(),
): DashboardAslab {
  const rentang = rentangPeriode(periode, sekarang);
  const hariIni = kunciTanggal(sekarang);

  const sesiPeriode = sesi.filter((item) => dalamRentang(item.tanggal, rentang));

  const sesiBerlangsung = sesi
    .filter((item) => item.status === 'dibuka')
    .sort(urutSesiAsc);

  const sesiMendatang = sesiPeriode
    .filter((item) => item.status === 'belum_dibuka' && item.tanggal >= hariIni)
    .sort(urutSesiAsc);

  const riwayatKegiatan = sesiPeriode
    .filter((item) => item.status === 'ditutup')
    .sort(urutSesiDesc);

  const perLab: RingkasanLab[] = labs.map((lab) => {
    const sesiLab = sesiPeriode.filter((item) => item.laboratoriumId === lab.id);
    const berlangsung = sesiBerlangsung.filter(
      (item) => item.laboratoriumId === lab.id,
    );
    const berikutnya =
      sesiMendatang.find((item) => item.laboratoriumId === lab.id) ?? null;

    let status: StatusLabDashboard = 'tidak_ada_sesi';
    if (berlangsung.length > 0) status = 'berlangsung';
    else if (berikutnya) status = 'terjadwal';
    else if (sesiLab.some((item) => item.status === 'ditutup')) status = 'selesai';

    return {
      lab,
      status,
      sesiBerlangsung: berlangsung,
      sesiBerikutnya: berikutnya,
      jumlahSesi: sesiLab.length,
      jumlahPraktikan: hitungPraktikanLab(lab, kelas),
    };
  });

  const tagihanPeriode = tagihan
    .filter((item) => dalamRentang(tanggalTagihan(item), rentang))
    .sort((a, b) =>
      (b.dibuatPada?.getTime() ?? 0) - (a.dibuatPada?.getTime() ?? 0),
    );

  const lunas = tagihanPeriode.filter(adalahLunas);
  const belumLunas = tagihanPeriode.filter((item) => !adalahLunas(item));

  return {
    periode,
    rentang,
    ringkasan: hitungRingkasanAslab(labs, kelas, sesi, tagihan),
    perLab,
    sesiBerlangsung,
    sesiMendatang,
    riwayatKegiatan,
    keuangan: {
      jumlahLunas: lunas.length,
      jumlahBelumLunas: belumLunas.length,
      nominalLunas: lunas.reduce((total, item) => total + item.nominal, 0),
      nominalBelumLunas: belumLunas.reduce((total, item) => total + item.nominal, 0),
      riwayat: tagihanPeriode,
    },
  };
}

/** Membatasi data ke laboratorium milik Aslab (lab lama tanpa aslabUid tetap tampil). */
export function batasiKeLabAslab(
  data: { labs: Laboratorium[]; kelas: Kelas[]; sesi: Sesi[]; tagihan: TagihanDenda[] },
  uid: string | null,
) {
  if (!uid) return data;
  const labs = data.labs.filter((l) => !l.aslabUid || l.aslabUid === uid);
  const id = new Set(labs.map((l) => l.id));
  const dalam = (labId?: string | null) => !labId || id.has(labId);
  return {
    labs,
    kelas: data.kelas.filter((k) => dalam(k.laboratoriumId)),
    sesi: data.sesi.filter((s) => dalam(s.laboratoriumId)),
    tagihan: data.tagihan.filter((t) => dalam(t.laboratoriumId)),
  };
}
