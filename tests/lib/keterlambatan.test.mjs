import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const { evaluasiKeterlambatan, hitungBatasToleransiMs, sisaToleransiMs, idSesiUid, formatRupiah, kebijakanDariLab } =
  await import('../../src/lib/keterlambatan.ts');

const MULAI = Date.UTC(2026, 10, 26, 6, 0, 0); // 13:00 WIB
const MENIT = 60_000;

describe('FR-S4-02.5 evaluasiKeterlambatan (grace period)', () => {
  it('tepat di detik terakhir masa toleransi = tepat waktu', () => {
    const r = evaluasiKeterlambatan(MULAI + 15 * MENIT, MULAI, 15);
    assert.equal(r.status, 'tepat_waktu');
    assert.equal(r.terlambatMenit, 0);
  });

  it('1 detik melewati toleransi = terlambat 1 menit', () => {
    const r = evaluasiKeterlambatan(MULAI + 15 * MENIT + 1000, MULAI, 15);
    assert.equal(r.status, 'terlambat');
    assert.equal(r.terlambatMenit, 1);
  });

  it('1 milidetik melewati toleransi juga terlambat (pembulatan ke atas)', () => {
    const r = evaluasiKeterlambatan(MULAI + 15 * MENIT + 1, MULAI, 15);
    assert.equal(r.status, 'terlambat');
    assert.equal(r.terlambatMenit, 1);
  });

  it('grace period 0 menit: tepat saat mulai = tepat waktu, setelahnya terlambat', () => {
    assert.equal(evaluasiKeterlambatan(MULAI, MULAI, 0).status, 'tepat_waktu');
    assert.equal(evaluasiKeterlambatan(MULAI + 1000, MULAI, 0).status, 'terlambat');
  });

  it('presensi sebelum waktu mulai = tepat waktu', () => {
    const r = evaluasiKeterlambatan(MULAI - 5 * MENIT, MULAI, 15);
    assert.equal(r.status, 'tepat_waktu');
    assert.equal(r.terlambatMenit, 0);
  });

  it('terlambatMenit = ceil((presensi - batas) / 60000)', () => {
    // batas = +15 menit; presensi = +45 menit 30 detik => 30,5 menit => 31
    const r = evaluasiKeterlambatan(MULAI + 45 * MENIT + 30_000, MULAI, 15);
    assert.equal(r.terlambatMenit, 31);
  });

  it('menerima Date maupun epoch ms', () => {
    const r = evaluasiKeterlambatan(new Date(MULAI + 20 * MENIT), new Date(MULAI), 15);
    assert.equal(r.status, 'terlambat');
    assert.equal(r.terlambatMenit, 5);
  });

  it('menolak masukan tidak valid', () => {
    assert.throws(() => evaluasiKeterlambatan(NaN, MULAI, 15), RangeError);
    assert.throws(() => evaluasiKeterlambatan(MULAI, MULAI, -1), RangeError);
    assert.throws(() => hitungBatasToleransiMs(MULAI, Infinity), RangeError);
  });
});

describe('sisaToleransiMs', () => {
  it('berkurang lalu berhenti di 0', () => {
    assert.equal(sisaToleransiMs(MULAI, MULAI, 15), 15 * MENIT);
    assert.equal(sisaToleransiMs(MULAI + 20 * MENIT, MULAI, 15), 0);
  });
});

describe('idSesiUid & formatRupiah & kebijakan', () => {
  it('ID deterministik {sesiId}_{uid}', () => {
    assert.equal(idSesiUid('s1', 'u9'), 's1_u9');
  });

  it('formatRupiah', () => {
    assert.equal(formatRupiah(10000), 'Rp10.000');
    assert.equal(formatRupiah(0), 'Rp0');
    assert.equal(formatRupiah(1250000), 'Rp1.250.000');
  });

  it('kebijakanDariLab memakai bawaan 15 menit & Rp10.000 bila tidak valid', () => {
    assert.deepEqual(kebijakanDariLab({}), { gracePeriodMenit: 15, nominalDenda: 10000 });
    assert.deepEqual(kebijakanDariLab({ gracePeriodMenit: 5, nominalDenda: 25000 }), { gracePeriodMenit: 5, nominalDenda: 25000 });
    assert.deepEqual(kebijakanDariLab({ gracePeriodMenit: -3, nominalDenda: -1 }), { gracePeriodMenit: 15, nominalDenda: 10000 });
    assert.deepEqual(kebijakanDariLab({ gracePeriodMenit: 999, nominalDenda: 'abc' }), { gracePeriodMenit: 15, nominalDenda: 10000 });
    assert.deepEqual(kebijakanDariLab({ gracePeriodMenit: 0, nominalDenda: 0 }), { gracePeriodMenit: 0, nominalDenda: 0 });
  });
});
