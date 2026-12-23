const BULAN_PENDEK_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const BULAN_PANJANG_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const HARI_ID = [
  'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu',
];

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Format: 23 Des 2026 */
export function formatTanggalID(value: string | Date | null | undefined): string {
  const d = toDate(value);
  if (!d) return '-';
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = BULAN_PENDEK_ID[d.getMonth()];
  const yyyy = d.getFullYear();
  return `${dd} ${mmm} ${yyyy}`;
}

/** Format: Senin, 23 Desember 2026 */
export function formatTanggalLengkapID(value: string | Date | null | undefined): string {
  const d = toDate(value);
  if (!d) return '-';
  return `${HARI_ID[d.getDay()]}, ${d.getDate()} ${BULAN_PANJANG_ID[d.getMonth()]} ${d.getFullYear()}`;
}

/** Format: 14:35 (24 jam) */
export function formatJamID(value: string | Date | null | undefined): string {
  const d = toDate(value);
  if (!d) return '-';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Format: 14:35:09 */
export function formatJamDetikID(value: string | Date | null | undefined): string {
  const d = toDate(value);
  if (!d) return '-';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/** Format: 23 Des 2026 · 14:35 WIB */
export function formatTanggalJamID(value: string | Date | null | undefined): string {
  const d = toDate(value);
  if (!d) return '-';
  return `${formatTanggalID(d)} · ${formatJamID(d)} WIB`;
}

/** Format: YYYY-MM-DD (local time) */
export function toISODateLocal(value: string | Date | null | undefined): string {
  const d = toDate(value) ?? new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Format: YYYY-MM */
export function toYearMonth(value: string | Date | null | undefined): string {
  const d = toDate(value) ?? new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Format stopwatch: 01:24:09 */
export function formatStopwatch(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Format durasi ringkas: 2 jam 45 menit */
export function formatDurasiMenit(totalMenit: number): string {
  const safe = Math.max(0, Math.round(totalMenit));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m} mnt`;
  if (m === 0) return `${h} jam`;
  return `${h} jam ${m} mnt`;
}

export function formatAngkaID(value: number, decimals = 1): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function getQuarter(date: Date = new Date()): 1 | 2 | 3 | 4 {
  return (Math.floor(date.getMonth() / 3) + 1) as 1 | 2 | 3 | 4;
}

export function getQuarterLabel(triwulan: 1 | 2 | 3 | 4): string {
  const map: Record<1 | 2 | 3 | 4, string> = {
    1: 'TW I',
    2: 'TW II',
    3: 'TW III',
    4: 'TW IV',
  };
  return map[triwulan];
}

export function isSameLocalDay(a: string | Date, b: string | Date): boolean {
  return toISODateLocal(a) === toISODateLocal(b);
}

export function startOfLocalWeek(date: Date = new Date()): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day; // Senin awal minggu
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
