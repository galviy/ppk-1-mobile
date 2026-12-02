
import {
  TEMPLATE_BULK,
  type JenisBulk,
} from './bulk-templates.ts';

export type HasilBarisBulk = {
  nomorBaris: number;
  data: Record<string, string>;
  valid: boolean;
  errors: string[];
};

export type HasilParseBulk = {
  berhasil: boolean;
  errors: string[];
  baris: HasilBarisBulk[];
  totalBaris: number;
  totalValid: number;
  totalTidakValid: number;
};

type BarisCsv = {
  nomor: number;
  kolom: string[];
};

/**
 * Membaca CSV dengan dukungan:
 * - koma sebagai pemisah;
 * - teks di dalam tanda kutip;
 * - tanda kutip ganda ("") di dalam teks;
 * - baris baru Windows maupun Unix.
 */
function bacaCsv(teks: string): {
  baris: BarisCsv[];
  errors: string[];
} {
  const hasil: BarisCsv[] = [];
  const errors: string[] = [];

  const isi = teks.replace(/^\uFEFF/, '');

  let kolom = '';
  let daftarKolom: string[] = [];
  let dalamKutip = false;
  let nomorBaris = 1;
  let awalBaris = 1;

  for (let i = 0; i < isi.length; i++) {
    const karakter = isi[i];
    const berikutnya = isi[i + 1];

    if (karakter === '"') {
      if (dalamKutip && berikutnya === '"') {
        kolom += '"';
        i++;
      } else {
        dalamKutip = !dalamKutip;
      }
      continue;
    }

    if (karakter === ',' && !dalamKutip) {
      daftarKolom.push(kolom);
      kolom = '';
      continue;
    }

    if ((karakter === '\n' || karakter === '\r') && !dalamKutip) {
      daftarKolom.push(kolom);

      if (daftarKolom.some((nilai) => nilai.trim() !== '')) {
        hasil.push({
          nomor: awalBaris,
          kolom: daftarKolom,
        });
      }

      if (karakter === '\r' && berikutnya === '\n') {
        i++;
      }

      nomorBaris++;
      awalBaris = nomorBaris;
      daftarKolom = [];
      kolom = '';
      continue;
    }

    if (karakter === '\n' || karakter === '\r') {
      kolom += karakter;
      if (karakter === '\n') nomorBaris++;
      continue;
    }

    kolom += karakter;
  }

  if (dalamKutip) {
    errors.push('CSV memiliki tanda kutip yang tidak berpasangan.');
  }

  if (kolom.length > 0 || daftarKolom.length > 0) {
    daftarKolom.push(kolom);

    if (daftarKolom.some((nilai) => nilai.trim() !== '')) {
      hasil.push({
        nomor: awalBaris,
        kolom: daftarKolom,
      });
    }
  }

  return { baris: hasil, errors };
}

