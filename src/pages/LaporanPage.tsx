import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Download,
  FileSpreadsheet,
  NotebookPen,
  Printer,
} from 'lucide-react';
import { getTaskYear, useKinerja } from '../store/useKinerjaStore';
import {
  formatAngkaID,
  formatDurasiMenit,
  formatJamID,
  formatTanggalID,
  getQuarter,
  getQuarterLabel,
  toISODateLocal,
} from '../lib/dateUtils';
import {
  calculateRhkTrend,
  calculateTargetKinerja,
} from '../lib/targetKinerjaCalculator';
import {
  exportLaporanExcel,
  exportLaporanPdf,
  type RekapRhkRow,
} from '../lib/exportUtils';
import { TrendBadge } from '../components/TrendBadge';

type ModePeriode = 'triwulanan' | 'bulanan' | 'tahunan' | 'perbandingan' | 'harian';

function formatTrendString(label: string, deltaPct: number | null, deltaWaktu: number | null): string {
  if (deltaPct === null && deltaWaktu === null) return `${label}: -`;
  const parts: string[] = [];
  if (deltaPct !== null) parts.push(`${deltaPct >= 0 ? '+' : ''}${deltaPct}%`);
  if (deltaWaktu !== null) parts.push(`${deltaWaktu >= 0 ? '+' : ''}${deltaWaktu}hr`);
  return `${label}: ${parts.join(' / ')}`;
}

