import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const { rentangPeriode, hitungDashboardAslab, dalamRentang, batasiKeLabAslab } = await import(
  '../../src/lib/aslab-dashboard.ts'
);

// Rabu, 2 Desember 2026 (minggu: Sen 30 Nov – Min 6 Des; bulan: 1–31 Des)
const SEKARANG = new Date(2026, 11, 2, 10, 0, 0);

const lab = (id, extra = {}) => ({
  id,
  nama: `Lab ${id}`,
  kode: `L-${id}`,
  deskripsi: '',
  latitude: 0,
  longitude: 0,
  radiusMeter: 100,
  ...extra,
});

const sesi = (id, tanggal, status, laboratoriumId, extra = {}) => ({
  id,
  kelasId: 'k1',
  namaPraktikum: `Praktikum ${id}`,
  tanggal,
  jamMulai: '08:00',
  jamSelesai: '10:00',
  ruang: 'R1',
  status,
  laboratoriumId,
  ...extra,
});

const tagihan = (id, nominal, status, dibuatPada, extra = {}) => ({
  id,
  uid: 'u1',
  nama: 'A',
  nim: '1',
  sesiId: 's1',
  namaPraktikum: 'P',
  tanggalSesi: '2026-12-02',
  laboratoriumId: 'a',
  namaLab: 'Lab a',
  kelasId: 'k1',
  presensiUid: 'u1',
  waktuPresensi: null,
  terlambatMenit: 5,
  nominal,
  statusPembayaran: status,
  lastOrderId: null,
  dibuatPada,
  dibayarPada: null,
  updatedAt: null,
  ...extra,
});

describe('rentangPeriode', () => {
  it('hari = hari ini', () => {
    assert.deepEqual(rentangPeriode('hari', SEKARANG), {
      mulai: '2026-12-02',
      akhir: '2026-12-02',
    });
  });

  it('minggu = Senin sampai Minggu', () => {
    assert.deepEqual(rentangPeriode('minggu', SEKARANG), {
      mulai: '2026-11-30',
      akhir: '2026-12-06',
    });
  });

  it('minggu: hari Minggu tetap masuk minggu yang sama (Senin–Minggu)', () => {
    assert.deepEqual(rentangPeriode('minggu', new Date(2026, 11, 6)), {
      mulai: '2026-11-30',
      akhir: '2026-12-06',
    });
  });

  it('bulan = tanggal 1 sampai akhir bulan', () => {
    assert.deepEqual(rentangPeriode('bulan', SEKARANG), {
      mulai: '2026-12-01',
      akhir: '2026-12-31',
    });
    assert.deepEqual(rentangPeriode('bulan', new Date(2028, 1, 10)), {
      mulai: '2028-02-01',
      akhir: '2028-02-29',
    });
  });

  it('dalamRentang menolak format tanggal tidak valid', () => {
    const r = rentangPeriode('bulan', SEKARANG);
    assert.equal(dalamRentang('2026-12-15', r), true);
    assert.equal(dalamRentang('2026-11-30', r), false);
    assert.equal(dalamRentang('15/12/2026', r), false);
  });
});

