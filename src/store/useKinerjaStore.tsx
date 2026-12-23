import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { AccountInfo } from '@azure/msal-browser';
import type {
  BuktiDukung,
  HariLibur,
  KinerjaDatabase,
  LogStatus,
  MasterRhkPimpinan,
  MasterSkp,
  MasterTim,
  Profile,
  RencanaAksiTriwulan,
  RhkHistorisSnapshot,
  RiwayatAbsensi,
  SesiKerja,
  StatusTugas,
  TugasAktif,
  UserRole,
} from '../types/kinerja';
import { createSeedDatabase, DEMO_ADMIN_ID } from '../data/seedData';
import { generateId } from '../lib/dateUtils';
import {
  addWorkingDays,
  calculateTargetKinerja,
} from '../lib/targetKinerjaCalculator';
import {
  apiFetch,
  ApiError,
  clearSessionToken,
  isHostingApiConfigured,
  setSessionToken,
} from '../lib/hostingApi';
import { getConnectedOneDriveAccount } from '../lib/onedrive';

const STORAGE_KEY = 'kinerjaku_asn_preview_db_v2';
const THEME_KEY = 'kinerjaku_asn_theme';
const SESSION_KEY = 'kinerjaku_asn_preview_user_id';
const SELECTED_YEAR_KEY = 'kinerjaku_asn_selected_tahun';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

export interface LogAktivitasModalState {
  open: boolean;
  tugasId?: string | null;
}

interface KinerjaContextValue {
  isPreviewMode: boolean;
  isLoading: boolean;
  currentUser: Profile | null;
  authError: string | null;
  theme: 'light' | 'dark';
  toggleTheme: () => void;

  // Global active year (annual RHK monitoring)
  selectedTahun: number;
  setSelectedTahun: (tahun: number) => void;
  availableTahun: number[];

  // OneDrive account
  oneDriveAccount: AccountInfo | null;
  setOneDriveAccount: (acc: AccountInfo | null) => void;

  // Scoped user data (strict privacy: only currentUser's records)
  profilesForAdmin: Profile[];
  rhkPimpinan: MasterRhkPimpinan[];
  masterSkp: MasterSkp[];
  rencanaAksi: RencanaAksiTriwulan[];
  rhkSnapshots: RhkHistorisSnapshot[];
  masterTim: MasterTim[];
  tugasAktif: TugasAktif[];
  sesiKerja: SesiKerja[];
  logStatus: LogStatus[];
  buktiDukung: BuktiDukung[];
  riwayatAbsensi: RiwayatAbsensi[];
  hariLibur: HariLibur[];
  holidayDateSet: Set<string>;

