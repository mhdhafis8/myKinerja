import type {
  HasilTargetKinerja,
  LogStatus,
  RhkHistorisSnapshot,
  StatusTargetWarna,
  StatusTugas,
  TipePeriodeSnapshot,
  TrendComparison,
  TugasAktif,
} from '../types/kinerja';
import { toISODateLocal } from './dateUtils';

function parseTimeToMinutes(hhmm: string, fallback: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm ?? '').trim());
  if (!match) return fallback;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallback;
  return h * 60 + m;
}

export interface WorkWindowConfig {
  jamMulai?: string; // '07:30' (Senin–Kamis)
  jamSelesai?: string; // '16:00' (Senin–Kamis)
  jamJumatMulai?: string; // '07:30' (Jumat)
  jamJumatSelesai?: string; // '16:30' (Jumat)
  holidayDates?: Set<string> | string[];
}

function normalizeHolidays(holidays?: Set<string> | string[]): Set<string> {
  if (!holidays) return new Set();
  if (holidays instanceof Set) return holidays;
  return new Set(holidays.map((d) => d.slice(0, 10)));
}

/**
 * Cek apakah sebuah tanggal adalah hari kerja (Senin–Jumat dan bukan hari libur nasional).
 */
export function isWorkingDay(date: Date, holidaySet: Set<string>): boolean {
  const day = date.getDay();
  if (day === 0 || day === 6) return false;
  return !holidaySet.has(toISODateLocal(date));
}

/**
 * Menghitung durasi dalam satuan **hari kerja** di antara dua timestamp,
 * hanya menghitung menit yang jatuh di dalam jendela jam kerja (mis. 07:30–16:00)
 * dan melewati Sabtu, Minggu, serta tanggal di `hari_libur`.
 */
