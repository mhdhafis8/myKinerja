import React, { useCallback, useEffect, useState } from 'react';
import type { AppRoute } from './types/kinerja';
import { KinerjaProvider, useKinerja } from './store/useKinerjaStore';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { BerandaPage } from './pages/BerandaPage';
import { TugasPage } from './pages/TugasPage';
import { MasterSkpPage } from './pages/MasterSkpPage';
import { MasterTimPage } from './pages/MasterTimPage';
import { LaporanPage } from './pages/LaporanPage';
import { AbsensiPage } from './pages/AbsensiPage';
import { PengaturanPage } from './pages/PengaturanPage';
import { AdminPage } from './pages/AdminPage';

const VALID_ROUTES: AppRoute[] = [
  '/',
  '/tugas',
  '/master-skp',
  '/master-tim',
  '/laporan',
  '/absensi',
  '/pengaturan',
  '/admin',
  '/login',
];

function readCurrentRoute(): AppRoute {
  if (typeof window === 'undefined') return '/';
  const p = window.location.pathname as AppRoute;
  return VALID_ROUTES.includes(p) ? p : '/';
}

const AppRouter: React.FC = () => {
  const { currentUser, isLoading, signOut } = useKinerja();
  const [route, setRoute] = useState<AppRoute>(readCurrentRoute);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    if (typeof window !== 'undefined' && window.location.pathname !== next) {
      window.history.pushState({}, '', next);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(readCurrentRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
        Memuat ruang kerja KinerjaKu ASN…
      </div>
    );
  }

  if (!currentUser) {
    return <LoginPage />;
  }

  if (!currentUser.is_active) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 p-4 dark:bg-zinc-950">
        <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Akun Menunggu Aktivasi
          </h1>
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            Akun <strong>{currentUser.email}</strong> saat ini dinonaktifkan. Hubungi Administrator untuk mengaktifkan kembali akses Anda.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="mt-4 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
          >
            Kembali ke Halaman Masuk
          </button>
        </div>
      </div>
    );
  }

  const effectiveRoute: AppRoute = route === '/login' ? '/' : route;

  return (
    <AppShell route={effectiveRoute} onNavigate={navigate}>
      {effectiveRoute === '/' && <BerandaPage onNavigate={navigate} />}
      {effectiveRoute === '/tugas' && <TugasPage />}
      {effectiveRoute === '/master-skp' && <MasterSkpPage />}
      {effectiveRoute === '/master-tim' && <MasterTimPage />}
      {effectiveRoute === '/laporan' && <LaporanPage />}
      {effectiveRoute === '/absensi' && <AbsensiPage />}
      {effectiveRoute === '/pengaturan' && <PengaturanPage />}
      {effectiveRoute === '/admin' && <AdminPage />}
    </AppShell>
  );
};

export default function App() {
  return (
    <KinerjaProvider>
      <AppRouter />
    </KinerjaProvider>
  );
}
