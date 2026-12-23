import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { MasterTim, StatusTim } from '../types/kinerja';
import { useKinerja } from '../store/useKinerjaStore';
import { formatTanggalID } from '../lib/dateUtils';

export const MasterTimPage: React.FC = () => {
  const { masterTim, tugasAktif, saveMasterTim, deleteMasterTim, openTugasDrawer } = useKinerja();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [namaTim, setNamaTim] = useState('');
  const [nomorSk, setNomorSk] = useState('');
  const [peran, setPeran] = useState('Anggota');
  const [deskripsiTugas, setDeskripsiTugas] = useState('');
  const [periodeMulai, setPeriodeMulai] = useState('');
  const [periodeSelesai, setPeriodeSelesai] = useState('');
  const [status, setStatus] = useState<StatusTim>('Aktif');

  const openNew = () => {
    setEditingId(null);
    setNamaTim('');
    setNomorSk('');
    setPeran('Anggota');
    setDeskripsiTugas('');
    setPeriodeMulai('');
    setPeriodeSelesai('');
    setStatus('Aktif');
    setShowForm(true);
  };

  const openEdit = (t: MasterTim) => {
    setEditingId(t.id);
    setNamaTim(t.nama_tim);
    setNomorSk(t.nomor_sk);
    setPeran(t.peran);
    setDeskripsiTugas(t.deskripsi_tugas);
    setPeriodeMulai(t.periode_mulai ?? '');
    setPeriodeSelesai(t.periode_selesai ?? '');
    setStatus(t.status);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveMasterTim({
      id: editingId ?? undefined,
      nama_tim: namaTim.trim(),
      nomor_sk: nomorSk.trim(),
      peran: peran.trim() || 'Anggota',
      deskripsi_tugas: deskripsiTugas.trim(),
      periode_mulai: periodeMulai || null,
      periode_selesai: periodeSelesai || null,
      status,
    });
    setShowForm(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Daftar keanggotaan tim kerja &amp; kepanitiaan beserta uraian tugas resmi sesuai SK.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah Tim
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {masterTim.map((tim) => {
          const linkedTasks = tugasAktif.filter((t) => t.tim_id === tim.id);
          return (
            <article
              key={tim.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-mono font-medium text-emerald-700 dark:text-emerald-400">
                      {tim.peran}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{tim.nomor_sk || 'Tanpa nomor SK'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tim.status}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    {tim.nama_tim}
                  </h3>
                  {(tim.periode_mulai || tim.periode_selesai) && (
                    <p className="mt-0.5 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      Periode: {formatTanggalID(tim.periode_mulai)} s.d.{' '}
                      {formatTanggalID(tim.periode_selesai)}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(tim)}
                    aria-label={`Edit ${tim.nama_tim}`}
                    className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteMasterTim(tim.id)}
                    aria-label={`Hapus ${tim.nama_tim}`}
                    className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Deskripsi Tugas
                </p>
                <p className="mt-1 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {tim.deskripsi_tugas}
                </p>
              </div>

              <div className="border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Tugas Tertaut ({linkedTasks.length})
                </p>
                {linkedTasks.length === 0 ? (
                  <p className="mt-1 text-xs text-zinc-400">Belum ada tugas yang ditautkan.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1">
                    {linkedTasks.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => openTugasDrawer(t.id)}
                          className="truncate text-left text-emerald-700 hover:underline dark:text-emerald-400"
                        >
                          {t.judul_pekerjaan}
                        </button>
                        <span className="shrink-0 text-zinc-500">{t.status}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {editingId ? 'Edit Tim Kerja' : 'Tambah Tim Kerja'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Tutup modal tim kerja"
                className="rounded p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Nama Tim / Kepanitiaan *
                </label>
                <input
                  value={namaTim}
                  onChange={(e) => setNamaTim(e.target.value)}
                  required
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Nomor SK
                  </label>
                  <input
                    value={nomorSk}
                    onChange={(e) => setNomorSk(e.target.value)}
                    placeholder="SK-142/BHK/2026"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Peran Anda
                  </label>
                  <input
                    list="peran-tim-list"
                    value={peran}
                    onChange={(e) => setPeran(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                  <datalist id="peran-tim-list">
                    <option value="Ketua" />
                    <option value="Sekretaris" />
                    <option value="Notulis" />
                    <option value="Anggota" />
                  </datalist>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Deskripsi Tugas *
                </label>
                <textarea
                  rows={3}
                  value={deskripsiTugas}
                  onChange={(e) => setDeskripsiTugas(e.target.value)}
                  required
                  placeholder="Jelaskan tugas dan tanggung jawab Anda dalam tim atau kepanitiaan ini..."
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Mulai
                  </label>
                  <input
                    type="date"
                    value={periodeMulai}
                    onChange={(e) => setPeriodeMulai(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Selesai
                  </label>
                  <input
                    type="date"
                    value={periodeSelesai}
                    onChange={(e) => setPeriodeSelesai(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StatusTim)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium dark:border-zinc-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                >
                  Simpan Tim
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
