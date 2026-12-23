export type UserRole = 'admin' | 'user';

export interface Profile {
  id: string;
  nama_lengkap: string;
  email: string;
  nip?: string | null;
  jabatan?: string | null;
  role: UserRole;
  is_active: boolean;
  batas_pengingat_timer_jam: number;
  jam_kerja_mulai: string; // '07:30'
  jam_kerja_selesai: string; // '16:00'
  jam_kerja_jumat_mulai?: string; // '07:30'
  jam_kerja_jumat_selesai?: string; // '16:30'
  created_at: string;
}

export interface MasterRhkPimpinan {
  id: string;
  user_id: string;
  tahun: number;
  kode_pimpinan: string;
  uraian_rhk_pimpinan: string;
  jabatan_pimpinan: string;
  created_at: string;
}

export type KategoriSkp = 'SKP Utama' | 'Tambahan';

export interface MasterSkp {
  id: string;
  user_id: string;
  tahun: number;
  rhk_pimpinan_id?: string | null;
  kode_rhk: string;
  nama_rhk: string;
  kategori: KategoriSkp;
  indikator_kuantitas: string;
  target_kuantitas_persen: number;
  target_kuantitas_jumlah?: number | null;
  target_kuantitas_teks?: string | null; // contoh: '100%', '12 Dokumen', '4 Laporan'
  satuan: string;
  indikator_waktu: string;
  target_hari_kerja: number;
  target_waktu_teks?: string | null; // contoh: '3 Hari Kerja', 'H-3', '1 Bulan'
  is_active: boolean;
  created_at: string;
}

export type StatusRencanaAksi = 'Belum Mulai' | 'Berjalan' | 'Tercapai';

export interface RencanaAksiTriwulan {
  id: string;
  user_id: string;
  skp_id: string;
  tahun: number;
  triwulan: 1 | 2 | 3 | 4;
  uraian_rencana_aksi: string;
  target_aksi: string;
  realisasi_aksi: string;
  status: StatusRencanaAksi;
  created_at: string;
}

export type TipePeriodeSnapshot = 'bulanan' | 'triwulanan' | 'tahunan';

export interface RhkHistorisSnapshot {
  id: string;
  user_id: string;
  skp_id: string;
  tipe_periode: TipePeriodeSnapshot;
  label_periode: string;
  capaian_kuantitas_persen: number;
  rerata_waktu_hari_kerja: number;
  created_at: string;
}

export type StatusTim = 'Aktif' | 'Selesai';

export interface MasterTim {
  id: string;
  user_id: string;
  nama_tim: string;
  nomor_sk: string;
  peran: string;
  deskripsi_tugas: string;
  periode_mulai?: string | null;
  periode_selesai?: string | null;
  status: StatusTim;
  created_at: string;
}

export type SumberTugas = 'Disposisi' | 'Inisiatif Sendiri' | 'Penugasan Tim Kerja';
export type KategoriTugas = 'SKP Utama' | 'Tugas Tambahan / Kepanitiaan' | 'Tim Kerja';
export type StatusTugas =
  | 'Belum Mulai'
  | 'Sedang Dikerjakan'
  | 'Menunggu Paraf / Reviu'
  | 'Revisi'
  | 'Selesai';

