import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTargetKinerja,
  calculateWorkingDaysBetween,
  calculateRhkTrend,
} from './targetKinerjaCalculator';
import { parseEkinerjaBlock } from './ekinerjaParser';
import type { LogStatus, RhkHistorisSnapshot } from '../types/kinerja';

test('calculateWorkingDaysBetween skips weekends and national holidays', () => {
  // Friday 2026-12-18 07:30 to Tuesday 2026-12-22 16:00 with Monday 2026-12-21 as holiday
  // Working days = Friday (1) + Tuesday (1) = 2.0
  const days = calculateWorkingDaysBetween(
    new Date(2026, 11, 18, 7, 30),
    new Date(2026, 11, 22, 16, 0),
    {
      jamMulai: '07:30',
      jamSelesai: '16:00',
      holidayDates: ['2026-12-21'],
    }
  );
  assert.equal(days, 2);
});

test('calculateTargetKinerja separates internal duration from external wait and resumes on Revisi', () => {
  const logs: LogStatus[] = [
    {
      id: '1',
      user_id: 'u1',
      tugas_id: 't1',
      status_lama: null,
      status_baru: 'Sedang Dikerjakan',
      berubah_at: new Date(2026, 11, 14, 7, 30).toISOString(), // Mon
    },
    {
      id: '2',
      user_id: 'u1',
      tugas_id: 't1',
      status_lama: 'Sedang Dikerjakan',
      status_baru: 'Menunggu Paraf / Reviu',
      berubah_at: new Date(2026, 11, 15, 7, 30).toISOString(), // Tue (1 day internal)
    },
    {
      id: '3',
      user_id: 'u1',
      tugas_id: 't1',
      status_lama: 'Menunggu Paraf / Reviu',
      status_baru: 'Revisi',
      berubah_at: new Date(2026, 11, 17, 7, 30).toISOString(), // Thu (2 days external)
    },
    {
      id: '4',
      user_id: 'u1',
      tugas_id: 't1',
      status_lama: 'Revisi',
      status_baru: 'Selesai',
      berubah_at: new Date(2026, 11, 18, 7, 30).toISOString(), // Fri (1 day internal)
    },
  ];

  const result = calculateTargetKinerja({
    tugas: {
      id: 't1',
      tanggal_masuk: new Date(2026, 11, 14, 7, 30).toISOString(),
      status: 'Selesai',
      selesai_at: new Date(2026, 11, 18, 7, 30).toISOString(),
      target_hari_kerja_override: null,
    },
    targetHariKerjaRhk: 3,
    logStatus: logs,
    jamKerjaMulai: '07:30',
    jamKerjaSelesai: '16:00',
    holidayDates: [],
  });

  assert.equal(result.durasi_kerja_internal_hari, 2);
  assert.equal(result.waktu_tunggu_eksternal_hari, 2);
  assert.equal(result.total_lead_time_hari, 4);
  assert.equal(result.status_warna, 'mendekati'); // sisa = 1 hari kerja
});

test('calculateTargetKinerja marks lewat target when internal duration exceeds target', () => {
  const logs: LogStatus[] = [
    {
      id: '1',
      user_id: 'u1',
      tugas_id: 't2',
      status_lama: null,
      status_baru: 'Sedang Dikerjakan',
      berubah_at: new Date(2026, 11, 14, 7, 30).toISOString(), // Mon
    },
  ];

  const result = calculateTargetKinerja({
    tugas: {
      id: 't2',
      tanggal_masuk: new Date(2026, 11, 14, 7, 30).toISOString(),
      status: 'Sedang Dikerjakan',
      selesai_at: null,
      target_hari_kerja_override: null,
    },
    targetHariKerjaRhk: 2,
    logStatus: logs,
    now: new Date(2026, 11, 17, 16, 0), // Thu = 4 working days
  });

  assert.equal(result.durasi_kerja_internal_hari, 4);
  assert.equal(result.status_warna, 'lewat');
  assert.equal(result.label_status, 'Lewat Target');
});

test('calculateRhkTrend treats faster completion time as positive improvement', () => {
  const snapshots: RhkHistorisSnapshot[] = [
    {
      id: 's1',
      user_id: 'u1',
      skp_id: 'skp-1',
      tipe_periode: 'bulanan',
      label_periode: 'Nov 2026',
      capaian_kuantitas_persen: 85,
      rerata_waktu_hari_kerja: 5.5,
      created_at: '2026-11-30T08:00:00Z',
    },
  ];

  const trend = calculateRhkTrend(snapshots, 'skp-1', 'bulanan', 95, 4.2);
  assert.equal(trend.deltaKuantitas, 10);
  assert.equal(trend.deltaWaktu, -1.3);
  assert.equal(trend.waktuMembaik, true);
});

test('parseEkinerjaBlock extracts RHK, percentage target, and working days target', () => {
  const raw = `
    Kode RHK: RHK1
    RHK: Tersedianya dokumen telaah hukum penanganan disiplin pegawai
    Aspek Kuantitas: Persentase telaah hukum yang diselesaikan (100%)
    Aspek Waktu: Waktu penyelesaian telaah 7 hari kerja
    Satuan: Kasus
  `;
  const parsed = parseEkinerjaBlock(raw);
  assert.equal(parsed.kode_rhk, 'RHK1');
  assert.equal(parsed.target_kuantitas_persen, 100);
  assert.equal(parsed.target_hari_kerja, 7);
  assert.equal(parsed.satuan, 'Kasus');
});

test('calculateWorkingDaysBetween respects custom Friday work hours (07:30-16:30)', () => {
  // Friday 2026-12-18 07:30 to 16:30 with Friday schedule 07:30-16:30 = 1.0 day
  const fullFriday = calculateWorkingDaysBetween(
    new Date(2026, 11, 18, 7, 30),
    new Date(2026, 11, 18, 16, 30),
    {
      jamMulai: '07:30',
      jamSelesai: '16:00',
      jamJumatMulai: '07:30',
      jamJumatSelesai: '16:30',
      holidayDates: [],
    }
  );
  // Half of Friday (4.5h of 9h) = 0.5 day
  const halfFriday = calculateWorkingDaysBetween(
    new Date(2026, 11, 18, 7, 30),
    new Date(2026, 11, 18, 12, 0),
    {
      jamMulai: '07:30',
      jamSelesai: '16:00',
      jamJumatMulai: '07:30',
      jamJumatSelesai: '16:30',
      holidayDates: [],
    }
  );
  assert.equal(fullFriday, 1);
  assert.equal(halfFriday, 0.5);
});

