-- ============================================================================
-- KinerjaKu ASN — Upgrade Skema Database MySQL (Jalankan sekali di phpMyAdmin)
-- Pilih database Anda di panel kiri phpMyAdmin sebelum menjalankan kueri ini.
-- ============================================================================

ALTER TABLE profiles
  ADD COLUMN jam_kerja_jumat_mulai VARCHAR(5) NOT NULL DEFAULT '07:30' AFTER jam_kerja_selesai,
  ADD COLUMN jam_kerja_jumat_selesai VARCHAR(5) NOT NULL DEFAULT '16:30' AFTER jam_kerja_jumat_mulai;

ALTER TABLE master_skp
  ADD COLUMN target_kuantitas_teks VARCHAR(120) DEFAULT NULL AFTER target_kuantitas_jumlah,
  ADD COLUMN target_waktu_teks VARCHAR(120) DEFAULT NULL AFTER target_hari_kerja;
