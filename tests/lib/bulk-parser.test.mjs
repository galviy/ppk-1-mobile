
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const { parseBulkCsv } = await import('../../src/lib/bulk-parser.ts');
const { buatTemplateCsv } = await import('../../src/lib/bulk-templates.ts');

describe('Bulk CSV Parser', () => {
  it('membaca template laboratorium yang valid', () => {
    const hasil = parseBulkCsv(
      buatTemplateCsv('laboratorium'),
      'laboratorium',
    );

    assert.equal(hasil.totalBaris, 1);
    assert.equal(hasil.totalValid, 1);
    assert.equal(hasil.totalTidakValid, 0);
    assert.equal(hasil.berhasil, true);
  });

  it('membaca teks yang memiliki koma di dalam tanda kutip', () => {
    const csv = [
      'nama,kode,latitude,longitude,radiusMeter,deskripsi',
      '"Laboratorium, Komputer",LAB-KOM,-7.2,110.4,100,"Lab untuk, praktikum"',
    ].join('\n');

    const hasil = parseBulkCsv(csv, 'laboratorium');

    assert.equal(hasil.totalValid, 1);
    assert.equal(hasil.baris[0].data.nama, 'Laboratorium, Komputer');
  });

  it('menolak kode laboratorium yang tidak valid', () => {
    const csv = [
      'nama,kode,latitude,longitude,radiusMeter',
      'Lab Komputer,LAB KOM,-7.2,110.4,100',
    ].join('\n');

    const hasil = parseBulkCsv(csv, 'laboratorium');

    assert.equal(hasil.totalTidakValid, 1);
    assert.equal(hasil.baris[0].valid, false);
  });

  it('menolak header wajib yang tidak tersedia', () => {
    const csv = [
      'nama,kode,latitude,longitude',
      'Lab Komputer,LAB-KOM,-7.2,110.4',
    ].join('\n');

    const hasil = parseBulkCsv(csv, 'laboratorium');

    assert.equal(hasil.berhasil, false);
    assert.ok(hasil.errors[0].includes('radiusMeter'));
  });

  it('memvalidasi email dan NIM praktikan', () => {
    const csv = [
      'email,nama,nim,kelasId',
      'email-salah,Nama Praktikan,12345,kelas1',
    ].join('\n');

    const hasil = parseBulkCsv(csv, 'praktikan');

    assert.equal(hasil.totalTidakValid, 1);
    assert.ok(hasil.baris[0].errors.some((e) => e.includes('email')));
  });

  it('memvalidasi data asprak', () => {
    const csv = [
      'email,nama,nip,mataKuliahKode',
      'asprak@example.com,Nama Asprak,AS001,SO-01',
    ].join('\n');

    const hasil = parseBulkCsv(csv, 'asprak');

    assert.equal(hasil.totalValid, 1);
    assert.equal(hasil.berhasil, true);
  });

  it('mengabaikan baris kosong', () => {
    const csv = [
      'nama,kode,latitude,longitude,radiusMeter',
      '',
      'Lab Komputer,LAB-KOM,-7.2,110.4,100',
      '',
    ].join('\n');

    const hasil = parseBulkCsv(csv, 'laboratorium');

    assert.equal(hasil.totalBaris, 1);
    assert.equal(hasil.totalValid, 1);
  });

  it('menolak CSV kosong', () => {
    const hasil = parseBulkCsv('', 'laboratorium');

    assert.equal(hasil.berhasil, false);
    assert.ok(hasil.errors.length > 0);
  });
});
