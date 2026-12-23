import React, { useState } from 'react';
import { Lock, Plus, Trash2, Upload } from 'lucide-react';
import type { UserRole } from '../types/kinerja';
import { useKinerja } from '../store/useKinerjaStore';
import { formatTanggalID } from '../lib/dateUtils';

export const AdminPage: React.FC = () => {
  const {
    currentUser,
    profilesForAdmin,
    hariLibur,
    adminUpdateProfile,
    addHariLibur,
    deleteHariLibur,
    importHariLibur,
    pushToast,
  } = useKinerja();

  const [tab, setTab] = useState<'pengguna' | 'libur'>('pengguna');
  const [tanggal, setTanggal] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [importText, setImportText] = useState('');

  if (currentUser?.role !== 'admin') {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
        <Lock className="mx-auto h-6 w-6 text-zinc-400" />
        <h2 className="mt-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Akses Dibatasi
        </h2>
        <p className="mt-1 text-xs text-zinc-500">
          Halaman Panel Admin hanya dapat diakses oleh akun dengan peran Admin.
        </p>
      </div>
    );
  }

  const handleImport = async () => {
    const raw = importText.trim();
    if (!raw) return;
    try {
      if (raw.startsWith('[') || raw.startsWith('{')) {
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        await importHariLibur(list);
      } else {
        // CSV format: YYYY-MM-DD,Keterangan
        const rows = raw
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const [tgl, ...rest] = line.split(/[,;]/);
            return { tanggal: (tgl ?? '').trim(), keterangan: rest.join(',').trim() };
          });
        await importHariLibur(rows);
      }
      setImportText('');
    } catch {
      pushToast('Format impor tidak valid. Gunakan CSV (YYYY-MM-DD,Keterangan) atau JSON.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-emerald-700/20 bg-emerald-50/60 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-500/25 dark:bg-emerald-950/30 dark:text-emerald-200">
        Privasi Ketat Aktif: Panel Admin hanya mengelola status akun dan kalender hari libur global. Admin <strong>tidak memiliki akses</strong> ke RHK, tugas, timer, bukti dukung, maupun riwayat absensi milik pegawai lain (ditegakkan pada otorisasi server PHP/MySQL).
      </div>

      <div className="flex items-center gap-1 rounded-lg bg-zinc-200/70 p-1 w-fit dark:bg-zinc-800">
        <button
          type="button"
          onClick={() => setTab('pengguna')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
            tab === 'pengguna'
              ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
              : 'text-zinc-600 dark:text-zinc-400'
          }`}
        >
          Pengguna ({profilesForAdmin.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('libur')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
            tab === 'libur'
              ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
              : 'text-zinc-600 dark:text-zinc-400'
          }`}
        >
          Hari Libur Nasional ({hariLibur.length})
        </button>
      </div>

      {tab === 'pengguna' ? (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-2.5">Nama &amp; Email</th>
                <th className="px-4 py-2.5">NIP / Jabatan</th>
                <th className="px-4 py-2.5">Tanggal Daftar</th>
                <th className="px-4 py-2.5">Peran</th>
                <th className="px-4 py-2.5 text-right">Status Akun</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {profilesForAdmin.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">
                      {p.nama_lengkap}
                    </div>
                    <div className="text-[11px] text-zinc-500">{p.email}</div>
                  </td>
                  <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                    <div className="tabular-nums">{p.nip || '-'}</div>
                    <div className="text-[11px] text-zinc-500">{p.jabatan || '-'}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-zinc-500 whitespace-nowrap">
                    {formatTanggalID(p.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Ubah peran ${p.nama_lengkap}`}
                      value={p.role}
                      disabled={p.id === currentUser.id}
                      onChange={(e) =>
                        adminUpdateProfile(p.id, { role: e.target.value as UserRole })
                      }
                      className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-950 disabled:opacity-60"
                    >
                      <option value="admin">Admin</option>
                      <option value="user">User</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={p.id === currentUser.id}
                      onClick={() => adminUpdateProfile(p.id, { is_active: !p.is_active })}
                      className={`rounded-lg border px-3 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                        p.is_active
                          ? 'border-emerald-700/25 bg-emerald-700/10 text-emerald-800 dark:text-emerald-300'
                          : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                      }`}
                    >
                      {p.is_active ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await addHariLibur(tanggal, keterangan);
              setTanggal('');
              setKeterangan('');
            }}
            className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-4 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              required
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
            />
            <input
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              required
              placeholder="Keterangan libur / cuti bersama"
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Libur
            </button>
          </form>

          <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Impor Massal CSV / JSON
            </h3>
            <textarea
              rows={3}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={`2026-12-24,Cuti Bersama Natal\n2027-01-01,Tahun Baru Masehi`}
              className="w-full rounded-lg border border-zinc-300 bg-white p-2.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleImport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                <Upload className="h-3.5 w-3.5" />
                Impor Tanggal
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Keterangan</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {hariLibur.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2.5 font-mono tabular-nums whitespace-nowrap">
                      {formatTanggalID(h.tanggal)}
                    </td>
                    <td className="px-4 py-2.5">{h.keterangan}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => deleteHariLibur(h.id)}
                        aria-label={`Hapus ${h.keterangan}`}
                        className="rounded p-1 text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
