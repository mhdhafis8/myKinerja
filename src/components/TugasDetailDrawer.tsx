import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  ExternalLink,
  FileUp,
  Link2,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Star,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useKinerja } from '../store/useKinerjaStore';
import { useActiveTimer } from '../hooks/useActiveTimer';
import {
  KATEGORI_TUGAS_LIST,
  STATUS_TUGAS_LIST,
  SUMBER_TUGAS_LIST,
  type KategoriTugas,
  type StatusTugas,
  type SumberTugas,
} from '../types/kinerja';
import {
  buildOneDriveFolderPath,
  buildStandardFileName,
} from '../lib/fileNaming';
import {
  formatAngkaID,
  formatBytes,
  formatDurasiMenit,
  formatJamID,
  formatStopwatch,
  formatTanggalID,
  formatTanggalJamID,
  safeExternalUrl,
  toISODateLocal,
} from '../lib/dateUtils';
import { calculateTargetKinerja } from '../lib/targetKinerjaCalculator';
import { isMsalConfigured, uploadToOneDrive } from '../lib/onedrive';

type DrawerTab = 'detail' | 'sesi' | 'linimasa';

export const TugasDetailDrawer: React.FC = () => {
  const {
    selectedTugasId,
    openTugasDrawer,
    tugasAktif,
    masterSkp,
    masterTim,
    sesiKerja,
    logStatus,
    buktiDukung,
    holidayDateSet,
    currentUser,
    saveTugas,
    deleteTugas,
    changeTugasStatus,
    toggleFokusHariIni,
    saveManualSesi,
    deleteSesi,
    addBuktiDukung,
    deleteBuktiDukung,
    openLogModal,
    oneDriveAccount,
    pushToast,
  } = useKinerja();

  const { isTaskRunning, elapsedSeconds, startTimer, pauseTimer } = useActiveTimer();

  const tugas = useMemo(
    () => tugasAktif.find((t) => t.id === selectedTugasId) ?? null,
    [tugasAktif, selectedTugasId]
  );

  const [tab, setTab] = useState<DrawerTab>('detail');
  const [judul, setJudul] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [sumber, setSumber] = useState<SumberTugas>('Disposisi');
  const [asalDisposisi, setAsalDisposisi] = useState('');
  const [nomorSurat, setNomorSurat] = useState('');
  const [tanggalSurat, setTanggalSurat] = useState('');
  const [kategori, setKategori] = useState<KategoriTugas>('SKP Utama');
  const [skpId, setSkpId] = useState('');
  const [timId, setTimId] = useState('');
  const [targetOverride, setTargetOverride] = useState('');
  const [progress, setProgress] = useState(0);

  // Manual link form
  const [manualLinkUrl, setManualLinkUrl] = useState('');
  const [manualLinkName, setManualLinkName] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Manual session form
  const [sesiDate, setSesiDate] = useState(() => toISODateLocal(new Date()));
  const [sesiStart, setSesiStart] = useState('08:00');
  const [sesiEnd, setSesiEnd] = useState('09:00');
  const [sesiNote, setSesiNote] = useState('');

  useEffect(() => {
    if (!tugas) return;
    setJudul(tugas.judul_pekerjaan);
    setDeskripsi(tugas.deskripsi);
    setSumber(tugas.sumber_tugas);
    setAsalDisposisi(tugas.asal_disposisi ?? '');
    setNomorSurat(tugas.nomor_surat ?? '');
    setTanggalSurat(tugas.tanggal_surat ?? '');
    setKategori(tugas.kategori);
    setSkpId(tugas.skp_id ?? '');
    setTimId(tugas.tim_id ?? '');
    setTargetOverride(
      tugas.target_hari_kerja_override ? String(tugas.target_hari_kerja_override) : ''
    );
    setProgress(tugas.progress_persen);
    setTab('detail');
  }, [tugas?.id]);

  const linkedSkp = useMemo(
    () => (skpId ? masterSkp.find((s) => s.id === skpId) ?? null : null),
    [skpId, masterSkp]
  );
  const linkedTim = useMemo(
    () => (timId ? masterTim.find((t) => t.id === timId) ?? null : null),
    [timId, masterTim]
  );

  const taskBukti = useMemo(
    () => (tugas ? buktiDukung.filter((b) => b.tugas_id === tugas.id) : []),
    [buktiDukung, tugas]
  );
  const taskSesi = useMemo(
    () =>
      tugas
        ? sesiKerja
            .filter((s) => s.tugas_id === tugas.id)
            .sort((a, b) => new Date(b.waktu_mulai).getTime() - new Date(a.waktu_mulai).getTime())
        : [],
    [sesiKerja, tugas]
  );
  const taskLogs = useMemo(
    () =>
      tugas
        ? logStatus
            .filter((l) => l.tugas_id === tugas.id)
            .sort((a, b) => new Date(b.berubah_at).getTime() - new Date(a.berubah_at).getTime())
        : [],
    [logStatus, tugas]
  );

  const metrik = useMemo(() => {
    if (!tugas) return null;
    return calculateTargetKinerja({
      tugas,
      targetHariKerjaRhk: linkedSkp?.target_hari_kerja ?? 3,
      logStatus,
      holidayDates: holidayDateSet,
      jamKerjaMulai: currentUser?.jam_kerja_mulai ?? '07:30',
      jamKerjaSelesai: currentUser?.jam_kerja_selesai ?? '16:00',
      jamKerjaJumatMulai: currentUser?.jam_kerja_jumat_mulai ?? '07:30',
      jamKerjaJumatSelesai: currentUser?.jam_kerja_jumat_selesai ?? '16:30',
    });
  }, [tugas, linkedSkp, logStatus, holidayDateSet, currentUser]);

  if (!tugas || !metrik) return null;

  const running = isTaskRunning(tugas.id);
  const folderPath = buildOneDriveFolderPath({
    kategori,
    kodeRhk: linkedSkp?.kode_rhk,
    namaTim: linkedTim?.nama_tim,
    tanggal: tugas.tanggal_masuk,
    judulTugas: judul || tugas.judul_pekerjaan,
  });
  const previewName = buildStandardFileName({
    kodeRhk: linkedSkp?.kode_rhk,
    kodeTim: linkedTim?.nama_tim,
    judulTugas: judul || tugas.judul_pekerjaan,
    tanggal: new Date(),
    namaFileAsli: 'dokumen-bukti.pdf',
    existingNames: taskBukti.map((b) => b.nama_file_standar),
  });

  const handleSaveDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kategori === 'SKP Utama' && !skpId) {
      pushToast('Pilih RHK untuk tugas kategori SKP Utama.', 'warning');
      return;
    }
    await saveTugas({
      id: tugas.id,
      judul_pekerjaan: judul,
      deskripsi,
      sumber_tugas: sumber,
      asal_disposisi: sumber === 'Disposisi' ? asalDisposisi || null : null,
      nomor_surat: sumber === 'Disposisi' ? nomorSurat || null : null,
      tanggal_surat: sumber === 'Disposisi' ? tanggalSurat || null : null,
      kategori,
      skp_id: skpId || null,
      tim_id: timId || null,
      target_hari_kerja_override: targetOverride ? Number(targetOverride) : null,
      progress_persen: progress,
    });
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const existing = taskBukti.map((b) => b.nama_file_standar);
    const list = Array.from(files);
    try {
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        const standardName = buildStandardFileName({
          kodeRhk: linkedSkp?.kode_rhk,
          kodeTim: linkedTim?.nama_tim,
          judulTugas: judul || tugas.judul_pekerjaan,
          tanggal: new Date(),
          namaFileAsli: f.name,
          existingNames: existing,
        });
        existing.push(standardName);

        if (isMsalConfigured && oneDriveAccount) {
          setUploadPct(Math.round((i / list.length) * 100));
          const res = await uploadToOneDrive({
            folderPath,
            fileName: standardName,
            file: f,
            mimeType: f.type,
            onProgress: (p) => setUploadPct(Math.round(((i + p / 100) / list.length) * 100)),
          });
          await addBuktiDukung({
            tugas_id: tugas.id,
            sumber: 'onedrive_upload',
            nama_file_asli: f.name,
            nama_file_standar: standardName,
            ukuran_bytes: res.size,
            mime_type: res.mimeType,
            onedrive_item_id: res.itemId,
            onedrive_path: res.onedrivePath,
            web_url: res.webUrl,
          });
        } else {
          await addBuktiDukung({
            tugas_id: tugas.id,
            sumber: 'onedrive_upload',
            nama_file_asli: f.name,
            nama_file_standar: standardName,
            ukuran_bytes: f.size,
            mime_type: f.type || 'application/octet-stream',
            onedrive_item_id: null,
            onedrive_path: folderPath,
            web_url: `https://onedrive.live.com/?preview=${encodeURIComponent(standardName)}`,
          });
        }
      }
      pushToast(`${list.length} file bukti dukung berhasil ditambahkan.`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Gagal mengunggah file.', 'error');
    } finally {
      setUploadPct(null);
    }
  };

  const handleAddManualLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = safeExternalUrl(manualLinkUrl);
    if (!safeUrl) {
      pushToast('Masukkan tautan https:// yang valid.', 'warning');
      return;
    }
    const baseName = manualLinkName.trim() || 'tautan-onedrive.pdf';
    const standardName = buildStandardFileName({
      kodeRhk: linkedSkp?.kode_rhk,
      kodeTim: linkedTim?.nama_tim,
      judulTugas: judul || tugas.judul_pekerjaan,
      tanggal: new Date(),
      namaFileAsli: baseName,
      existingNames: taskBukti.map((b) => b.nama_file_standar),
    });
    await addBuktiDukung({
      tugas_id: tugas.id,
      sumber: 'manual_link',
      nama_file_asli: baseName,
      nama_file_standar: standardName,
      ukuran_bytes: 0,
      mime_type: 'text/uri-list',
      onedrive_item_id: null,
      onedrive_path: folderPath,
      web_url: safeUrl,
    });
    setManualLinkUrl('');
    setManualLinkName('');
    pushToast('Tautan bukti dukung disimpan.');
  };

  const handleAddManualSesi = async (e: React.FormEvent) => {
    e.preventDefault();
    const sIso = new Date(`${sesiDate}T${sesiStart}:00`).toISOString();
    const eIso = new Date(`${sesiDate}T${sesiEnd}:00`).toISOString();
    if (new Date(eIso) <= new Date(sIso)) {
      pushToast('Jam selesai harus lebih akhir dari jam mulai.', 'warning');
      return;
    }
    await saveManualSesi({
      tugas_id: tugas.id,
      waktu_mulai: sIso,
      waktu_selesai: eIso,
      catatan_sesi: sesiNote,
      is_manual_edit: true,
    });
    setSesiNote('');
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex justify-end bg-black/40 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) openTugasDrawer(null);
      }}
    >
      <aside
        aria-label="Detail tugas"
        className="flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="font-mono font-medium text-emerald-700 dark:text-emerald-400">
                {linkedSkp?.kode_rhk || (linkedTim ? 'TIM' : 'NONRHK')}
              </span>
              <span aria-hidden="true">·</span>
              <span>Masuk {formatTanggalID(tugas.tanggal_masuk)}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Total {formatDurasiMenit(tugas.total_menit_kerja)}</span>
            </div>
            <h2 className="mt-1 text-base font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
              {tugas.judul_pekerjaan}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => openTugasDrawer(null)}
            aria-label="Tutup panel detail tugas"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-zinc-50/70 px-5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/50">
          {running ? (
            <button
              type="button"
              onClick={() => pauseTimer(tugas.id)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              <Pause className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">{formatStopwatch(elapsedSeconds)}</span>
              <span>Jeda</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startTimer(tugas.id)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800"
            >
              <Play className="h-3.5 w-3.5" />
              Mulai Timer
            </button>
          )}
          <button
            type="button"
            onClick={() => openLogModal(tugas.id)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <NotebookPen className="h-3.5 w-3.5" />
            Catat Log
          </button>
          <button
            type="button"
            onClick={() => toggleFokusHariIni(tugas.id)}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
              tugas.fokus_hari_ini
                ? 'border-emerald-700/30 bg-emerald-700/10 text-emerald-800 dark:border-emerald-500/30 dark:text-emerald-300'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${tugas.fokus_hari_ini ? 'fill-current' : ''}`} />
            {tugas.fokus_hari_ini ? 'Fokus Hari Ini' : 'Jadikan Fokus'}
          </button>
          <select
            aria-label="Ubah status tugas"
            value={tugas.status}
            onChange={(e) => changeTugasStatus(tugas.id, e.target.value as StatusTugas)}
            className="ml-auto rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            {STATUS_TUGAS_LIST.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-zinc-200 px-5 dark:border-zinc-800">
          {(
            [
              { id: 'detail', label: 'Detail & Bukti' },
              { id: 'sesi', label: `Riwayat Sesi (${taskSesi.length})` },
              { id: 'linimasa', label: 'Target Kinerja & Linimasa' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`border-b-2 px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'border-emerald-700 text-emerald-700 dark:border-emerald-500 dark:text-emerald-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {tab === 'detail' && (
            <>
              <form onSubmit={handleSaveDetail} className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Judul Pekerjaan
                  </label>
                  <input
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    required
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-emerald-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Deskripsi
                  </label>
                  <textarea
                    rows={3}
                    value={deskripsi}
                    onChange={(e) => setDeskripsi(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-emerald-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Sumber Tugas
                    </label>
                    <select
                      value={sumber}
                      onChange={(e) => setSumber(e.target.value as SumberTugas)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    >
                      {SUMBER_TUGAS_LIST.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Kategori
                    </label>
                    <select
                      value={kategori}
                      onChange={(e) => setKategori(e.target.value as KategoriTugas)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    >
                      {KATEGORI_TUGAS_LIST.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Conditional Disposisi fields */}
                {sumber === 'Disposisi' && (
                  <div className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 sm:grid-cols-2 dark:border-zinc-800 dark:bg-zinc-950/50">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Asal Disposisi
                      </label>
                      <input
                        value={asalDisposisi}
                        onChange={(e) => setAsalDisposisi(e.target.value)}
                        placeholder="Mis. Kepala Biro Hukum"
                        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Nomor Surat
                      </label>
                      <input
                        value={nomorSurat}
                        onChange={(e) => setNomorSurat(e.target.value)}
                        placeholder="ND-412/BHK/XII/2026"
                        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Tanggal Surat
                      </label>
                      <input
                        type="date"
                        value={tanggalSurat}
                        onChange={(e) => setTanggalSurat(e.target.value)}
                        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Tautan RHK {kategori === 'SKP Utama' && '*'}
                    </label>
                    <select
                      value={skpId}
                      onChange={(e) => setSkpId(e.target.value)}
                      required={kategori === 'SKP Utama'}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    >
                      <option value="">-- Tanpa RHK --</option>
                      {masterSkp.map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.tahun}] {s.kode_rhk} — {s.nama_rhk}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Tim Kerja (Opsional)
                    </label>
                    <select
                      value={timId}
                      onChange={(e) => setTimId(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    >
                      <option value="">-- Tanpa Tim --</option>
                      {masterTim.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nama_tim}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Override Target (Hari Kerja)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={targetOverride}
                      onChange={(e) => setTargetOverride(e.target.value)}
                      placeholder={String(linkedSkp?.target_hari_kerja ?? 3)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Progres ({progress}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={progress}
                      onChange={(e) => setProgress(Number(e.target.value))}
                      className="mt-2.5 w-full accent-emerald-700"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => deleteTugas(tugas.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus Tugas
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                  >
                    Simpan Perubahan
                  </button>
                </div>
              </form>

              {/* OneDrive Evidence Upload */}
              <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Bukti Dukung OneDrive ({taskBukti.length})
                </h3>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 break-all">
                  Preview nama: {previewName}
                </p>
                <p className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500 break-all">
                  Folder: {folderPath}/
                </p>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleUploadFiles(e.dataTransfer.files);
                  }}
                  className={`mt-2.5 rounded-lg border border-dashed p-3.5 text-center transition-colors ${
                    isDragging
                      ? 'border-emerald-700 bg-emerald-700/5'
                      : 'border-zinc-300 bg-zinc-50/70 dark:border-zinc-700 dark:bg-zinc-950/40'
                  }`}
                >
                  <UploadCloud className="mx-auto h-5 w-5 text-zinc-400" />
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                    Seret file ke sini atau{' '}
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="font-medium text-emerald-700 underline dark:text-emerald-400"
                    >
                      pilih file
                    </button>
                  </p>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    onChange={(e) => handleUploadFiles(e.target.files)}
                    className="hidden"
                  />
                </div>

                {uploadPct !== null && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full bg-emerald-700 transition-all"
                      style={{ width: `${uploadPct}%` }}
                    />
                  </div>
                )}

                <form onSubmit={handleAddManualLink} className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    value={manualLinkName}
                    onChange={(e) => setManualLinkName(e.target.value)}
                    placeholder="Nama dokumen (mis. sk-final.pdf)"
                    className="flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  <input
                    value={manualLinkUrl}
                    onChange={(e) => setManualLinkUrl(e.target.value)}
                    placeholder="https://onedrive.live.com/..."
                    className="flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 whitespace-nowrap"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Tautkan
                  </button>
                </form>

                {taskBukti.length > 0 && (
                  <ul className="mt-3 divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                    {taskBukti.map((b) => {
                      const safeHref = safeExternalUrl(b.web_url);
                      return (
                        <li key={b.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                          <div className="min-w-0 flex items-start gap-2">
                            <FileUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                            <div className="min-w-0">
                              <p className="truncate font-mono text-zinc-900 dark:text-zinc-100">
                                {b.nama_file_standar}
                              </p>
                              <p className="text-[11px] text-zinc-500 tabular-nums">
                                {b.sumber === 'onedrive_upload' ? 'Unggah OneDrive' : 'Tautan Manual'}
                                {b.ukuran_bytes > 0 ? ` · ${formatBytes(b.ukuran_bytes)}` : ''} ·{' '}
                                {formatTanggalID(b.uploaded_at)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {safeHref && (
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Buka ${b.nama_file_standar}`}
                                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-emerald-700 dark:hover:bg-zinc-800"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteBuktiDukung(b.id)}
                              aria-label={`Hapus ${b.nama_file_standar}`}
                              className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}

          {tab === 'sesi' && (
            <div className="space-y-4">
              <form
                onSubmit={handleAddManualSesi}
                className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 space-y-3 dark:border-zinc-800 dark:bg-zinc-950/50"
              >
                <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Tambah Sesi Kerja Manual
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="date"
                    value={sesiDate}
                    onChange={(e) => setSesiDate(e.target.value)}
                    required
                    className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                  <input
                    type="time"
                    value={sesiStart}
                    onChange={(e) => setSesiStart(e.target.value)}
                    required
                    className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                  <input
                    type="time"
                    value={sesiEnd}
                    onChange={(e) => setSesiEnd(e.target.value)}
                    required
                    className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <input
                  value={sesiNote}
                  onChange={(e) => setSesiNote(e.target.value)}
                  placeholder="Catatan hasil pengerjaan sesi ini..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Simpan Sesi
                </button>
              </form>

              {taskSesi.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Belum ada sesi kerja tercatat untuk tugas ini.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                  {taskSesi.map((s) => (
                    <li key={s.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs">
                      <div>
                        <div className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                          {formatTanggalID(s.waktu_mulai)} · {formatJamID(s.waktu_mulai)}–
                          {s.waktu_selesai ? formatJamID(s.waktu_selesai) : 'Aktif'}
                          <span aria-hidden="true" className="mx-1.5 text-zinc-400">·</span>
                          <span className="font-mono text-emerald-700 dark:text-emerald-400">
                            {s.waktu_selesai
                              ? formatDurasiMenit(s.durasi_menit ?? 0)
                              : 'Sedang berjalan'}
                          </span>
                        </div>
                        {s.catatan_sesi && (
                          <p className="mt-1 text-zinc-600 dark:text-zinc-400">{s.catatan_sesi}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteSesi(s.id)}
                        aria-label="Hapus sesi kerja"
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === 'linimasa' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Durasi Kerja Saya</div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatAngkaID(metrik.durasi_kerja_internal_hari)} hr
                  </div>
                  <div className="text-[11px] text-zinc-500">Target {metrik.target_hari_kerja} hr</div>
                </div>
                <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Tunggu Eksternal</div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatAngkaID(metrik.waktu_tunggu_eksternal_hari)} hr
                  </div>
                  <div className="text-[11px] text-zinc-500">Di luar target saya</div>
                </div>
                <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Total Lead Time</div>
                  <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatAngkaID(metrik.total_lead_time_hari)} hr
                  </div>
                  <div className="text-[11px] text-zinc-500">{metrik.label_status}</div>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Linimasa Perubahan Status
                </h3>
                {taskLogs.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Belum ada riwayat perubahan status.
                  </p>
                ) : (
                  <ol className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                    {taskLogs.map((l) => (
                      <li key={l.id} className="px-3.5 py-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {l.status_lama ? `${l.status_lama} → ` : ''}
                            {l.status_baru}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 tabular-nums shrink-0">
                            <Clock className="h-3 w-3" />
                            {formatTanggalJamID(l.berubah_at)}
                          </span>
                        </div>
                        {l.catatan && (
                          <p className="mt-1 text-zinc-600 dark:text-zinc-400">{l.catatan}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
