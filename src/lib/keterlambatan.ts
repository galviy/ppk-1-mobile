// Mesin keterlambatan berbasis grace period (SRS-S4-02 / FR-S4-02.5).
// Murni (tanpa dependensi React Native/Firebase) agar dipakai UI, transaksi presensi, dan `node --test`.
//
//   batasMs        = waktuMulaiMs + gracePeriodMenit * 60000
//   presensi <= batas  -> tepat_waktu (tanpa denda)
//   presensi >  batas  -> terlambat, terlambatMenit = ceil((presensi - batas) / 60000)

export type StatusKehadiran = 'tepat_waktu' | 'terlambat';

export type HasilKeterlambatan = {
  status: StatusKehadiran;
  /** 0 bila tepat waktu; selalu dibulatkan ke atas (1 detik terlambat = 1 menit). */
  terlambatMenit: number;
  /** Batas akhir masa toleransi (epoch ms). */
  batasMs: number;
};

const MS_PER_MENIT = 60_000;

const keMs = (t: Date | number): number => (t instanceof Date ? t.getTime() : t);

function cekAngka(nilai: number, nama: string) {
  if (!Number.isFinite(nilai)) throw new RangeError(`${nama} tidak valid.`);
}

/** Batas akhir toleransi: waktu mulai efektif + grace period. */
export function hitungBatasToleransiMs(waktuMulai: Date | number, gracePeriodMenit: number): number {
  const mulai = keMs(waktuMulai);
  cekAngka(mulai, 'Waktu mulai');
  cekAngka(gracePeriodMenit, 'Grace period');
  if (gracePeriodMenit < 0) throw new RangeError('Grace period tidak boleh negatif.');
  return mulai + gracePeriodMenit * MS_PER_MENIT;
}

export function evaluasiKeterlambatan(
  waktuPresensi: Date | number,
  waktuMulai: Date | number,
  gracePeriodMenit: number,
): HasilKeterlambatan {
  const presensi = keMs(waktuPresensi);
  cekAngka(presensi, 'Waktu presensi');
  const batasMs = hitungBatasToleransiMs(waktuMulai, gracePeriodMenit);

  if (presensi <= batasMs) return { status: 'tepat_waktu', terlambatMenit: 0, batasMs };
  return {
    status: 'terlambat',
    terlambatMenit: Math.ceil((presensi - batasMs) / MS_PER_MENIT),
    batasMs,
  };
}

/** Sisa masa toleransi (ms) dari `sekarang`; 0 bila sudah lewat. */
export function sisaToleransiMs(
  sekarang: Date | number,
  waktuMulai: Date | number,
  gracePeriodMenit: number,
): number {
  return Math.max(0, hitungBatasToleransiMs(waktuMulai, gracePeriodMenit) - keMs(sekarang));
}

/** ID deterministik `{sesiId}_{uid}` untuk tagihan/izin: satu kejadian = satu dokumen (idempoten). */
export function idSesiUid(sesiId: string, uid: string): string {
  return `${sesiId}_${uid}`;
}

/** 10000 -> "Rp10.000" */
export function formatRupiah(nominal: number): string {
  const n = Math.round(Number.isFinite(nominal) ? nominal : 0);
  return `Rp${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`.replace('Rp', n < 0 ? '-Rp' : 'Rp');
}

/** Kebijakan bawaan bila laboratorium belum mengatur (kontrak bersama Sprint 4). */
export const GRACE_PERIOD_BAWAAN_MENIT = 15;
export const NOMINAL_DENDA_BAWAAN = 10_000;

/** Ambil kebijakan dari data lab; nilai tak valid jatuh ke bawaan. */
export function kebijakanDariLab(lab: { gracePeriodMenit?: unknown; nominalDenda?: unknown }): {
  gracePeriodMenit: number;
  nominalDenda: number;
} {
  const g = lab.gracePeriodMenit;
  const d = lab.nominalDenda;
  return {
    gracePeriodMenit:
      typeof g === 'number' && Number.isFinite(g) && g >= 0 && g <= 120 ? Math.floor(g) : GRACE_PERIOD_BAWAAN_MENIT,
    nominalDenda: typeof d === 'number' && Number.isFinite(d) && d >= 0 ? Math.round(d) : NOMINAL_DENDA_BAWAAN,
  };
}