export interface TugasAktif {
  id: string;
  user_id: string;
  judul_pekerjaan: string;
  deskripsi: string;
  sumber_tugas: SumberTugas;
  asal_disposisi?: string | null;
  nomor_surat?: string | null;
  tanggal_surat?: string | null;
  kategori: KategoriTugas;
  skp_id?: string | null;
  tim_id?: string | null;
  target_hari_kerja_override?: number | null;
  tanggal_masuk: string;
  tanggal_mulai_rencana?: string | null;
  fokus_hari_ini: boolean;
  urutan_fokus: number;
  status: StatusTugas;
  progress_persen: number;
  total_menit_kerja: number;
  durasi_kerja_internal_hari: number;
  waktu_tunggu_eksternal_hari: number;
  total_lead_time_hari: number;
  deadline_est?: string | null;
  selesai_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SesiKerja {
  id: string;
  user_id: string;
  tugas_id: string;
  waktu_mulai: string;
  waktu_selesai?: string | null;
  durasi_menit?: number | null;
  catatan_sesi?: string | null;
  is_manual_edit: boolean;
  created_at: string;
}

export interface LogStatus {
  id: string;
  user_id: string;
  tugas_id: string;
  status_lama?: StatusTugas | null;
  status_baru: StatusTugas;
  berubah_at: string;
  catatan?: string | null;
}

export type SumberBukti = 'onedrive_upload' | 'manual_link';

export interface BuktiDukung {
  id: string;
  user_id: string;
  tugas_id: string;
  sesi_id?: string | null;
  sumber: SumberBukti;
  nama_file_asli: string;
  nama_file_standar: string;
  ukuran_bytes: number;
  mime_type: string;
  onedrive_item_id?: string | null;
  onedrive_path?: string | null;
  web_url: string;
  uploaded_at: string;
}

export type JenisAbsen = 'Masuk' | 'Pulang' | 'Dinas Luar' | 'Kegiatan';

export interface RiwayatAbsensi {
  id: string;
  user_id: string;
  jenis_absen: JenisAbsen;
  waktu_absen: string;
  latitude?: number | null;
  longitude?: number | null;
  lokasi_teks: string;
  catatan?: string | null;
  nama_file_standar: string;
  onedrive_item_id?: string | null;
  onedrive_path?: string | null;
  web_url?: string | null;
  preview_data_url?: string | null;
  created_at: string;
}

export interface HariLibur {
  id: string;
  tanggal: string; // YYYY-MM-DD
  keterangan: string;
  created_by?: string | null;
  created_at: string;
}

export type StatusTargetWarna = 'aman' | 'mendekati' | 'lewat';

export interface HasilTargetKinerja {
  durasi_kerja_internal_hari: number;
  waktu_tunggu_eksternal_hari: number;
  total_lead_time_hari: number;
  target_hari_kerja: number;
  sisa_hari_kerja: number;
  status_warna: StatusTargetWarna;
  label_status: string;
}

export interface TrendComparison {
  label: string;
  tipe: TipePeriodeSnapshot;
  deltaKuantitas: number | null;
  deltaWaktu: number | null;
  waktuMembaik: boolean | null; // waktu lebih cepat = positif
  baselineLabel: string | null;
}

export interface KinerjaDatabase {
  profiles: Profile[];
  master_rhk_pimpinan: MasterRhkPimpinan[];
  master_skp: MasterSkp[];
  rencana_aksi_triwulan: RencanaAksiTriwulan[];
  rhk_historis_snapshot: RhkHistorisSnapshot[];
  master_tim: MasterTim[];
  tugas_aktif: TugasAktif[];
  sesi_kerja: SesiKerja[];
  log_status: LogStatus[];
  bukti_dukung: BuktiDukung[];
  riwayat_absensi: RiwayatAbsensi[];
  hari_libur: HariLibur[];
}

export type AppRoute =
  | '/'
  | '/tugas'
  | '/master-skp'
  | '/master-tim'
  | '/laporan'
  | '/absensi'
  | '/pengaturan'
  | '/admin'
  | '/login';

export const STATUS_TUGAS_LIST: StatusTugas[] = [
  'Belum Mulai',
  'Sedang Dikerjakan',
  'Menunggu Paraf / Reviu',
  'Revisi',
  'Selesai',
];

export const SUMBER_TUGAS_LIST: SumberTugas[] = [
  'Disposisi',
  'Inisiatif Sendiri',
  'Penugasan Tim Kerja',
];

export const KATEGORI_TUGAS_LIST: KategoriTugas[] = [
  'SKP Utama',
  'Tugas Tambahan / Kepanitiaan',
  'Tim Kerja',
];

export const JENIS_ABSEN_LIST: JenisAbsen[] = [
  'Masuk',
  'Pulang',
  'Dinas Luar',
  'Kegiatan',
];
