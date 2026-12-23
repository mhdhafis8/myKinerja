import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FileUp,
  Pause,
  Play,
  Square,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useKinerja } from '../store/useKinerjaStore';
import { useActiveTimer } from '../hooks/useActiveTimer';
import {
  buildOneDriveFolderPath,
  buildStandardFileName,
} from '../lib/fileNaming';
import { formatBytes, formatStopwatch, toISODateLocal } from '../lib/dateUtils';
import { isMsalConfigured, uploadToOneDrive } from '../lib/onedrive';

interface PendingFile {
  file: File;
  standardName: string;
}

export const LogAktivitasModal: React.FC = () => {
  const {
    logModal,
    closeLogModal,
    tugasAktif,
    masterSkp,
    masterTim,
    buktiDukung,
    saveManualSesi,
    addBuktiDukung,
    oneDriveAccount,
    pushToast,
  } = useKinerja();

  const {
    activeSession,
    elapsedSeconds,
    isTaskRunning,
    startTimer,
    pauseTimer,
    completeTask,
  } = useActiveTimer();

  const [selectedTugasId, setSelectedTugasId] = useState<string>('');
  const [tanggal, setTanggal] = useState<string>(() => toISODateLocal(new Date()));
  const [jamMulai, setJamMulai] = useState<string>('08:30');
  const [jamSelesai, setJamSelesai] = useState<string>('09:30');
  const [catatan, setCatatan] = useState<string>('');
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!logModal.open) return;
    const defaultTaskId =
      logModal.tugasId ||
      activeSession?.tugas_id ||
      tugasAktif.find((t) => t.status !== 'Selesai')?.id ||
      tugasAktif[0]?.id ||
      '';
    setSelectedTugasId(defaultTaskId);
    const now = new Date();
    setTanggal(toISODateLocal(now));
    const endH = String(now.getHours()).padStart(2, '0');
    const endM = String(now.getMinutes()).padStart(2, '0');
    const startDate = new Date(now.getTime() - 45 * 60000);
    setJamMulai(`${String(startDate.getHours()).padStart(2, '0')}:${String(startDate.getMinutes()).padStart(2, '0')}`);
    setJamSelesai(`${endH}:${endM}`);
    setCatatan('');
    setPendingFiles([]);
    setUploadProgress(null);
  }, [logModal.open, logModal.tugasId, activeSession?.tugas_id, tugasAktif]);

  const selectedTugas = useMemo(
    () => tugasAktif.find((t) => t.id === selectedTugasId) ?? null,
    [tugasAktif, selectedTugasId]
  );
  const linkedSkp = useMemo(
    () =>
      selectedTugas?.skp_id
        ? masterSkp.find((s) => s.id === selectedTugas.skp_id) ?? null
        : null,
    [selectedTugas, masterSkp]
  );
  const linkedTim = useMemo(
    () =>
      selectedTugas?.tim_id
        ? masterTim.find((t) => t.id === selectedTugas.tim_id) ?? null
        : null,
    [selectedTugas, masterTim]
  );

  const existingNames = useMemo(
    () => [
      ...buktiDukung
        .filter((b) => b.tugas_id === selectedTugasId)
        .map((b) => b.nama_file_standar),
      ...pendingFiles.map((p) => p.standardName),
    ],
    [buktiDukung, selectedTugasId, pendingFiles]
  );

  const folderPath = useMemo(() => {
    if (!selectedTugas) return 'KinerjaASN/Umum';
    return buildOneDriveFolderPath({
      kategori: selectedTugas.kategori,
      kodeRhk: linkedSkp?.kode_rhk,
      namaTim: linkedTim?.nama_tim,
      tanggal: selectedTugas.tanggal_masuk,
      judulTugas: selectedTugas.judul_pekerjaan,
    });
  }, [selectedTugas, linkedSkp, linkedTim]);

  const previewSampleName = useMemo(() => {
    if (!selectedTugas) return 'NONRHK_Judul-Tugas_2026-12-23.pdf';
    return buildStandardFileName({
      kodeRhk: linkedSkp?.kode_rhk,
      kodeTim: linkedTim?.nama_tim,
      judulTugas: selectedTugas.judul_pekerjaan,
      tanggal,
      namaFileAsli: pendingFiles[0]?.file.name || 'bukti-dukung.pdf',
      existingNames: buktiDukung
        .filter((b) => b.tugas_id === selectedTugasId)
        .map((b) => b.nama_file_standar),
    });
  }, [selectedTugas, linkedSkp, linkedTim, tanggal, pendingFiles, buktiDukung, selectedTugasId]);

  const runningThisTask = selectedTugas ? isTaskRunning(selectedTugas.id) : false;

  if (!logModal.open) return null;

  const appendFiles = (fileList: FileList | null) => {
    if (!fileList || !selectedTugas) return;
    const accumulated = [
      ...buktiDukung
        .filter((b) => b.tugas_id === selectedTugasId)
        .map((b) => b.nama_file_standar),
      ...pendingFiles.map((p) => p.standardName),
    ];
    const additions: PendingFile[] = [];
    for (const file of Array.from(fileList)) {
      const standardName = buildStandardFileName({
        kodeRhk: linkedSkp?.kode_rhk,
        kodeTim: linkedTim?.nama_tim,
        judulTugas: selectedTugas.judul_pekerjaan,
        tanggal,
        namaFileAsli: file.name,
        existingNames: accumulated,
      });
      accumulated.push(standardName);
      additions.push({ file, standardName });
    }
    setPendingFiles((prev) => [...prev, ...additions]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTugas) {
      pushToast('Pilih tugas atau dokumen terkait terlebih dahulu.', 'warning');
      return;
    }
    const startIso = new Date(`${tanggal}T${jamMulai}:00`).toISOString();
    const endIso = new Date(`${tanggal}T${jamSelesai}:00`).toISOString();
    if (new Date(endIso) <= new Date(startIso)) {
      pushToast('Jam selesai harus lebih akhir dari jam mulai.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const savedSesi = await saveManualSesi({
        tugas_id: selectedTugas.id,
        waktu_mulai: startIso,
        waktu_selesai: endIso,
        catatan_sesi: catatan || `Aktivitas pada ${selectedTugas.judul_pekerjaan}`,
        is_manual_edit: true,
      });

      for (let i = 0; i < pendingFiles.length; i++) {
        const pf = pendingFiles[i];
        if (isMsalConfigured && oneDriveAccount) {
          setUploadProgress(Math.round(((i) / pendingFiles.length) * 100));
          const res = await uploadToOneDrive({
            folderPath,
            fileName: pf.standardName,
            file: pf.file,
            mimeType: pf.file.type,
            onProgress: (pct) => {
              const overall = Math.round(((i + pct / 100) / pendingFiles.length) * 100);
              setUploadProgress(overall);
            },
          });
          await addBuktiDukung({
            tugas_id: selectedTugas.id,
            sesi_id: savedSesi.id,
            sumber: 'onedrive_upload',
            nama_file_asli: pf.file.name,
            nama_file_standar: pf.standardName,
            ukuran_bytes: res.size,
            mime_type: res.mimeType,
            onedrive_item_id: res.itemId,
            onedrive_path: res.onedrivePath,
            web_url: res.webUrl,
          });
        } else {
          // Mode Pratinjau Lokal (OneDrive belum terhubung)
          await addBuktiDukung({
            tugas_id: selectedTugas.id,
            sesi_id: savedSesi.id,
            sumber: 'onedrive_upload',
            nama_file_asli: pf.file.name,
            nama_file_standar: pf.standardName,
            ukuran_bytes: pf.file.size,
            mime_type: pf.file.type || 'application/octet-stream',
            onedrive_item_id: null,
            onedrive_path: folderPath,
            web_url: `https://onedrive.live.com/?preview=${encodeURIComponent(pf.standardName)}`,
          });
        }
      }

      if (pendingFiles.length > 0) {
        pushToast(
          `${pendingFiles.length} file bukti dukung dicatat dengan penamaan standar OneDrive.`
        );
      }
      closeLogModal();
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Gagal menyimpan log aktivitas.',
        'error'
      );
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeLogModal();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-log-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900 sm:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <div>
            <h2
              id="modal-log-title"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Catat Log Aktivitas Pekerjaan
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Otomatis terhubung dengan tugas, RHK, timer sesi kerja, dan bukti dukung OneDrive.
            </p>
          </div>
          <button
            type="button"
            onClick={closeLogModal}
            aria-label="Tutup modal catat log"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          {/* Auto-fill Tugas & RHK */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="log-tugas"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Tugas / Dokumen Terkait
              </label>
              <select
                id="log-tugas"
                value={selectedTugasId}
                onChange={(e) => {
                  setSelectedTugasId(e.target.value);
                  setPendingFiles([]);
                }}
                required
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                <option value="">-- Pilih Tugas --</option>
                {tugasAktif.map((t) => {
                  const skp = masterSkp.find((s) => s.id === t.skp_id);
                  return (
                    <option key={t.id} value={t.id}>
                      {skp ? `[${skp.tahun} ${skp.kode_rhk}] ` : ''}{t.judul_pekerjaan}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="sm:col-span-2">
              <span className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                RHK / Tim Tertaut (Otomatis)
              </span>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-200">
                {linkedSkp ? (
                  <span>
                    <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                      {linkedSkp.kode_rhk}
                    </strong>{' '}
                    — {linkedSkp.nama_rhk}
                  </span>
                ) : linkedTim ? (
                  <span>Tim Kerja: {linkedTim.nama_tim}</span>
                ) : (
                  <span className="text-zinc-500">Tanpa tautan RHK (NONRHK)</span>
                )}
              </div>
            </div>
          </div>

          {/* Synchronized Timer Panel */}
          {selectedTugas && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
              <div>
                <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Timer Sesi Terhubung
                </div>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {runningThisTask ? formatStopwatch(elapsedSeconds) : '00:00:00'}
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      runningThisTask
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {runningThisTask ? 'Aktif berjalan' : 'Dijeda / Siap dimulai'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {runningThisTask ? (
                  <>
                    <button
                      type="button"
                      onClick={() => pauseTimer(selectedTugas.id, catatan || undefined)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      Jeda
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        completeTask(selectedTugas.id, catatan || undefined);
                        closeLogModal();
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800"
                    >
                      <Square className="h-3 w-3" />
                      Berhenti &amp; Selesai
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => startTimer(selectedTugas.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Mulai Timer
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Waktu & Catatan Sesi */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="log-tanggal"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Tanggal
              </label>
              <input
                id="log-tanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                required
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums text-zinc-900 focus:border-emerald-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="log-mulai"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Jam Mulai (24j)
              </label>
              <input
                id="log-mulai"
                type="time"
                value={jamMulai}
                onChange={(e) => setJamMulai(e.target.value)}
                required
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums text-zinc-900 focus:border-emerald-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="log-selesai"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Jam Selesai (24j)
              </label>
              <input
                id="log-selesai"
                type="time"
                value={jamSelesai}
                onChange={(e) => setJamSelesai(e.target.value)}
                required
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums text-zinc-900 focus:border-emerald-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="log-catatan"
              className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Uraian Aktivitas / Hasil Kerja
            </label>
            <textarea
              id="log-catatan"
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Contoh: Memeriksa dasar hukum, menyelaraskan konsiderans menimbang, dan menyusun catatan perbaikan draf SK..."
              required
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          {/* Drag & Drop File Upload with OneDrive Standardized Preview */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Unggah Bukti Dukung (OneDrive Standar)
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">
                {oneDriveAccount ? 'OneDrive Terhubung' : 'Pratinjau Penamaan Lokal'}
              </span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                appendFiles(e.dataTransfer.files);
              }}
              className={`rounded-lg border border-dashed p-4 text-center transition-colors ${
                isDragging
                  ? 'border-emerald-700 bg-emerald-700/5 dark:border-emerald-500'
                  : 'border-zinc-300 bg-zinc-50/70 dark:border-zinc-700 dark:bg-zinc-950/40'
              }`}
            >
              <UploadCloud className="mx-auto h-6 w-6 text-zinc-400" />
              <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                Seret &amp; lepas file di sini, atau{' '}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="font-medium text-emerald-700 underline hover:text-emerald-800 dark:text-emerald-400"
                >
                  pilih file dari perangkat
                </button>
              </p>
              <p className="mt-1.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 break-all">
                Preview: {previewSampleName}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-zinc-400 dark:text-zinc-500 break-all">
                Folder: {folderPath}/
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={(e) => appendFiles(e.target.files)}
                className="hidden"
              />
            </div>

            {pendingFiles.length > 0 && (
              <ul className="mt-2.5 divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {pendingFiles.map((pf, idx) => (
                  <li
                    key={`${pf.standardName}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <FileUp className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                      <div className="min-w-0">
                        <p className="truncate font-mono text-zinc-900 dark:text-zinc-100">
                          {pf.standardName}
                        </p>
                        <p className="text-[11px] text-zinc-500 tabular-nums">
                          Asli: {pf.file.name} · {formatBytes(pf.file.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Hapus ${pf.standardName}`}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {uploadProgress !== null && (
              <div className="mt-2">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className="h-full bg-emerald-700 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                  Mengunggah ke OneDrive… {uploadProgress}%
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
            <button
              type="button"
              onClick={closeLogModal}
              className="rounded-lg border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !selectedTugas}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              {saving ? 'Menyimpan…' : 'Simpan Log Aktivitas'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
