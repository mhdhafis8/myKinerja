import React, { useMemo } from 'react';
import {
  ArrowRight,
  Check,
  NotebookPen,
  Pause,
  Play,
} from 'lucide-react';
import type { AppRoute } from '../types/kinerja';
import { getTaskYear, useKinerja } from '../store/useKinerjaStore';
import { useActiveTimer } from '../hooks/useActiveTimer';
import {
  formatAngkaID,
  formatDurasiMenit,
  formatStopwatch,
  formatTanggalLengkapID,
  isSameLocalDay,
  startOfLocalWeek,
} from '../lib/dateUtils';
import {
  calculateRhkTrend,
  calculateTargetKinerja,
} from '../lib/targetKinerjaCalculator';
import { TargetKinerjaIndicator } from '../components/TargetKinerjaText';
import { TrendBadge } from '../components/TrendBadge';

interface BerandaPageProps {
  onNavigate: (route: AppRoute) => void;
}

export const BerandaPage: React.FC<BerandaPageProps> = ({ onNavigate }) => {
  const {
    currentUser,
    selectedTahun,
    tugasAktif,
    masterSkp,
    rhkPimpinan,
    rhkSnapshots,
    sesiKerja,
    logStatus,
    holidayDateSet,
    openTugasDrawer,
    openLogModal,
  } = useKinerja();

  const {
    activeSession,
    elapsedSeconds,
    isTaskRunning,
    getTaskTotalSecondsLive,
    startTimer,
    pauseTimer,
    completeTask,
  } = useActiveTimer();

  const skpMap = useMemo(() => new Map(masterSkp.map((s) => [s.id, s])), [masterSkp]);

  const yearSkp = useMemo(
    () => masterSkp.filter((s) => s.tahun === selectedTahun),
    [masterSkp, selectedTahun]
  );

  const yearTasks = useMemo(
    () => tugasAktif.filter((t) => getTaskYear(t, skpMap) === selectedTahun),
    [tugasAktif, skpMap, selectedTahun]
  );

  const metricsByTask = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateTargetKinerja>>();
    for (const t of yearTasks) {
      const skp = t.skp_id ? skpMap.get(t.skp_id) : undefined;
      map.set(
        t.id,
        calculateTargetKinerja({
          tugas: t,
          targetHariKerjaRhk: skp?.target_hari_kerja ?? 3,
          logStatus,
          holidayDates: holidayDateSet,
          jamKerjaMulai: currentUser?.jam_kerja_mulai ?? '07:30',
          jamKerjaSelesai: currentUser?.jam_kerja_selesai ?? '16:00',
          jamKerjaJumatMulai: currentUser?.jam_kerja_jumat_mulai ?? '07:30',
          jamKerjaJumatSelesai: currentUser?.jam_kerja_jumat_selesai ?? '16:30',
        })
      );
    }
    return map;
  }, [yearTasks, skpMap, logStatus, holidayDateSet, currentUser]);

  const kpi = useMemo(() => {
    const aktif = yearTasks.filter((t) => t.status !== 'Selesai');
    const berisiko = aktif.filter((t) => {
      const m = metricsByTask.get(t.id);
      return m && (m.status_warna === 'mendekati' || m.status_warna === 'lewat');
    });

    const today = new Date();
    const weekStart = startOfLocalWeek(today);

    let menitHariIni = 0;
    let menitMingguIni = 0;
    for (const s of sesiKerja) {
      const dur = s.durasi_menit ?? 0;
      const startDate = new Date(s.waktu_mulai);
      if (isSameLocalDay(startDate, today)) menitHariIni += dur;
      if (startDate >= weekStart) menitMingguIni += dur;
    }
    if (activeSession && isSameLocalDay(activeSession.waktu_mulai, today)) {
      const extraMin = Math.floor(elapsedSeconds / 60);
      menitHariIni += extraMin;
      menitMingguIni += extraMin;
    }

    const selesai = yearTasks.filter((t) => t.status === 'Selesai');
    const tepatWaktu = selesai.filter(
      (t) => metricsByTask.get(t.id)?.status_warna !== 'lewat'
    );
    const persenTepatWaktu =
      selesai.length > 0 ? Math.round((tepatWaktu.length / selesai.length) * 100) : 100;

    return {
      totalAktif: aktif.length,
      totalBerisiko: berisiko.length,
      menitHariIni,
      menitMingguIni,
      persenTepatWaktu,
      totalSelesai: selesai.length,
    };
  }, [yearTasks, metricsByTask, sesiKerja, activeSession, elapsedSeconds]);

  // Fokus Hari Ini: AUTO-HIDE tugas berstatus 'Selesai'
  const fokusAktif = useMemo(
    () =>
      yearTasks
        .filter((t) => t.fokus_hari_ini && t.status !== 'Selesai')
        .sort((a, b) => a.urutan_fokus - b.urutan_fokus),
    [yearTasks]
  );

  const fokusSelesaiHariIni = useMemo(() => {
    const today = new Date();
    return yearTasks.filter(
      (t) => t.status === 'Selesai' && t.selesai_at && isSameLocalDay(t.selesai_at, today)
    ).length;
  }, [yearTasks]);

  const rhkSummary = useMemo(() => {
    return yearSkp
      .filter((s) => s.is_active)
      .map((skp) => {
        const linkedTasks = yearTasks.filter((t) => t.skp_id === skp.id);
        const masuk = linkedTasks.length;
        const selesaiTasks = linkedTasks.filter((t) => t.status === 'Selesai');
        const selesai = selesaiTasks.length;
        const persen = masuk > 0 ? Math.round((selesai / masuk) * 100) : 0;

        const durasiValues = linkedTasks
          .map((t) => metricsByTask.get(t.id)?.durasi_kerja_internal_hari ?? 0)
          .filter((v) => v > 0);
        const rerataWaktu =
          durasiValues.length > 0
            ? Number((durasiValues.reduce((a, b) => a + b, 0) / durasiValues.length).toFixed(1))
            : null;

        const pimpinan = rhkPimpinan.find((p) => p.id === skp.rhk_pimpinan_id);
        const mom = calculateRhkTrend(rhkSnapshots, skp.id, 'bulanan', persen, rerataWaktu);
        const qoq = calculateRhkTrend(rhkSnapshots, skp.id, 'triwulanan', persen, rerataWaktu);
        const yoy = calculateRhkTrend(rhkSnapshots, skp.id, 'tahunan', persen, rerataWaktu);

        return {
          skp,
          pimpinan,
          masuk,
          selesai,
          persen,
          rerataWaktu,
          mom,
          qoq,
          yoy,
        };
      });
  }, [yearSkp, yearTasks, metricsByTask, rhkPimpinan, rhkSnapshots]);

  const currentCalendarYear = new Date().getFullYear();

  return (
    <div className="space-y-6">
      {/* Greeting & contextual date */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {formatTanggalLengkapID(new Date())} · Tahun Kinerja{' '}
            <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {selectedTahun}
            </span>
          </p>
          <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-2xl">
            Halo, {currentUser?.nama_lengkap.split(',')[0]}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/tugas')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
        >
          Kelola semua tugas
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Personal KPI Strip (single elevation, hairline borders) */}
      <section aria-label="Ringkasan kinerja pribadi" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Tugas Aktif</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {kpi.totalAktif}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            {kpi.totalSelesai} tugas selesai
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Perlu Perhatian Target</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              kpi.totalBerisiko > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {kpi.totalBerisiko}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            Mendekati / lewat Target Kinerja
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Jam Kerja Hari Ini</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {formatDurasiMenit(kpi.menitHariIni)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            Minggu ini: {formatDurasiMenit(kpi.menitMingguIni)}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Ketepatan Target Kinerja</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {kpi.persenTepatWaktu}%
          </p>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            Durasi Kerja Saya vs Target RHK
          </p>
        </div>
      </section>

      {/* Main Split: Fokus Hari Ini + Ringkasan RHK */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Panel Fokus Hari Ini */}
        <section
          aria-label="Fokus Hari Ini"
          className="lg:col-span-7 rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Fokus Hari Ini
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {fokusAktif.length} aktif · {fokusSelesaiHariIni} selesai hari ini (otomatis tersembunyi)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/tugas')}
              className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400 whitespace-nowrap"
            >
              + Pilih tugas
            </button>
          </div>

          {fokusAktif.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {selectedTahun === currentCalendarYear
                  ? 'Semua fokus hari ini telah diselesaikan'
                  : `Arsip / Rencana Tahun ${selectedTahun} — tidak ada tugas fokus aktif`}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {selectedTahun === currentCalendarYear
                  ? 'Pilih tugas lain dari halaman Daftar Tugas untuk ditambahkan ke Fokus Hari Ini.'
                  : `Menampilkan ${kpi.totalSelesai} tugas selesai pada tahun ${selectedTahun}. Buka Laporan untuk membandingkan kinerja antar tahun.`}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate(selectedTahun === currentCalendarYear ? '/tugas' : '/laporan')}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                >
                  {selectedTahun === currentCalendarYear ? 'Buka Daftar Tugas' : 'Lihat Laporan Tahunan'}
                </button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800" data-testid="fokus-list">
              {fokusAktif.map((task) => {
                const running = isTaskRunning(task.id);
                const metrik = metricsByTask.get(task.id);
                const skp = masterSkp.find((s) => s.id === task.skp_id);
                const liveSeconds = getTaskTotalSecondsLive(task.id);

                return (
                  <li
                    key={task.id}
                    className={`px-5 py-4 transition-colors ${
                      running ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-mono font-medium text-zinc-600 dark:text-zinc-400">
                            {skp?.kode_rhk || 'NONRHK'}
                          </span>
                          <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">·</span>
                          <span
                            className={`font-medium ${
                              running
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : task.total_menit_kerja > 0
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {running
                              ? 'Sedang Dikerjakan • Aktif'
                              : task.total_menit_kerja > 0
                              ? `${task.status} • Dijeda`
                              : task.status}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => openTugasDrawer(task.id)}
                          className="mt-1 text-left text-sm font-semibold text-zinc-900 hover:text-emerald-700 dark:text-zinc-100 dark:hover:text-emerald-400 transition-colors"
                        >
                          {task.judul_pekerjaan}
                        </button>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                          {metrik && <TargetKinerjaIndicator metrik={metrik} compact />}
                          <span
                            aria-label={`Stopwatch ${task.judul_pekerjaan}`}
                            className={`font-mono text-xs font-medium tabular-nums ${
                              running
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {formatStopwatch(liveSeconds)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {running ? (
                          <button
                            type="button"
                            onClick={() => pauseTimer(task.id)}
                            aria-label={`Jeda ${task.judul_pekerjaan}`}
                            className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 transition-colors whitespace-nowrap"
                          >
                            <Pause className="h-3.5 w-3.5" />
                            <span>Jeda</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startTimer(task.id)}
                            aria-label={`Mulai ${task.judul_pekerjaan}`}
                            className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Mulai</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openLogModal(task.id)}
                          aria-label={`Catat Log ${task.judul_pekerjaan}`}
                          className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
                        >
                          <NotebookPen className="h-3.5 w-3.5" />
                          <span>Catat Log</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => completeTask(task.id)}
                          aria-label={`Selesai ${task.judul_pekerjaan}`}
                          className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1 rounded-lg border border-emerald-700/25 bg-emerald-700/10 px-2.5 text-xs font-medium text-emerald-800 hover:bg-emerald-700/20 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 transition-colors whitespace-nowrap"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Selesai</span>
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Ringkasan Progres RHK & Tren MoM / QoQ / YoY */}
        <section
          aria-label="Progres RHK Aktif"
          className="lg:col-span-5 rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Progres RHK Tahun {selectedTahun}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('/master-skp')}
              className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Kelola RHK
            </button>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {rhkSummary.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-zinc-500">
                Belum ada RHK untuk tahun {selectedTahun}. Tambahkan atau salin dari tahun sebelumnya di menu Master RHK &amp; SKP.
              </p>
            ) : (
              rhkSummary.map(({ skp, pimpinan, masuk, selesai, persen, rerataWaktu, mom, qoq, yoy }) => (
                <div key={skp.id} className="px-5 py-4 space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {skp.kode_rhk}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-300">
                        {selesai}/{masuk} {skp.satuan.toLowerCase()} ({persen}%)
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100 leading-snug">
                      {skp.nama_rhk}
                    </p>
                    {pimpinan && (
                      <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                        Intervensi → {pimpinan.kode_pimpinan}: {pimpinan.uraian_rhk_pimpinan}
                      </p>
                    )}
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-emerald-700 transition-all dark:bg-emerald-500"
                      style={{ width: `${Math.min(100, persen)}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="tabular-nums">
                      Waktu rata-rata:{' '}
                      <strong className="font-medium text-zinc-800 dark:text-zinc-200">
                        {rerataWaktu !== null ? `${formatAngkaID(rerataWaktu)} hr` : '—'}
                      </strong>{' '}
                      / {skp.target_hari_kerja} hr
                    </span>
                    <div className="flex items-center gap-2.5">
                      <TrendBadge trend={mom} metric="kuantitas" />
                      <TrendBadge trend={qoq} metric="kuantitas" />
                      <TrendBadge trend={yoy} metric="kuantitas" />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