export function calculateWorkingDaysBetween(
  startInput: string | Date,
  endInput: string | Date,
  config: WorkWindowConfig = {}
): number {
  const start = startInput instanceof Date ? startInput : new Date(startInput);
  const end = endInput instanceof Date ? endInput : new Date(endInput);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return 0;
  }

  const holidaySet = normalizeHolidays(config.holidayDates);
  const workStartMin = parseTimeToMinutes(config.jamMulai ?? '07:30', 7 * 60 + 30);
  const workEndMin = parseTimeToMinutes(config.jamSelesai ?? '16:00', 16 * 60);
  const friStartMin = parseTimeToMinutes(config.jamJumatMulai ?? config.jamMulai ?? '07:30', 7 * 60 + 30);
  const friEndMin = parseTimeToMinutes(config.jamJumatSelesai ?? '16:30', 16 * 60 + 30);
  const regularDailyMinutes = Math.max(60, workEndMin - workStartMin);

  let totalDays = 0;
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const lastDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());

  // Safety guard against huge accidental date spans (> 4 years)
  let safety = 0;
  while (cursor <= lastDay && safety < 1500) {
    safety += 1;
    if (isWorkingDay(cursor, holidaySet)) {
      const isFriday = cursor.getDay() === 5;
      const dayStartMin = isFriday ? friStartMin : workStartMin;
      const dayEndMin = isFriday ? friEndMin : workEndMin;
      const dayCapMinutes = Math.max(60, dayEndMin - dayStartMin);

      const windowStart = new Date(
        cursor.getFullYear(),
        cursor.getMonth(),
        cursor.getDate(),
        Math.floor(dayStartMin / 60),
        dayStartMin % 60,
        0,
        0
      );
      const windowEnd = new Date(
        cursor.getFullYear(),
        cursor.getMonth(),
        cursor.getDate(),
        Math.floor(dayEndMin / 60),
        dayEndMin % 60,
        0,
        0
      );

      const segStart = start > windowStart ? start : windowStart;
      const segEnd = end < windowEnd ? end : windowEnd;
      if (segEnd > segStart) {
        const worked = (segEnd.getTime() - segStart.getTime()) / 60000;
        totalDays += worked / (isFriday ? dayCapMinutes : regularDailyMinutes);
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return Number(totalDays.toFixed(2));
}

/**
 * Menambah N hari kerja dari tanggal mulai (melewati akhir pekan dan hari libur).
 */
export function addWorkingDays(
  startInput: string | Date,
  workingDays: number,
  holidayDates?: Set<string> | string[]
): Date {
  const holidaySet = normalizeHolidays(holidayDates);
  const start = startInput instanceof Date ? new Date(startInput) : new Date(startInput);
  if (Number.isNaN(start.getTime())) return new Date();
  const result = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  let remaining = Math.max(0, Math.round(workingDays));
  let guard = 0;
  while (remaining > 0 && guard < 730) {
    guard += 1;
    result.setDate(result.getDate() + 1);
    if (isWorkingDay(result, holidaySet)) {
      remaining -= 1;
    }
  }
  return result;
}

const INTERNAL_ACTIVE_STATUSES: Set<StatusTugas> = new Set([
  'Sedang Dikerjakan',
  'Revisi',
]);

const EXTERNAL_WAIT_STATUS: StatusTugas = 'Menunggu Paraf / Reviu';

export interface TargetKinerjaInput {
  tugas: Pick<
    TugasAktif,
    | 'id'
    | 'tanggal_masuk'
    | 'status'
    | 'selesai_at'
    | 'target_hari_kerja_override'
  >;
  targetHariKerjaRhk?: number | null;
  logStatus: LogStatus[];
  holidayDates?: Set<string> | string[];
  jamKerjaMulai?: string;
  jamKerjaSelesai?: string;
  jamKerjaJumatMulai?: string;
  jamKerjaJumatSelesai?: string;
  now?: Date;
}

/**
 * Menghitung 3 metrik Target Kinerja secara terpisah:
 * 1. Durasi Kerja Saya (status 'Sedang Dikerjakan' & 'Revisi')
 * 2. Waktu Tunggu Eksternal (status 'Menunggu Paraf / Reviu')
 * 3. Total Lead Time (tanggal_masuk → selesai_at atau hari ini)
 *
 * Indikator warna hanya membandingkan Durasi Kerja Saya vs Target Hari Kerja.
 */
export function calculateTargetKinerja(input: TargetKinerjaInput): HasilTargetKinerja {
  const {
    tugas,
    logStatus,
    holidayDates,
    jamKerjaMulai,
    jamKerjaSelesai,
    jamKerjaJumatMulai,
    jamKerjaJumatSelesai,
  } = input;
  const now = input.now ?? new Date();
  const endRef =
    tugas.status === 'Selesai' && tugas.selesai_at ? new Date(tugas.selesai_at) : now;
  const startRef = new Date(tugas.tanggal_masuk);

  const windowConfig: WorkWindowConfig = {
    jamMulai: jamKerjaMulai ?? '07:30',
    jamSelesai: jamKerjaSelesai ?? '16:00',
    jamJumatMulai: jamKerjaJumatMulai ?? '07:30',
    jamJumatSelesai: jamKerjaJumatSelesai ?? '16:30',
    holidayDates,
  };

  const targetHari = Math.max(
    1,
    Number(tugas.target_hari_kerja_override ?? input.targetHariKerjaRhk ?? 3)
  );

  // Urutkan log status milik tugas secara kronologis
  const logs = logStatus
    .filter((l) => l.tugas_id === tugas.id)
    .slice()
    .sort((a, b) => new Date(a.berubah_at).getTime() - new Date(b.berubah_at).getTime());

  let internalDays = 0;
  let externalWaitDays = 0;

  if (logs.length === 0) {
    // Jika belum ada log status sama sekali, gunakan status saat ini sejak tanggal masuk
    if (INTERNAL_ACTIVE_STATUSES.has(tugas.status)) {
      internalDays = calculateWorkingDaysBetween(startRef, endRef, windowConfig);
    } else if (tugas.status === EXTERNAL_WAIT_STATUS) {
      externalWaitDays = calculateWorkingDaysBetween(startRef, endRef, windowConfig);
    }
  } else {
    for (let i = 0; i < logs.length; i++) {
      const current = logs[i];
      const segStart = new Date(current.berubah_at);
      const segEnd =
        i + 1 < logs.length ? new Date(logs[i + 1].berubah_at) : endRef;
      if (segEnd <= segStart) continue;

      if (INTERNAL_ACTIVE_STATUSES.has(current.status_baru)) {
        internalDays += calculateWorkingDaysBetween(segStart, segEnd, windowConfig);
      } else if (current.status_baru === EXTERNAL_WAIT_STATUS) {
        externalWaitDays += calculateWorkingDaysBetween(segStart, segEnd, windowConfig);
      }
    }
  }

  const durasiInternal = Number(internalDays.toFixed(2));
  const waktuTunggu = Number(externalWaitDays.toFixed(2));
  const totalLeadTime = calculateWorkingDaysBetween(startRef, endRef, windowConfig);
  const sisa = Number((targetHari - durasiInternal).toFixed(2));

  let statusWarna: StatusTargetWarna = 'aman';
  let labelStatus = tugas.status === 'Selesai' ? 'Tepat Waktu' : 'Aman';

  if (durasiInternal > targetHari) {
    statusWarna = 'lewat';
    labelStatus = 'Lewat Target';
  } else if (sisa <= 1) {
    statusWarna = 'mendekati';
    labelStatus = tugas.status === 'Selesai' ? 'Sesuai Target' : 'Mendekati Target';
  }

  return {
    durasi_kerja_internal_hari: durasiInternal,
    waktu_tunggu_eksternal_hari: waktuTunggu,
    total_lead_time_hari: totalLeadTime,
    target_hari_kerja: targetHari,
    sisa_hari_kerja: sisa,
    status_warna: statusWarna,
    label_status: labelStatus,
  };
}

/**
 * Menghitung tren peningkatan historis MoM / QoQ / YoY untuk sebuah RHK.
 * Pada aspek waktu, durasi lebih kecil (lebih cepat) adalah tren positif.
 */
export function calculateRhkTrend(
  snapshots: RhkHistorisSnapshot[],
  skpId: string,
  tipePeriode: TipePeriodeSnapshot,
  currentKuantitasPersen: number,
  currentRerataWaktuHari: number | null
): TrendComparison {
  const labelMap: Record<TipePeriodeSnapshot, string> = {
    bulanan: 'MoM',
    triwulanan: 'QoQ',
    tahunan: 'YoY',
  };

  const matching = snapshots
    .filter((s) => s.skp_id === skpId && s.tipe_periode === tipePeriode)
    .slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const baseline = matching[0];
  if (!baseline) {
    return {
      label: labelMap[tipePeriode],
      tipe: tipePeriode,
      deltaKuantitas: null,
      deltaWaktu: null,
      waktuMembaik: null,
      baselineLabel: null,
    };
  }

  const deltaKuantitas = Number(
    (currentKuantitasPersen - baseline.capaian_kuantitas_persen).toFixed(1)
  );
  const deltaWaktu =
    currentRerataWaktuHari !== null
      ? Number((currentRerataWaktuHari - baseline.rerata_waktu_hari_kerja).toFixed(2))
      : null;

  return {
    label: labelMap[tipePeriode],
    tipe: tipePeriode,
    deltaKuantitas,
    deltaWaktu,
    waktuMembaik: deltaWaktu === null ? null : deltaWaktu <= 0,
    baselineLabel: baseline.label_periode,
  };
}
