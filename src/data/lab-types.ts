
export type Laboratorium = {
  id: string;
  nama: string;
  kode: string;
  deskripsi: string;
  latitude: number;
  longitude: number;
  radiusMeter: number;

  // Informasi laboratorium dan mata kuliah
  lokasi?: string;
  mataKuliahKode?: string;
  mataKuliahNama?: string;

  // Pengaturan presensi dan denda
  gracePeriodMenit?: number;
  nominalDenda?: number;

  // Relasi pengguna dan kelas
  aslabUid?: string;
  asprakUids?: string[];
  praktikanUids?: string[];
  defaultKelasId?: string;
};

export type InputLab = Omit<Laboratorium, 'id'>;

export type FormLab = {
  nama: string;
  kode: string;
  deskripsi: string;
  latitude: string;
  longitude: string;
  radiusMeter: string;
};