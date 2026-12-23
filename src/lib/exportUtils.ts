import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  BuktiDukung,
  HasilTargetKinerja,
  MasterRhkPimpinan,
  MasterSkp,
  MasterTim,
  RencanaAksiTriwulan,
  SesiKerja,
  TugasAktif,
} from '../types/kinerja';
import {
  formatDurasiMenit,
  formatJamID,
  formatTanggalID,
  getQuarterLabel,
} from './dateUtils';

export interface RekapRhkRow {
  skp: MasterSkp;
  pimpinan?: MasterRhkPimpinan;
  jumlahMasuk: number;
  jumlahSelesai: number;
  persenKuantitas: number;
  rerataDurasiSaya: number;
  rerataTungguEksternal: number;
  rerataTotalLeadTime: number;
  trenMom: string;
  trenQoq: string;
  trenYoy: string;
  daftarLink: string[];
}

export interface ExportWorkbookPayload {
  labelPeriode: string;
  namaPegawai: string;
  nip?: string | null;
  rekapRhk: RekapRhkRow[];
  tugasList: Array<{
    tugas: TugasAktif;
    kodeRhk: string;
    namaTim: string;
    metrik: HasilTargetKinerja;
    jumlahBukti: number;
  }>;
  sesiList: Array<{
    sesi: SesiKerja;
    judulTugas: string;
    kodeRhk: string;
  }>;
  rencanaAksi: Array<{
    aksi: RencanaAksiTriwulan;
    kodeRhk: string;
  }>;
  buktiList: BuktiDukung[];
}

/**
 * Ekspor Excel multi-sheet (.xlsx) siap pakai untuk pelaporan e-Kinerja.
 */
