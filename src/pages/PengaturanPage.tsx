import React, { useState } from 'react';
import { Cloud, Database, Moon, RotateCcw, Sun, Unlink } from 'lucide-react';
import { useKinerja } from '../store/useKinerjaStore';
import { apiBaseUrl, isHostingApiConfigured } from '../lib/hostingApi';
import {
  connectOneDrive,
  disconnectOneDrive,
  isMsalConfigured,
} from '../lib/onedrive';

export const PengaturanPage: React.FC = () => {
  const {
    currentUser,
    isPreviewMode,
    theme,
    toggleTheme,
    oneDriveAccount,
    setOneDriveAccount,
    updateOwnProfile,
    resetPreviewData,
    pushToast,
  } = useKinerja();

  const [nama, setNama] = useState(currentUser?.nama_lengkap ?? '');
  const [nip, setNip] = useState(currentUser?.nip ?? '');
  const [jabatan, setJabatan] = useState(currentUser?.jabatan ?? '');
  const [jamMulai, setJamMulai] = useState(currentUser?.jam_kerja_mulai ?? '07:30');
  const [jamSelesai, setJamSelesai] = useState(currentUser?.jam_kerja_selesai ?? '16:00');
  const [jamJumatMulai, setJamJumatMulai] = useState(
    currentUser?.jam_kerja_jumat_mulai ?? '07:30'
  );
  const [jamJumatSelesai, setJamJumatSelesai] = useState(
    currentUser?.jam_kerja_jumat_selesai ?? '16:30'
  );
  const [batasJam, setBatasJam] = useState(
    String(currentUser?.batas_pengingat_timer_jam ?? 4)
  );
  const [connecting, setConnecting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateOwnProfile({
      nama_lengkap: nama.trim(),
      nip: nip.trim() || null,
      jabatan: jabatan.trim() || null,
      jam_kerja_mulai: jamMulai,
      jam_kerja_selesai: jamSelesai,
      jam_kerja_jumat_mulai: jamJumatMulai,
      jam_kerja_jumat_selesai: jamJumatSelesai,
      batas_pengingat_timer_jam: Math.max(1, Math.min(24, Number(batasJam) || 4)),
    });
  };

  const handleConnectOneDrive = async () => {
    setConnecting(true);
    try {
      const account = await connectOneDrive();
      setOneDriveAccount(account);
      pushToast(`OneDrive terhubung ke ${account.username}.`);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Gagal menghubungkan OneDrive.',
        'warning'
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectOneDrive = async () => {
    await disconnectOneDrive();
    setOneDriveAccount(null);
    pushToast('Koneksi OneDrive diputuskan.', 'info');
  };

  return (
    <div className="max-w-3xl space-y-5">
      {/* Profil & Jam Kerja */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Profil &amp; Jam Kerja Standar
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Dipakai untuk stempel absensi, laporan e-Kinerja, dan perhitungan hari kerja Target Kinerja.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Nama Lengkap
            </label>
            <input
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              required
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              NIP
            </label>
            <input
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Jabatan
            </label>
            <input
              value={jabatan}
              onChange={(e) => setJabatan(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Jam Kerja Senin–Kamis Mulai (WIB)
            </label>
            <input
              type="time"
              value={jamMulai}
              onChange={(e) => setJamMulai(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Jam Kerja Senin–Kamis Selesai (WIB)
            </label>
            <input
              type="time"
              value={jamSelesai}
              onChange={(e) => setJamSelesai(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Jam Kerja Jumat Mulai (WIB)
            </label>
            <input
              type="time"
              value={jamJumatMulai}
              onChange={(e) => setJamJumatMulai(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Jam Kerja Jumat Selesai (WIB)
            </label>
            <input
              type="time"
              value={jamJumatSelesai}
              onChange={(e) => setJamJumatSelesai(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Pengingat Lupa Jeda Timer (Jam)
            </label>
            <input
              type="number"
              min={1}
              max={24}
              value={batasJam}
              onChange={(e) => setBatasJam(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
          >
            Simpan Pengaturan
          </button>
        </div>
      </form>

      {/* Database Hosting (MySQL) */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-700/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Database Hosting (MySQL)
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {isHostingApiConfigured
                  ? `Terhubung ke MySQL Hosting (${apiBaseUrl}). Seluruh catatan kinerja disimpan aman di database hosting Anda.`
                  : 'Mode Pratinjau Lokal — data contoh saat ini tersimpan sementara di browser (localStorage).'}
              </p>
            </div>
          </div>
          <span
            className={`shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
              isHostingApiConfigured
                ? 'border-emerald-700/25 bg-emerald-700/10 text-emerald-800 dark:border-emerald-500/30 dark:text-emerald-300'
                : 'border-amber-600/25 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300'
            }`}
          >
            {isHostingApiConfigured ? 'MySQL Aktif' : 'Pratinjau Lokal'}
          </span>
        </div>
        {!isHostingApiConfigured && (
          <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-[11px] leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
            Untuk menghubungkan ke database cPanel Anda: impor{' '}
            <code className="font-mono text-zinc-800 dark:text-zinc-200">hosting/mysql_schema.sql</code>{' '}
            lewat phpMyAdmin, salin{' '}
            <code className="font-mono text-zinc-800 dark:text-zinc-200">public/api/config.example.php</code>{' '}
            menjadi{' '}
            <code className="font-mono text-zinc-800 dark:text-zinc-200">config.php</code>, lalu isi{' '}
            <code className="font-mono text-zinc-800 dark:text-zinc-200">VITE_API_BASE_URL=/api</code>{' '}
            sebelum build produksi.
          </p>
        )}
      </section>

      {/* OneDrive Pribadi */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              OneDrive Pribadi (Microsoft Entra ID)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {oneDriveAccount
                ? `Terhubung sebagai ${oneDriveAccount.username}`
                : isMsalConfigured
                ? 'Belum terhubung. Gunakan OAuth 2.0 PKCE tanpa client secret.'
                : 'Mode Pratinjau Lokal — isi VITE_MSAL_CLIENT_ID di .env untuk mengaktifkan unggah langsung.'}
            </p>
          </div>
          {oneDriveAccount ? (
            <button
              type="button"
              onClick={handleDisconnectOneDrive}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100"
            >
              <Unlink className="h-3.5 w-3.5" />
              Putuskan
            </button>
          ) : isMsalConfigured ? (
            <button
              type="button"
              disabled={connecting}
              onClick={handleConnectOneDrive}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Cloud className="h-3.5 w-3.5" />
              {connecting ? 'Menghubungkan…' : 'Sambungkan OneDrive'}
            </button>
          ) : (
            <span className="shrink-0 rounded-md border border-amber-600/25 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300">
              Belum Dikonfigurasi
            </span>
          )}
        </div>
        {!isMsalConfigured && !oneDriveAccount && (
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-[11px] leading-relaxed text-zinc-600 space-y-1.5 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
            <p className="font-semibold text-zinc-800 dark:text-zinc-200">
              Cara mengaktifkan koneksi OneDrive (Microsoft Entra ID):
            </p>
            <ol className="list-decimal pl-4 space-y-1">
              <li>
                Daftarkan aplikasi SPA (Single-page application) di{' '}
                <span className="font-medium text-zinc-800 dark:text-zinc-200">
                  Microsoft Entra Admin Center → App registrations
                </span>
                , lalu tambahkan Redirect URI domain Anda (mis.{' '}
                <code className="font-mono text-zinc-800 dark:text-zinc-200">
                  https://mykinerja.my.id/
                </code>
                ).
              </li>
              <li>
                Salin <strong>Application (client) ID</strong>, lalu simpan sebagai Repository Variable bernama{' '}
                <code className="font-mono text-zinc-800 dark:text-zinc-200">
                  VITE_MSAL_CLIENT_ID
                </code>{' '}
                di GitHub (Settings → Secrets and variables → Actions → Variables) atau di file{' '}
                <code className="font-mono text-zinc-800 dark:text-zinc-200">.env</code> lokal sebelum build.
              </li>
              <li>
                Jalankan ulang build / workflow GitHub Actions agar tombol{' '}
                <strong>Sambungkan OneDrive</strong> aktif.
              </li>
            </ol>
          </div>
        )}
      </section>

      {/* Tampilan & Reset Data Pratinjau */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Tema Tampilan
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Saat ini menggunakan Mode {theme === 'dark' ? 'Gelap' : 'Terang'}.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            Ganti ke Mode {theme === 'dark' ? 'Terang' : 'Gelap'}
          </button>
        </div>

        {isPreviewMode && (
          <div className="flex items-center justify-between gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Reset Data Pratinjau Lokal
              </h3>
              <p className="text-xs text-zinc-500">
                Kembalikan data contoh awal pada localStorage browser ini.
              </p>
            </div>
            <button
              type="button"
              onClick={resetPreviewData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Data
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
