-- ============================================================================
-- KinerjaKu ASN — Skema Database MySQL / MariaDB (Shared Hosting cPanel)
-- ============================================================================
-- Cara pakai:
-- 1. Buat database & user MySQL di menu cPanel -> "MySQL® Databases".
-- 2. Berikan ALL PRIVILEGES user ke database tersebut.
-- 3. Buka phpMyAdmin -> pilih database -> tab "Import" -> unggah file ini.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+07:00';

-- 1. Profiles (Akun Pegawai — password_hash HANYA disimpan di server)
CREATE TABLE IF NOT EXISTS profiles (
  id VARCHAR(64) PRIMARY KEY,
  nama_lengkap VARCHAR(180) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  nip VARCHAR(40) DEFAULT NULL,
  jabatan VARCHAR(180) DEFAULT NULL,
  role ENUM('admin', 'user') NOT NULL DEFAULT 'user',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  batas_pengingat_timer_jam INT NOT NULL DEFAULT 4,
  jam_kerja_mulai VARCHAR(5) NOT NULL DEFAULT '07:30',
  jam_kerja_selesai VARCHAR(5) NOT NULL DEFAULT '16:00',
  jam_kerja_jumat_mulai VARCHAR(5) NOT NULL DEFAULT '07:30',
  jam_kerja_jumat_selesai VARCHAR(5) NOT NULL DEFAULT '16:30',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_profiles_role (role),
  INDEX idx_profiles_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sesi login opaque token (disimpan sebagai SHA-256 hash)
CREATE TABLE IF NOT EXISTS user_sessions (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  INDEX idx_sessions_user (user_id),
  INDEX idx_sessions_exp (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Master RHK Pimpinan (Pertahun, Privat per user)
CREATE TABLE IF NOT EXISTS master_rhk_pimpinan (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  tahun INT NOT NULL,
  kode_pimpinan VARCHAR(32) NOT NULL,
  uraian_rhk_pimpinan TEXT NOT NULL,
  jabatan_pimpinan VARCHAR(180) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_rhkp_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  INDEX idx_rhkp_user_tahun (user_id, tahun)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Master SKP / RHK Pribadi (Pertahun, Privat per user)
CREATE TABLE IF NOT EXISTS master_skp (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  tahun INT NOT NULL,
  rhk_pimpinan_id VARCHAR(64) DEFAULT NULL,
  kode_rhk VARCHAR(32) NOT NULL,
  nama_rhk TEXT NOT NULL,
  kategori ENUM('SKP Utama', 'Tambahan') NOT NULL DEFAULT 'SKP Utama',
  indikator_kuantitas TEXT NOT NULL,
  target_kuantitas_persen DECIMAL(6,2) NOT NULL DEFAULT 100.00,
  target_kuantitas_jumlah INT DEFAULT NULL,
  target_kuantitas_teks VARCHAR(120) DEFAULT NULL,
  satuan VARCHAR(64) NOT NULL DEFAULT 'Dokumen',
  indikator_waktu TEXT NOT NULL,
  target_hari_kerja INT NOT NULL DEFAULT 3,
  target_waktu_teks VARCHAR(120) DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_skp_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_skp_pimpinan FOREIGN KEY (rhk_pimpinan_id) REFERENCES master_rhk_pimpinan(id) ON DELETE SET NULL,
  INDEX idx_skp_user_tahun (user_id, tahun)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Rencana Aksi Triwulanan (TW I - IV, Pertahun)
CREATE TABLE IF NOT EXISTS rencana_aksi_triwulan (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  skp_id VARCHAR(64) NOT NULL,
  tahun INT NOT NULL,
  triwulan TINYINT NOT NULL,
  uraian_rencana_aksi TEXT NOT NULL,
  target_aksi VARCHAR(255) NOT NULL DEFAULT '',
  realisasi_aksi VARCHAR(255) NOT NULL DEFAULT '',
  status ENUM('Belum Mulai', 'Berjalan', 'Tercapai') NOT NULL DEFAULT 'Belum Mulai',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_ra_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_ra_skp FOREIGN KEY (skp_id) REFERENCES master_skp(id) ON DELETE CASCADE,
  INDEX idx_ra_user_tahun (user_id, tahun, triwulan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Snapshot Historis RHK (Baseline MoM / QoQ / YoY)
CREATE TABLE IF NOT EXISTS rhk_historis_snapshot (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  skp_id VARCHAR(64) NOT NULL,
  tipe_periode ENUM('bulanan', 'triwulanan', 'tahunan') NOT NULL,
  label_periode VARCHAR(80) NOT NULL,
  capaian_kuantitas_persen DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  rerata_waktu_hari_kerja DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_snap_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_snap_skp FOREIGN KEY (skp_id) REFERENCES master_skp(id) ON DELETE CASCADE,
  INDEX idx_snap_user_skp (user_id, skp_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Master Tim Kerja / Kepanitiaan
CREATE TABLE IF NOT EXISTS master_tim (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  nama_tim VARCHAR(255) NOT NULL,
  nomor_sk VARCHAR(120) NOT NULL DEFAULT '',
  peran VARCHAR(120) NOT NULL DEFAULT '',
  deskripsi_tugas TEXT NOT NULL,
  periode_mulai DATE DEFAULT NULL,
  periode_selesai DATE DEFAULT NULL,
  status ENUM('Aktif', 'Selesai') NOT NULL DEFAULT 'Aktif',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_tim_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  INDEX idx_tim_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tugas Aktif & Arsip
CREATE TABLE IF NOT EXISTS tugas_aktif (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  judul_pekerjaan VARCHAR(255) NOT NULL,
  deskripsi TEXT NOT NULL,
  sumber_tugas ENUM('Disposisi', 'Inisiatif Sendiri', 'Penugasan Tim Kerja') NOT NULL DEFAULT 'Disposisi',
  asal_disposisi VARCHAR(180) DEFAULT NULL,
  nomor_surat VARCHAR(120) DEFAULT NULL,
  tanggal_surat DATE DEFAULT NULL,
  kategori ENUM('SKP Utama', 'Tugas Tambahan / Kepanitiaan', 'Tim Kerja') NOT NULL DEFAULT 'SKP Utama',
  skp_id VARCHAR(64) DEFAULT NULL,
  tim_id VARCHAR(64) DEFAULT NULL,
  target_hari_kerja_override INT DEFAULT NULL,
  tanggal_masuk DATETIME(3) NOT NULL,
  tanggal_mulai_rencana DATE DEFAULT NULL,
  fokus_hari_ini TINYINT(1) NOT NULL DEFAULT 0,
  urutan_fokus INT NOT NULL DEFAULT 0,
  status ENUM('Belum Mulai', 'Sedang Dikerjakan', 'Menunggu Paraf / Reviu', 'Revisi', 'Selesai') NOT NULL DEFAULT 'Belum Mulai',
  progress_persen INT NOT NULL DEFAULT 0,
  total_menit_kerja INT NOT NULL DEFAULT 0,
  durasi_kerja_internal_hari DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  waktu_tunggu_eksternal_hari DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  total_lead_time_hari DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  deadline_est DATE DEFAULT NULL,
  selesai_at DATETIME(3) DEFAULT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_tugas_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_tugas_skp FOREIGN KEY (skp_id) REFERENCES master_skp(id) ON DELETE SET NULL,
  CONSTRAINT fk_tugas_tim FOREIGN KEY (tim_id) REFERENCES master_tim(id) ON DELETE SET NULL,
  INDEX idx_tugas_user_status (user_id, status),
  INDEX idx_tugas_user_skp (user_id, skp_id),
  INDEX idx_tugas_user_masuk (user_id, tanggal_masuk)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Sesi Kerja (Stopwatch Stop-and-Go & Entri Manual)
CREATE TABLE IF NOT EXISTS sesi_kerja (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  tugas_id VARCHAR(64) NOT NULL,
  waktu_mulai DATETIME(3) NOT NULL,
  waktu_selesai DATETIME(3) DEFAULT NULL,
  durasi_menit INT DEFAULT NULL,
  catatan_sesi TEXT DEFAULT NULL,
  is_manual_edit TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_sesi_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_sesi_tugas FOREIGN KEY (tugas_id) REFERENCES tugas_aktif(id) ON DELETE CASCADE,
  INDEX idx_sesi_user_mulai (user_id, waktu_mulai),
  INDEX idx_sesi_tugas (tugas_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Log Perubahan Status (Dasar Perhitungan Target Kinerja Terpisah)
CREATE TABLE IF NOT EXISTS log_status (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  tugas_id VARCHAR(64) NOT NULL,
  status_lama VARCHAR(40) DEFAULT NULL,
  status_baru VARCHAR(40) NOT NULL,
  berubah_at DATETIME(3) NOT NULL,
  catatan TEXT DEFAULT NULL,
  CONSTRAINT fk_log_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_log_tugas FOREIGN KEY (tugas_id) REFERENCES tugas_aktif(id) ON DELETE CASCADE,
  INDEX idx_log_user_tugas (user_id, tugas_id, berubah_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Bukti Dukung (Metadata File OneDrive / Tautan Manual)
CREATE TABLE IF NOT EXISTS bukti_dukung (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  tugas_id VARCHAR(64) NOT NULL,
  sesi_id VARCHAR(64) DEFAULT NULL,
  sumber ENUM('onedrive_upload', 'manual_link') NOT NULL DEFAULT 'onedrive_upload',
  nama_file_asli VARCHAR(255) NOT NULL,
  nama_file_standar VARCHAR(255) NOT NULL,
  ukuran_bytes BIGINT NOT NULL DEFAULT 0,
  mime_type VARCHAR(160) NOT NULL DEFAULT 'application/octet-stream',
  onedrive_item_id VARCHAR(180) DEFAULT NULL,
  onedrive_path VARCHAR(500) DEFAULT NULL,
  web_url VARCHAR(1000) NOT NULL,
  uploaded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_bukti_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_bukti_tugas FOREIGN KEY (tugas_id) REFERENCES tugas_aktif(id) ON DELETE CASCADE,
  CONSTRAINT fk_bukti_sesi FOREIGN KEY (sesi_id) REFERENCES sesi_kerja(id) ON DELETE SET NULL,
  INDEX idx_bukti_user_tugas (user_id, tugas_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Riwayat Absensi Timemark (Privat per user)
CREATE TABLE IF NOT EXISTS riwayat_absensi (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  jenis_absen ENUM('Masuk', 'Pulang', 'Dinas Luar', 'Kegiatan') NOT NULL,
  waktu_absen DATETIME(3) NOT NULL,
  latitude DECIMAL(10,7) DEFAULT NULL,
  longitude DECIMAL(10,7) DEFAULT NULL,
  lokasi_teks VARCHAR(255) NOT NULL,
  catatan TEXT DEFAULT NULL,
  nama_file_standar VARCHAR(255) NOT NULL,
  onedrive_item_id VARCHAR(180) DEFAULT NULL,
  onedrive_path VARCHAR(500) DEFAULT NULL,
  web_url VARCHAR(1000) DEFAULT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_absen_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  INDEX idx_absen_user_waktu (user_id, waktu_absen)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Kalender Hari Libur Nasional & Cuti Bersama (Global, dikelola Admin)
CREATE TABLE IF NOT EXISTS hari_libur (
  id VARCHAR(64) PRIMARY KEY,
  tanggal DATE NOT NULL UNIQUE,
  keterangan VARCHAR(255) NOT NULL,
  created_by VARCHAR(64) DEFAULT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_libur_creator FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed awal Hari Libur Nasional & Cuti Bersama 2026-2027
INSERT INTO hari_libur (id, tanggal, keterangan) VALUES
  ('lib-2026-0101', '2026-01-01', 'Tahun Baru Masehi 2026'),
  ('lib-2026-0116', '2026-01-16', 'Isra Mikraj Nabi Muhammad SAW'),
  ('lib-2026-0217', '2026-02-17', 'Tahun Baru Imlek 2577 Kongzili'),
  ('lib-2026-0319', '2026-03-19', 'Hari Suci Nyepi Tahun Baru Saka 1948'),
  ('lib-2026-0320', '2026-03-20', 'Hari Raya Idul Fitri 1447 Hijriah'),
  ('lib-2026-0321', '2026-03-21', 'Hari Raya Idul Fitri 1447 Hijriah'),
  ('lib-2026-0323', '2026-03-23', 'Cuti Bersama Idul Fitri 1447 H'),
  ('lib-2026-0403', '2026-04-03', 'Wafat Yesus Kristus'),
  ('lib-2026-0501', '2026-05-01', 'Hari Buruh Internasional'),
  ('lib-2026-0514', '2026-05-14', 'Kenaikan Yesus Kristus'),
  ('lib-2026-0527', '2026-05-27', 'Hari Raya Idul Adha 1447 Hijriah'),
  ('lib-2026-0531', '2026-05-31', 'Hari Raya Waisak 2570 BE'),
  ('lib-2026-0601', '2026-06-01', 'Hari Lahir Pancasila'),
  ('lib-2026-0616', '2026-06-16', 'Tahun Baru Islam 1448 Hijriah'),
  ('lib-2026-0817', '2026-08-17', 'Hari Kemerdekaan Republik Indonesia'),
  ('lib-2026-0825', '2026-08-25', 'Maulid Nabi Muhammad SAW'),
  ('lib-2026-1225', '2026-12-25', 'Hari Raya Natal'),
  ('lib-2027-0101', '2027-01-01', 'Tahun Baru Masehi 2027'),
  ('lib-2027-0206', '2027-02-06', 'Tahun Baru Imlek 2578 Kongzili'),
  ('lib-2027-0310', '2027-03-10', 'Hari Raya Idul Fitri 1448 Hijriah'),
  ('lib-2027-0311', '2027-03-11', 'Hari Raya Idul Fitri 1448 Hijriah'),
  ('lib-2027-0817', '2027-08-17', 'Hari Kemerdekaan Republik Indonesia'),
  ('lib-2027-1225', '2027-12-25', 'Hari Raya Natal')
ON DUPLICATE KEY UPDATE keterangan = VALUES(keterangan);
