
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const { parseBulkCsv, validasiBarisBulk } = await import('../../src/lib/bulk-parser.ts');
const { buatTemplateCsv, buatBarisKosong, TEMPLATE_BULK } = await import(
  '../../src/lib/bulk-templates.ts'
);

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

  it('template praktikan & asprak tidak lagi memuat kolom kelasId/mataKuliahKode', () => {
    assert.deepEqual(TEMPLATE_BULK.praktikan.kolom, ['email', 'nama', 'nim']);
    assert.deepEqual(TEMPLATE_BULK.asprak.kolom, ['email', 'nama', 'nip']);
    assert.equal(parseBulkCsv(buatTemplateCsv('praktikan'), 'praktikan').berhasil, true);
    assert.equal(parseBulkCsv(buatTemplateCsv('asprak'), 'asprak').berhasil, true);
  });

  it('CSV versi lama dengan kolom kelasId/mataKuliahKode tetap diterima', () => {
    const praktikan = parseBulkCsv(
      ['email,nama,nim,kelasId', 'a@b.co,Nama Praktikan,12345,kelas1'].join('\n'),
      'praktikan',
    );
    assert.equal(praktikan.berhasil, true);
    assert.equal(praktikan.baris[0].data.kelasId, undefined);

    const asprak = parseBulkCsv(
      ['email,nama,nip,mataKuliahKode', 'a@b.co,Nama Asprak,AS001,SO-01'].join('\n'),
      'asprak',
    );
    assert.equal(asprak.berhasil, true);
  });

  it('baris tidak valid tetap dikembalikan agar bisa diperbaiki di pratinjau', () => {
    const csv = [
      'email,nama,nim',
      'a@b.co,Nama Satu,12345',
      'salah,N,1',
    ].join('\n');

    const hasil = parseBulkCsv(csv, 'praktikan');

    assert.equal(hasil.berhasil, false);
    assert.equal(hasil.baris.length, 2);
    assert.equal(hasil.totalValid, 1);
    assert.equal(hasil.baris[1].valid, false);
  });

  it('validasiBarisBulk dipakai ulang oleh editor: mengisi data kosong membuat baris valid', () => {
    const baris = buatBarisKosong('laboratorium');
    assert.ok(validasiBarisBulk('laboratorium', baris).length > 0);

    Object.assign(baris, {
      nama: 'Lab Jaringan 1',
      kode: 'JK-1',
      latitude: '-7.05',
      longitude: '110.44',
      radiusMeter: '100',
    });
    assert.deepEqual(validasiBarisBulk('laboratorium', baris), []);
  });

  it('validasiBarisBulk menolak NIP asprak yang tidak valid', () => {
    const errors = validasiBarisBulk('asprak', {
      email: 'a@b.co',
      nama: 'Nama Asprak',
      nip: '!!',
    });
    assert.ok(errors.some((e) => e.includes('NIP')));
  });
});