export function exportLaporanExcel(payload: ExportWorkbookPayload): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Rekap RHK & Tren
  const sheet1Data = payload.rekapRhk.map((row) => ({
    'Kode RHK': row.skp.kode_rhk,
    'RHK Pribadi': row.skp.nama_rhk,
    'Intervensi RHK Pimpinan': row.pimpinan
      ? `${row.pimpinan.kode_pimpinan} — ${row.pimpinan.uraian_rhk_pimpinan}`
      : '-',
    'Jumlah Diterima': row.jumlahMasuk,
    'Jumlah Selesai': row.jumlahSelesai,
    'Capaian Kuantitas (%)': row.persenKuantitas,
    'Target Hari Kerja': row.skp.target_hari_kerja,
    'Rerata Durasi Kerja Saya (Hari Kerja)': row.rerataDurasiSaya,
    'Rerata Waktu Tunggu Eksternal (Hari Kerja)': row.rerataTungguEksternal,
    'Rerata Total Lead Time (Hari Kerja)': row.rerataTotalLeadTime,
    'Tren MoM': row.trenMom,
    'Tren QoQ': row.trenQoq,
    'Tren YoY': row.trenYoy,
    'Tautan Bukti Dukung': row.daftarLink.join('\n') || '-',
  }));
  const ws1 = XLSX.utils.json_to_sheet(
    sheet1Data.length ? sheet1Data : [{ Info: 'Tidak ada data pada periode terpilih.' }]
  );
  XLSX.utils.book_append_sheet(wb, ws1, 'Rekap RHK & Tren');

  // Sheet 2: Detail Tugas & Target Kinerja
  const sheet2Data = payload.tugasList.map((item) => ({
    'Judul Pekerjaan': item.tugas.judul_pekerjaan,
    Kategori: item.tugas.kategori,
    Sumber: item.tugas.sumber_tugas,
    RHK: item.kodeRhk,
    Tim: item.namaTim,
    'Nomor Surat': item.tugas.nomor_surat || '-',
    'Tanggal Masuk': formatTanggalID(item.tugas.tanggal_masuk),
    Status: item.tugas.status,
    'Progres (%)': item.tugas.progress_persen,
    'Target Hari Kerja': item.metrik.target_hari_kerja,
    'Durasi Kerja Saya (Hari)': item.metrik.durasi_kerja_internal_hari,
    'Waktu Tunggu Eksternal (Hari)': item.metrik.waktu_tunggu_eksternal_hari,
    'Total Lead Time (Hari)': item.metrik.total_lead_time_hari,
    'Status Target Kinerja': item.metrik.label_status,
    'Total Jam Kerja': formatDurasiMenit(item.tugas.total_menit_kerja),
    'Jumlah File': item.jumlahBukti,
  }));
  const ws2 = XLSX.utils.json_to_sheet(
    sheet2Data.length ? sheet2Data : [{ Info: 'Tidak ada tugas pada periode terpilih.' }]
  );
  XLSX.utils.book_append_sheet(wb, ws2, 'Detail Tugas & Target');

  // Sheet 3: Log Aktivitas & Sesi Harian
  const sheet3Data = payload.sesiList.map((item) => ({
    Tanggal: formatTanggalID(item.sesi.waktu_mulai),
    'Jam Mulai': formatJamID(item.sesi.waktu_mulai),
    'Jam Selesai': item.sesi.waktu_selesai ? formatJamID(item.sesi.waktu_selesai) : 'Aktif',
    'Durasi (Menit)': item.sesi.durasi_menit ?? 0,
    Durasi: formatDurasiMenit(item.sesi.durasi_menit ?? 0),
    RHK: item.kodeRhk,
    'Tugas / Dokumen Terkait': item.judulTugas,
    'Catatan Aktivitas': item.sesi.catatan_sesi || '-',
    'Edit Manual': item.sesi.is_manual_edit ? 'Ya' : 'Tidak',
  }));
  const ws3 = XLSX.utils.json_to_sheet(
    sheet3Data.length ? sheet3Data : [{ Info: 'Belum ada sesi kerja pada periode terpilih.' }]
  );
  XLSX.utils.book_append_sheet(wb, ws3, 'Log Aktivitas Harian');

  // Sheet 4: Rencana Aksi Triwulanan
  const sheet4Data = payload.rencanaAksi.map((item) => ({
    RHK: item.kodeRhk,
    Tahun: item.aksi.tahun,
    Triwulan: getQuarterLabel(item.aksi.triwulan),
    'Uraian Rencana Aksi': item.aksi.uraian_rencana_aksi,
    Target: item.aksi.target_aksi || '-',
    Realisasi: item.aksi.realisasi_aksi || '-',
    Status: item.aksi.status,
  }));
  const ws4 = XLSX.utils.json_to_sheet(
    sheet4Data.length ? sheet4Data : [{ Info: 'Belum ada rencana aksi triwulanan.' }]
  );
  XLSX.utils.book_append_sheet(wb, ws4, 'Rencana Aksi Triwulanan');

  const safePeriode = payload.labelPeriode.replace(/[^a-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(wb, `Laporan_KinerjaKu_${safePeriode}.xlsx`);
}

/**
 * Ekspor PDF ringkas berbasis jsPDF + autoTable.
 */
export function exportLaporanPdf(payload: ExportWorkbookPayload): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(4, 120, 87);
  doc.text('KinerjaKu ASN — Laporan Capaian & Target Kinerja', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(63, 63, 70);
  doc.text(
    `Pegawai: ${payload.namaPegawai}${payload.nip ? ` (NIP ${payload.nip})` : ''}  |  Periode: ${payload.labelPeriode}`,
    14,
    22
  );

  autoTable(doc, {
    startY: 28,
    head: [[
      'RHK',
      'Kuantitas',
      'Durasi Saya',
      'Target',
      'Tunggu Ekst.',
      'Lead Time',
      'MoM / QoQ / YoY',
    ]],
    body: payload.rekapRhk.map((r) => [
      `${r.skp.kode_rhk} — ${r.skp.nama_rhk}`,
      `${r.persenKuantitas}% (${r.jumlahSelesai}/${r.jumlahMasuk})`,
      `${r.rerataDurasiSaya} hari`,
      `${r.skp.target_hari_kerja} hari`,
      `${r.rerataTungguEksternal} hari`,
      `${r.rerataTotalLeadTime} hari`,
      `${r.trenMom} / ${r.trenQoq} / ${r.trenYoy}`,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [4, 120, 87], textColor: [255, 255, 255] },
  });

  const afterFirst = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 75;
  autoTable(doc, {
    startY: afterFirst + 10,
    head: [[
      'Judul Pekerjaan',
      'RHK',
      'Status',
      'Durasi Saya',
      'Tunggu Ekst.',
      'Lead Time',
      'Target Kinerja',
    ]],
    body: payload.tugasList.map((t) => [
      t.tugas.judul_pekerjaan,
      t.kodeRhk,
      t.tugas.status,
      `${t.metrik.durasi_kerja_internal_hari} hr`,
      `${t.metrik.waktu_tunggu_eksternal_hari} hr`,
      `${t.metrik.total_lead_time_hari} hr`,
      t.metrik.label_status,
    ]),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [39, 39, 42], textColor: [255, 255, 255] },
  });

  const safePeriode = payload.labelPeriode.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Laporan_KinerjaKu_${safePeriode}.pdf`);
}

export function exportDaftarTugasExcel(
  rows: Array<{
    tugas: TugasAktif;
    skp?: MasterSkp;
    tim?: MasterTim;
    metrik: HasilTargetKinerja;
    jumlahBukti: number;
  }>
): void {
  const data = rows.map((r) => ({
    'Judul Pekerjaan': r.tugas.judul_pekerjaan,
    Sumber: r.tugas.sumber_tugas,
    Kategori: r.tugas.kategori,
    RHK: r.skp ? `${r.skp.kode_rhk} — ${r.skp.nama_rhk}` : '-',
    Tim: r.tim?.nama_tim || '-',
    'Tanggal Masuk': formatTanggalID(r.tugas.tanggal_masuk),
    Status: r.tugas.status,
    'Target Hari Kerja': r.metrik.target_hari_kerja,
    'Durasi Kerja Saya (Hari)': r.metrik.durasi_kerja_internal_hari,
    'Waktu Tunggu Eksternal (Hari)': r.metrik.waktu_tunggu_eksternal_hari,
    'Total Lead Time (Hari)': r.metrik.total_lead_time_hari,
    'Status Target Kinerja': r.metrik.label_status,
    'Total Jam Kerja': formatDurasiMenit(r.tugas.total_menit_kerja),
    'Jumlah File': r.jumlahBukti,
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(data.length ? data : [{ Info: 'Tidak ada data.' }]);
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar Tugas');
  XLSX.writeFile(wb, 'Daftar_Tugas_KinerjaKu.xlsx');
}
