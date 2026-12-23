import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAbsensiFileName,
  buildOneDriveFolderPath,
  buildStandardFileName,
  sanitizeOneDriveSegment,
} from './fileNaming';

test('sanitizeOneDriveSegment removes forbidden OneDrive characters and collapses spaces', () => {
  assert.equal(
    sanitizeOneDriveSegment('Reviu SK: Tim SPBE / 2027 * "Draft" #1?'),
    'Reviu-SK-Tim-SPBE-2027-Draft-1'
  );
});

test('buildStandardFileName follows required format and appends suffix on duplicates', () => {
  const first = buildStandardFileName({
    kodeRhk: 'RHK2',
    judulTugas: 'Reviu SK Pembentukan Tim SPBE Tahun 2027',
    tanggal: '2026-12-23',
    namaFileAsli: 'draft_final.pdf',
    existingNames: [],
  });
  assert.equal(first, 'RHK2_Reviu-SK-Pembentukan-Tim-SPBE-Tahun-2027_2026-12-23.pdf');

  const second = buildStandardFileName({
    kodeRhk: 'RHK2',
    judulTugas: 'Reviu SK Pembentukan Tim SPBE Tahun 2027',
    tanggal: '2026-12-23',
    namaFileAsli: 'draft_final_v2.pdf',
    existingNames: [first],
  });
  assert.equal(second, 'RHK2_Reviu-SK-Pembentukan-Tim-SPBE-Tahun-2027_2026-12-23_02.pdf');
});

test('buildStandardFileName uses NONRHK when no RHK or team code provided', () => {
  const name = buildStandardFileName({
    kodeRhk: null,
    kodeTim: null,
    judulTugas: 'Notulensi Rapat Koordinasi',
    tanggal: '2026-12-23',
    namaFileAsli: 'catatan.docx',
  });
  assert.equal(name, 'NONRHK_Notulensi-Rapat-Koordinasi_2026-12-23.docx');
});

test('buildOneDriveFolderPath builds structured directory hierarchy', () => {
  const path = buildOneDriveFolderPath({
    tahun: 2026,
    kategori: 'SKP Utama',
    kodeRhk: 'RHK1',
    tanggal: '2026-12-23',
    judulTugas: 'Telaah Hukum Disiplin',
  });
  assert.equal(path, 'KinerjaASN/2026/SKP-Utama/RHK1/2026-12-23_Telaah-Hukum-Disiplin');
});

test('buildAbsensiFileName builds standardized attendance JPEG filename', () => {
  const name = buildAbsensiFileName('Dinas Luar', new Date(2026, 11, 23, 8, 5));
  assert.equal(name, 'Absen_Dinas-Luar_2026-12-23_08-05.jpg');
});