describe('hitungDashboardAslab', () => {
  const labs = [lab('a', { praktikanUids: ['p1', 'p2'] }), lab('b'), lab('c')];
  const kelas = [
    { id: 'k1', nama: 'K1', keterangan: '', pesertaUids: ['p2', 'p3'], laboratoriumId: 'a', asprakUids: ['x'] },
    { id: 'k2', nama: 'K2', keterangan: '', pesertaUids: ['p4'], laboratoriumId: 'b' },
  ];
  const semuaSesi = [
    sesi('s1', '2026-12-02', 'dibuka', 'a'),
    sesi('s2', '2026-12-02', 'belum_dibuka', 'b'),
    sesi('s3', '2026-12-04', 'belum_dibuka', 'b'),
    sesi('s4', '2026-12-01', 'ditutup', 'a'),
    sesi('s5', '2026-11-20', 'ditutup', 'a'),
    sesi('s6', '2026-12-20', 'belum_dibuka', 'c'),
    sesi('s7', '2026-12-01', 'belum_dibuka', 'c'), // terlewat (belum dibuka, sudah lewat)
  ];

  it('memfilter jadwal mendatang & riwayat sesuai periode', () => {
    const hari = hitungDashboardAslab(labs, kelas, semuaSesi, [], 'hari', SEKARANG);
    assert.deepEqual(hari.sesiMendatang.map((s) => s.id), ['s2']);
    assert.deepEqual(hari.riwayatKegiatan.map((s) => s.id), []);

    const minggu = hitungDashboardAslab(labs, kelas, semuaSesi, [], 'minggu', SEKARANG);
    assert.deepEqual(minggu.sesiMendatang.map((s) => s.id), ['s2', 's3']);
    assert.deepEqual(minggu.riwayatKegiatan.map((s) => s.id), ['s4']);

    const bulan = hitungDashboardAslab(labs, kelas, semuaSesi, [], 'bulan', SEKARANG);
    assert.deepEqual(bulan.sesiMendatang.map((s) => s.id), ['s2', 's3', 's6']);
    assert.deepEqual(bulan.riwayatKegiatan.map((s) => s.id), ['s4']);
  });

  it('sesi berlangsung selalu tampil walau di luar periode', () => {
    const d = hitungDashboardAslab(
      labs,
      kelas,
      [sesi('lama', '2026-11-01', 'dibuka', 'a')],
      [],
      'hari',
      SEKARANG,
    );
    assert.deepEqual(d.sesiBerlangsung.map((s) => s.id), ['lama']);
  });

  it('menentukan status tiap laboratorium', () => {
    const d = hitungDashboardAslab(labs, kelas, semuaSesi, [], 'bulan', SEKARANG);
    const status = Object.fromEntries(d.perLab.map((l) => [l.lab.id, l.status]));
    assert.equal(status.a, 'berlangsung');
    assert.equal(status.b, 'terjadwal');
    assert.equal(status.c, 'terjadwal'); // s6; s7 terlewat tidak dihitung
  });

  it('lab tanpa sesi pada periode berstatus tidak_ada_sesi / selesai', () => {
    const hari = hitungDashboardAslab(labs, kelas, [sesi('x', '2026-12-02', 'ditutup', 'b')], [], 'hari', SEKARANG);
    const status = Object.fromEntries(hari.perLab.map((l) => [l.lab.id, l.status]));
    assert.equal(status.a, 'tidak_ada_sesi');
    assert.equal(status.b, 'selesai');
  });

  it('menghitung praktikan per lab dari kelas terhubung dan praktikanUids (tanpa duplikat)', () => {
    const d = hitungDashboardAslab(labs, kelas, [], [], 'hari', SEKARANG);
    const jumlah = Object.fromEntries(d.perLab.map((l) => [l.lab.id, l.jumlahPraktikan]));
    assert.equal(jumlah.a, 3); // p1, p2 (lab) + p2, p3 (kelas) => p1,p2,p3
    assert.equal(jumlah.b, 1);
    assert.equal(jumlah.c, 0);
    assert.equal(d.ringkasan.jumlahPraktikan, 3); // p2,p3,p4 dari kelas
  });

  it('riwayat keuangan terfilter periode dan terpisah lunas/belum lunas', () => {
    const data = [
      tagihan('t1', 10000, 'success', new Date(2026, 11, 2, 9)),
      tagihan('t2', 5000, 'unpaid', new Date(2026, 11, 3, 9)),
      tagihan('t3', 7000, 'failed', new Date(2026, 11, 1, 9)),
      tagihan('t4', 20000, 'success', new Date(2026, 10, 20, 9), { tanggalSesi: '2026-11-20' }),
    ];

    const hari = hitungDashboardAslab(labs, kelas, [], data, 'hari', SEKARANG).keuangan;
    assert.equal(hari.riwayat.length, 1);
    assert.equal(hari.nominalLunas, 10000);
    assert.equal(hari.nominalBelumLunas, 0);

    const bulan = hitungDashboardAslab(labs, kelas, [], data, 'bulan', SEKARANG).keuangan;
    assert.deepEqual(bulan.riwayat.map((t) => t.id), ['t2', 't1', 't3']); // terbaru dulu
    assert.equal(bulan.jumlahLunas, 1);
    assert.equal(bulan.jumlahBelumLunas, 2);
    assert.equal(bulan.nominalBelumLunas, 12000);
  });
});

describe('batasiKeLabAslab', () => {
  const labs = [lab('a', { aslabUid: 'u1' }), lab('b', { aslabUid: 'u2' }), lab('lama')];
  const data = {
    labs,
    kelas: [
      { id: 'k1', nama: 'K1', keterangan: '', laboratoriumId: 'a' },
      { id: 'k2', nama: 'K2', keterangan: '', laboratoriumId: 'b' },
    ],
    sesi: [sesi('s1', '2026-12-02', 'dibuka', 'a'), sesi('s2', '2026-12-02', 'dibuka', 'b')],
    tagihan: [tagihan('t1', 1, 'unpaid', null, { laboratoriumId: 'b' })],
  };

  it('hanya menampilkan lab milik uid dan lab lama tanpa pemilik', () => {
    const r = batasiKeLabAslab(data, 'u1');
    assert.deepEqual(r.labs.map((l) => l.id), ['a', 'lama']);
    assert.deepEqual(r.kelas.map((k) => k.id), ['k1']);
    assert.deepEqual(r.sesi.map((s) => s.id), ['s1']);
    assert.equal(r.tagihan.length, 0);
  });

  it('tanpa uid data tidak difilter', () => {
    assert.equal(batasiKeLabAslab(data, null), data);
  });
});
