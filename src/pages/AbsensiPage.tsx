import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CloudUpload,
  Download,
  ImageOff,
  ImagePlus,
  MapPin,
  Printer,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  JENIS_ABSEN_LIST,
  type JenisAbsen,
  type RiwayatAbsensi,
} from '../types/kinerja';
import { useKinerja } from '../store/useKinerjaStore';
import {
  formatJamDetikID,
  formatTanggalID,
  formatTanggalJamID,
  toISODateLocal,
} from '../lib/dateUtils';
import { buildAbsensiFileName, buildAbsensiFolderPath } from '../lib/fileNaming';
import { isMsalConfigured, uploadToOneDrive } from '../lib/onedrive';

function getSafePreviewSrc(item: RiwayatAbsensi): string | null {
  if (item.preview_data_url && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(item.preview_data_url)) {
    return item.preview_data_url;
  }
  return null;
}

export const AbsensiPage: React.FC = () => {
  const {
    currentUser,
    riwayatAbsensi,
    addAbsensi,
    deleteAbsensi,
    oneDriveAccount,
    pushToast,
  } = useKinerja();

  const [jenisAbsen, setJenisAbsen] = useState<JenisAbsen>('Masuk');
  const [lokasiTeks, setLokasiTeks] = useState('Gedung Utama Biro Hukum');
  const [catatan, setCatatan] = useState('');
  const [lat, setLat] = useState<string>('-6.20880');
  const [lng, setLng] = useState<string>('106.84560');
  const [gpsStatus, setGpsStatus] = useState<string>('Mendeteksi lokasi GPS...');
  const [now, setNow] = useState<Date>(() => new Date());
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [filterDari, setFilterDari] = useState<string>(() => {
    const d = new Date();
    d.setDate(1);
    return toISODateLocal(d);
  });
  const [filterSampai, setFilterSampai] = useState<string>(() => toISODateLocal(new Date()));
  const [previewItem, setPreviewItem] = useState<RiwayatAbsensi | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Live clock
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Geolocation API with graceful fallback
  const refreshGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsStatus('GPS tidak tersedia — koordinat dapat diedit manual.');
      return;
    }
    setGpsStatus('Mengambil koordinat GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(5));
        setLng(pos.coords.longitude.toFixed(5));
        setGpsStatus(`Akurasi GPS ±${Math.round(pos.coords.accuracy)} m`);
      },
      () => {
        setGpsStatus('Izin lokasi ditolak — gunakan koordinat manual.');
      },
      { timeout: 6000 }
    );
  }, []);

  useEffect(() => {
    refreshGps();
    return () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, [refreshGps]);

  // Draw burn-in Timemark onto HTML5 Canvas
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 1280;
    const h = 720;
    canvas.width = w;
    canvas.height = h;

    if (sourceImage) {
      const ratio = Math.max(w / sourceImage.width, h / sourceImage.height);
      const nw = sourceImage.width * ratio;
      const nh = sourceImage.height * ratio;
      ctx.drawImage(sourceImage, (w - nw) / 2, (h - nh) / 2, nw, nh);
    } else if (cameraActive && videoRef.current && videoRef.current.readyState >= 2) {
      const v = videoRef.current;
      const ratio = Math.max(w / v.videoWidth, h / v.videoHeight);
      const nw = v.videoWidth * ratio;
      const nh = v.videoHeight * ratio;
      ctx.drawImage(v, (w - nw) / 2, (h - nh) / 2, nw, nh);
    } else {
      // Neutral architectural simulated backdrop
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.55, '#134e4a');
      grad.addColorStop(1, '#047857');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(80, 120, 460, 260);
      ctx.fillRect(620, 160, 560, 200);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Pratinjau Foto Simulasi — KinerjaKu ASN', 60, 68);
    }

    // Measured contrast scrim for stamp readability
    const scrim = ctx.createLinearGradient(0, h - 250, 0, h);
    scrim.addColorStop(0, 'rgba(0,0,0,0)');
    scrim.addColorStop(0.45, 'rgba(0,0,0,0.62)');
    scrim.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, h - 250, w, 250);

    // Emerald stamp header bar
    ctx.fillStyle = '#047857';
    ctx.fillRect(48, h - 196, 152, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`ABSEN ${jenisAbsen.toUpperCase()}`, 62, h - 173);

    // Clock & Indonesian date
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 54px "JetBrains Mono", monospace';
    ctx.fillText(formatJamDetikID(now), 48, h - 104);
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText(`${formatTanggalID(now)} · WIB`, 338, h - 108);

    // Employee name, GPS, location & note
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(
      `${currentUser?.nama_lengkap ?? 'Pegawai ASN'}${currentUser?.nip ? `  ·  NIP ${currentUser.nip}` : ''}`,
      48,
      h - 66
    );
    ctx.font = '400 18px "JetBrains Mono", monospace';
    ctx.fillStyle = '#d1fae5';
    ctx.fillText(
      `GPS: ${lat || '-'}, ${lng || '-'}  |  ${lokasiTeks || 'Lokasi tidak diisi'}`,
      48,
      h - 36
    );
    if (catatan.trim()) {
      ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#f4f4f5';
      ctx.fillText(`Catatan: ${catatan.trim()}`, 680, h - 173);
    }
  }, [sourceImage, cameraActive, jenisAbsen, now, currentUser, lat, lng, lokasiTeks, catatan]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setSourceImage(null);
      setCameraActive(true);
      pushToast('Kamera langsung aktif.');
    } catch {
      pushToast('Kamera tidak tersedia. Gunakan Unggah Foto atau Foto Simulasi.', 'warning');
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    stopCamera();
    const img = new Image();
    img.onload = () => setSourceImage(img);
    img.src = URL.createObjectURL(file);
  };

  const generateSimulatedPhoto = () => {
    stopCamera();
    setSourceImage(null);
    pushToast('Menggunakan foto simulasi dengan stempel timemark real-time.', 'info');
  };

  const getCanvasBlob = (): Promise<{ blob: Blob; dataUrl: string; fileName: string }> => {
    renderCanvas();
    const canvas = canvasRef.current!;
    const fileName = buildAbsensiFileName(jenisAbsen, now);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) reject(new Error('Gagal membuat file JPEG dari canvas.'));
          else resolve({ blob, dataUrl, fileName });
        },
        'image/jpeg',
        0.88
      );
    });
  };

  const handleDownload = async () => {
    const { blob, fileName } = await getCanvasBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    pushToast(`Foto diunduh sebagai ${fileName}.`);
  };

  const handleSave = async (withOneDrive: boolean) => {
    setUploading(true);
    try {
      const { blob, dataUrl, fileName } = await getCanvasBlob();
      const folderPath = buildAbsensiFolderPath(now);
      let webUrl: string | null = null;
      let itemId: string | null = null;

      if (withOneDrive) {
        if (isMsalConfigured && oneDriveAccount) {
          const uploaded = await uploadToOneDrive({
            folderPath,
            fileName,
            file: blob,
            mimeType: 'image/jpeg',
          });
          webUrl = uploaded.webUrl;
          itemId = uploaded.itemId;
        } else {
          webUrl = `https://onedrive.live.com/?preview=${encodeURIComponent(fileName)}`;
          pushToast(
            'OneDrive belum terhubung — disimpan ke riwayat lokal dengan jalur standar OneDrive.',
            'info'
          );
        }
      }

      await addAbsensi({
        jenis_absen: jenisAbsen,
        waktu_absen: now.toISOString(),
        latitude: lat ? Number(lat) : null,
        longitude: lng ? Number(lng) : null,
        lokasi_teks: lokasiTeks.trim() || '-',
        catatan: catatan.trim() || null,
        nama_file_standar: fileName,
        onedrive_item_id: itemId,
        onedrive_path: folderPath,
        web_url: webUrl,
        preview_data_url: dataUrl.length < 400000 ? dataUrl : null,
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Gagal menyimpan absensi.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const nextFileName = buildAbsensiFileName(jenisAbsen, now);

  const filteredAbsensi = useMemo(() => {
    return [...riwayatAbsensi]
      .sort((a, b) => new Date(b.waktu_absen).getTime() - new Date(a.waktu_absen).getTime())
      .filter((item) => {
        const tgl = toISODateLocal(item.waktu_absen);
        if (filterDari && tgl < filterDari) return false;
        if (filterSampai && tgl > filterSampai) return false;
        return true;
      });
  }, [riwayatAbsensi, filterDari, filterSampai]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 no-print">
      {/* Left: Camera / Canvas Timemark Preview */}
      <div className="lg:col-span-7 space-y-4">
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-900 dark:border-zinc-800">
          <canvas
            ref={canvasRef}
            data-testid="absensi-canvas"
            className="block aspect-video w-full"
          />
          <video ref={videoRef} playsInline muted className="hidden" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={cameraActive ? stopCamera : startCamera}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <Camera className="h-3.5 w-3.5" />
            {cameraActive ? 'Matikan Kamera' : 'Kamera Langsung'}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Unggah Foto
          </button>
          <button
            type="button"
            onClick={generateSimulatedPhoto}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Foto Simulasi
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            className="hidden"
          />
        </div>

        <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
          Nama file otomatis: {nextFileName} · Folder: {buildAbsensiFolderPath(now)}/
        </p>
      </div>

      {/* Right: Form & Actions */}
      <div className="lg:col-span-5 space-y-5">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Atribut Stempel Absensi
          </h2>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Jenis Absen
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {JENIS_ABSEN_LIST.map((j) => (
                <button
                  key={j}
                  type="button"
                  onClick={() => setJenisAbsen(j)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    jenisAbsen === j
                      ? 'border-emerald-700 bg-emerald-700/10 text-emerald-800 dark:border-emerald-500 dark:text-emerald-300'
                      : 'border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {j}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Latitude
              </label>
              <input
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Longitude
              </label>
              <input
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-500">
            <span>{gpsStatus}</span>
            <button
              type="button"
              onClick={refreshGps}
              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              <MapPin className="h-3 w-3" />
              Perbarui GPS
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Lokasi / Kantor
            </label>
            <input
              value={lokasiTeks}
              onChange={(e) => setLokasiTeks(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Catatan (Opsional)
            </label>
            <input
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Mis. Rapat koordinasi di Kanwil"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh JPEG
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => handleSave(true)}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Upload ke OneDrive
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => handleSave(false)}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-emerald-700/25 bg-emerald-700/10 px-3 text-xs font-medium text-emerald-800 hover:bg-emerald-700/20 sm:col-span-2 dark:text-emerald-300"
            >
              <Save className="h-3.5 w-3.5" />
              Simpan ke Riwayat Absensi
            </button>
          </div>
        </div>
      </div>
      </div>

      {/* Private Attendance Log with Photos, Date Filter & Print */}
      <section className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3.5 dark:border-zinc-800">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Log Absensi Pribadi ({filteredAbsensi.length} dari {riwayatAbsensi.length})
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Klik foto untuk memperbesar atau cetak rekap sesuai rentang tanggal.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
              <span>Dari</span>
              <input
                type="date"
                aria-label="Filter dari tanggal"
                value={filterDari}
                onChange={(e) => setFilterDari(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
              <span>Sampai</span>
              <input
                type="date"
                aria-label="Filter sampai tanggal"
                value={filterSampai}
                onChange={(e) => setFilterSampai(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
            {(filterDari || filterSampai) && (
              <button
                type="button"
                onClick={() => {
                  setFilterDari('');
                  setFilterSampai('');
                }}
                className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Semua
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak Absensi
            </button>
          </div>
        </div>

        {filteredAbsensi.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-zinc-500">
            {riwayatAbsensi.length === 0
              ? 'Belum ada catatan absensi tersimpan.'
              : 'Tidak ada catatan absensi pada rentang tanggal yang dipilih.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredAbsensi.map((item) => {
              const photoSrc = getSafePreviewSrc(item);
              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50/40 dark:border-zinc-800 dark:bg-zinc-950/40 flex flex-col"
                >
                  <button
                    type="button"
                    disabled={!photoSrc}
                    onClick={() => photoSrc && setPreviewItem(item)}
                    aria-label={photoSrc ? `Perbesar foto absensi ${item.jenis_absen}` : 'Foto tidak tersedia'}
                    className={`relative block aspect-video w-full overflow-hidden bg-zinc-900 ${
                      photoSrc ? 'cursor-zoom-in' : 'cursor-default'
                    }`}
                  >
                    {photoSrc ? (
                      <img
                        src={photoSrc}
                        alt={`Foto Absen ${item.jenis_absen} ${formatTanggalJamID(item.waktu_absen)}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-zinc-100 text-zinc-400 dark:bg-zinc-900">
                        <ImageOff className="h-5 w-5" />
                        <span className="text-[11px]">Foto tidak tersimpan lokal</span>
                      </div>
                    )}
                    <span className="absolute left-2 top-2 rounded bg-emerald-700/90 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                      {item.jenis_absen}
                    </span>
                  </button>
                  <div className="flex flex-1 items-start justify-between gap-2 p-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {formatTanggalJamID(item.waktu_absen)}
                      </div>
                      <p className="text-zinc-600 dark:text-zinc-400 truncate">
                        {item.lokasi_teks}
                      </p>
                      {item.latitude !== null && item.longitude !== null && (
                        <p className="font-mono text-[10px] text-zinc-500 tabular-nums">
                          GPS: {item.latitude}, {item.longitude}
                        </p>
                      )}
                      {item.catatan && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Catatan: {item.catatan}
                        </p>
                      )}
                      <p className="truncate font-mono text-[10px] text-zinc-400">
                        {item.nama_file_standar}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteAbsensi(item.id)}
                      aria-label="Hapus riwayat absensi"
                      className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Print-Only Attendance Report */}
      <section className="print-only print-surface space-y-4">
        <div className="border-b-2 border-zinc-900 pb-3">
          <h1 className="text-lg font-bold text-zinc-900">
            REKAPITULASI ABSENSI TIMEMARK — KINERJAKU ASN
          </h1>
          <div className="mt-2 grid grid-cols-2 gap-1 text-xs text-zinc-700">
            <div>Nama: <strong>{currentUser?.nama_lengkap ?? '-'}</strong></div>
            <div>NIP: <strong className="tabular-nums">{currentUser?.nip || '-'}</strong></div>
            <div>Jabatan: <strong>{currentUser?.jabatan || '-'}</strong></div>
            <div>
              Periode:{' '}
              <strong className="tabular-nums">
                {filterDari ? formatTanggalID(filterDari) : 'Awal'} s.d.{' '}
                {filterSampai ? formatTanggalID(filterSampai) : 'Sekarang'}
              </strong>
            </div>
          </div>
        </div>
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-zinc-100">
              <th className="border border-zinc-300 px-2 py-1.5 text-left w-8">No</th>
              <th className="border border-zinc-300 px-2 py-1.5 text-left w-36">Foto</th>
              <th className="border border-zinc-300 px-2 py-1.5 text-left">Tanggal &amp; Jam</th>
              <th className="border border-zinc-300 px-2 py-1.5 text-left">Jenis</th>
              <th className="border border-zinc-300 px-2 py-1.5 text-left">Lokasi &amp; GPS</th>
              <th className="border border-zinc-300 px-2 py-1.5 text-left">Catatan</th>
            </tr>
          </thead>
          <tbody>
            {filteredAbsensi.map((item, idx) => {
              const photoSrc = getSafePreviewSrc(item);
              return (
                <tr key={item.id} className="break-inside-avoid">
                  <td className="border border-zinc-300 px-2 py-1.5 tabular-nums">{idx + 1}</td>
                  <td className="border border-zinc-300 p-1.5">
                    {photoSrc ? (
                      <img
                        src={photoSrc}
                        alt={`Absen ${item.jenis_absen}`}
                        className="h-16 w-28 object-cover rounded"
                      />
                    ) : (
                      <span className="text-[10px] text-zinc-500">Tanpa foto lokal</span>
                    )}
                  </td>
                  <td className="border border-zinc-300 px-2 py-1.5 tabular-nums">
                    {formatTanggalJamID(item.waktu_absen)}
                  </td>
                  <td className="border border-zinc-300 px-2 py-1.5 font-medium">
                    {item.jenis_absen}
                  </td>
                  <td className="border border-zinc-300 px-2 py-1.5">
                    <div>{item.lokasi_teks}</div>
                    {item.latitude !== null && item.longitude !== null && (
                      <div className="font-mono text-[10px] text-zinc-600 tabular-nums">
                        {item.latitude}, {item.longitude}
                      </div>
                    )}
                  </td>
                  <td className="border border-zinc-300 px-2 py-1.5">{item.catatan || '-'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Photo Preview Modal */}
      {previewItem && getSafePreviewSrc(previewItem) && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 no-print"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewItem(null);
          }}
        >
          <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3 text-xs text-zinc-200">
              <div>
                <strong>Absen {previewItem.jenis_absen}</strong> · {formatTanggalJamID(previewItem.waktu_absen)}
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Tutup pratinjau foto"
                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={getSafePreviewSrc(previewItem)!}
              alt={`Foto Absen ${previewItem.jenis_absen}`}
              className="block max-h-[75vh] w-full object-contain bg-black"
            />
            <div className="px-4 py-2.5 text-[11px] text-zinc-400 font-mono">
              {previewItem.lokasi_teks}
              {previewItem.latitude !== null && previewItem.longitude !== null
                ? ` · GPS ${previewItem.latitude}, ${previewItem.longitude}`
                : ''}
              {previewItem.catatan ? ` · ${previewItem.catatan}` : ''}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