export const LaporanPage: React.FC = () => {
  const {
    currentUser,
    selectedTahun,
    setSelectedTahun,
    availableTahun,
    masterSkp,
    rhkPimpinan,
    rhkSnapshots,
    rencanaAksi,
    masterTim,
    tugasAktif,
    sesiKerja,
    logStatus,
    buktiDukung,
    holidayDateSet,
    openLogModal,
    openTugasDrawer,
    pushToast,
  } = useKinerja();

  const now = new Date();
  const [mode, setMode] = useState<ModePeriode>('triwulanan');
  const [tahun, setTahun] = useState<number>(selectedTahun);
  const [triwulan, setTriwulan] = useState<1 | 2 | 3 | 4>(getQuarter(now));
  const [bulan, setBulan] = useState<number>(now.getMonth() + 1);
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date(now.getFullYear(), now.getMonth(), 1);
    return toISODateLocal(d);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => toISODateLocal(now));
  const [useCustomRange, setUseCustomRange] = useState(false);

  useEffect(() => {
    setTahun(selectedTahun);
  }, [selectedTahun]);

  const dateRange = useMemo(() => {
    if (useCustomRange) {
      return {
        start: new Date(`${customStart}T00:00:00`),
        end: new Date(`${customEnd}T23:59:59`),
        label: `${formatTanggalID(customStart)} – ${formatTanggalID(customEnd)}`,
      };
    }
    if (mode === 'triwulanan') {
      const mStart = (triwulan - 1) * 3;
      return {
        start: new Date(tahun, mStart, 1, 0, 0, 0),
        end: new Date(tahun, mStart + 3, 0, 23, 59, 59),
        label: `${getQuarterLabel(triwulan)} ${tahun}`,
      };
    }
    if (mode === 'bulanan') {
      return {
        start: new Date(tahun, bulan - 1, 1, 0, 0, 0),
        end: new Date(tahun, bulan, 0, 23, 59, 59),
        label: `${new Date(tahun, bulan - 1, 1).toLocaleDateString('id-ID', {
          month: 'long',
          year: 'numeric',
        })}`,
      };
    }
    if (mode === 'tahunan' || mode === 'perbandingan') {
      return {
        start: new Date(tahun, 0, 1, 0, 0, 0),
        end: new Date(tahun, 11, 31, 23, 59, 59),
        label: mode === 'perbandingan' ? 'Perbandingan Lintas Tahun' : `Tahun ${tahun}`,
      };
    }
    // Harian: 30 hari terakhir agar seluruh log aktivitas harian terlihat jelas
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    const start = new Date(end.getTime() - 30 * 86400000);
    start.setHours(0, 0, 0, 0);
    return {
      start,
      end,
      label: `Log Harian (${formatTanggalID(start)} – ${formatTanggalID(end)})`,
    };
  }, [mode, tahun, triwulan, bulan, useCustomRange, customStart, customEnd]);

  const filteredTasks = useMemo(() => {
    return tugasAktif.filter((t) => {
      const masuk = new Date(t.tanggal_masuk);
      const selesai = t.selesai_at ? new Date(t.selesai_at) : null;
      return (
        (masuk >= dateRange.start && masuk <= dateRange.end) ||
        (selesai !== null && selesai >= dateRange.start && selesai <= dateRange.end)
      );
    });
  }, [tugasAktif, dateRange]);

  const filteredSesi = useMemo(() => {
    return sesiKerja
      .filter((s) => {
        const start = new Date(s.waktu_mulai);
        return start >= dateRange.start && start <= dateRange.end;
      })
      .sort((a, b) => new Date(b.waktu_mulai).getTime() - new Date(a.waktu_mulai).getTime());
  }, [sesiKerja, dateRange]);

  const taskRows = useMemo(() => {
    return filteredTasks.map((tugas) => {
      const skp = masterSkp.find((s) => s.id === tugas.skp_id);
      const tim = masterTim.find((t) => t.id === tugas.tim_id);
      const metrik = calculateTargetKinerja({
        tugas,
        targetHariKerjaRhk: skp?.target_hari_kerja ?? 3,
        logStatus,
        holidayDates: holidayDateSet,
        jamKerjaMulai: currentUser?.jam_kerja_mulai ?? '07:30',
        jamKerjaSelesai: currentUser?.jam_kerja_selesai ?? '16:00',
        jamKerjaJumatMulai: currentUser?.jam_kerja_jumat_mulai ?? '07:30',
        jamKerjaJumatSelesai: currentUser?.jam_kerja_jumat_selesai ?? '16:30',
      });
      return {
        tugas,
        kodeRhk: skp?.kode_rhk || (tim ? 'TIM' : 'NONRHK'),
        namaTim: tim?.nama_tim || '-',
        metrik,
        jumlahBukti: buktiDukung.filter((b) => b.tugas_id === tugas.id).length,
      };
    });
  }, [filteredTasks, masterSkp, masterTim, logStatus, holidayDateSet, currentUser, buktiDukung]);

  const yearMasterSkp = useMemo(
    () => masterSkp.filter((s) => s.tahun === tahun),
    [masterSkp, tahun]
  );

  const rekapRhk = useMemo(() => {
    return yearMasterSkp.map((skp) => {
      const linked = taskRows.filter((r) => r.tugas.skp_id === skp.id);
      const jumlahMasuk = linked.length;
      const jumlahSelesai = linked.filter((r) => r.tugas.status === 'Selesai').length;
      const persenKuantitas =
        jumlahMasuk > 0 ? Math.round((jumlahSelesai / jumlahMasuk) * 100) : 0;

      const avg = (vals: number[]) =>
        vals.length > 0 ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : 0;

      const rerataDurasiSaya = avg(linked.map((r) => r.metrik.durasi_kerja_internal_hari));
      const rerataTungguEksternal = avg(linked.map((r) => r.metrik.waktu_tunggu_eksternal_hari));
      const rerataTotalLeadTime = avg(linked.map((r) => r.metrik.total_lead_time_hari));

      const mom = calculateRhkTrend(
        rhkSnapshots,
        skp.id,
        'bulanan',
        persenKuantitas,
        linked.length > 0 ? rerataDurasiSaya : null
      );
      const qoq = calculateRhkTrend(
        rhkSnapshots,
        skp.id,
        'triwulanan',
        persenKuantitas,
        linked.length > 0 ? rerataDurasiSaya : null
      );
      const yoy = calculateRhkTrend(
        rhkSnapshots,
        skp.id,
        'tahunan',
        persenKuantitas,
        linked.length > 0 ? rerataDurasiSaya : null
      );

      const taskIds = new Set(linked.map((l) => l.tugas.id));
      const daftarLink = buktiDukung
        .filter((b) => taskIds.has(b.tugas_id))
        .map((b) => b.web_url);

      const row: RekapRhkRow = {
        skp,
        pimpinan: rhkPimpinan.find((p) => p.id === skp.rhk_pimpinan_id),
        jumlahMasuk,
        jumlahSelesai,
        persenKuantitas,
        rerataDurasiSaya,
        rerataTungguEksternal,
        rerataTotalLeadTime,
        trenMom: formatTrendString('MoM', mom.deltaKuantitas, mom.deltaWaktu),
        trenQoq: formatTrendString('QoQ', qoq.deltaKuantitas, qoq.deltaWaktu),
        trenYoy: formatTrendString('YoY', yoy.deltaKuantitas, yoy.deltaWaktu),
        daftarLink,
      };
      return { row, mom, qoq, yoy };
    });
  }, [yearMasterSkp, taskRows, rhkSnapshots, buktiDukung, rhkPimpinan]);

  // Ringkasan Perbandingan Tahunan (semua tahun yang tersedia)
  const yearlyComparison = useMemo(() => {
    const skpMap = new Map(masterSkp.map((s) => [s.id, s]));
    const yearsDesc = [...availableTahun].sort((a, b) => b - a);
    return yearsDesc.map((y) => {
      const skpY = masterSkp.filter((s) => s.tahun === y);
      const tasksY = tugasAktif.filter((t) => getTaskYear(t, skpMap) === y);
      const selesaiY = tasksY.filter((t) => t.status === 'Selesai');
      const capaianPct = tasksY.length > 0 ? Math.round((selesaiY.length / tasksY.length) * 100) : 0;

      const metrikList = tasksY.map((t) => {
        const s = t.skp_id ? skpMap.get(t.skp_id) : undefined;
        return calculateTargetKinerja({
          tugas: t,
          targetHariKerjaRhk: s?.target_hari_kerja ?? 3,
          logStatus,
          holidayDates: holidayDateSet,
          jamKerjaMulai: currentUser?.jam_kerja_mulai ?? '07:30',
          jamKerjaSelesai: currentUser?.jam_kerja_selesai ?? '16:00',
          jamKerjaJumatMulai: currentUser?.jam_kerja_jumat_mulai ?? '07:30',
          jamKerjaJumatSelesai: currentUser?.jam_kerja_jumat_selesai ?? '16:30',
        });
      });

      const avg = (vals: number[]) =>
        vals.length > 0 ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : 0;

      const rerataInternal = avg(metrikList.map((m) => m.durasi_kerja_internal_hari));
      const rerataEksternal = avg(metrikList.map((m) => m.waktu_tunggu_eksternal_hari));

      return {
        tahun: y,
        jumlahRhk: skpY.length,
        totalTugas: tasksY.length,
        selesai: selesaiY.length,
        capaianPct,
        rerataInternal,
        rerataEksternal,
      };
    });
  }, [availableTahun, masterSkp, tugasAktif, logStatus, holidayDateSet, currentUser]);

  const buildPayload = () => ({
    labelPeriode: dateRange.label,
    namaPegawai: currentUser?.nama_lengkap ?? '-',
    nip: currentUser?.nip,
    rekapRhk: rekapRhk.map((x) => x.row),
    tugasList: taskRows,
    sesiList: filteredSesi.map((sesi) => {
      const t = tugasAktif.find((x) => x.id === sesi.tugas_id);
      const skp = masterSkp.find((s) => s.id === t?.skp_id);
      return {
        sesi,
        judulTugas: t?.judul_pekerjaan ?? '-',
        kodeRhk: skp?.kode_rhk ?? 'NONRHK',
      };
    }),
    rencanaAksi: rencanaAksi.map((aksi) => ({
      aksi,
      kodeRhk: masterSkp.find((s) => s.id === aksi.skp_id)?.kode_rhk ?? '-',
    })),
    buktiList: buktiDukung,
  });

  const handleCopyLinks = async (links: string[], label: string) => {
    if (links.length === 0) {
      pushToast(`Belum ada tautan bukti dukung pada ${label}.`, 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(links.join('\n'));
      pushToast(`${links.length} tautan bukti dukung ${label} disalin.`);
    } catch {
      pushToast('Clipboard diblokir browser.', 'warning');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header cetak PDF */}
      <div className="print-only mb-4 border-b border-zinc-300 pb-3">
        <h1 className="text-lg font-bold text-zinc-900">
          KinerjaKu ASN — Laporan Capaian &amp; Target Kinerja
        </h1>
        <p className="text-xs text-zinc-600">
          Pegawai: {currentUser?.nama_lengkap} {currentUser?.nip ? `(NIP ${currentUser.nip})` : ''} · Periode: {dateRange.label}
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800">
          {(
            [
              { id: 'triwulanan', label: 'Triwulanan' },
              { id: 'bulanan', label: 'Bulanan' },
              { id: 'tahunan', label: 'Tahunan' },
              { id: 'perbandingan', label: 'Perbandingan Tahunan' },
              { id: 'harian', label: 'Harian (Log Aktivitas)' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMode(item.id);
                setUseCustomRange(false);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === item.id && !useCustomRange
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openLogModal()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
          >
            <NotebookPen className="h-3.5 w-3.5" />
            + Catat Log Aktivitas
          </button>
          <button
            type="button"
            onClick={() => {
              exportLaporanExcel(buildPayload());
              pushToast('Laporan Excel multi-sheet berhasil diunduh.');
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => {
              exportLaporanPdf(buildPayload());
              pushToast('Laporan PDF berhasil diunduh.');
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {/* Period Pickers */}
      {mode !== 'perbandingan' && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-xs dark:border-zinc-800 dark:bg-zinc-900 no-print">
          <span className="font-medium text-zinc-600 dark:text-zinc-400">Periode:</span>
          {!useCustomRange && mode === 'triwulanan' && (
            <select
              aria-label="Pilih triwulan"
              value={triwulan}
              onChange={(e) => setTriwulan(Number(e.target.value) as 1 | 2 | 3 | 4)}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950"
            >
              <option value={1}>TW I (Jan–Mar)</option>
              <option value={2}>TW II (Apr–Jun)</option>
              <option value={3}>TW III (Jul–Sep)</option>
              <option value={4}>TW IV (Okt–Des)</option>
            </select>
          )}
          {!useCustomRange && mode === 'bulanan' && (
            <select
              aria-label="Pilih bulan"
              value={bulan}
              onChange={(e) => setBulan(Number(e.target.value))}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950"
            >
              {Array.from({ length: 12 }, (_, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  {new Date(2026, idx, 1).toLocaleDateString('id-ID', { month: 'long' })}
                </option>
              ))}
            </select>
          )}
          {!useCustomRange && mode !== 'harian' && (
            <select
              aria-label="Tahun laporan"
              value={tahun}
              onChange={(e) => {
                const y = Number(e.target.value);
                setTahun(y);
                setSelectedTahun(y);
              }}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-semibold tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
            >
              {availableTahun.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
          <label className="ml-auto flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={useCustomRange}
              onChange={(e) => setUseCustomRange(e.target.checked)}
              className="accent-emerald-700"
            />
            Rentang kustom
          </label>
          {useCustomRange && (
            <>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
              />
              <span>s.d.</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
              />
            </>
          )}
        </div>
      )}

      {/* Perbandingan Kinerja Antar Tahun */}
      {mode === 'perbandingan' && (
        <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 print-surface">
          <div className="border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Perbandingan Kinerja Tahunan
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Ringkasan capaian RHK dan kecepatan penyelesaian Anda dari tahun ke tahun.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5">Tahun</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Jumlah RHK</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Total Tugas</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Selesai</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Capaian %</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Rerata Durasi Saya</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Tunggu Ekst.</th>
                  <th className="px-4 py-2.5 text-right no-print">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {yearlyComparison.map((row) => (
                  <tr
                    key={row.tahun}
                    className={row.tahun === selectedTahun ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''}
                  >
                    <td className="px-4 py-3 font-mono text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {row.tahun}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {row.jumlahRhk}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {row.totalTugas}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                      {row.selesai}
                    </td>
                    <td className="px-4 py-3 min-w-[150px]">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-emerald-700 dark:bg-emerald-500"
                            style={{ width: `${Math.min(100, row.capaianPct)}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono font-semibold tabular-nums">
                          {row.capaianPct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {row.totalTugas > 0 ? `${formatAngkaID(row.rerataInternal)} hr` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                      {row.totalTugas > 0 ? `${formatAngkaID(row.rerataEksternal)} hr` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right no-print">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTahun(row.tahun);
                          setTahun(row.tahun);
                          setMode('tahunan');
                        }}
                        className="rounded border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 dark:border-zinc-700 dark:text-emerald-400 dark:hover:bg-emerald-950/30 whitespace-nowrap"
                      >
                        Lihat Tahun
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Table 1: Rekap Capaian RHK siap salin e-Kinerja */}
      {mode !== 'harian' && mode !== 'perbandingan' && (
        <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 print-surface">
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Rekap Capaian RHK — {dateRange.label}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Siap salin ke e-Kinerja. Durasi Kerja Saya dipisahkan dari Waktu Tunggu Eksternal.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5">RHK &amp; Intervensi Pimpinan</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Kuantitas</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Durasi Saya / Target</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Tunggu Ekst.</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Lead Time</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Tren MoM / QoQ / YoY</th>
                  <th className="px-4 py-2.5 text-right no-print">Bukti</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {rekapRhk.map(({ row, mom, qoq, yoy }) => (
                  <tr key={row.skp.id} className="align-top">
                    <td className="px-4 py-3 max-w-sm">
                      <div className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.skp.kode_rhk}
                      </div>
                      <div className="font-medium text-zinc-900 dark:text-zinc-100">
                        {row.skp.nama_rhk}
                      </div>
                      {row.pimpinan && (
                        <div className="mt-0.5 text-[11px] text-zinc-500">
                          → {row.pimpinan.kode_pimpinan}: {row.pimpinan.uraian_rhk_pimpinan}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {row.persenKuantitas}%
                      </span>
                      <div className="text-[11px] text-zinc-500">
                        {row.jumlahSelesai}/{row.jumlahMasuk} {row.skp.satuan.toLowerCase()}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatAngkaID(row.rerataDurasiSaya)} hr
                      </span>
                      <span className="text-zinc-500"> / {row.skp.target_hari_kerja} hr</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                      {formatAngkaID(row.rerataTungguEksternal)} hr
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                      {formatAngkaID(row.rerataTotalLeadTime)} hr
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        <TrendBadge trend={mom} metric="kuantitas" />
                        <TrendBadge trend={qoq} metric="kuantitas" />
                        <TrendBadge trend={yoy} metric="kuantitas" />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                      <button
                        type="button"
                        onClick={() => handleCopyLinks(row.daftarLink, row.skp.kode_rhk)}
                        className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                      >
                        <Copy className="h-3 w-3" />
                        Salin ({row.daftarLink.length})
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Table 2: Log Aktivitas & Sesi Harian */}
      {mode !== 'perbandingan' && (
        <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 print-surface">
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Log Aktivitas &amp; Sesi Kerja Harian ({filteredSesi.length})
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Rekaman otomatis stopwatch dan entri manual untuk periode {dateRange.label}.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-2.5 whitespace-nowrap">Tanggal &amp; Jam</th>
                <th className="px-4 py-2.5">RHK</th>
                <th className="px-4 py-2.5">Tugas / Dokumen Terkait</th>
                <th className="px-4 py-2.5">Uraian Aktivitas</th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">Durasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {filteredSesi.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                    Belum ada log aktivitas pada periode ini.
                  </td>
                </tr>
              ) : (
                filteredSesi.map((s) => {
                  const t = tugasAktif.find((x) => x.id === s.tugas_id);
                  const skp = masterSkp.find((k) => k.id === t?.skp_id);
                  return (
                    <tr key={s.id}>
                      <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-zinc-600 dark:text-zinc-300">
                        {formatTanggalID(s.waktu_mulai)} · {formatJamID(s.waktu_mulai)}–
                        {s.waktu_selesai ? formatJamID(s.waktu_selesai) : 'Aktif'}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-medium text-emerald-700 dark:text-emerald-400">
                        {skp?.kode_rhk ?? 'NONRHK'}
                      </td>
                      <td className="px-4 py-2.5">
                        {t ? (
                          <button
                            type="button"
                            onClick={() => openTugasDrawer(t.id)}
                            className="text-left font-medium text-zinc-900 hover:text-emerald-700 dark:text-zinc-100"
                          >
                            {t.judul_pekerjaan}
                          </button>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                        {s.catatan_sesi || '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {s.waktu_selesai ? formatDurasiMenit(s.durasi_menit ?? 0) : 'Berjalan'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        </section>
      )}
    </div>
  );
};