  // Auth actions
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUp: (payload: {
    nama_lengkap: string;
    email: string;
    password: string;
    nip?: string;
    jabatan?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  enterDemoAccount: (role?: UserRole) => void;

  // Global UI state
  toasts: ToastMessage[];
  pushToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
  logModal: LogAktivitasModalState;
  openLogModal: (tugasId?: string | null) => void;
  closeLogModal: () => void;
  selectedTugasId: string | null;
  openTugasDrawer: (tugasId: string | null) => void;

  // Mutations — Profile & Admin
  updateOwnProfile: (
    patch: Partial<
      Pick<
        Profile,
        | 'nama_lengkap'
        | 'nip'
        | 'jabatan'
        | 'batas_pengingat_timer_jam'
        | 'jam_kerja_mulai'
        | 'jam_kerja_selesai'
        | 'jam_kerja_jumat_mulai'
        | 'jam_kerja_jumat_selesai'
      >
    >
  ) => Promise<void>;
  adminCreateUser: (payload: {
    nama_lengkap: string;
    email: string;
    password: string;
    nip?: string;
    jabatan?: string;
    role: UserRole;
    is_active: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  adminUpdateProfile: (
    userId: string,
    patch: Partial<
      Pick<Profile, 'nama_lengkap' | 'email' | 'nip' | 'jabatan' | 'is_active' | 'role'>
    > & { password?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  adminDeleteUser: (userId: string) => Promise<{ ok: boolean; error?: string }>;

  // Mutations — Hari Libur (Admin)
  addHariLibur: (tanggal: string, keterangan: string) => Promise<void>;
  updateHariLibur: (id: string, tanggal: string, keterangan: string) => Promise<void>;
  deleteHariLibur: (id: string) => Promise<void>;
  importHariLibur: (items: Array<{ tanggal: string; keterangan: string }>) => Promise<number>;

  // Mutations — Master RHK Pimpinan & SKP
  saveRhkPimpinan: (item: Omit<MasterRhkPimpinan, 'id' | 'user_id' | 'created_at'> & { id?: string }) => Promise<void>;
  deleteRhkPimpinan: (id: string) => Promise<void>;
  saveMasterSkp: (item: Omit<MasterSkp, 'id' | 'user_id' | 'created_at'> & { id?: string }) => Promise<void>;
  deleteMasterSkp: (id: string) => Promise<void>;
  copyRhkFromYear: (sourceTahun: number, targetTahun: number) => Promise<{ copiedPimpinan: number; copiedSkp: number }>;
  saveRencanaAksi: (item: Omit<RencanaAksiTriwulan, 'id' | 'user_id' | 'created_at'> & { id?: string }) => Promise<void>;
  deleteRencanaAksi: (id: string) => Promise<void>;
  saveRhkSnapshot: (item: Omit<RhkHistorisSnapshot, 'id' | 'user_id' | 'created_at'> & { id?: string }) => Promise<void>;
  deleteRhkSnapshot: (id: string) => Promise<void>;

  // Mutations — Master Tim
  saveMasterTim: (item: Omit<MasterTim, 'id' | 'user_id' | 'created_at'> & { id?: string }) => Promise<void>;
  deleteMasterTim: (id: string) => Promise<void>;

  // Mutations — Tugas Aktif & Status
  saveTugas: (item: Partial<TugasAktif> & { judul_pekerjaan: string }) => Promise<TugasAktif>;
  deleteTugas: (id: string) => Promise<void>;
  changeTugasStatus: (tugasId: string, statusBaru: StatusTugas, catatan?: string) => Promise<void>;
  toggleFokusHariIni: (tugasId: string) => Promise<void>;
  recomputeTaskMetrics: (tugasId: string) => void;

  // Mutations — Sesi Kerja (Timer Stop-and-Go)
  startTimerSession: (tugasId: string) => Promise<void>;
  pauseTimerSession: (tugasId?: string, catatan?: string) => Promise<void>;
  completeTaskWithTimer: (tugasId: string, catatan?: string) => Promise<void>;
  saveManualSesi: (item: {
    id?: string;
    tugas_id: string;
    waktu_mulai: string;
    waktu_selesai: string;
    catatan_sesi?: string;
    is_manual_edit?: boolean;
  }) => Promise<SesiKerja>;
  deleteSesi: (sesiId: string) => Promise<void>;

  // Mutations — Bukti Dukung
  addBuktiDukung: (item: Omit<BuktiDukung, 'id' | 'user_id' | 'uploaded_at'>) => Promise<BuktiDukung>;
  deleteBuktiDukung: (id: string) => Promise<void>;

  // Mutations — Absensi
  addAbsensi: (item: Omit<RiwayatAbsensi, 'id' | 'user_id' | 'created_at'>) => Promise<RiwayatAbsensi>;
  deleteAbsensi: (id: string) => Promise<void>;

  // Helper
  resetPreviewData: () => void;
}

const EMPTY_DB: KinerjaDatabase = {
  profiles: [],
  master_rhk_pimpinan: [],
  master_skp: [],
  rencana_aksi_triwulan: [],
  rhk_historis_snapshot: [],
  master_tim: [],
  tugas_aktif: [],
  sesi_kerja: [],
  log_status: [],
  bukti_dukung: [],
  riwayat_absensi: [],
  hari_libur: [],
};

const KinerjaContext = createContext<KinerjaContextValue | null>(null);

export function getTaskYear(tugas: TugasAktif, skpMap: Map<string, MasterSkp>): number {
  if (tugas.skp_id) {
    const skp = skpMap.get(tugas.skp_id);
    if (skp) return skp.tahun;
  }
  const parsed = new Date(tugas.tanggal_masuk).getFullYear();
  return Number.isFinite(parsed) ? parsed : new Date().getFullYear();
}

function loadPreviewDb(): KinerjaDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as KinerjaDatabase;
    if (!parsed || !Array.isArray(parsed.profiles) || !Array.isArray(parsed.tugas_aktif)) {
      const seed = createSeedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return createSeedDatabase();
  }
}

export function KinerjaProvider({ children }: { children: React.ReactNode }) {
  const isPreviewMode = !isHostingApiConfigured;
  const [db, setDb] = useState<KinerjaDatabase>(() =>
    isPreviewMode ? loadPreviewDb() : EMPTY_DB
  );
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    if (!isPreviewMode) return null;
    try {
      const stored = localStorage.getItem(SESSION_KEY);
      if (stored === '__LOGGED_OUT__') return null;
      return stored || DEMO_ADMIN_ID;
    } catch {
      return DEMO_ADMIN_ID;
    }
  });
  const [selectedTahun, setSelectedTahunState] = useState<number>(() => {
    const nowYear = new Date().getFullYear();
    try {
      const saved = Number(localStorage.getItem(SELECTED_YEAR_KEY));
      if (Number.isInteger(saved) && saved >= 2020 && saved <= 2100) return saved;
    } catch {
      // ignore
    }
    return nowYear;
  });

  const setSelectedTahun = useCallback((tahun: number) => {
    const valid = Math.max(2020, Math.min(2100, Math.round(tahun)));
    setSelectedTahunState(valid);
    try {
      localStorage.setItem(SELECTED_YEAR_KEY, String(valid));
    } catch {
      // ignore
    }
  }, []);

  const [isLoading, setIsLoading] = useState<boolean>(!isPreviewMode);
  const [authError, setAuthError] = useState<string | null>(null);
  const [oneDriveAccount, setOneDriveAccount] = useState<AccountInfo | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [logModal, setLogModal] = useState<LogAktivitasModalState>({ open: false, tugasId: null });
  const [selectedTugasId, setSelectedTugasId] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  // Persist local preview DB
  useEffect(() => {
    if (!isPreviewMode) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Quota exceeded fallback if large canvas previews exist
    }
  }, [db, isPreviewMode]);

  // Restore OneDrive MSAL account if configured
  useEffect(() => {
    getConnectedOneDriveAccount()
      .then((acc) => {
        if (acc) setOneDriveAccount(acc);
      })
      .catch(() => {});
  }, []);

  const pushToast = useCallback((message: string, type: ToastMessage['type'] = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiError && err.status === 401) {
        clearSessionToken();
        setCurrentUserId(null);
      }
      const msg = err instanceof Error ? err.message : fallbackMessage;
      pushToast(msg, 'error');
    },
    [pushToast]
  );

  // Bootstrap sesi dari hosting PHP/MySQL saat production
  useEffect(() => {
    if (isPreviewMode) return;
    let mounted = true;
    setIsLoading(true);
    apiFetch<{ ok: boolean; user: Profile; data: KinerjaDatabase }>('/bootstrap')
      .then((res) => {
        if (!mounted) return;
        setDb(res.data);
        setCurrentUserId(res.user.id);
        setAuthError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        if (err instanceof ApiError && err.status === 401) {
          setCurrentUserId(null);
          setDb(EMPTY_DB);
        } else {
          setAuthError(err instanceof Error ? err.message : 'Gagal terhubung ke database hosting.');
        }
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [isPreviewMode]);

  const currentUser = useMemo(
    () => db.profiles.find((p) => p.id === currentUserId) ?? null,
    [db.profiles, currentUserId]
  );

  const holidayDateSet = useMemo(
    () => new Set(db.hari_libur.map((h) => h.tanggal.slice(0, 10))),
    [db.hari_libur]
  );

  // Strict privacy scoping in both Hosting API & Preview Mode
  const scopedUid = currentUser?.id ?? '';
  const rhkPimpinan = useMemo(
    () => db.master_rhk_pimpinan.filter((x) => x.user_id === scopedUid),
    [db.master_rhk_pimpinan, scopedUid]
  );
  const masterSkp = useMemo(
    () => db.master_skp.filter((x) => x.user_id === scopedUid),
    [db.master_skp, scopedUid]
  );
  const rencanaAksi = useMemo(
    () => db.rencana_aksi_triwulan.filter((x) => x.user_id === scopedUid),
    [db.rencana_aksi_triwulan, scopedUid]
  );
  const rhkSnapshots = useMemo(
    () => db.rhk_historis_snapshot.filter((x) => x.user_id === scopedUid),
    [db.rhk_historis_snapshot, scopedUid]
  );
  const masterTim = useMemo(
    () => db.master_tim.filter((x) => x.user_id === scopedUid),
    [db.master_tim, scopedUid]
  );
  const tugasAktif = useMemo(
    () => db.tugas_aktif.filter((x) => x.user_id === scopedUid),
    [db.tugas_aktif, scopedUid]
  );
  const sesiKerja = useMemo(
    () => db.sesi_kerja.filter((x) => x.user_id === scopedUid),
    [db.sesi_kerja, scopedUid]
  );
  const logStatus = useMemo(
    () => db.log_status.filter((x) => x.user_id === scopedUid),
    [db.log_status, scopedUid]
  );
  const buktiDukung = useMemo(
    () => db.bukti_dukung.filter((x) => x.user_id === scopedUid),
    [db.bukti_dukung, scopedUid]
  );
  const riwayatAbsensi = useMemo(
    () => db.riwayat_absensi.filter((x) => x.user_id === scopedUid),
    [db.riwayat_absensi, scopedUid]
  );
  const profilesForAdmin = useMemo(
    () => (currentUser?.role === 'admin' ? db.profiles : []),
    [currentUser, db.profiles]
  );

  // Kumpulan tahun tersedia untuk navigasi kinerja tahunan
  const availableTahun = useMemo(() => {
    const nowYear = new Date().getFullYear();
    const set = new Set<number>([nowYear - 1, nowYear, nowYear + 1, selectedTahun]);
    for (const r of rhkPimpinan) set.add(r.tahun);
    for (const s of masterSkp) set.add(s.tahun);
    for (const ra of rencanaAksi) set.add(ra.tahun);
    const skpMap = new Map(masterSkp.map((s) => [s.id, s]));
    for (const t of tugasAktif) {
      set.add(getTaskYear(t, skpMap));
    }
    return Array.from(set).filter((y) => y >= 2020 && y <= 2100).sort((a, b) => a - b);
  }, [rhkPimpinan, masterSkp, rencanaAksi, tugasAktif, selectedTahun]);

  // Helper to recompute task caches inside a DB snapshot
  const recalcTaskInDb = useCallback(
    (state: KinerjaDatabase, taskId: string): KinerjaDatabase => {
      const task = state.tugas_aktif.find((t) => t.id === taskId);
      if (!task) return state;
      const profile = state.profiles.find((p) => p.id === task.user_id);
      const skp = state.master_skp.find((s) => s.id === task.skp_id);
      const metrik = calculateTargetKinerja({
        tugas: task,
        targetHariKerjaRhk: skp?.target_hari_kerja ?? 3,
        logStatus: state.log_status,
        holidayDates: state.hari_libur.map((h) => h.tanggal),
        jamKerjaMulai: profile?.jam_kerja_mulai ?? '07:30',
        jamKerjaSelesai: profile?.jam_kerja_selesai ?? '16:00',
        jamKerjaJumatMulai: profile?.jam_kerja_jumat_mulai ?? '07:30',
        jamKerjaJumatSelesai: profile?.jam_kerja_jumat_selesai ?? '16:30',
      });
      const totalMenit = state.sesi_kerja
        .filter((s) => s.tugas_id === taskId && s.durasi_menit)
        .reduce((sum, s) => sum + (s.durasi_menit ?? 0), 0);

      return {
        ...state,
        tugas_aktif: state.tugas_aktif.map((t) =>
          t.id === taskId
            ? {
                ...t,
                total_menit_kerja: totalMenit,
                durasi_kerja_internal_hari: metrik.durasi_kerja_internal_hari,
                waktu_tunggu_eksternal_hari: metrik.waktu_tunggu_eksternal_hari,
                total_lead_time_hari: metrik.total_lead_time_hari,
                updated_at: new Date().toISOString(),
              }
            : t
        ),
      };
    },
    []
  );

  const recomputeTaskMetrics = useCallback(
    (tugasId: string) => {
      setDb((prev) => recalcTaskInDb(prev, tugasId));
    },
    [recalcTaskInDb]
  );

  // Auth actions
  const signIn = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      if (isPreviewMode) {
        const found = db.profiles.find(
          (p) => p.email.toLowerCase() === email.trim().toLowerCase()
        );
        if (!found) {
          return { ok: false, error: 'Akun tidak ditemukan pada Mode Pratinjau Lokal.' };
        }
        if (!found.is_active) {
          return { ok: false, error: 'Akun Anda sedang dinonaktifkan oleh Admin.' };
        }
        setCurrentUserId(found.id);
        localStorage.setItem(SESSION_KEY, found.id);
        pushToast(`Selamat datang kembali, ${found.nama_lengkap}.`);
        return { ok: true };
      }
      try {
        const res = await apiFetch<{
          ok: boolean;
          token?: string;
          user: Profile;
          data: KinerjaDatabase;
        }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        if (res.token) setSessionToken(res.token);
        setDb(res.data);
        setCurrentUserId(res.user.id);
        pushToast(`Selamat datang kembali, ${res.user.nama_lengkap}.`);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Gagal masuk ke sistem.',
        };
      }
    },
    [isPreviewMode, db.profiles, pushToast]
  );

  const signUp = useCallback(
    async (payload: {
      nama_lengkap: string;
      email: string;
      password: string;
      nip?: string;
      jabatan?: string;
    }) => {
      setAuthError(null);
      if (isPreviewMode) {
        const exists = db.profiles.some(
          (p) => p.email.toLowerCase() === payload.email.trim().toLowerCase()
        );
        if (exists) {
          return { ok: false, error: 'Email sudah terdaftar.' };
        }
        const role: UserRole = db.profiles.length === 0 ? 'admin' : 'user';
        const newProfile: Profile = {
          id: generateId('usr'),
          nama_lengkap: payload.nama_lengkap.trim(),
          email: payload.email.trim().toLowerCase(),
          nip: payload.nip?.trim() || null,
          jabatan: payload.jabatan?.trim() || null,
          role,
          is_active: true,
          batas_pengingat_timer_jam: 4,
          jam_kerja_mulai: '07:30',
          jam_kerja_selesai: '16:00',
          created_at: new Date().toISOString(),
        };
        setDb((prev) => ({ ...prev, profiles: [...prev.profiles, newProfile] }));
        setCurrentUserId(newProfile.id);
        localStorage.setItem(SESSION_KEY, newProfile.id);
        pushToast(
          role === 'admin'
            ? 'Akun pertama berhasil dibuat dengan peran Admin.'
            : 'Registrasi berhasil. Selamat datang di KinerjaKu ASN.'
        );
        return { ok: true };
      }
      try {
        const res = await apiFetch<{
          ok: boolean;
          token?: string;
          user: Profile;
          data: KinerjaDatabase;
        }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res.token) setSessionToken(res.token);
        setDb(res.data);
        setCurrentUserId(res.user.id);
        pushToast(
          res.user.role === 'admin'
            ? 'Akun pertama berhasil dibuat dengan peran Admin.'
            : 'Registrasi berhasil. Selamat datang di KinerjaKu ASN.'
        );
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Registrasi gagal.',
        };
      }
    },
    [isPreviewMode, db.profiles, pushToast]
  );

  const signOut = useCallback(async () => {
    if (isPreviewMode) {
      setCurrentUserId(null);
      localStorage.setItem(SESSION_KEY, '__LOGGED_OUT__');
      return;
    }
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // tetap keluar di klien
    }
    clearSessionToken();
    setCurrentUserId(null);
    setDb(EMPTY_DB);
  }, [isPreviewMode]);

  const enterDemoAccount = useCallback(
    (role: UserRole = 'admin') => {
      const target =
        db.profiles.find((p) => p.role === role && p.is_active) ?? db.profiles[0];
      if (!target) return;
      setCurrentUserId(target.id);
      localStorage.setItem(SESSION_KEY, target.id);
      pushToast(`Masuk sebagai ${target.nama_lengkap} (${target.role === 'admin' ? 'Admin' : 'Pegawai'}).`);
    },
    [db.profiles, pushToast]
  );

  // Profile & Admin mutations
  const updateOwnProfile = useCallback(
    async (
      patch: Partial<
        Pick<
          Profile,
          | 'nama_lengkap'
          | 'nip'
          | 'jabatan'
          | 'batas_pengingat_timer_jam'
          | 'jam_kerja_mulai'
          | 'jam_kerja_selesai'
          | 'jam_kerja_jumat_mulai'
          | 'jam_kerja_jumat_selesai'
        >
      >
    ) => {
      if (!currentUser) return;
      const merged = { ...currentUser, ...patch };
      setDb((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) => (p.id === currentUser.id ? merged : p)),
      }));
      if (!isPreviewMode) {
        try {
          const res = await apiFetch<{ ok: boolean; item: Profile }>('/profile', {
            method: 'PATCH',
            body: JSON.stringify(patch),
          });
          setDb((prev) => ({
            ...prev,
            profiles: prev.profiles.map((p) => (p.id === currentUser.id ? res.item : p)),
          }));
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan profil.');
          return;
        }
      }
      pushToast('Pengaturan profil berhasil disimpan.');
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  const adminCreateUser = useCallback(
    async (payload: {
      nama_lengkap: string;
      email: string;
      password: string;
      nip?: string;
      jabatan?: string;
      role: UserRole;
      is_active: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (currentUser?.role !== 'admin') {
        return { ok: false, error: 'Akses hanya untuk Admin.' };
      }
      const cleanEmail = payload.email.trim().toLowerCase();
      if (!payload.nama_lengkap.trim() || !cleanEmail) {
        return { ok: false, error: 'Nama lengkap dan email wajib diisi.' };
      }
      if (!payload.password || payload.password.length < 8) {
        return { ok: false, error: 'Kata sandi minimal 8 karakter.' };
      }
      if (isPreviewMode) {
        if (db.profiles.some((p) => p.email.toLowerCase() === cleanEmail)) {
          return { ok: false, error: 'Email sudah terdaftar.' };
        }
        const newProfile: Profile = {
          id: generateId('usr'),
          nama_lengkap: payload.nama_lengkap.trim(),
          email: cleanEmail,
          nip: payload.nip?.trim() || null,
          jabatan: payload.jabatan?.trim() || null,
          role: payload.role,
          is_active: payload.is_active,
          batas_pengingat_timer_jam: 4,
          jam_kerja_mulai: '07:30',
          jam_kerja_selesai: '16:00',
          jam_kerja_jumat_mulai: '07:30',
          jam_kerja_jumat_selesai: '16:30',
          created_at: new Date().toISOString(),
        };
        setDb((prev) => ({ ...prev, profiles: [...prev.profiles, newProfile] }));
        pushToast(`Akun ${newProfile.nama_lengkap} berhasil ditambahkan.`);
        return { ok: true };
      }
      try {
        const res = await apiFetch<{ ok: boolean; item: Profile }>('/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            nama_lengkap: payload.nama_lengkap.trim(),
            email: cleanEmail,
            password: payload.password,
            nip: payload.nip?.trim() || null,
            jabatan: payload.jabatan?.trim() || null,
            role: payload.role,
            is_active: payload.is_active,
          }),
        });
        setDb((prev) => ({ ...prev, profiles: [...prev.profiles, res.item] }));
        pushToast(`Akun ${res.item.nama_lengkap} berhasil ditambahkan.`);
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal menambahkan akun.';
        handleApiError(err, message);
        return { ok: false, error: message };
      }
    },
    [currentUser, db.profiles, isPreviewMode, pushToast, handleApiError]
  );

  const adminUpdateProfile = useCallback(
    async (
      userId: string,
      patch: Partial<
        Pick<Profile, 'nama_lengkap' | 'email' | 'nip' | 'jabatan' | 'is_active' | 'role'>
      > & { password?: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      if (currentUser?.role !== 'admin') {
        return { ok: false, error: 'Akses hanya untuk Admin.' };
      }
      if (userId === currentUser.id && (patch.is_active === false || patch.role === 'user')) {
        const msg = 'Anda tidak dapat menonaktifkan atau menurunkan peran akun Anda sendiri.';
        pushToast(msg, 'warning');
        return { ok: false, error: msg };
      }
      const { password, ...profilePatch } = patch;
      if (password !== undefined && password !== '' && password.length < 8) {
        return { ok: false, error: 'Kata sandi baru minimal 8 karakter.' };
      }
      if (isPreviewMode && profilePatch.email) {
        const cleanEmail = profilePatch.email.trim().toLowerCase();
        if (db.profiles.some((p) => p.id !== userId && p.email.toLowerCase() === cleanEmail)) {
          return { ok: false, error: 'Email sudah digunakan akun lain.' };
        }
      }
      const prevProfiles = db.profiles;
      setDb((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) => (p.id === userId ? { ...p, ...profilePatch } : p)),
      }));
      if (!isPreviewMode) {
        try {
          const bodyPayload = password ? { ...profilePatch, password } : profilePatch;
          const res = await apiFetch<{ ok: boolean; item: Profile }>(`/admin/users/${userId}`, {
            method: 'PATCH',
            body: JSON.stringify(bodyPayload),
          });
          setDb((prev) => ({
            ...prev,
            profiles: prev.profiles.map((p) => (p.id === userId ? res.item : p)),
          }));
        } catch (err) {
          setDb((prev) => ({ ...prev, profiles: prevProfiles }));
          const message = err instanceof Error ? err.message : 'Gagal memperbarui akun.';
          handleApiError(err, message);
          return { ok: false, error: message };
        }
      }
      pushToast('Data akun pengguna berhasil diperbarui.');
      return { ok: true };
    },
    [currentUser, db.profiles, isPreviewMode, pushToast, handleApiError]
  );

  const adminDeleteUser = useCallback(
    async (userId: string): Promise<{ ok: boolean; error?: string }> => {
      if (currentUser?.role !== 'admin') {
        return { ok: false, error: 'Akses hanya untuk Admin.' };
      }
      if (userId === currentUser.id) {
        const msg = 'Anda tidak dapat menghapus akun Anda sendiri.';
        pushToast(msg, 'warning');
        return { ok: false, error: msg };
      }
      const prevSnapshot = db;
      setDb((prev) => ({
        ...prev,
        profiles: prev.profiles.filter((p) => p.id !== userId),
        master_rhk_pimpinan: prev.master_rhk_pimpinan.filter((x) => x.user_id !== userId),
        master_skp: prev.master_skp.filter((x) => x.user_id !== userId),
        rencana_aksi_triwulan: prev.rencana_aksi_triwulan.filter((x) => x.user_id !== userId),
        rhk_historis_snapshot: prev.rhk_historis_snapshot.filter((x) => x.user_id !== userId),
        master_tim: prev.master_tim.filter((x) => x.user_id !== userId),
        tugas_aktif: prev.tugas_aktif.filter((x) => x.user_id !== userId),
        sesi_kerja: prev.sesi_kerja.filter((x) => x.user_id !== userId),
        log_status: prev.log_status.filter((x) => x.user_id !== userId),
        bukti_dukung: prev.bukti_dukung.filter((x) => x.user_id !== userId),
        riwayat_absensi: prev.riwayat_absensi.filter((x) => x.user_id !== userId),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch<{ ok: boolean }>(`/admin/users/${userId}`, {
            method: 'DELETE',
          });
        } catch (err) {
          setDb(prevSnapshot);
          const message = err instanceof Error ? err.message : 'Gagal menghapus akun.';
          handleApiError(err, message);
          return { ok: false, error: message };
        }
      }
      pushToast('Akun pengguna berhasil dihapus.');
      return { ok: true };
    },
    [currentUser, db, isPreviewMode, pushToast, handleApiError]
  );

  // Hari Libur (Admin)
  const addHariLibur = useCallback(
    async (tanggal: string, keterangan: string) => {
      if (currentUser?.role !== 'admin') return;
      const item: HariLibur = {
        id: generateId('lib'),
        tanggal: tanggal.slice(0, 10),
        keterangan: keterangan.trim(),
        created_by: currentUser.id,
        created_at: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        hari_libur: [...prev.hari_libur.filter((h) => h.tanggal !== item.tanggal), item].sort(
          (a, b) => a.tanggal.localeCompare(b.tanggal)
        ),
      }));
      if (!isPreviewMode) {
        try {
          const res = await apiFetch<{ ok: boolean; item: HariLibur }>('/hari-libur', {
            method: 'POST',
            body: JSON.stringify(item),
          });
          setDb((prev) => ({
            ...prev,
            hari_libur: [...prev.hari_libur.filter((h) => h.tanggal !== res.item.tanggal), res.item].sort(
              (a, b) => a.tanggal.localeCompare(b.tanggal)
            ),
          }));
        } catch (err) {
          handleApiError(err, 'Gagal menambah hari libur.');
          return;
        }
      }
      pushToast('Hari libur berhasil ditambahkan.');
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  const updateHariLibur = useCallback(
    async (id: string, tanggal: string, keterangan: string) => {
      if (currentUser?.role !== 'admin') return;
      setDb((prev) => ({
        ...prev,
        hari_libur: prev.hari_libur
          .map((h) =>
            h.id === id ? { ...h, tanggal: tanggal.slice(0, 10), keterangan: keterangan.trim() } : h
          )
          .sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch(`/hari-libur/${id}`, {
            method: 'PUT',
            body: JSON.stringify({ tanggal: tanggal.slice(0, 10), keterangan: keterangan.trim() }),
          });
        } catch (err) {
          handleApiError(err, 'Gagal memperbarui hari libur.');
          return;
        }
      }
      pushToast('Hari libur berhasil diperbarui.');
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  const deleteHariLibur = useCallback(
    async (id: string) => {
      if (currentUser?.role !== 'admin') return;
      setDb((prev) => ({
        ...prev,
        hari_libur: prev.hari_libur.filter((h) => h.id !== id),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch(`/hari-libur/${id}`, { method: 'DELETE' });
        } catch (err) {
          handleApiError(err, 'Gagal menghapus hari libur.');
          return;
        }
      }
      pushToast('Hari libur dihapus.', 'info');
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  const importHariLibur = useCallback(
    async (items: Array<{ tanggal: string; keterangan: string }>) => {
      if (currentUser?.role !== 'admin') return 0;
      const valid = items
        .map((i) => ({
          tanggal: i.tanggal.trim().slice(0, 10),
          keterangan: i.keterangan.trim(),
        }))
        .filter((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.tanggal) && i.keterangan.length > 0);
      if (valid.length === 0) return 0;

      if (!isPreviewMode) {
        try {
          const res = await apiFetch<{ ok: boolean; imported: number; items: HariLibur[] }>(
            '/hari-libur/import',
            {
              method: 'POST',
              body: JSON.stringify({ rows: valid }),
            }
          );
          setDb((prev) => ({ ...prev, hari_libur: res.items }));
          pushToast(`${res.imported} tanggal hari libur berhasil diimpor.`);
          return res.imported;
        } catch (err) {
          handleApiError(err, 'Gagal mengimpor hari libur.');
          return 0;
        }
      }

      setDb((prev) => {
        const map = new Map(prev.hari_libur.map((h) => [h.tanggal, h]));
        for (const v of valid) {
          map.set(v.tanggal, {
            id: map.get(v.tanggal)?.id ?? generateId('lib'),
            tanggal: v.tanggal,
            keterangan: v.keterangan,
            created_by: currentUser.id,
            created_at: new Date().toISOString(),
          });
        }
        return {
          ...prev,
          hari_libur: Array.from(map.values()).sort((a, b) =>
            a.tanggal.localeCompare(b.tanggal)
          ),
        };
      });
      pushToast(`${valid.length} tanggal hari libur berhasil diimpor.`);
      return valid.length;
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  // RHK Pimpinan
  const saveRhkPimpinan = useCallback(
    async (
      item: Omit<MasterRhkPimpinan, 'id' | 'user_id' | 'created_at'> & { id?: string }
    ) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const record: MasterRhkPimpinan = {
        ...item,
        id: item.id ?? generateId('rhkp'),
        user_id: currentUser.id,
        created_at: now,
      };
      setDb((prev) => {
        const exists = prev.master_rhk_pimpinan.some((x) => x.id === record.id);
        return {
          ...prev,
          master_rhk_pimpinan: exists
            ? prev.master_rhk_pimpinan.map((x) => (x.id === record.id ? { ...x, ...item } : x))
            : [...prev.master_rhk_pimpinan, record],
        };
      });
      if (!isPreviewMode) {
        try {
          if (item.id) {
            await apiFetch(`/master-rhk-pimpinan/${item.id}`, {
              method: 'PUT',
              body: JSON.stringify(record),
            });
          } else {
            await apiFetch('/master-rhk-pimpinan', {
              method: 'POST',
              body: JSON.stringify(record),
            });
          }
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan RHK Pimpinan.');
          return;
        }
      }
      pushToast(`RHK Pimpinan tahun ${item.tahun} berhasil disimpan.`);
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  const deleteRhkPimpinan = useCallback(
    async (id: string) => {
      setDb((prev) => ({
        ...prev,
        master_rhk_pimpinan: prev.master_rhk_pimpinan.filter((x) => x.id !== id),
        master_skp: prev.master_skp.map((s) =>
          s.rhk_pimpinan_id === id ? { ...s, rhk_pimpinan_id: null } : s
        ),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch(`/master-rhk-pimpinan/${id}`, { method: 'DELETE' });
        } catch (err) {
          handleApiError(err, 'Gagal menghapus RHK Pimpinan.');
          return;
        }
      }
      pushToast('RHK Pimpinan dihapus.', 'info');
    },
    [isPreviewMode, pushToast, handleApiError]
  );

  // Master SKP (RHK Pribadi)
  const saveMasterSkp = useCallback(
    async (item: Omit<MasterSkp, 'id' | 'user_id' | 'created_at'> & { id?: string }) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const record: MasterSkp = {
        ...item,
        id: item.id ?? generateId('skp'),
        user_id: currentUser.id,
        created_at: now,
      };
      setDb((prev) => {
        const exists = prev.master_skp.some((x) => x.id === record.id);
        return {
          ...prev,
          master_skp: exists
            ? prev.master_skp.map((x) => (x.id === record.id ? { ...x, ...item } : x))
            : [...prev.master_skp, record],
        };
      });
      if (!isPreviewMode) {
        try {
          if (item.id) {
            await apiFetch(`/master-skp/${item.id}`, {
              method: 'PUT',
              body: JSON.stringify(record),
            });
          } else {
            await apiFetch('/master-skp', {
              method: 'POST',
              body: JSON.stringify(record),
            });
          }
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan Master RHK.');
          return;
        }
      }
      pushToast(`Master RHK tahun ${item.tahun} berhasil disimpan.`);
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  const deleteMasterSkp = useCallback(
    async (id: string) => {
      setDb((prev) => ({
        ...prev,
        master_skp: prev.master_skp.filter((x) => x.id !== id),
        rencana_aksi_triwulan: prev.rencana_aksi_triwulan.filter((r) => r.skp_id !== id),
        rhk_historis_snapshot: prev.rhk_historis_snapshot.filter((s) => s.skp_id !== id),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch(`/master-skp/${id}`, { method: 'DELETE' });
        } catch (err) {
          handleApiError(err, 'Gagal menghapus RHK.');
          return;
        }
      }
      pushToast('RHK berhasil dihapus.', 'info');
    },
    [isPreviewMode, pushToast, handleApiError]
  );

  // Salin RHK Pimpinan & RHK Pribadi antar tahun
  const copyRhkFromYear = useCallback(
    async (sourceTahun: number, targetTahun: number) => {
      if (!currentUser) return { copiedPimpinan: 0, copiedSkp: 0 };
      if (sourceTahun === targetTahun) {
        pushToast('Pilih tahun sumber yang berbeda dari tahun tujuan.', 'warning');
        return { copiedPimpinan: 0, copiedSkp: 0 };
      }

      if (!isPreviewMode) {
        try {
          const res = await apiFetch<{
            ok: boolean;
            copied_pimpinan: number;
            copied_skp: number;
            data: KinerjaDatabase;
          }>('/master-skp/copy-year', {
            method: 'POST',
            body: JSON.stringify({ source_tahun: sourceTahun, target_tahun: targetTahun }),
          });
          setDb(res.data);
          if (res.copied_pimpinan === 0 && res.copied_skp === 0) {
            pushToast(`Semua RHK dari ${sourceTahun} sudah tersedia di tahun ${targetTahun}.`, 'info');
          } else {
            pushToast(
              `Berhasil menyalin ${res.copied_skp} RHK Pribadi dan ${res.copied_pimpinan} RHK Pimpinan ke tahun ${targetTahun}.`
            );
          }
          return { copiedPimpinan: res.copied_pimpinan, copiedSkp: res.copied_skp };
        } catch (err) {
          handleApiError(err, 'Gagal menyalin RHK ke tahun tujuan.');
          return { copiedPimpinan: 0, copiedSkp: 0 };
        }
      }

      const now = new Date().toISOString();
      const srcPimp = db.master_rhk_pimpinan.filter(
        (x) => x.user_id === currentUser.id && x.tahun === sourceTahun
      );
      const srcSkp = db.master_skp.filter(
        (x) => x.user_id === currentUser.id && x.tahun === sourceTahun
      );
      if (srcPimp.length === 0 && srcSkp.length === 0) {
        pushToast(`Tidak ada RHK pada tahun ${sourceTahun} untuk disalin.`, 'warning');
        return { copiedPimpinan: 0, copiedSkp: 0 };
      }

      const targetPimpByKode = new Map(
        db.master_rhk_pimpinan
          .filter((x) => x.user_id === currentUser.id && x.tahun === targetTahun)
          .map((x) => [x.kode_pimpinan.toUpperCase(), x.id])
      );
      const pimpIdMap = new Map<string, string>();
      const newPimpRows: MasterRhkPimpinan[] = [];
      for (const sp of srcPimp) {
        const key = sp.kode_pimpinan.toUpperCase();
        const existingId = targetPimpByKode.get(key);
        if (existingId) {
          pimpIdMap.set(sp.id, existingId);
        } else {
          const id = generateId('rhkp');
          newPimpRows.push({
            ...sp,
            id,
            tahun: targetTahun,
            created_at: now,
          });
          pimpIdMap.set(sp.id, id);
          targetPimpByKode.set(key, id);
        }
      }

      const existingSkpKode = new Set(
        db.master_skp
          .filter((x) => x.user_id === currentUser.id && x.tahun === targetTahun)
          .map((x) => x.kode_rhk.toUpperCase())
      );
      const newSkpRows: MasterSkp[] = [];
      for (const ss of srcSkp) {
        const key = ss.kode_rhk.toUpperCase();
        if (existingSkpKode.has(key)) continue;
        newSkpRows.push({
          ...ss,
          id: generateId('skp'),
          tahun: targetTahun,
          rhk_pimpinan_id: ss.rhk_pimpinan_id ? (pimpIdMap.get(ss.rhk_pimpinan_id) ?? null) : null,
          is_active: true,
          created_at: now,
        });
        existingSkpKode.add(key);
      }

      if (newPimpRows.length > 0 || newSkpRows.length > 0) {
        setDb((prev) => ({
          ...prev,
          master_rhk_pimpinan: [...prev.master_rhk_pimpinan, ...newPimpRows],
          master_skp: [...prev.master_skp, ...newSkpRows],
        }));
        pushToast(
          `Berhasil menyalin ${newSkpRows.length} RHK Pribadi dan ${newPimpRows.length} RHK Pimpinan dari ${sourceTahun} ke ${targetTahun}.`
        );
      } else {
        pushToast(`Semua RHK dari ${sourceTahun} sudah tersedia di tahun ${targetTahun}.`, 'info');
      }
      return { copiedPimpinan: newPimpRows.length, copiedSkp: newSkpRows.length };
    },
    [currentUser, db.master_rhk_pimpinan, db.master_skp, isPreviewMode, pushToast, handleApiError]
  );

  // Rencana Aksi Triwulan
  const saveRencanaAksi = useCallback(
    async (
      item: Omit<RencanaAksiTriwulan, 'id' | 'user_id' | 'created_at'> & { id?: string }
    ) => {
      if (!currentUser) return;
      const record: RencanaAksiTriwulan = {
        ...item,
        id: item.id ?? generateId('ra'),
        user_id: currentUser.id,
        created_at: new Date().toISOString(),
      };
      setDb((prev) => {
        const exists = prev.rencana_aksi_triwulan.some((x) => x.id === record.id);
        return {
          ...prev,
          rencana_aksi_triwulan: exists
            ? prev.rencana_aksi_triwulan.map((x) => (x.id === record.id ? { ...x, ...item } : x))
            : [...prev.rencana_aksi_triwulan, record],
        };
      });
      if (!isPreviewMode) {
        try {
          if (item.id) {
            await apiFetch(`/rencana-aksi/${item.id}`, { method: 'PUT', body: JSON.stringify(record) });
          } else {
            await apiFetch('/rencana-aksi', { method: 'POST', body: JSON.stringify(record) });
          }
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan rencana aksi.');
          return;
        }
      }
      pushToast('Rencana Aksi Triwulanan disimpan.');
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  const deleteRencanaAksi = useCallback(
    async (id: string) => {
      setDb((prev) => ({
        ...prev,
        rencana_aksi_triwulan: prev.rencana_aksi_triwulan.filter((x) => x.id !== id),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch(`/rencana-aksi/${id}`, { method: 'DELETE' });
        } catch (err) {
          handleApiError(err, 'Gagal menghapus rencana aksi.');
          return;
        }
      }
      pushToast('Rencana Aksi dihapus.', 'info');
    },
    [isPreviewMode, pushToast, handleApiError]
  );

  // Snapshot Historis (MoM/QoQ/YoY)
  const saveRhkSnapshot = useCallback(
    async (
      item: Omit<RhkHistorisSnapshot, 'id' | 'user_id' | 'created_at'> & { id?: string }
    ) => {
      if (!currentUser) return;
      const record: RhkHistorisSnapshot = {
        ...item,
        id: item.id ?? generateId('snap'),
        user_id: currentUser.id,
        created_at: new Date().toISOString(),
      };
      setDb((prev) => {
        const exists = prev.rhk_historis_snapshot.some((x) => x.id === record.id);
        return {
          ...prev,
          rhk_historis_snapshot: exists
            ? prev.rhk_historis_snapshot.map((x) => (x.id === record.id ? { ...x, ...item } : x))
            : [record, ...prev.rhk_historis_snapshot],
        };
      });
      if (!isPreviewMode) {
        try {
          if (item.id) {
            await apiFetch(`/rhk-snapshots/${item.id}`, { method: 'PUT', body: JSON.stringify(record) });
          } else {
            await apiFetch('/rhk-snapshots', { method: 'POST', body: JSON.stringify(record) });
          }
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan baseline historis.');
          return;
        }
      }
      pushToast('Baseline historis berhasil disimpan.');
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  const deleteRhkSnapshot = useCallback(
    async (id: string) => {
      setDb((prev) => ({
        ...prev,
        rhk_historis_snapshot: prev.rhk_historis_snapshot.filter((x) => x.id !== id),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch(`/rhk-snapshots/${id}`, { method: 'DELETE' });
        } catch (err) {
          handleApiError(err, 'Gagal menghapus baseline historis.');
          return;
        }
      }
      pushToast('Baseline historis dihapus.', 'info');
    },
    [isPreviewMode, pushToast, handleApiError]
  );

  // Master Tim
  const saveMasterTim = useCallback(
    async (item: Omit<MasterTim, 'id' | 'user_id' | 'created_at'> & { id?: string }) => {
      if (!currentUser) return;
      const record: MasterTim = {
        ...item,
        id: item.id ?? generateId('tim'),
        user_id: currentUser.id,
        created_at: new Date().toISOString(),
      };
      setDb((prev) => {
        const exists = prev.master_tim.some((x) => x.id === record.id);
        return {
          ...prev,
          master_tim: exists
            ? prev.master_tim.map((x) => (x.id === record.id ? { ...x, ...item } : x))
            : [record, ...prev.master_tim],
        };
      });
      if (!isPreviewMode) {
        try {
          if (item.id) {
            await apiFetch(`/master-tim/${item.id}`, { method: 'PUT', body: JSON.stringify(record) });
          } else {
            await apiFetch('/master-tim', { method: 'POST', body: JSON.stringify(record) });
          }
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan data tim kerja.');
          return;
        }
      }
      pushToast('Data tim kerja berhasil disimpan.');
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  const deleteMasterTim = useCallback(
    async (id: string) => {
      setDb((prev) => ({
        ...prev,
        master_tim: prev.master_tim.filter((x) => x.id !== id),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch(`/master-tim/${id}`, { method: 'DELETE' });
        } catch (err) {
          handleApiError(err, 'Gagal menghapus tim kerja.');
          return;
        }
      }
      pushToast('Tim kerja dihapus.', 'info');
    },
    [isPreviewMode, pushToast, handleApiError]
  );

  // Tugas Aktif
  const saveTugas = useCallback(
    async (item: Partial<TugasAktif> & { judul_pekerjaan: string }): Promise<TugasAktif> => {
      if (!currentUser) throw new Error('User belum masuk.');
      const nowIso = new Date().toISOString();
      const isEdit = Boolean(item.id);
      const existing = isEdit ? db.tugas_aktif.find((t) => t.id === item.id) : undefined;
      const skp = db.master_skp.find((s) => s.id === (item.skp_id ?? existing?.skp_id));
      const targetHari =
        item.target_hari_kerja_override ??
        existing?.target_hari_kerja_override ??
        skp?.target_hari_kerja ??
        3;
      const tanggalMasuk = item.tanggal_masuk ?? existing?.tanggal_masuk ?? nowIso;
      const deadlineEst =
        item.deadline_est ??
        existing?.deadline_est ??
        addWorkingDays(tanggalMasuk, targetHari, holidayDateSet).toISOString().slice(0, 10);

      const record: TugasAktif = {
        id: existing?.id ?? generateId('tgs'),
        user_id: currentUser.id,
        judul_pekerjaan: item.judul_pekerjaan.trim(),
        deskripsi: item.deskripsi ?? existing?.deskripsi ?? '',
        sumber_tugas: item.sumber_tugas ?? existing?.sumber_tugas ?? 'Disposisi',
        asal_disposisi: item.asal_disposisi ?? existing?.asal_disposisi ?? null,
        nomor_surat: item.nomor_surat ?? existing?.nomor_surat ?? null,
        tanggal_surat: item.tanggal_surat ?? existing?.tanggal_surat ?? null,
        kategori: item.kategori ?? existing?.kategori ?? 'SKP Utama',
        skp_id: item.skp_id !== undefined ? item.skp_id : (existing?.skp_id ?? null),
        tim_id: item.tim_id !== undefined ? item.tim_id : (existing?.tim_id ?? null),
        target_hari_kerja_override:
          item.target_hari_kerja_override !== undefined
            ? item.target_hari_kerja_override
            : (existing?.target_hari_kerja_override ?? null),
        tanggal_masuk: tanggalMasuk,
        tanggal_mulai_rencana:
          item.tanggal_mulai_rencana ?? existing?.tanggal_mulai_rencana ?? nowIso.slice(0, 10),
        fokus_hari_ini: item.fokus_hari_ini ?? existing?.fokus_hari_ini ?? false,
        urutan_fokus: item.urutan_fokus ?? existing?.urutan_fokus ?? 0,
        status: item.status ?? existing?.status ?? 'Belum Mulai',
        progress_persen:
          item.status === 'Selesai'
            ? 100
            : (item.progress_persen ?? existing?.progress_persen ?? 0),
        total_menit_kerja: existing?.total_menit_kerja ?? 0,
        durasi_kerja_internal_hari: existing?.durasi_kerja_internal_hari ?? 0,
        waktu_tunggu_eksternal_hari: existing?.waktu_tunggu_eksternal_hari ?? 0,
        total_lead_time_hari: existing?.total_lead_time_hari ?? 0,
        deadline_est: deadlineEst,
        selesai_at:
          item.status === 'Selesai'
            ? (existing?.selesai_at ?? nowIso)
            : (item.status ? null : (existing?.selesai_at ?? null)),
        created_at: existing?.created_at ?? nowIso,
        updated_at: nowIso,
      };

      const newLog: LogStatus | null =
        !existing && record.status !== 'Belum Mulai'
          ? {
              id: generateId('log'),
              user_id: currentUser.id,
              tugas_id: record.id,
              status_lama: null,
              status_baru: record.status,
              berubah_at: nowIso,
              catatan: 'Tugas dibuat.',
            }
          : existing && existing.status !== record.status
          ? {
              id: generateId('log'),
              user_id: currentUser.id,
              tugas_id: record.id,
              status_lama: existing.status,
              status_baru: record.status,
              berubah_at: nowIso,
              catatan: 'Perubahan status tugas.',
            }
          : null;

      setDb((prev) => {
        const logs = newLog ? [...prev.log_status, newLog] : prev.log_status;
        const next: KinerjaDatabase = {
          ...prev,
          tugas_aktif: existing
            ? prev.tugas_aktif.map((t) => (t.id === record.id ? record : t))
            : [record, ...prev.tugas_aktif],
          log_status: logs,
        };
        return recalcTaskInDb(next, record.id);
      });

      if (!isPreviewMode) {
        try {
          if (existing) {
            await apiFetch(`/tugas/${existing.id}`, { method: 'PUT', body: JSON.stringify(record) });
          } else {
            await apiFetch('/tugas', { method: 'POST', body: JSON.stringify(record) });
          }
          if (newLog) {
            await apiFetch('/log-status', { method: 'POST', body: JSON.stringify(newLog) });
          }
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan tugas ke database hosting.');
          throw err;
        }
      }
      pushToast(existing ? 'Perubahan tugas disimpan.' : 'Tugas baru berhasil ditambahkan.');
      return record;
    },
    [currentUser, db.tugas_aktif, db.master_skp, holidayDateSet, isPreviewMode, pushToast, recalcTaskInDb, handleApiError]
  );

  const deleteTugas = useCallback(
    async (id: string) => {
      setDb((prev) => ({
        ...prev,
        tugas_aktif: prev.tugas_aktif.filter((t) => t.id !== id),
        sesi_kerja: prev.sesi_kerja.filter((s) => s.tugas_id !== id),
        log_status: prev.log_status.filter((l) => l.tugas_id !== id),
        bukti_dukung: prev.bukti_dukung.filter((b) => b.tugas_id !== id),
      }));
      if (selectedTugasId === id) setSelectedTugasId(null);
      if (!isPreviewMode) {
        try {
          await apiFetch(`/tugas/${id}`, { method: 'DELETE' });
        } catch (err) {
          handleApiError(err, 'Gagal menghapus tugas.');
          return;
        }
      }
      pushToast('Tugas berhasil dihapus.', 'info');
    },
    [selectedTugasId, isPreviewMode, pushToast, handleApiError]
  );

  const changeTugasStatus = useCallback(
    async (tugasId: string, statusBaru: StatusTugas, catatan?: string) => {
      if (!currentUser) return;
      const nowIso = new Date().toISOString();
      const target = db.tugas_aktif.find((t) => t.id === tugasId);
      if (!target || target.status === statusBaru) return;

      const newLog: LogStatus = {
        id: generateId('log'),
        user_id: currentUser.id,
        tugas_id: tugasId,
        status_lama: target.status,
        status_baru: statusBaru,
        berubah_at: nowIso,
        catatan: catatan ?? `Dipindahkan ke status ${statusBaru}.`,
      };

      const closingSessions: SesiKerja[] = [];
      if (statusBaru === 'Selesai' || statusBaru === 'Menunggu Paraf / Reviu') {
        for (const s of db.sesi_kerja) {
          if (s.tugas_id === tugasId && !s.waktu_selesai) {
            const dur = Math.max(
              1,
              Math.round((new Date(nowIso).getTime() - new Date(s.waktu_mulai).getTime()) / 60000)
            );
            closingSessions.push({ ...s, waktu_selesai: nowIso, durasi_menit: dur });
          }
        }
      }

      const nextProgress = statusBaru === 'Selesai' ? 100 : target.progress_persen;
      const nextSelesai = statusBaru === 'Selesai' ? nowIso : null;

      setDb((prev) => {
        const closedMap = new Map(closingSessions.map((c) => [c.id, c]));
        const nextSesi = prev.sesi_kerja.map((s) => closedMap.get(s.id) ?? s);
        const next: KinerjaDatabase = {
          ...prev,
          sesi_kerja: nextSesi,
          log_status: [...prev.log_status, newLog],
          tugas_aktif: prev.tugas_aktif.map((t) =>
            t.id === tugasId
              ? {
                  ...t,
                  status: statusBaru,
                  progress_persen: nextProgress,
                  selesai_at: nextSelesai,
                  updated_at: nowIso,
                }
              : t
          ),
        };
        return recalcTaskInDb(next, tugasId);
      });

      if (!isPreviewMode) {
        try {
          for (const cs of closingSessions) {
            await apiFetch(`/sesi-kerja/${cs.id}`, {
              method: 'PUT',
              body: JSON.stringify(cs),
            });
          }
          await apiFetch('/log-status', { method: 'POST', body: JSON.stringify(newLog) });
          await apiFetch(`/tugas/${tugasId}`, {
            method: 'PUT',
            body: JSON.stringify({
              status: statusBaru,
              progress_persen: nextProgress,
              selesai_at: nextSelesai,
            }),
          });
        } catch (err) {
          handleApiError(err, 'Gagal memperbarui status tugas.');
          return;
        }
      }

      if (statusBaru === 'Selesai') {
        pushToast(`"${target.judul_pekerjaan}" selesai dan disembunyikan dari Fokus Hari Ini.`);
      } else {
        pushToast(`Status diperbarui ke ${statusBaru}.`);
      }
    },
    [currentUser, db.tugas_aktif, db.sesi_kerja, isPreviewMode, pushToast, recalcTaskInDb, handleApiError]
  );

  const toggleFokusHariIni = useCallback(
    async (tugasId: string) => {
      const target = db.tugas_aktif.find((t) => t.id === tugasId);
      if (!target) return;
      const nextVal = !target.fokus_hari_ini;
      const maxOrder = Math.max(0, ...db.tugas_aktif.map((t) => t.urutan_fokus));
      const nextOrder = nextVal ? maxOrder + 1 : 0;
      setDb((prev) => ({
        ...prev,
        tugas_aktif: prev.tugas_aktif.map((t) =>
          t.id === tugasId
            ? { ...t, fokus_hari_ini: nextVal, urutan_fokus: nextOrder, updated_at: new Date().toISOString() }
            : t
        ),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch(`/tugas/${tugasId}`, {
            method: 'PUT',
            body: JSON.stringify({ fokus_hari_ini: nextVal, urutan_fokus: nextOrder }),
          });
        } catch (err) {
          handleApiError(err, 'Gagal memperbarui Fokus Hari Ini.');
          return;
        }
      }
      pushToast(
        nextVal ? 'Ditambahkan ke Fokus Hari Ini.' : 'Dihapus dari Fokus Hari Ini.',
        'info'
      );
    },
    [db.tugas_aktif, isPreviewMode, pushToast, handleApiError]
  );

  // Stop-and-go Timer with MANDATORY Auto-Pause
  const startTimerSession = useCallback(
    async (tugasId: string) => {
      if (!currentUser) return;
      const nowIso = new Date().toISOString();
      const target = db.tugas_aktif.find((t) => t.id === tugasId);
      if (!target) return;

      const activeOther = db.sesi_kerja.find(
        (s) => s.user_id === currentUser.id && !s.waktu_selesai
      );
      if (activeOther?.tugas_id === tugasId) return;

      const pausedTitle = activeOther
        ? db.tugas_aktif.find((t) => t.id === activeOther.tugas_id)?.judul_pekerjaan
        : null;

      const pausedSession: SesiKerja | null = activeOther
        ? {
            ...activeOther,
            waktu_selesai: nowIso,
            durasi_menit: Math.max(
              1,
              Math.round((new Date(nowIso).getTime() - new Date(activeOther.waktu_mulai).getTime()) / 60000)
            ),
          }
        : null;

      const newSession: SesiKerja = {
        id: generateId('sesi'),
        user_id: currentUser.id,
        tugas_id: tugasId,
        waktu_mulai: nowIso,
        waktu_selesai: null,
        durasi_menit: null,
        catatan_sesi: null,
        is_manual_edit: false,
        created_at: nowIso,
      };

      const statusLog: LogStatus | null =
        target.status === 'Belum Mulai'
          ? {
              id: generateId('log'),
              user_id: currentUser.id,
              tugas_id: tugasId,
              status_lama: 'Belum Mulai',
              status_baru: 'Sedang Dikerjakan',
              berubah_at: nowIso,
              catatan: 'Timer sesi kerja dimulai.',
            }
          : target.status === 'Selesai'
          ? {
              id: generateId('log'),
              user_id: currentUser.id,
              tugas_id: tugasId,
              status_lama: 'Selesai',
              status_baru: 'Sedang Dikerjakan',
              berubah_at: nowIso,
              catatan: 'Tugas dibuka kembali lewat timer.',
            }
          : null;

      setDb((prev) => {
        let nextSesi = prev.sesi_kerja.map((s) =>
          pausedSession && s.id === pausedSession.id ? pausedSession : s
        );
        nextSesi = [newSession, ...nextSesi];
        const nextLogs = statusLog ? [...prev.log_status, statusLog] : prev.log_status;
        const nextTasks = statusLog
          ? prev.tugas_aktif.map((t) =>
              t.id === tugasId
                ? { ...t, status: 'Sedang Dikerjakan' as StatusTugas, selesai_at: null, updated_at: nowIso }
                : t
            )
          : prev.tugas_aktif;
        let next: KinerjaDatabase = {
          ...prev,
          sesi_kerja: nextSesi,
          log_status: nextLogs,
          tugas_aktif: nextTasks,
        };
        if (activeOther) next = recalcTaskInDb(next, activeOther.tugas_id);
        return recalcTaskInDb(next, tugasId);
      });

      if (!isPreviewMode) {
        try {
          if (pausedSession) {
            await apiFetch(`/sesi-kerja/${pausedSession.id}`, {
              method: 'PUT',
              body: JSON.stringify(pausedSession),
            });
          }
          await apiFetch('/sesi-kerja', {
            method: 'POST',
            body: JSON.stringify(newSession),
          });
          if (statusLog) {
            await apiFetch(`/tugas/${tugasId}`, {
              method: 'PUT',
              body: JSON.stringify({ status: 'Sedang Dikerjakan', selesai_at: null }),
            });
            await apiFetch('/log-status', { method: 'POST', body: JSON.stringify(statusLog) });
          }
        } catch (err) {
          handleApiError(err, 'Gagal memulai sesi timer.');
          return;
        }
      }

      if (pausedTitle) {
        pushToast(`"${pausedTitle}" dijeda otomatis. Timer beralih ke "${target.judul_pekerjaan}".`, 'info');
      } else {
        pushToast(`Timer dimulai: "${target.judul_pekerjaan}".`);
      }
    },
    [currentUser, db.sesi_kerja, db.tugas_aktif, isPreviewMode, pushToast, recalcTaskInDb, handleApiError]
  );

  const pauseTimerSession = useCallback(
    async (tugasId?: string, catatan?: string) => {
      if (!currentUser) return;
      const nowIso = new Date().toISOString();
      const active = db.sesi_kerja.find(
        (s) =>
          s.user_id === currentUser.id &&
          !s.waktu_selesai &&
          (!tugasId || s.tugas_id === tugasId)
      );
      if (!active) return;
      const dur = Math.max(
        1,
        Math.round((new Date(nowIso).getTime() - new Date(active.waktu_mulai).getTime()) / 60000)
      );
      const updatedSession: SesiKerja = {
        ...active,
        waktu_selesai: nowIso,
        durasi_menit: dur,
        catatan_sesi: catatan !== undefined ? catatan : active.catatan_sesi,
      };

      setDb((prev) => {
        const next: KinerjaDatabase = {
          ...prev,
          sesi_kerja: prev.sesi_kerja.map((s) => (s.id === active.id ? updatedSession : s)),
        };
        return recalcTaskInDb(next, active.tugas_id);
      });

      if (!isPreviewMode) {
        try {
          await apiFetch(`/sesi-kerja/${active.id}`, {
            method: 'PUT',
            body: JSON.stringify(updatedSession),
          });
        } catch (err) {
          handleApiError(err, 'Gagal menjeda sesi timer.');
          return;
        }
      }
      pushToast(`Timer dijeda (${dur} menit dicatat).`, 'info');
    },
    [currentUser, db.sesi_kerja, isPreviewMode, pushToast, recalcTaskInDb, handleApiError]
  );

  const completeTaskWithTimer = useCallback(
    async (tugasId: string, catatan?: string) => {
      await changeTugasStatus(tugasId, 'Selesai', catatan ?? 'Tugas diselesaikan.');
    },
    [changeTugasStatus]
  );

  const saveManualSesi = useCallback(
    async (item: {
      id?: string;
      tugas_id: string;
      waktu_mulai: string;
      waktu_selesai: string;
      catatan_sesi?: string;
      is_manual_edit?: boolean;
    }): Promise<SesiKerja> => {
      if (!currentUser) throw new Error('User belum masuk.');
      const startMs = new Date(item.waktu_mulai).getTime();
      const endMs = new Date(item.waktu_selesai).getTime();
      const durasiMenit = Math.max(1, Math.round((endMs - startMs) / 60000));
      const record: SesiKerja = {
        id: item.id ?? generateId('sesi'),
        user_id: currentUser.id,
        tugas_id: item.tugas_id,
        waktu_mulai: new Date(item.waktu_mulai).toISOString(),
        waktu_selesai: new Date(item.waktu_selesai).toISOString(),
        durasi_menit: durasiMenit,
        catatan_sesi: item.catatan_sesi?.trim() || null,
        is_manual_edit: item.is_manual_edit ?? true,
        created_at: new Date().toISOString(),
      };

      setDb((prev) => {
        const exists = prev.sesi_kerja.some((s) => s.id === record.id);
        const next: KinerjaDatabase = {
          ...prev,
          sesi_kerja: exists
            ? prev.sesi_kerja.map((s) => (s.id === record.id ? record : s))
            : [record, ...prev.sesi_kerja],
        };
        return recalcTaskInDb(next, record.tugas_id);
      });

      if (!isPreviewMode) {
        try {
          if (item.id) {
            await apiFetch(`/sesi-kerja/${item.id}`, { method: 'PUT', body: JSON.stringify(record) });
          } else {
            await apiFetch('/sesi-kerja', { method: 'POST', body: JSON.stringify(record) });
          }
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan sesi kerja.');
          throw err;
        }
      }

      pushToast('Sesi kerja berhasil disimpan.');
      return record;
    },
    [currentUser, isPreviewMode, pushToast, recalcTaskInDb, handleApiError]
  );

  const deleteSesi = useCallback(
    async (sesiId: string) => {
      const target = db.sesi_kerja.find((s) => s.id === sesiId);
      setDb((prev) => {
        const next: KinerjaDatabase = {
          ...prev,
          sesi_kerja: prev.sesi_kerja.filter((s) => s.id !== sesiId),
        };
        return target ? recalcTaskInDb(next, target.tugas_id) : next;
      });
      if (!isPreviewMode) {
        try {
          await apiFetch(`/sesi-kerja/${sesiId}`, { method: 'DELETE' });
        } catch (err) {
          handleApiError(err, 'Gagal menghapus sesi kerja.');
          return;
        }
      }
      pushToast('Sesi kerja dihapus.', 'info');
    },
    [db.sesi_kerja, isPreviewMode, pushToast, recalcTaskInDb, handleApiError]
  );

  // Bukti Dukung
  const addBuktiDukung = useCallback(
    async (item: Omit<BuktiDukung, 'id' | 'user_id' | 'uploaded_at'>): Promise<BuktiDukung> => {
      if (!currentUser) throw new Error('User belum masuk.');
      const record: BuktiDukung = {
        ...item,
        id: generateId('bkt'),
        user_id: currentUser.id,
        uploaded_at: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        bukti_dukung: [record, ...prev.bukti_dukung],
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch('/bukti-dukung', { method: 'POST', body: JSON.stringify(record) });
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan bukti dukung.');
          throw err;
        }
      }
      return record;
    },
    [currentUser, isPreviewMode, handleApiError]
  );

  const deleteBuktiDukung = useCallback(
    async (id: string) => {
      setDb((prev) => ({
        ...prev,
        bukti_dukung: prev.bukti_dukung.filter((b) => b.id !== id),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch(`/bukti-dukung/${id}`, { method: 'DELETE' });
        } catch (err) {
          handleApiError(err, 'Gagal menghapus bukti dukung.');
          return;
        }
      }
      pushToast('Bukti dukung dihapus.', 'info');
    },
    [isPreviewMode, pushToast, handleApiError]
  );

  // Absensi
  const addAbsensi = useCallback(
    async (item: Omit<RiwayatAbsensi, 'id' | 'user_id' | 'created_at'>): Promise<RiwayatAbsensi> => {
      if (!currentUser) throw new Error('User belum masuk.');
      const record: RiwayatAbsensi = {
        ...item,
        id: generateId('abs'),
        user_id: currentUser.id,
        created_at: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        riwayat_absensi: [record, ...prev.riwayat_absensi],
      }));
      if (!isPreviewMode) {
        try {
          const { preview_data_url: _prev, ...payload } = record;
          await apiFetch('/riwayat-absensi', { method: 'POST', body: JSON.stringify(payload) });
        } catch (err) {
          handleApiError(err, 'Gagal menyimpan absensi.');
          throw err;
        }
      }
      pushToast('Riwayat absensi berhasil disimpan.');
      return record;
    },
    [currentUser, isPreviewMode, pushToast, handleApiError]
  );

  const deleteAbsensi = useCallback(
    async (id: string) => {
      setDb((prev) => ({
        ...prev,
        riwayat_absensi: prev.riwayat_absensi.filter((a) => a.id !== id),
      }));
      if (!isPreviewMode) {
        try {
          await apiFetch(`/riwayat-absensi/${id}`, { method: 'DELETE' });
        } catch (err) {
          handleApiError(err, 'Gagal menghapus riwayat absensi.');
          return;
        }
      }
      pushToast('Riwayat absensi dihapus.', 'info');
    },
    [isPreviewMode, pushToast, handleApiError]
  );

  const resetPreviewData = useCallback(() => {
    if (!isPreviewMode) return;
    const seed = createSeedDatabase();
    setDb(seed);
    setCurrentUserId(DEMO_ADMIN_ID);
    setSelectedTahun(new Date().getFullYear());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    localStorage.setItem(SESSION_KEY, DEMO_ADMIN_ID);
    pushToast('Data pratinjau lokal dikembalikan ke kondisi awal.', 'info');
  }, [isPreviewMode, pushToast, setSelectedTahun]);

  const openLogModal = useCallback((tugasId?: string | null) => {
    setLogModal({ open: true, tugasId: tugasId ?? null });
  }, []);

  const closeLogModal = useCallback(() => {
    setLogModal({ open: false, tugasId: null });
  }, []);

  const value: KinerjaContextValue = {
    isPreviewMode,
    isLoading,
    currentUser,
    authError,
    theme,
    toggleTheme,
    selectedTahun,
    setSelectedTahun,
    availableTahun,
    oneDriveAccount,
    setOneDriveAccount,
    profilesForAdmin,
    rhkPimpinan,
    masterSkp,
    rencanaAksi,
    rhkSnapshots,
    masterTim,
    tugasAktif,
    sesiKerja,
    logStatus,
    buktiDukung,
    riwayatAbsensi,
    hariLibur: db.hari_libur,
    holidayDateSet,
    signIn,
    signUp,
    signOut,
    enterDemoAccount,
    toasts,
    pushToast,
    dismissToast,
    logModal,
    openLogModal,
    closeLogModal,
    selectedTugasId,
    openTugasDrawer: setSelectedTugasId,
    updateOwnProfile,
    adminCreateUser,
    adminUpdateProfile,
    adminDeleteUser,
    addHariLibur,
    updateHariLibur,
    deleteHariLibur,
    importHariLibur,
    saveRhkPimpinan,
    deleteRhkPimpinan,
    saveMasterSkp,
    deleteMasterSkp,
    copyRhkFromYear,
    saveRencanaAksi,
    deleteRencanaAksi,
    saveRhkSnapshot,
    deleteRhkSnapshot,
    saveMasterTim,
    deleteMasterTim,
    saveTugas,
    deleteTugas,
    changeTugasStatus,
    toggleFokusHariIni,
    recomputeTaskMetrics,
    startTimerSession,
    pauseTimerSession,
    completeTaskWithTimer,
    saveManualSesi,
    deleteSesi,
    addBuktiDukung,
    deleteBuktiDukung,
    addAbsensi,
    deleteAbsensi,
    resetPreviewData,
  };

  return <KinerjaContext.Provider value={value}>{children}</KinerjaContext.Provider>;
}

export function useKinerja(): KinerjaContextValue {
  const ctx = useContext(KinerjaContext);
  if (!ctx) {
    throw new Error('useKinerja must be used inside KinerjaProvider');
  }
  return ctx;
}
