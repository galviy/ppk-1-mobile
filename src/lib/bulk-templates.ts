
export type JenisBulk = 'laboratorium' | 'praktikan' | 'asprak';

export type TemplateBulk = {
  nama: string;
  deskripsi: string;
  kolom: string[];
  /** Kolom yang wajib ada di header CSV. */
  kolomWajib: string[];
  /**
   * Kolom versi lama yang masih diterima agar CSV lama tidak ditolak.
   * Nilainya diabaikan: laboratorium/kelas tujuan kini dipilih di aplikasi.
   */
  kolomLama?: string[];
  contoh: string[];
};

export const TEMPLATE_BULK: Record<JenisBulk, TemplateBulk> = {
  laboratorium: {
    nama: 'Template Laboratorium',
    deskripsi:
      'Data laboratorium dan konfigurasi lokasi. Boleh dibuat otomatis dari satu mata kuliah.',
    kolomWajib: ['nama', 'kode', 'latitude', 'longitude', 'radiusMeter'],
    kolom: [
      'nama',
      'kode',
      'deskripsi',
      'lokasi',
      'mataKuliahKode',
      'mataKuliahNama',
      'latitude',
      'longitude',
      'radiusMeter',
      'gracePeriodMenit',
      'nominalDenda',
    ],
    contoh: [
      'Laboratorium Sistem Operasi,LAB-SO,Laboratorium untuk praktikum SO,Gedung S,SO-01,Sistem Operasi,-7.2259535,110.4308131,100,15,2000',
    ],
  },

  praktikan: {
    nama: 'Template Praktikan',
    deskripsi:
      'Data praktikan yang akunnya sudah terdaftar. Laboratorium tujuan dipilih di aplikasi.',
    kolom: ['email', 'nama', 'nim'],
    kolomWajib: ['email', 'nama', 'nim'],
    kolomLama: ['kelasId'],
    contoh: ['praktikan@example.com,Nama Praktikan,123456789'],
  },

  asprak: {
    nama: 'Template Asprak',
    deskripsi:
      'Data asprak yang akunnya sudah terdaftar. Laboratorium tujuan dipilih di aplikasi.',
    kolom: ['email', 'nama', 'nip'],
    kolomWajib: ['email', 'nama'],
    kolomLama: ['mataKuliahKode'],
    contoh: ['asprak@example.com,Nama Asprak,AS-001'],
  },
};

/** Baris kosong untuk satu jenis data (semua kolom berisi teks kosong). */
export function buatBarisKosong(jenis: JenisBulk): Record<string, string> {
  return Object.fromEntries(TEMPLATE_BULK[jenis].kolom.map((nama) => [nama, '']));
}

/** Mengubah nilai CSV menjadi teks yang aman untuk kolom CSV. */
function escapeCsv(nilai: string): string {
  if (/[",\r\n]/.test(nilai)) {
    return `"${nilai.replace(/"/g, '""')}"`;
  }

  return nilai;
}

/** Membuat isi file CSV berdasarkan jenis template. */
export function buatTemplateCsv(jenis: JenisBulk): string {
  const template = TEMPLATE_BULK[jenis];

  return [
    template.kolom.join(','),
    ...template.contoh.map((baris) => {
      // Contoh disimpan sebagai teks CSV agar tetap mudah dibaca.
      return baris;
    }),
  ].join('\r\n');
}

/** Mengubah data menjadi CSV dengan header dan baris contoh. */
export function buatCsv(
  kolom: string[],
  baris: Record<string, string>[],
): string {
  const hasil = [kolom.map(escapeCsv).join(',')];

  for (const data of baris) {
    hasil.push(kolom.map((key) => escapeCsv(data[key] ?? '')).join(','));
  }

  return hasil.join('\r\n');
}
