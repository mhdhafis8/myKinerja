import type { JenisAbsen, KategoriTugas } from '../types/kinerja';
import { toISODateLocal, toYearMonth } from './dateUtils';

/**
 * Sanitasi karakter terlarang OneDrive/SharePoint: \ / : * ? " < > | # %
 * Merapikan spasi menjadi strip (-) dan memotong panjang teks.
 */
export function sanitizeOneDriveSegment(input: string, maxLength = 40): string {
  const cleaned = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\\/:*?"<>|#%]+/g, ' ')
    .replace(/[^a-zA-Z0-9\s\-_]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  if (!cleaned) return 'Dokumen';
  if (cleaned.length <= maxLength) return cleaned;
  return cleaned.slice(0, maxLength).replace(/-+$/g, '');
}

export function extractExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot <= 0 || dot === filename.length - 1) return '';
  return filename
    .slice(dot + 1)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10);
}

export interface StandardFilenameParams {
  kodeRhk?: string | null;
  kodeTim?: string | null;
  judulTugas: string;
  tanggal?: string | Date | null;
  namaFileAsli: string;
  existingNames?: string[];
  batchIndex?: number;
}

/**
 * Format wajib: {KODE_RHK}_{Judul-Tugas-Ringkas}_{YYYY-MM-DD}{_Suffix}.{ext}
 * Gunakan kodeTim atau NONRHK bila tugas tidak tertaut ke RHK.
 */
export function buildStandardFileName(params: StandardFilenameParams): string {
  const rawKode = params.kodeRhk?.trim() || params.kodeTim?.trim() || 'NONRHK';
  const kode = sanitizeOneDriveSegment(rawKode, 16).toUpperCase();
  const judul = sanitizeOneDriveSegment(params.judulTugas, 40);
  const tanggal = toISODateLocal(params.tanggal ?? new Date());
  const ext = extractExtension(params.namaFileAsli);
  const extPart = ext ? `.${ext}` : '';

  const base = `${kode}_${judul}_${tanggal}`;
  const existingSet = new Set((params.existingNames ?? []).map((n) => n.toLowerCase()));

  if (params.batchIndex && params.batchIndex > 1) {
    let idx = params.batchIndex;
    let candidate = `${base}_${String(idx).padStart(2, '0')}${extPart}`;
    while (existingSet.has(candidate.toLowerCase())) {
      idx += 1;
      candidate = `${base}_${String(idx).padStart(2, '0')}${extPart}`;
    }
    return candidate;
  }

  let candidate = `${base}${extPart}`;
  let counter = 2;
  while (existingSet.has(candidate.toLowerCase())) {
    candidate = `${base}_${String(counter).padStart(2, '0')}${extPart}`;
    counter += 1;
  }
  return candidate;
}

export interface OneDriveFolderParams {
  tahun?: number;
  kategori: KategoriTugas;
  kodeRhk?: string | null;
  namaTim?: string | null;
  tanggal?: string | Date | null;
  judulTugas: string;
}

/**
 * Struktur folder otomatis OneDrive:
 * KinerjaASN/{Tahun}/{Kategori}/{KODE_RHK_atau_Nama_Tim_atau_Umum}/{YYYY-MM-DD_Judul_Tugas_Ringkas}/
 */
export function buildOneDriveFolderPath(params: OneDriveFolderParams): string {
  const dateStr = toISODateLocal(params.tanggal ?? new Date());
  const tahun = params.tahun ?? Number(dateStr.slice(0, 4));
  const kategoriFolder =
    params.kategori === 'SKP Utama'
      ? 'SKP-Utama'
      : params.kategori === 'Tim Kerja'
      ? 'Tim-Kerja'
      : 'Tugas-Tambahan';

  const subFolderRaw = params.kodeRhk?.trim() || params.namaTim?.trim() || 'Umum';
  const subFolder = sanitizeOneDriveSegment(subFolderRaw, 32);
  const taskFolder = `${dateStr}_${sanitizeOneDriveSegment(params.judulTugas, 40)}`;

  return `KinerjaASN/${tahun}/${kategoriFolder}/${subFolder}/${taskFolder}`;
}

/**
 * Format absensi: Absen_{Jenis}_{YYYY-MM-DD}_{HH-mm}.jpg
 */
export function buildAbsensiFileName(jenis: JenisAbsen, waktu: Date = new Date()): string {
  const jenisClean = sanitizeOneDriveSegment(jenis, 20);
  const tanggal = toISODateLocal(waktu);
  const hh = String(waktu.getHours()).padStart(2, '0');
  const mm = String(waktu.getMinutes()).padStart(2, '0');
  return `Absen_${jenisClean}_${tanggal}_${hh}-${mm}.jpg`;
}

/**
 * Struktur folder absensi OneDrive: KinerjaASN/{Tahun}/Absensi/{YYYY-MM}/
 */
export function buildAbsensiFolderPath(waktu: Date = new Date()): string {
  const tahun = waktu.getFullYear();
  const ym = toYearMonth(waktu);
  return `KinerjaASN/${tahun}/Absensi/${ym}`;
}
