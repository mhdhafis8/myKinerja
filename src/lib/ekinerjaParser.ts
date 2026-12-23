export interface ParsedEkinerjaBlock {
  kode_rhk?: string;
  nama_rhk?: string;
  indikator_kuantitas?: string;
  target_kuantitas_persen?: number;
  satuan?: string;
  indikator_waktu?: string;
  target_hari_kerja?: number;
}

/**
 * Mengurai teks blok copy-paste dari aplikasi e-Kinerja BKN
 * menjadi field-field terstruktur untuk form Master RHK.
 */
export function parseEkinerjaBlock(raw: string): ParsedEkinerjaBlock {
  const result: ParsedEkinerjaBlock = {};
  if (!raw || !raw.trim()) return result;

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const clean = line.replace(/\s+/g, ' ');
    const lower = clean.toLowerCase();

    if (/^(kode|kode\s*rhk)\s*[:=-]/i.test(clean)) {
      result.kode_rhk = clean.split(/[:=-]/).slice(1).join(':').trim().toUpperCase();
      continue;
    }

    if (/^(rhk|rencana\s*hasil\s*kerja|nama\s*rhk)\s*[:=-]/i.test(clean)) {
      result.nama_rhk = clean.split(/[:=-]/).slice(1).join(':').trim();
      continue;
    }

    if (/^(aspek\s*)?kuantitas|indikator\s*kuantitas/i.test(lower)) {
      const value = clean.includes(':') ? clean.split(':').slice(1).join(':').trim() : clean;
      result.indikator_kuantitas = value;
      const pctMatch = value.match(/(\d+(?:[.,]\d+)?)\s*%/);
      if (pctMatch) {
        result.target_kuantitas_persen = Number(pctMatch[1].replace(',', '.'));
      }
      continue;
    }

    if (/^(aspek\s*)?waktu|indikator\s*waktu/i.test(lower)) {
      const value = clean.includes(':') ? clean.split(':').slice(1).join(':').trim() : clean;
      result.indikator_waktu = value;
      const hariMatch = value.match(/(\d+)\s*hari/i);
      if (hariMatch) {
        result.target_hari_kerja = Number(hariMatch[1]);
      }
      continue;
    }

    if (/^satuan\s*[:=-]/i.test(clean)) {
      result.satuan = clean.split(/[:=-]/).slice(1).join(':').trim();
      continue;
    }

    if (/^target\s*[:=-]/i.test(clean)) {
      const value = clean.split(/[:=-]/).slice(1).join(':').trim();
      const pctMatch = value.match(/(\d+(?:[.,]\d+)?)\s*%/);
      const hariMatch = value.match(/(\d+)\s*hari/i);
      if (pctMatch && result.target_kuantitas_persen === undefined) {
        result.target_kuantitas_persen = Number(pctMatch[1].replace(',', '.'));
      }
      if (hariMatch && result.target_hari_kerja === undefined) {
        result.target_hari_kerja = Number(hariMatch[1]);
      }
      continue;
    }
  }

  // Fallback jika user menempel 1 paragraf langsung tanpa label
  if (!result.nama_rhk && lines.length > 0) {
    result.nama_rhk = lines[0];
  }

  if (result.target_hari_kerja === undefined) {
    const anyHari = raw.match(/(\d+)\s*hari\s*kerja/i);
    if (anyHari) result.target_hari_kerja = Number(anyHari[1]);
  }

  if (result.target_kuantitas_persen === undefined) {
    const anyPct = raw.match(/(\d+(?:[.,]\d+)?)\s*%/);
    if (anyPct) result.target_kuantitas_persen = Number(anyPct[1].replace(',', '.'));
  }

  if (!result.satuan) {
    if (/kasus/i.test(raw)) result.satuan = 'Kasus';
    else if (/dokumen/i.test(raw)) result.satuan = 'Dokumen';
    else if (/laporan/i.test(raw)) result.satuan = 'Laporan';
    else if (/\bsk\b/i.test(raw)) result.satuan = 'SK';
  }

  return result;
}