function emailValid(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Validasi satu baris. Dipakai parser CSV dan editor pratinjau (saat Aslab
 * mengubah/mengisi data), sehingga aturannya selalu sama.
 */
export function validasiBarisBulk(
  jenis: JenisBulk,
  mentah: Record<string, string>,
): string[] {
  const errors: string[] = [];
  const data: Record<string, string> = {};
  for (const nama of TEMPLATE_BULK[jenis].kolom) data[nama] = (mentah[nama] ?? '').trim();

  if (jenis === 'laboratorium') {
    if (data.nama.length < 2) {
      errors.push('Nama laboratorium minimal 2 karakter.');
    }

    if (!/^[A-Za-z0-9-]{2,20}$/.test(data.kode)) {
      errors.push('Kode laboratorium harus 2–20 huruf, angka, atau tanda hubung.');
    }

    const latitude = Number(data.latitude);
    const longitude = Number(data.longitude);
    const radius = Number(data.radiusMeter);

    if (data.latitude === '' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      errors.push('Latitude harus berupa angka antara -90 dan 90.');
    }

    if (data.longitude === '' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      errors.push('Longitude harus berupa angka antara -180 dan 180.');
    }

    if (data.radiusMeter === '' || !Number.isFinite(radius) || radius < 10 || radius > 500) {
      errors.push('Radius harus antara 10 dan 500 meter.');
    }

    if (data.deskripsi.length > 300) {
      errors.push('Deskripsi maksimal 300 karakter.');
    }

    if (data.gracePeriodMenit !== '') {
      const grace = Number(data.gracePeriodMenit);
      if (!Number.isInteger(grace) || grace < 0 || grace > 120) {
        errors.push('Grace period harus bilangan bulat 0–120 menit.');
      }
    }

    if (data.nominalDenda !== '') {
      const denda = Number(data.nominalDenda);
      if (!Number.isFinite(denda) || denda < 0) {
        errors.push('Nominal denda harus angka minimal 0.');
      }
    }
  }

  if (jenis === 'praktikan') {
    if (!emailValid(data.email)) {
      errors.push('Format email tidak valid.');
    }

    if (data.nama.length < 2) {
      errors.push('Nama praktikan minimal 2 karakter.');
    }

    if (!/^[A-Za-z0-9]{5,20}$/.test(data.nim)) {
      errors.push('NIM harus 5–20 huruf atau angka.');
    }
  }

  if (jenis === 'asprak') {
    if (!emailValid(data.email)) {
      errors.push('Format email tidak valid.');
    }

    if (data.nama.length < 2) {
      errors.push('Nama asprak minimal 2 karakter.');
    }

    if (data.nip && !/^[A-Za-z0-9-]{3,30}$/.test(data.nip)) {
      errors.push('NIP/ID asprak 3–30 huruf, angka, atau tanda hubung.');
    }
  }

  return errors;
}

/** Mengubah isi CSV menjadi data preview yang sudah divalidasi. */
export function parseBulkCsv(
  teks: string,
  jenis: JenisBulk,
): HasilParseBulk {
  const hasilKosong: HasilParseBulk = {
    berhasil: false,
    errors: [],
    baris: [],
    totalBaris: 0,
    totalValid: 0,
    totalTidakValid: 0,
  };

  if (!teks.trim()) {
    hasilKosong.errors.push('File CSV masih kosong.');
    return hasilKosong;
  }

  const hasilBaca = bacaCsv(teks);

  if (hasilBaca.errors.length > 0) {
    hasilKosong.errors = hasilBaca.errors;
    return hasilKosong;
  }

  if (hasilBaca.baris.length < 2) {
    hasilKosong.errors.push('CSV harus memiliki header dan minimal satu baris data.');
    return hasilKosong;
  }

  const template = TEMPLATE_BULK[jenis];
  const header = hasilBaca.baris[0].kolom.map((nilai) => nilai.trim());

  const headerUnik = new Set(header);
  const headerDuplikat = header.filter(
    (nilai, index) => header.indexOf(nilai) !== index,
  );

  if (headerDuplikat.length > 0) {
    hasilKosong.errors.push(
      `Header duplikat: ${[...new Set(headerDuplikat)].join(', ')}.`,
    );
  }

  const headerKurang = template.kolomWajib.filter((nama) => !headerUnik.has(nama));
  const headerTidakDikenal = header.filter(
    (nama) =>
      !template.kolom.includes(nama) && !(template.kolomLama ?? []).includes(nama),
  );

  if (headerKurang.length > 0) {
    hasilKosong.errors.push(
      `Kolom wajib belum tersedia: ${headerKurang.join(', ')}.`,
    );
  }

  if (headerTidakDikenal.length > 0) {
    hasilKosong.errors.push(
      `Kolom tidak dikenal: ${headerTidakDikenal.join(', ')}.`,
    );
  }

  if (hasilKosong.errors.length > 0) return hasilKosong;

  const barisHasil: HasilBarisBulk[] = [];

  for (const baris of hasilBaca.baris.slice(1)) {
    const errors: string[] = [];

    if (baris.kolom.length !== header.length) {
      errors.push(
        `Jumlah kolom tidak sesuai. Seharusnya ${header.length}, ditemukan ${baris.kolom.length}.`,
      );
    }

    const data: Record<string, string> = {};

    for (const nama of template.kolom) {
      data[nama] = '';
    }

    header.forEach((nama, index) => {
      // Kolom versi lama (mis. kelasId) diterima tetapi tidak dipakai.
      if (template.kolom.includes(nama)) data[nama] = (baris.kolom[index] ?? '').trim();
    });

    errors.push(...validasiBarisBulk(jenis, data));

    barisHasil.push({
      nomorBaris: baris.nomor,
      data,
      valid: errors.length === 0,
      errors,
    });
  }

  const totalValid = barisHasil.filter((baris) => baris.valid).length;
  const totalTidakValid = barisHasil.length - totalValid;

  return {
    berhasil: barisHasil.length > 0 && totalTidakValid === 0,
    errors: [],
    baris: barisHasil,
    totalBaris: barisHasil.length,
    totalValid,
    totalTidakValid,
  };
}
