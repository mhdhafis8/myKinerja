import React, { useState } from 'react';
import { Lock, Pencil, Plus, Trash2, Upload, UserPlus, X } from 'lucide-react';
import type { Profile, UserRole } from '../types/kinerja';
import { useKinerja } from '../store/useKinerjaStore';
import { formatTanggalID } from '../lib/dateUtils';

export const AdminPage: React.FC = () => {
  const {
    currentUser,
    profilesForAdmin,
    hariLibur,
    adminCreateUser,
    adminUpdateProfile,
    adminDeleteUser,
    addHariLibur,
    deleteHariLibur,
    importHariLibur,
    pushToast,
  } = useKinerja();

  const [tab, setTab] = useState<'pengguna' | 'libur'>('pengguna');
  const [tanggal, setTanggal] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [importText, setImportText] = useState('');

  // Account Create/Edit modal state
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [uNama, setUNama] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uNip, setUNip] = useState('');
  const [uJabatan, setUJabatan] = useState('');
  const [uRole, setURole] = useState<UserRole>('user');
  const [uActive, setUActive] = useState(true);
  const [uError, setUError] = useState('');
  const [uSaving, setUSaving] = useState(false);

  // Delete confirmation modal
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<Profile | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  const openCreateUser = () => {
    setEditingUser(null);
    setUNama('');
    setUEmail('');
    setUPassword('');
    setUNip('');
    setUJabatan('');
    setURole('user');
    setUActive(true);
    setUError('');
    setShowUserModal(true);
  };

  const openEditUser = (profile: Profile) => {
    setEditingUser(profile);
    setUNama(profile.nama_lengkap);
    setUEmail(profile.email);
    setUPassword('');
    setUNip(profile.nip ?? '');
    setUJabatan(profile.jabatan ?? '');
    setURole(profile.role);
    setUActive(profile.is_active);
    setUError('');
    setShowUserModal(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUError('');
    setUSaving(true);
    try {
      if (editingUser) {
        const res = await adminUpdateProfile(editingUser.id, {
          nama_lengkap: uNama.trim(),
          email: uEmail.trim().toLowerCase(),
          nip: uNip.trim() || null,
          jabatan: uJabatan.trim() || null,
          role: editingUser.id === currentUser.id ? editingUser.role : uRole,
          is_active: editingUser.id === currentUser.id ? editingUser.is_active : uActive,
          ...(uPassword.trim() ? { password: uPassword.trim() } : {}),
        });
        if (!res.ok) {
          setUError(res.error || 'Gagal memperbarui akun.');
          return;
        }
      } else {
        const res = await adminCreateUser({
          nama_lengkap: uNama.trim(),
          email: uEmail.trim().toLowerCase(),
          password: uPassword,
          nip: uNip.trim(),
          jabatan: uJabatan.trim(),
          role: uRole,
          is_active: uActive,
        });
        if (!res.ok) {
          setUError(res.error || 'Gagal menambahkan akun.');
          return;
        }
      }
      setShowUserModal(false);
    } finally {
      setUSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteUser) return;
    setDeleting(true);
    try {
      const res = await adminDeleteUser(confirmDeleteUser.id);
      if (res.ok) setConfirmDeleteUser(null);
    } finally {
      setDeleting(false);
    }
  };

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

      <div className="flex flex-wrap items-center justify-between gap-3">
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

        {tab === 'pengguna' && (
          <button
            type="button"
            onClick={openCreateUser}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Tambah Akun
          </button>
        )}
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
                <th className="px-4 py-2.5">Status Akun</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {profilesForAdmin.map((p) => {
                const isSelf = p.id === currentUser.id;
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100">
                        {p.nama_lengkap}
                        {isSelf && (
                          <span className="ml-1.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                            (Anda)
                          </span>
                        )}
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
                        disabled={isSelf}
                        onChange={(e) =>
                          adminUpdateProfile(p.id, { role: e.target.value as UserRole })
                        }
                        className="rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-950 disabled:opacity-60"
                      >
                        <option value="admin">Admin</option>
                        <option value="user">User</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => adminUpdateProfile(p.id, { is_active: !p.is_active })}
                        title={
                          isSelf
                            ? 'Tidak dapat menonaktifkan akun sendiri'
                            : p.is_active
                            ? 'Klik untuk menonaktifkan akun'
                            : 'Klik untuk mengaktifkan akun'
                        }
                        className={`rounded-lg border px-3 py-1 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                          p.is_active
                            ? 'border-emerald-700/25 bg-emerald-700/10 text-emerald-800 hover:bg-emerald-700/20 dark:text-emerald-300'
                            : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                        }`}
                      >
                        {p.is_active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditUser(p)}
                          aria-label={`Edit akun ${p.nama_lengkap}`}
                          title="Edit akun"
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => setConfirmDeleteUser(p)}
                          aria-label={`Hapus akun ${p.nama_lengkap}`}
                          title={isSelf ? 'Tidak dapat menghapus akun sendiri' : 'Hapus akun'}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed dark:border-red-900/70 dark:text-red-300 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3 w-3" />
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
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

      {/* Modal Tambah / Edit Akun */}
      {showUserModal && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/45 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowUserModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-modal-title"
            className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h2 id="user-modal-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {editingUser ? 'Edit Akun Pengguna' : 'Tambah Akun Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setShowUserModal(false)}
                aria-label="Tutup modal akun"
                className="rounded p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="mt-4 space-y-3">
              {uError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  {uError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Nama Lengkap *
                </label>
                <input
                  value={uNama}
                  onChange={(e) => setUNama(e.target.value)}
                  required
                  placeholder="Nama lengkap beserta gelar"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Email *
                </label>
                <input
                  type="email"
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  required
                  placeholder="pegawai@instansi.go.id"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  {editingUser ? 'Kata Sandi Baru (Opsional)' : 'Kata Sandi *'}
                </label>
                <input
                  type="password"
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  required={!editingUser}
                  minLength={editingUser ? undefined : 8}
                  placeholder={editingUser ? 'Kosongkan jika tidak diubah' : 'Minimal 8 karakter'}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    NIP
                  </label>
                  <input
                    value={uNip}
                    onChange={(e) => setUNip(e.target.value)}
                    placeholder="Opsional"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Jabatan
                  </label>
                  <input
                    value={uJabatan}
                    onChange={(e) => setUJabatan(e.target.value)}
                    placeholder="Opsional"
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Peran
                  </label>
                  <select
                    value={uRole}
                    disabled={editingUser?.id === currentUser.id}
                    onChange={(e) => setURole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 disabled:opacity-60"
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Status Akun
                  </label>
                  <select
                    value={uActive ? 'aktif' : 'nonaktif'}
                    disabled={editingUser?.id === currentUser.id}
                    onChange={(e) => setUActive(e.target.value === 'aktif')}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 disabled:opacity-60"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={uSaving}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {uSaving ? 'Menyimpan…' : editingUser ? 'Simpan Perubahan' : 'Buat Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Delete Modal */}
      {confirmDeleteUser && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteUser(null);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Hapus Akun Pengguna?
            </h3>
            <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400">
              Akun <strong>{confirmDeleteUser.nama_lengkap}</strong> ({confirmDeleteUser.email}) beserta seluruh data pribadinya akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="rounded-lg border border-zinc-200 px-3.5 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Menghapus…' : 'Ya, Hapus Akun'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
