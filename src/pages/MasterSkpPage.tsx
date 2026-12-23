import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  KategoriSkp,
  MasterSkp,
  StatusRencanaAksi,
  TipePeriodeSnapshot,
} from '../types/kinerja';
import { useKinerja } from '../store/useKinerjaStore';
import {
  calculateRhkTrend,
  calculateTargetKinerja,
} from '../lib/targetKinerjaCalculator';
import { parseEkinerjaBlock } from '../lib/ekinerjaParser';
import { formatAngkaID, getQuarterLabel } from '../lib/dateUtils';
import { TrendBadge } from '../components/TrendBadge';

const CopyPasteButtons: React.FC<{
  label: string;
  value: string;
  onPaste: (text: string) => void;
  onFallbackPaste: (setter: (t: string) => void) => void;
}> = ({ label, value, onPaste, onFallbackPaste }) => {
  const { pushToast } = useKinerja();
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      pushToast(`"${label}" disalin ke clipboard.`, 'info');
    } catch {
      pushToast('Clipboard diblokir browser. Salin teks secara manual.', 'warning');
    }
  };
  const handlePaste = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        onPaste(txt);
        pushToast(`Teks ditempel ke "${label}".`, 'info');
      }
    } catch {
      onFallbackPaste(onPaste);
    }
  };
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Salin ${label}`}
        title={`Salin ${label}`}
        className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-emerald-700 dark:hover:bg-zinc-800"
      >
        <ClipboardCopy className="h-3 w-3" />
      </button>
      <button
        type="button"
        onClick={handlePaste}
        aria-label={`Tempel ${label}`}
        title={`Tempel ${label}`}
        className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-emerald-700 dark:hover:bg-zinc-800"
      >
        <ClipboardPaste className="h-3 w-3" />
      </button>
    </span>
  );
};

export const MasterSkpPage: React.FC = () => {
  const {
    selectedTahun,
    setSelectedTahun,
    availableTahun,
    rhkPimpinan,
    masterSkp,
    rencanaAksi,
    rhkSnapshots,
    tugasAktif,
    logStatus,
    holidayDateSet,
    currentUser,
    saveRhkPimpinan,
    deleteRhkPimpinan,
    saveMasterSkp,
    deleteMasterSkp,
    copyRhkFromYear,
    saveRencanaAksi,
    deleteRencanaAksi,
    saveRhkSnapshot,
    deleteRhkSnapshot,
  } = useKinerja();

  const [tab, setTab] = useState<'rhk' | 'pimpinan' | 'aksi' | 'historis'>('rhk');
  const [copying, setCopying] = useState(false);

  const yearRhkPimpinan = useMemo(
    () => rhkPimpinan.filter((p) => p.tahun === selectedTahun),
    [rhkPimpinan, selectedTahun]
  );
  const yearMasterSkp = useMemo(
    () => masterSkp.filter((s) => s.tahun === selectedTahun),
    [masterSkp, selectedTahun]
  );
  const yearRencanaAksi = useMemo(
    () => rencanaAksi.filter((r) => r.tahun === selectedTahun),
    [rencanaAksi, selectedTahun]
  );
  const yearSkpIds = useMemo(() => new Set(yearMasterSkp.map((s) => s.id)), [yearMasterSkp]);
  const yearSnapshots = useMemo(
    () => rhkSnapshots.filter((sn) => yearSkpIds.has(sn.skp_id)),
    [rhkSnapshots, yearSkpIds]
  );
  const sourceYearToCopy = selectedTahun - 1;
  const hasPrevYearRhk = useMemo(
    () =>
      masterSkp.some((s) => s.tahun === sourceYearToCopy) ||
      rhkPimpinan.some((p) => p.tahun === sourceYearToCopy),
    [masterSkp, rhkPimpinan, sourceYearToCopy]
  );

  // RHK Form
  const [editingSkpId, setEditingSkpId] = useState<string | null>(null);
  const [showSkpForm, setShowSkpForm] = useState(false);
  const [formTahun, setFormTahun] = useState<number>(selectedTahun);
  const [kodeRhk, setKodeRhk] = useState('');
  const [namaRhk, setNamaRhk] = useState('');
  const [pimpinanId, setPimpinanId] = useState('');
  const [kategoriSkp, setKategoriSkp] = useState<KategoriSkp>('SKP Utama');
  const [indKuantitas, setIndKuantitas] = useState('');
  const [targetKuantitasTeks, setTargetKuantitasTeks] = useState('');
  const [targetPct, setTargetPct] = useState('100');
  const [targetJml, setTargetJml] = useState('');
  const [satuan, setSatuan] = useState('Dokumen');
  const [indWaktu, setIndWaktu] = useState('');
  const [targetWaktuTeks, setTargetWaktuTeks] = useState('');
  const [targetHari, setTargetHari] = useState('3');

  // Quick paste e-Kinerja modal & clipboard fallback
  const [showQuickPaste, setShowQuickPaste] = useState(false);
  const [quickPasteText, setQuickPasteText] = useState('');
  const [fallbackPasteTarget, setFallbackPasteTarget] = useState<((t: string) => void) | null>(null);
  const [fallbackPasteValue, setFallbackPasteValue] = useState('');

  // RHK Pimpinan Form
  const [pimpTahun, setPimpTahun] = useState<number>(selectedTahun);
  const [kodePimp, setKodePimp] = useState('');
  const [uraianPimp, setUraianPimp] = useState('');
  const [jabatanPimp, setJabatanPimp] = useState('Kepala Biro Hukum & Kepegawaian');

  // Rencana Aksi Form
  const [raSkpId, setRaSkpId] = useState(yearMasterSkp[0]?.id ?? '');
  const [raTw, setRaTw] = useState<1 | 2 | 3 | 4>(4);
  const [raUraian, setRaUraian] = useState('');
  const [raRealisasi, setRaRealisasi] = useState('');
  const [raStatus, setRaStatus] = useState<StatusRencanaAksi>('Berjalan');

  // Baseline Historis Form
  const [snapSkpId, setSnapSkpId] = useState(yearMasterSkp[0]?.id ?? '');
  const [snapTipe, setSnapTipe] = useState<TipePeriodeSnapshot>('bulanan');
  const [snapLabel, setSnapLabel] = useState(`Nov ${selectedTahun}`);
  const [snapPct, setSnapPct] = useState('90');
  const [snapWaktu, setSnapWaktu] = useState('2.5');

  useEffect(() => {
    setFormTahun(selectedTahun);
    setPimpTahun(selectedTahun);
    setSnapLabel(`Nov ${selectedTahun}`);
    setRaSkpId(yearMasterSkp[0]?.id ?? '');
    setSnapSkpId(yearMasterSkp[0]?.id ?? '');
  }, [selectedTahun, yearMasterSkp.length]);

  const rhkStats = useMemo(() => {
    return yearMasterSkp.map((skp) => {
      const linked = tugasAktif.filter((t) => t.skp_id === skp.id);
      const selesai = linked.filter((t) => t.status === 'Selesai').length;
      const persen = linked.length > 0 ? Math.round((selesai / linked.length) * 100) : 0;
      const durs = linked
        .map((t) =>
          calculateTargetKinerja({
            tugas: t,
            targetHariKerjaRhk: skp.target_hari_kerja,
            logStatus,
            holidayDates: holidayDateSet,
            jamKerjaMulai: currentUser?.jam_kerja_mulai ?? '07:30',
            jamKerjaSelesai: currentUser?.jam_kerja_selesai ?? '16:00',
            jamKerjaJumatMulai: currentUser?.jam_kerja_jumat_mulai ?? '07:30',
            jamKerjaJumatSelesai: currentUser?.jam_kerja_jumat_selesai ?? '16:30',
          }).durasi_kerja_internal_hari
        )
        .filter((v) => v > 0);
      const avgWaktu =
        durs.length > 0 ? Number((durs.reduce((a, b) => a + b, 0) / durs.length).toFixed(1)) : null;

      return {
        skp,
        pimpinan: rhkPimpinan.find((p) => p.id === skp.rhk_pimpinan_id),
        masuk: linked.length,
        selesai,
        persen,
        avgWaktu,
        mom: calculateRhkTrend(rhkSnapshots, skp.id, 'bulanan', persen, avgWaktu),
        qoq: calculateRhkTrend(rhkSnapshots, skp.id, 'triwulanan', persen, avgWaktu),
        yoy: calculateRhkTrend(rhkSnapshots, skp.id, 'tahunan', persen, avgWaktu),
      };
    });
  }, [yearMasterSkp, tugasAktif, logStatus, holidayDateSet, currentUser, rhkPimpinan, rhkSnapshots]);

  const openEditSkp = (s: MasterSkp) => {
    setEditingSkpId(s.id);
    setFormTahun(s.tahun);
    setKodeRhk(s.kode_rhk);
    setNamaRhk(s.nama_rhk);
    setPimpinanId(s.rhk_pimpinan_id ?? '');
    setKategoriSkp(s.kategori);
    setIndKuantitas(s.indikator_kuantitas);
    setTargetKuantitasTeks(s.target_kuantitas_teks ?? `${s.target_kuantitas_persen}%`);
    setTargetPct(String(s.target_kuantitas_persen));
    setTargetJml(s.target_kuantitas_jumlah ? String(s.target_kuantitas_jumlah) : '');
    setSatuan(s.satuan);
    setIndWaktu(s.indikator_waktu);
    setTargetWaktuTeks(s.target_waktu_teks ?? `${s.target_hari_kerja} Hari Kerja`);
    setTargetHari(String(s.target_hari_kerja));
    setShowSkpForm(true);
  };

  const openNewSkp = () => {
    setEditingSkpId(null);
    setFormTahun(selectedTahun);
    setKodeRhk(`RHK${yearMasterSkp.length + 1}`);
    setNamaRhk('');
    setPimpinanId(yearRhkPimpinan[0]?.id ?? '');
    setKategoriSkp('SKP Utama');
    setIndKuantitas('');
    setTargetKuantitasTeks('100%');
    setTargetPct('100');
    setTargetJml('');
    setSatuan('Dokumen');
    setIndWaktu('Waktu penyelesaian sejak permintaan diterima');
    setTargetWaktuTeks('3 Hari Kerja');
    setTargetHari('3');
    setShowSkpForm(true);
  };

  const applyQuickPaste = () => {
    const parsed = parseEkinerjaBlock(quickPasteText);
    if (parsed.kode_rhk) setKodeRhk(parsed.kode_rhk);
    if (parsed.nama_rhk) setNamaRhk(parsed.nama_rhk);
    if (parsed.indikator_kuantitas) setIndKuantitas(parsed.indikator_kuantitas);
    if (parsed.target_kuantitas_persen !== undefined) {
      setTargetPct(String(parsed.target_kuantitas_persen));
      setTargetKuantitasTeks(`${parsed.target_kuantitas_persen}%`);
    }
    if (parsed.satuan) setSatuan(parsed.satuan);
    if (parsed.indikator_waktu) setIndWaktu(parsed.indikator_waktu);
    if (parsed.target_hari_kerja !== undefined) {
      setTargetHari(String(parsed.target_hari_kerja));
      setTargetWaktuTeks(`${parsed.target_hari_kerja} Hari Kerja`);
    }
    setShowQuickPaste(false);
    setQuickPasteText('');
    setShowSkpForm(true);
  };

  const handleSaveSkp = async (e: React.FormEvent) => {
    e.preventDefault();
    const tahunValid = Math.max(2020, Math.min(2100, Number(formTahun) || selectedTahun));
    await saveMasterSkp({
      id: editingSkpId ?? undefined,
      tahun: tahunValid,
      rhk_pimpinan_id: pimpinanId || null,
      kode_rhk: kodeRhk.trim().toUpperCase(),
      nama_rhk: namaRhk.trim(),
      kategori: kategoriSkp,
      indikator_kuantitas: indKuantitas.trim(),
      target_kuantitas_teks: targetKuantitasTeks.trim() || `${Number(targetPct) || 100}%`,
      target_kuantitas_persen: Number(targetPct) || 100,
      target_kuantitas_jumlah: targetJml ? Number(targetJml) : null,
      satuan: satuan.trim() || 'Dokumen',
      indikator_waktu: indWaktu.trim(),
      target_waktu_teks: targetWaktuTeks.trim() || `${Math.max(1, Number(targetHari) || 3)} Hari Kerja`,
      target_hari_kerja: Math.max(1, Number(targetHari) || 3),
      is_active: true,
    });
    if (tahunValid !== selectedTahun) setSelectedTahun(tahunValid);
    setShowSkpForm(false);
  };

  const handleCopyPrevYear = async () => {
    setCopying(true);
    try {
      await copyRhkFromYear(sourceYearToCopy, selectedTahun);
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Year Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Tahun RHK:
          </span>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
            {availableTahun.map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setSelectedTahun(y)}
                className={`rounded-md px-3 py-1 text-xs font-semibold tabular-nums transition-colors ${
                  selectedTahun === y
                    ? 'bg-emerald-700 text-white'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100'
                }`}
              >
                {y}
              </button>
            ))}
          </div>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {yearMasterSkp.length} RHK Pribadi · {yearRhkPimpinan.length} RHK Pimpinan
          </span>
        </div>

        {hasPrevYearRhk && (
          <button
            type="button"
            disabled={copying}
            onClick={handleCopyPrevYear}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-700/25 bg-emerald-700/10 px-3 text-xs font-medium text-emerald-800 hover:bg-emerald-700/20 disabled:opacity-50 dark:border-emerald-500/30 dark:text-emerald-300 whitespace-nowrap"
          >
            <Copy className="h-3.5 w-3.5" />
            {copying ? 'Menyalin…' : `Salin dari ${sourceYearToCopy}`}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800">
          {(
            [
              { id: 'rhk', label: `RHK Pribadi (${yearMasterSkp.length})` },
              { id: 'pimpinan', label: `RHK Pimpinan (${yearRhkPimpinan.length})` },
              { id: 'aksi', label: 'Rencana Aksi TW I–IV' },
              { id: 'historis', label: 'Baseline MoM/QoQ/YoY' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowQuickPaste(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 whitespace-nowrap"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            Paste Cepat e-Kinerja
          </button>
          <button
            type="button"
            onClick={openNewSkp}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah RHK {selectedTahun}
          </button>
        </div>
      </div>

      {/* Tab 1: RHK Pribadi */}
      {tab === 'rhk' && (
        rhkStats.length === 0 ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Belum ada RHK Pribadi untuk tahun {selectedTahun}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Tambahkan RHK baru atau salin struktur RHK dari tahun {sourceYearToCopy}.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {hasPrevYearRhk && (
                <button
                  type="button"
                  onClick={handleCopyPrevYear}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Salin dari {sourceYearToCopy}
                </button>
              )}
              <button
                type="button"
                onClick={openNewSkp}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah RHK {selectedTahun}
              </button>
            </div>
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {rhkStats.map(({ skp, pimpinan, masuk, selesai, persen, avgWaktu, mom, qoq, yoy }) => (
            <article
              key={skp.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {skp.kode_rhk}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{skp.kategori}</span>
                    <span aria-hidden="true">·</span>
                    <span>{skp.satuan}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                    {skp.nama_rhk}
                  </h3>
                  {pimpinan && (
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Intervensi → <strong className="font-mono">{pimpinan.kode_pimpinan}</strong>: {pimpinan.uraian_rhk_pimpinan}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditSkp(skp)}
                    aria-label={`Edit ${skp.kode_rhk}`}
                    className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteMasterSkp(skp.id)}
                    aria-label={`Hapus ${skp.kode_rhk}`}
                    className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 border-t border-zinc-100 pt-3 text-xs sm:grid-cols-2 dark:border-zinc-800">
                <div>
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">Aspek Kuantitas</span>
                  <p className="mt-0.5 text-zinc-500 dark:text-zinc-400">{skp.indikator_kuantitas || '-'}</p>
                  <p className="mt-1 font-mono font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                    Target {skp.target_kuantitas_teks || `${skp.target_kuantitas_persen}%`} · Realisasi {persen}% ({selesai}/{masuk})
                  </p>
                </div>
                <div>
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">Aspek Waktu</span>
                  <p className="mt-0.5 text-zinc-500 dark:text-zinc-400">{skp.indikator_waktu || '-'}</p>
                  <p className="mt-1 font-mono font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                    Target {skp.target_waktu_teks || `${skp.target_hari_kerja} hr`} · Rerata {avgWaktu !== null ? `${formatAngkaID(avgWaktu)} hr` : '—'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
                <div className="flex items-center gap-3">
                  <span className="text-zinc-500">Kuantitas:</span>
                  <TrendBadge trend={mom} metric="kuantitas" />
                  <TrendBadge trend={qoq} metric="kuantitas" />
                  <TrendBadge trend={yoy} metric="kuantitas" />
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-zinc-500">Waktu:</span>
                  <TrendBadge trend={mom} metric="waktu" />
                  <TrendBadge trend={qoq} metric="waktu" />
                  <TrendBadge trend={yoy} metric="waktu" />
                </div>
              </div>
            </article>
          ))}
        </div>
        )
      )}

      {/* Tab 2: RHK Pimpinan */}
      {tab === 'pimpinan' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const tahunValid = Math.max(2020, Math.min(2100, Number(pimpTahun) || selectedTahun));
              await saveRhkPimpinan({
                tahun: tahunValid,
                kode_pimpinan: kodePimp.trim().toUpperCase(),
                uraian_rhk_pimpinan: uraianPimp.trim(),
                jabatan_pimpinan: jabatanPimp.trim(),
              });
              setKodePimp('');
              setUraianPimp('');
              if (tahunValid !== selectedTahun) setSelectedTahun(tahunValid);
            }}
            className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <input
              type="number"
              min={2020}
              max={2100}
              value={pimpTahun}
              onChange={(e) => setPimpTahun(Number(e.target.value) || selectedTahun)}
              aria-label="Tahun RHK Pimpinan"
              required
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <input
              value={kodePimp}
              onChange={(e) => setKodePimp(e.target.value)}
              required
              placeholder="Kode (mis. P3)"
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <input
              value={jabatanPimp}
              onChange={(e) => setJabatanPimp(e.target.value)}
              placeholder="Jabatan Pimpinan"
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <input
              value={uraianPimp}
              onChange={(e) => setUraianPimp(e.target.value)}
              required
              placeholder="Uraian RHK Pimpinan yang diintervensi..."
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <div className="sm:col-span-5 flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
              >
                Tambah RHK Pimpinan {pimpTahun}
              </button>
            </div>
          </form>

          <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            {yearRhkPimpinan.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-zinc-500">
                Belum ada RHK Pimpinan pada tahun {selectedTahun}.
              </p>
            ) : (
              yearRhkPimpinan.map((p) => (
                <div key={p.id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                  <div>
                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {p.kode_pimpinan}
                    </span>
                    <span className="ml-2 text-xs text-zinc-500 tabular-nums">
                      {p.tahun} · {p.jabatan_pimpinan}
                    </span>
                    <p className="mt-1 text-sm text-zinc-900 dark:text-zinc-100">{p.uraian_rhk_pimpinan}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteRhkPimpinan(p.id)}
                    aria-label={`Hapus ${p.kode_pimpinan}`}
                    className="rounded p-1.5 text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Rencana Aksi Triwulanan */}
      {tab === 'aksi' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!raSkpId) return;
              await saveRencanaAksi({
                skp_id: raSkpId,
                tahun: selectedTahun,
                triwulan: raTw,
                uraian_rencana_aksi: raUraian,
                target_aksi: '',
                realisasi_aksi: raRealisasi,
                status: raStatus,
              });
              setRaUraian('');
              setRaRealisasi('');
            }}
            className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-6 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <select
              value={raSkpId}
              onChange={(e) => setRaSkpId(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {yearMasterSkp.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.kode_rhk} — {s.nama_rhk}
                </option>
              ))}
            </select>
            <select
              value={raTw}
              onChange={(e) => setRaTw(Number(e.target.value) as 1 | 2 | 3 | 4)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {[1, 2, 3, 4].map((q) => (
                <option key={q} value={q}>
                  {getQuarterLabel(q as 1 | 2 | 3 | 4)}
                </option>
              ))}
            </select>
            <input
              value={raRealisasi}
              onChange={(e) => setRaRealisasi(e.target.value)}
              placeholder="Realisasi (opsional)"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <select
              value={raStatus}
              onChange={(e) => setRaStatus(e.target.value as StatusRencanaAksi)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="Belum Mulai">Belum Mulai</option>
              <option value="Berjalan">Berjalan</option>
              <option value="Tercapai">Tercapai</option>
            </select>
            <input
              value={raUraian}
              onChange={(e) => setRaUraian(e.target.value)}
              required
              placeholder="Uraian rencana aksi triwulanan..."
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs sm:col-span-5 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800"
            >
              Simpan
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5">RHK</th>
                  <th className="px-4 py-2.5">Triwulan</th>
                  <th className="px-4 py-2.5">Uraian Rencana Aksi</th>
                  <th className="px-4 py-2.5">Realisasi</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {yearRencanaAksi.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                      Belum ada rencana aksi triwulanan pada tahun {selectedTahun}.
                    </td>
                  </tr>
                ) : yearRencanaAksi.map((ra) => {
                  const skp = masterSkp.find((s) => s.id === ra.skp_id);
                  return (
                    <tr key={ra.id}>
                      <td className="px-4 py-2.5 font-mono font-medium text-emerald-700 dark:text-emerald-400">
                        {skp?.kode_rhk ?? '-'}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                        {getQuarterLabel(ra.triwulan)} {ra.tahun}
                      </td>
                      <td className="px-4 py-2.5">{ra.uraian_rencana_aksi}</td>
                      <td className="px-4 py-2.5 text-zinc-500">
                        {ra.realisasi_aksi || '-'}
                      </td>
                      <td className="px-4 py-2.5 font-medium">{ra.status}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => deleteRencanaAksi(ra.id)}
                          aria-label="Hapus rencana aksi"
                          className="text-zinc-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Baseline Historis (MoM/QoQ/YoY) */}
      {tab === 'historis' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!snapSkpId) return;
              await saveRhkSnapshot({
                skp_id: snapSkpId,
                tipe_periode: snapTipe,
                label_periode: snapLabel,
                capaian_kuantitas_persen: Number(snapPct) || 0,
                rerata_waktu_hari_kerja: Number(snapWaktu) || 0,
              });
            }}
            className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-6 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <select
              value={snapSkpId}
              onChange={(e) => setSnapSkpId(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {yearMasterSkp.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.kode_rhk} — {s.nama_rhk}
                </option>
              ))}
            </select>
            <select
              value={snapTipe}
              onChange={(e) => setSnapTipe(e.target.value as TipePeriodeSnapshot)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="bulanan">Bulanan (MoM)</option>
              <option value="triwulanan">Triwulanan (QoQ)</option>
              <option value="tahunan">Tahunan (YoY)</option>
            </select>
            <input
              value={snapLabel}
              onChange={(e) => setSnapLabel(e.target.value)}
              placeholder="Label (mis. Nov 2026)"
              required
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <input
              type="number"
              step="0.1"
              value={snapPct}
              onChange={(e) => setSnapPct(e.target.value)}
              placeholder="Kuantitas %"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <input
              type="number"
              step="0.1"
              value={snapWaktu}
              onChange={(e) => setSnapWaktu(e.target.value)}
              placeholder="Rerata hr"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <div className="sm:col-span-6 flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
              >
                Simpan Baseline Historis
              </button>
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5">RHK</th>
                  <th className="px-4 py-2.5">Tipe</th>
                  <th className="px-4 py-2.5">Periode</th>
                  <th className="px-4 py-2.5 text-right">Kuantitas (%)</th>
                  <th className="px-4 py-2.5 text-right">Rerata Waktu (hr)</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {yearSnapshots.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                      Belum ada baseline historis untuk RHK tahun {selectedTahun}.
                    </td>
                  </tr>
                ) : yearSnapshots.map((sn) => {
                  const skp = masterSkp.find((s) => s.id === sn.skp_id);
                  return (
                    <tr key={sn.id}>
                      <td className="px-4 py-2.5 font-mono font-medium text-emerald-700 dark:text-emerald-400">
                        {skp?.kode_rhk ?? '-'}
                      </td>
                      <td className="px-4 py-2.5 capitalize">{sn.tipe_periode}</td>
                      <td className="px-4 py-2.5">{sn.label_periode}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {sn.capaian_kuantitas_persen}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {formatAngkaID(sn.rerata_waktu_hari_kerja)} hr
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => deleteRhkSnapshot(sn.id)}
                          aria-label="Hapus snapshot"
                          className="text-zinc-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Form RHK with Copy & Paste on every field */}
      {showSkpForm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {editingSkpId ? 'Edit RHK Pribadi' : 'Tambah RHK Pribadi'}
              </h2>
              <button
                type="button"
                onClick={() => setShowSkpForm(false)}
                aria-label="Tutup form RHK"
                className="rounded p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSkp} className="mt-4 space-y-3">
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Tahun *
                  </label>
                  <input
                    type="number"
                    min={2020}
                    max={2100}
                    value={formTahun}
                    onChange={(e) => setFormTahun(Number(e.target.value) || selectedTahun)}
                    required
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Kode RHK</span>
                    <CopyPasteButtons
                      label="Kode RHK"
                      value={kodeRhk}
                      onPaste={setKodeRhk}
                      onFallbackPaste={(fn) => setFallbackPasteTarget(() => fn)}
                    />
                  </div>
                  <input
                    value={kodeRhk}
                    onChange={(e) => setKodeRhk(e.target.value)}
                    required
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Intervensi → RHK Pimpinan
                  </label>
                  <select
                    value={pimpinanId}
                    onChange={(e) => setPimpinanId(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="">-- Tidak tertaut --</option>
                    {rhkPimpinan
                      .filter((p) => p.tahun === formTahun)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.kode_pimpinan} — {p.uraian_rhk_pimpinan}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Uraian RHK Pribadi *</span>
                  <CopyPasteButtons
                    label="Uraian RHK"
                    value={namaRhk}
                    onPaste={setNamaRhk}
                    onFallbackPaste={(fn) => setFallbackPasteTarget(() => fn)}
                  />
                </div>
                <input
                  value={namaRhk}
                  onChange={(e) => setNamaRhk(e.target.value)}
                  required
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Aspek Kuantitas — Indikator</span>
                  <CopyPasteButtons
                    label="Indikator Kuantitas"
                    value={indKuantitas}
                    onPaste={setIndKuantitas}
                    onFallbackPaste={(fn) => setFallbackPasteTarget(() => fn)}
                  />
                </div>
                <textarea
                  rows={2}
                  value={indKuantitas}
                  onChange={(e) => setIndKuantitas(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Target Kuantitas (Bebas)</span>
                    <CopyPasteButtons
                      label="Target Kuantitas"
                      value={targetKuantitasTeks}
                      onPaste={setTargetKuantitasTeks}
                      onFallbackPaste={(fn) => setFallbackPasteTarget(() => fn)}
                    />
                  </div>
                  <input
                    value={targetKuantitasTeks}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTargetKuantitasTeks(val);
                      const pctMatch = val.match(/(\d+(?:[.,]\d+)?)\s*%/);
                      if (pctMatch) setTargetPct(pctMatch[1].replace(',', '.'));
                    }}
                    placeholder="Mis. 100%, 12 Dokumen, 4 Laporan"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Satuan</span>
                    <CopyPasteButtons
                      label="Satuan"
                      value={satuan}
                      onPaste={setSatuan}
                      onFallbackPaste={(fn) => setFallbackPasteTarget(() => fn)}
                    />
                  </div>
                  <input
                    value={satuan}
                    onChange={(e) => setSatuan(e.target.value)}
                    placeholder="Dokumen, Laporan, %"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Acuan Persentase (%)
                  </label>
                  <input
                    type="number"
                    value={targetPct}
                    onChange={(e) => setTargetPct(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Target Jumlah (Opsional)
                  </label>
                  <input
                    type="number"
                    value={targetJml}
                    onChange={(e) => setTargetJml(e.target.value)}
                    placeholder="Mis. 12"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Aspek Waktu — Indikator</span>
                  <CopyPasteButtons
                    label="Indikator Waktu"
                    value={indWaktu}
                    onPaste={setIndWaktu}
                    onFallbackPaste={(fn) => setFallbackPasteTarget(() => fn)}
                  />
                </div>
                <input
                  value={indWaktu}
                  onChange={(e) => setIndWaktu(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <div className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Target Aspek Waktu (Bebas)</span>
                    <CopyPasteButtons
                      label="Target Aspek Waktu"
                      value={targetWaktuTeks}
                      onPaste={setTargetWaktuTeks}
                      onFallbackPaste={(fn) => setFallbackPasteTarget(() => fn)}
                    />
                  </div>
                  <input
                    value={targetWaktuTeks}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTargetWaktuTeks(val);
                      const dayMatch = val.match(/(\d+)\s*hari/i);
                      if (dayMatch) setTargetHari(dayMatch[1]);
                    }}
                    placeholder="Mis. 3 Hari Kerja, H-3, 1 Bulan, 12 Bulan"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Acuan Hitung (Hari Kerja)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={targetHari}
                    onChange={(e) => setTargetHari(e.target.value)}
                    required
                    title="Angka hari kerja dipakai sistem untuk menghitung status Target Kinerja otomatis"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Kategori SKP
                </label>
                <select
                  value={kategoriSkp}
                  onChange={(e) => setKategoriSkp(e.target.value as KategoriSkp)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                >
                  <option value="SKP Utama">SKP Utama</option>
                  <option value="Tambahan">Tambahan</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowSkpForm(false)}
                  className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                >
                  Simpan RHK
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Paste e-Kinerja Modal */}
      {showQuickPaste && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Paste Cepat Blok e-Kinerja
            </h3>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Tempel teks RHK dari aplikasi e-Kinerja untuk mengisi kolom form otomatis.
            </p>
            <textarea
              rows={7}
              value={quickPasteText}
              onChange={(e) => setQuickPasteText(e.target.value)}
              placeholder={`Kode RHK: RHK3\nRHK: Penyusunan kajian regulasi internal\nAspek Kuantitas: Persentase kajian selesai (100%)\nAspek Waktu: 5 hari kerja\nSatuan: Dokumen`}
              className="mt-3 w-full rounded-lg border border-zinc-300 bg-white p-3 text-xs font-mono dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowQuickPaste(false)}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium dark:border-zinc-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={applyQuickPaste}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
              >
                Urai &amp; Buka Form
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fallback Manual Paste Modal if Clipboard API blocked */}
      {fallbackPasteTarget && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Tempel Teks Manual
            </h3>
            <p className="mt-1 text-xs text-zinc-500">
              Akses clipboard otomatis diblokir browser. Tekan Ctrl+V / Cmd+V di bawah ini.
            </p>
            <textarea
              rows={3}
              value={fallbackPasteValue}
              onChange={(e) => setFallbackPasteValue(e.target.value)}
              className="mt-2.5 w-full rounded-lg border border-zinc-300 bg-white p-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFallbackPasteTarget(null);
                  setFallbackPasteValue('');
                }}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs dark:border-zinc-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  fallbackPasteTarget(fallbackPasteValue);
                  setFallbackPasteTarget(null);
                  setFallbackPasteValue('');
                }}
                className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white"
              >
                Terapkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
