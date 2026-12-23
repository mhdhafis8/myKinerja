import React from 'react';
import {
  Calendar,
  CalendarCheck2,
  ClipboardList,
  FileBarChart2,
  FolderKanban,
  Home,
  LogOut,
  Menu,
  Moon,
  NotebookPen,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { AppRoute } from '../types/kinerja';
import { useKinerja } from '../store/useKinerjaStore';
import { getInitials, getQuarter, getQuarterLabel } from '../lib/dateUtils';
import { PWAInstallButton } from './PWAInstallButton';
import { FloatingActiveTimerBar } from './FloatingActiveTimerBar';
import { OfflineIndicator } from './OfflineIndicator';
import { ToastContainer } from './ToastContainer';
import { LogAktivitasModal } from './LogAktivitasModal';
import { TugasDetailDrawer } from './TugasDetailDrawer';

interface NavItem {
  route: AppRoute;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { route: '/', label: 'Beranda', shortLabel: 'Beranda', icon: Home },
  { route: '/tugas', label: 'Daftar Tugas', shortLabel: 'Tugas', icon: FolderKanban },
  { route: '/master-skp', label: 'Master RHK & SKP', shortLabel: 'RHK', icon: ClipboardList },
  { route: '/master-tim', label: 'Tim Kerja', shortLabel: 'Tim', icon: Users },
  { route: '/laporan', label: 'Laporan & Log', shortLabel: 'Laporan', icon: FileBarChart2 },
  { route: '/absensi', label: 'Absensi Timemark', shortLabel: 'Absensi', icon: CalendarCheck2 },
  { route: '/pengaturan', label: 'Pengaturan', shortLabel: 'Atur', icon: Settings },
  { route: '/admin', label: 'Panel Admin', shortLabel: 'Admin', icon: ShieldCheck, adminOnly: true },
];

interface AppShellProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ route, onNavigate, children }) => {
  const {
    currentUser,
    isPreviewMode,
    theme,
    toggleTheme,
    signOut,
    openLogModal,
    selectedTahun,
    setSelectedTahun,
    availableTahun,
  } = useKinerja();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const currentNow = React.useMemo(() => new Date(), []);
  const currentQuarterLabel = getQuarterLabel(getQuarter(currentNow));
  const currentYear = currentNow.getFullYear();

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.adminOnly || currentUser?.role === 'admin'
  );
  const mobileNav: NavItem[] = [
    NAV_ITEMS[0],
    NAV_ITEMS[1],
    NAV_ITEMS[4],
    NAV_ITEMS[5],
    NAV_ITEMS[6],
  ];

  const activeNav = NAV_ITEMS.find((i) => i.route === route);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Desktop / Tablet Landscape Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 md:flex no-print">
        <div className="flex h-14 items-center gap-2.5 border-b border-zinc-200 px-5 dark:border-zinc-800">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-700 text-xs font-bold text-white shrink-0">
            K
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            KinerjaKu ASN
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5" aria-label="Navigasi utama">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isActive = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-700/10 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-zinc-200 p-3 space-y-2.5 dark:border-zinc-800">
          <PWAInstallButton />
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0 flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100">
                {getInitials(currentUser?.nama_lengkap || 'ASN')}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {currentUser?.nama_lengkap}
                </p>
                <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {currentUser?.role === 'admin' ? 'Admin' : 'Pegawai'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={signOut}
              aria-label="Keluar dari akun"
              title="Keluar"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="md:pl-64 flex min-h-screen flex-col">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-zinc-200 bg-white/90 px-4 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/90 md:px-6 no-print">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-700 text-xs font-bold text-white shrink-0 md:hidden">
              K
            </span>
            <h1 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100 sm:text-base">
              {activeNav?.label || 'KinerjaKu ASN'}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              data-testid="active-quarter-badge"
              title={`Triwulan berjalan: ${currentQuarterLabel} ${currentYear}`}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-700/25 bg-emerald-700/10 px-2 sm:px-2.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 whitespace-nowrap tabular-nums"
            >
              <span className="hidden lg:inline">Berjalan:</span>
              <span>{currentQuarterLabel}</span>
              <span className="hidden sm:inline">{currentYear}</span>
            </span>
            <label className="inline-flex h-9 items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
              <Calendar className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <select
                aria-label="Pilih tahun kinerja"
                value={selectedTahun}
                onChange={(e) => setSelectedTahun(Number(e.target.value))}
                className="bg-transparent text-xs font-semibold tabular-nums text-zinc-900 focus:outline-none dark:text-zinc-100 cursor-pointer"
              >
                {availableTahun.map((y) => (
                  <option key={y} value={y} className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
                    {y}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => openLogModal()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
            >
              <NotebookPen className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Catat Log</span>
              <span className="sm:hidden">Log</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800 transition-colors md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Full Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="border-b border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900 md:hidden no-print">
            <nav aria-label="Menu lengkap seluler" className="grid grid-cols-2 gap-1.5">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const isActive = route === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => {
                      onNavigate(item.route);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[42px] items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-emerald-700/10 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {currentUser?.nama_lengkap}
                </p>
                <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {currentUser?.role === 'admin' ? 'Admin' : 'Pegawai'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  signOut();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          </div>
        )}

        {/* Preview Mode Banner */}
        {isPreviewMode && (
          <div className="border-b border-emerald-700/15 bg-emerald-50/70 px-4 py-1.5 text-xs text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-950/30 dark:text-emerald-200 md:px-6 no-print">
            Mode Pratinjau Lokal — hubungkan Database Hosting MySQL (<code className="font-mono">VITE_API_BASE_URL=/api</code>) &amp; Entra ID di <code className="font-mono">.env</code> untuk produksi.
          </div>
        )}

        {/* Viewport Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 pb-36 md:px-6 md:py-6 md:pb-28">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (<= 15% height cap) */}
      <nav
        aria-label="Navigasi seluler"
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-zinc-200 bg-white/95 pb-safe backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95 md:hidden no-print"
      >
        {mobileNav.map((item) => {
          const Icon = item.icon;
          const isActive = route === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => onNavigate(item.route)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                isActive
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Global Overlays */}
      <FloatingActiveTimerBar />
      <OfflineIndicator />
      <ToastContainer />
      <LogAktivitasModal />
      <TugasDetailDrawer />
    </div>
  );
};
