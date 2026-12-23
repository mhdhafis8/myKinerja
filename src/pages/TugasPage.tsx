import React, { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowUpDown,
  Download,
  KanbanSquare,
  NotebookPen,
  Paperclip,
  Pause,
  Play,
  Plus,
  Search,
  Star,
  Table2,
  X,
} from 'lucide-react';
import {
  KATEGORI_TUGAS_LIST,
  STATUS_TUGAS_LIST,
  SUMBER_TUGAS_LIST,
  type KategoriTugas,
  type StatusTargetWarna,
  type StatusTugas,
  type SumberTugas,
  type TugasAktif,
} from '../types/kinerja';
import { getTaskYear, useKinerja } from '../store/useKinerjaStore';
import { useActiveTimer } from '../hooks/useActiveTimer';
import { calculateTargetKinerja } from '../lib/targetKinerjaCalculator';
import { formatDurasiMenit, formatTanggalID } from '../lib/dateUtils';
import { exportDaftarTugasExcel } from '../lib/exportUtils';
import { TargetKinerjaIndicator } from '../components/TargetKinerjaText';

interface EnrichedTask {
  tugas: TugasAktif;
  kodeRhk: string;
  namaRhk: string;
  namaTim: string;
  jumlahBukti: number;
  metrik: ReturnType<typeof calculateTargetKinerja>;
}

const KanbanCard: React.FC<{
  item: EnrichedTask;
  isRunning: boolean;
  onStart: () => void;
  onPause: () => void;
  onOpenDetail: () => void;
  onOpenLog: () => void;
  onChangeStatus: (s: StatusTugas) => void;
}> = ({
  item,
  isRunning,
  onStart,
  onPause,
  onOpenDetail,
  onOpenLog,
  onChangeStatus,
}) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.tugas.id,
  });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-lg border bg-white p-3 transition-shadow dark:bg-zinc-900 ${
        isDragging
          ? 'z-30 border-emerald-700 shadow-lg opacity-90'
          : isRunning
          ? 'border-emerald-600/60 dark:border-emerald-500/60'
          : 'border-zinc-200 dark:border-zinc-800'
      }`}
    >
      <div
        {...listeners}
        {...attributes}
        className="flex cursor-grab items-center justify-between gap-2 text-[11px] text-zinc-500 active:cursor-grabbing dark:text-zinc-400"
      >
        <span className="truncate">
          <strong className="font-mono font-medium text-emerald-700 dark:text-emerald-400">
            {item.kodeRhk}
          </strong>{' '}
          · {item.tugas.sumber_tugas}
        </span>
        {item.tugas.fokus_hari_ini && (
          <Star className="h-3 w-3 shrink-0 fill-amber-500 text-amber-500" />
        )}
      </div>

      <button
        type="button"
        onClick={onOpenDetail}
        className="mt-1.5 text-left text-sm font-medium leading-snug text-zinc-900 hover:text-emerald-700 dark:text-zinc-100 dark:hover:text-emerald-400"
      >
        {item.tugas.judul_pekerjaan}
      </button>

      <div className="mt-2">
        <TargetKinerjaIndicator metrik={item.metrik} compact />
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
        <span>{formatDurasiMenit(item.tugas.total_menit_kerja)}</span>
        <span className="inline-flex items-center gap-1">
          <Paperclip className="h-3 w-3" />
          {item.jumlahBukti}
        </span>
      </div>

      <div className="mt-2.5 flex flex-col gap-1.5 border-t border-zinc-100 pt-2 dark:border-zinc-800">
        <div className="flex items-center gap-1.5">
          {isRunning ? (
            <button
              type="button"
              onClick={onPause}
              aria-label={`Jeda ${item.tugas.judul_pekerjaan}`}
              className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded border border-zinc-300 bg-zinc-50 px-2 text-[11px] font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <Pause className="h-3 w-3 shrink-0" />
              Jeda
            </button>
          ) : (
            <button
              type="button"
              onClick={onStart}
              aria-label={`Mulai ${item.tugas.judul_pekerjaan}`}
              className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded bg-emerald-700 px-2 text-[11px] font-medium text-white hover:bg-emerald-800"
            >
              <Play className="h-3 w-3 shrink-0" />
              Mulai
            </button>
          )}
          <button
            type="button"
            onClick={onOpenLog}
            aria-label={`Catat log ${item.tugas.judul_pekerjaan}`}
            className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded border border-zinc-200 px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <NotebookPen className="h-3 w-3 shrink-0" />
            Log
          </button>
        </div>

        {/* Quick move status dropdown */}
        <select
          aria-label={`Pindah status ${item.tugas.judul_pekerjaan}`}
          value={item.tugas.status}
          onChange={(e) => onChangeStatus(e.target.value as StatusTugas)}
          className="w-full rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
        >
          {STATUS_TUGAS_LIST.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};

const KanbanColumn: React.FC<{
  status: StatusTugas;
  items: EnrichedTask[];
  isTaskRunning: (id: string) => boolean;
  onStart: (id: string) => void;
  onPause: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onOpenLog: (id: string) => void;
  onChangeStatus: (id: string, s: StatusTugas) => void;
}> = ({
  status,
  items,
  isTaskRunning,
  onStart,
  onPause,
  onOpenDetail,
  onOpenLog,
  onChangeStatus,
}) => {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={`flex min-w-[268px] flex-1 flex-col rounded-xl border p-2.5 transition-colors ${
        isOver
          ? 'border-emerald-700 bg-emerald-50/40 dark:border-emerald-500 dark:bg-emerald-950/20'
          : 'border-zinc-200 bg-zinc-100/60 dark:border-zinc-800 dark:bg-zinc-900/50'
      }`}
    >
      <div className="mb-2.5 flex items-center justify-between px-1">
        <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
          {status}
        </h3>
        <span className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
          {items.length}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {items.map((item) => (
          <KanbanCard
            key={item.tugas.id}
            item={item}
            isRunning={isTaskRunning(item.tugas.id)}
            onStart={() => onStart(item.tugas.id)}
            onPause={() => onPause(item.tugas.id)}
            onOpenDetail={() => onOpenDetail(item.tugas.id)}
            onOpenLog={() => onOpenLog(item.tugas.id)}
            onChangeStatus={(s) => onChangeStatus(item.tugas.id, s)}
          />
        ))}
        {items.length === 0 && (
          <p className="py-6 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
            Kosong
          </p>
        )}
      </div>
    </div>
  );
};

export const TugasPage: React.FC = () => {
  const {
    tugasAktif,
    masterSkp,
    masterTim,
    buktiDukung,
    logStatus,
    holidayDateSet,
    currentUser,
    selectedTahun,
    saveTugas,
    changeTugasStatus,
    toggleFokusHariIni,
    openTugasDrawer,
    openLogModal,
  } = useKinerja();
  const { isTaskRunning, startTimer, pauseTimer } = useActiveTimer();

  const [view, setView] = useState<'kanban' | 'tabel'>('kanban');
  const [search, setSearch] = useState('');
  const [filterKategori, setFilterKategori] = useState('');
  const [filterSumber, setFilterSumber] = useState('');
  const [filterSkp, setFilterSkp] = useState('');
  const [filterTim, setFilterTim] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterWarna, setFilterWarna] = useState<StatusTargetWarna | ''>('');
  const [filterFokus, setFilterFokus] = useState(false);
  const [hanyaTahunAktif, setHanyaTahunAktif] = useState(true);
  const [sorting, setSorting] = useState<SortingState>([]);

  // Add Task Modal state
  const [showAdd, setShowAdd] = useState(false);
  const [newJudul, setNewJudul] = useState('');
  const [newDesk, setNewDesk] = useState('');
  const [newSumber, setNewSumber] = useState<SumberTugas>('Disposisi');
  const [newAsal, setNewAsal] = useState('');
  const [newNomor, setNewNomor] = useState('');
  const [newTglSurat, setNewTglSurat] = useState('');
  const [newKategori, setNewKategori] = useState<KategoriTugas>('SKP Utama');
  const [newSkpId, setNewSkpId] = useState('');
  const [newTimId, setNewTimId] = useState('');
  const [newTargetOverride, setNewTargetOverride] = useState('');
  const [newFokus, setNewFokus] = useState(true);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const skpMap = useMemo(
    () => new Map(masterSkp.map((s) => [s.id, s])),
    [masterSkp]
  );

  const activeYearSkp = useMemo(() => {
    return masterSkp
      .filter((s) => s.tahun === selectedTahun)
      .sort((a, b) => a.kode_rhk.localeCompare(b.kode_rhk));
  }, [masterSkp, selectedTahun]);

  useEffect(() => {
    if (filterSkp && !activeYearSkp.some((s) => s.id === filterSkp)) {
      setFilterSkp('');
    }
  }, [activeYearSkp, filterSkp]);

  const enrichedAll: EnrichedTask[] = useMemo(() => {
    return tugasAktif.map((tugas) => {
      const skp = tugas.skp_id ? skpMap.get(tugas.skp_id) : undefined;
      const tim = masterTim.find((t) => t.id === tugas.tim_id);
      const metrik = calculateTargetKinerja({
        tugas,
        targetHariKerjaRhk: skp?.target_hari_kerja ?? 3,
        logStatus,
        holidayDates: holidayDateSet,
        jamKerjaMulai: currentUser?.jam_kerja_mulai ?? '07:30',
        jamKerjaSelesai: currentUser?.jam_kerja_selesai ?? '16:00',
        jamKerjaJumatMulai: currentUser?.jam_kerja_jumat_mulai ?? '07:30',
        jamKerjaJumatSelesai: currentUser?.jam_kerja_jumat_selesai ?? '16:30',
      });
      return {
        tugas,
        kodeRhk: skp?.kode_rhk || (tim ? 'TIM' : 'NONRHK'),
        namaRhk: skp?.nama_rhk || '-',
        namaTim: tim?.nama_tim || '-',
        jumlahBukti: buktiDukung.filter((b) => b.tugas_id === tugas.id).length,
        metrik,
      };
    });
  }, [tugasAktif, skpMap, masterTim, buktiDukung, logStatus, holidayDateSet, currentUser]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedAll.filter((item) => {
      if (hanyaTahunAktif && getTaskYear(item.tugas, skpMap) !== selectedTahun) {
        return false;
      }
      if (q) {
        const hay = `${item.tugas.judul_pekerjaan} ${item.kodeRhk} ${item.namaRhk} ${item.namaTim} ${item.tugas.nomor_surat ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterKategori && item.tugas.kategori !== filterKategori) return false;
      if (filterSumber && item.tugas.sumber_tugas !== filterSumber) return false;
      if (filterSkp && item.tugas.skp_id !== filterSkp) return false;
      if (filterTim && item.tugas.tim_id !== filterTim) return false;
      if (filterStatus && item.tugas.status !== filterStatus) return false;
      if (filterWarna && item.metrik.status_warna !== filterWarna) return false;
      if (filterFokus && !item.tugas.fokus_hari_ini) return false;
      return true;
    });
  }, [
    enrichedAll,
    hanyaTahunAktif,
    skpMap,
    selectedTahun,
    search,
    filterKategori,
    filterSumber,
    filterSkp,
    filterTim,
    filterStatus,
    filterWarna,
    filterFokus,
  ]);

  const columns: ColumnDef<EnrichedTask>[] = useMemo(
    () => [
      {
        id: 'judul',
        header: 'Judul Pekerjaan',
        accessorFn: (row) => row.tugas.judul_pekerjaan,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => openTugasDrawer(row.original.tugas.id)}
            className="text-left font-medium text-zinc-900 hover:text-emerald-700 dark:text-zinc-100 dark:hover:text-emerald-400"
          >
            {row.original.tugas.judul_pekerjaan}
          </button>
        ),
      },
      {
        id: 'rhk',
        header: 'RHK / Tim',
        accessorFn: (row) => row.kodeRhk,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-zinc-600 dark:text-zinc-300">
            {row.original.kodeRhk}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        accessorFn: (row) => row.tugas.status,
        cell: ({ row }) => (
          <span className="text-xs text-zinc-700 dark:text-zinc-300">
            {row.original.tugas.status}
          </span>
        ),
      },
      {
        id: 'target',
        header: 'Target Kinerja',
        accessorFn: (row) => row.metrik.durasi_kerja_internal_hari,
        cell: ({ row }) => <TargetKinerjaIndicator metrik={row.original.metrik} compact />,
      },
      {
        id: 'masuk',
        header: 'Masuk',
        accessorFn: (row) => row.tugas.tanggal_masuk,
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
            {formatTanggalID(row.original.tugas.tanggal_masuk)}
          </span>
        ),
      },
      {
        id: 'jam',
        header: 'Jam Kerja',
        accessorFn: (row) => row.tugas.total_menit_kerja,
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
            {formatDurasiMenit(row.original.tugas.total_menit_kerja)}
          </span>
        ),
      },
      {
        id: 'aksi',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => {
          const t = row.original.tugas;
          const running = isTaskRunning(t.id);
          return (
            <div className="flex items-center gap-1 whitespace-nowrap">
              <button
                type="button"
                onClick={() => toggleFokusHariIni(t.id)}
                aria-label="Toggle fokus hari ini"
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Star className={`h-3.5 w-3.5 ${t.fokus_hari_ini ? 'fill-amber-500 text-amber-500' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => (running ? pauseTimer(t.id) : startTimer(t.id))}
                aria-label={running ? 'Jeda timer' : 'Mulai timer'}
                className="rounded p-1.5 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
              >
                {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => openLogModal(t.id)}
                aria-label="Catat log"
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <NotebookPen className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        },
      },
    ],
    [openTugasDrawer, isTaskRunning, toggleFokusHariIni, pauseTimer, startTimer, openLogModal]
  );

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  });

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const targetStatus = over.id as StatusTugas;
    if (STATUS_TUGAS_LIST.includes(targetStatus)) {
      changeTugasStatus(String(active.id), targetStatus);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJudul.trim()) return;
    await saveTugas({
      judul_pekerjaan: newJudul,
      deskripsi: newDesk,
      sumber_tugas: newSumber,
      asal_disposisi: newSumber === 'Disposisi' ? newAsal || null : null,
      nomor_surat: newSumber === 'Disposisi' ? newNomor || null : null,
      tanggal_surat: newSumber === 'Disposisi' ? newTglSurat || null : null,
      kategori: newKategori,
      skp_id: newSkpId || null,
      tim_id: newTimId || null,
      target_hari_kerja_override:
        newTargetOverride.trim() !== '' ? Math.max(1, Number(newTargetOverride) || 1) : null,
      fokus_hari_ini: newFokus,
      status: 'Belum Mulai',
    });
    setShowAdd(false);
    setNewJudul('');
    setNewDesk('');
    setNewAsal('');
    setNewNomor('');
    setNewTglSurat('');
    setNewTargetOverride('');
  };

  const handleExport = () => {
    exportDaftarTugasExcel(
      filtered.map((item) => ({
        tugas: item.tugas,
        skp: masterSkp.find((s) => s.id === item.tugas.skp_id),
        tim: masterTim.find((t) => t.id === item.tugas.tim_id),
        metrik: item.metrik,
        jumlahBukti: item.jumlahBukti,
      }))
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800">
          <button
            type="button"
            onClick={() => setView('kanban')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              view === 'kanban'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <KanbanSquare className="h-3.5 w-3.5" />
            Kanban
          </button>
          <button
            type="button"
            onClick={() => setView('tabel')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              view === 'tabel'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Tabel
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor Excel
          </button>
          <button
            type="button"
            onClick={() => {
              setNewSkpId(activeYearSkp[0]?.id ?? '');
              setNewTargetOverride('');
              setShowAdd(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Tugas Baru
          </button>
        </div>
      </div>

      {/* Shared Multi-Criteria Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="relative min-w-[190px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul, RHK, nomor surat..."
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-8 pr-3 text-xs text-zinc-900 focus:border-emerald-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <select
          aria-label="Filter kategori"
          value={filterKategori}
          onChange={(e) => setFilterKategori(e.target.value)}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        >
          <option value="">Semua Kategori</option>
          {KATEGORI_TUGAS_LIST.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter sumber"
          value={filterSumber}
          onChange={(e) => setFilterSumber(e.target.value)}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        >
          <option value="">Semua Sumber</option>
          {SUMBER_TUGAS_LIST.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter RHK"
          value={filterSkp}
          onChange={(e) => setFilterSkp(e.target.value)}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        >
          <option value="">Semua RHK ({selectedTahun})</option>
          {activeYearSkp.map((s) => (
            <option key={s.id} value={s.id}>
              {s.kode_rhk} — {s.nama_rhk.slice(0, 42)}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter Tim"
          value={filterTim}
          onChange={(e) => setFilterTim(e.target.value)}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        >
          <option value="">Semua Tim</option>
          {masterTim.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nama_tim}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter status Target Kinerja"
          value={filterWarna}
          onChange={(e) => setFilterWarna(e.target.value as StatusTargetWarna | '')}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        >
          <option value="">Semua Target Kinerja</option>
          <option value="aman">Aman / Tepat Waktu</option>
          <option value="mendekati">Mendekati Target</option>
          <option value="lewat">Lewat Target</option>
        </select>
        <select
          aria-label="Filter status tugas"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        >
          <option value="">Semua Status</option>
          {STATUS_TUGAS_LIST.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setFilterFokus((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            filterFokus
              ? 'border-emerald-700 bg-emerald-700/10 text-emerald-800 dark:text-emerald-300'
              : 'border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300'
          }`}
        >
          <Star className={`h-3 w-3 ${filterFokus ? 'fill-current' : ''}`} />
          Fokus
        </button>
        <button
          type="button"
          onClick={() => setHanyaTahunAktif((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
            hanyaTahunAktif
              ? 'border-emerald-700 bg-emerald-700/10 text-emerald-800 dark:text-emerald-300'
              : 'border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300'
          }`}
        >
          {hanyaTahunAktif ? `Tahun ${selectedTahun}` : 'Semua Tahun'}
        </button>
      </div>

      {/* Kanban View */}
      {view === 'kanban' ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-3 overflow-x-auto pb-2">
            {STATUS_TUGAS_LIST.map((status) => (
              <KanbanColumn
                key={status}
                status={status}
                items={filtered.filter((i) => i.tugas.status === status)}
                isTaskRunning={isTaskRunning}
                onStart={startTimer}
                onPause={pauseTimer}
                onOpenDetail={openTugasDrawer}
                onOpenLog={openLogModal}
                onChangeStatus={changeTugasStatus}
              />
            ))}
          </div>
        </DndContext>
      ) : (
        /* DataTables View */
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((header) => (
                      <th key={header.id} className="px-4 py-2.5 whitespace-nowrap">
                        {header.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {table.getRowModel().rows.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length} className="px-4 py-10 text-center text-xs text-zinc-500">
                      Tidak ada tugas yang cocok dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-4 py-2.5 align-middle">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-2.5 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <span className="tabular-nums">
              Menampilkan {table.getRowModel().rows.length} dari {filtered.length} tugas
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!table.getCanPreviousPage()}
                onClick={() => table.previousPage()}
                className="rounded border border-zinc-200 px-2.5 py-1 disabled:opacity-40 dark:border-zinc-700"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={!table.getCanNextPage()}
                onClick={() => table.nextPage()}
                className="rounded border border-zinc-200 px-2.5 py-1 disabled:opacity-40 dark:border-zinc-700"
              >
                Berikutnya
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Task Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAdd(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-task-title"
            className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h2 id="add-task-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Tambah Tugas Baru
              </h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                aria-label="Tutup modal tugas baru"
                className="rounded p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Judul Pekerjaan *
                </label>
                <input
                  value={newJudul}
                  onChange={(e) => setNewJudul(e.target.value)}
                  required
                  placeholder="Contoh: Reviu SK Tim Reformasi Birokrasi"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Deskripsi Singkat
                </label>
                <textarea
                  rows={2}
                  value={newDesk}
                  onChange={(e) => setNewDesk(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Sumber Tugas
                  </label>
                  <select
                    value={newSumber}
                    onChange={(e) => setNewSumber(e.target.value as SumberTugas)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    {SUMBER_TUGAS_LIST.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Kategori
                  </label>
                  <select
                    value={newKategori}
                    onChange={(e) => setNewKategori(e.target.value as KategoriTugas)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    {KATEGORI_TUGAS_LIST.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {newSumber === 'Disposisi' && (
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
                  <input
                    value={newAsal}
                    onChange={(e) => setNewAsal(e.target.value)}
                    placeholder="Asal disposisi"
                    className="col-span-2 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                  <input
                    value={newNomor}
                    onChange={(e) => setNewNomor(e.target.value)}
                    placeholder="Nomor surat"
                    className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                  <input
                    type="date"
                    value={newTglSurat}
                    onChange={(e) => setNewTglSurat(e.target.value)}
                    className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    RHK {selectedTahun} {newKategori === 'SKP Utama' && '*'}
                  </label>
                  <select
                    value={newSkpId}
                    onChange={(e) => setNewSkpId(e.target.value)}
                    required={newKategori === 'SKP Utama'}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="">
                      {activeYearSkp.length === 0
                        ? `-- Belum ada RHK tahun ${selectedTahun} --`
                        : '-- Pilih RHK --'}
                    </option>
                    {activeYearSkp.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.kode_rhk} — {s.nama_rhk}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Tim Kerja
                  </label>
                  <select
                    value={newTimId}
                    onChange={(e) => setNewTimId(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="">-- Tanpa Tim --</option>
                    {masterTim.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nama_tim}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Target Kinerja Tugas (Hari Kerja)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={newTargetOverride}
                    onChange={(e) => setNewTargetOverride(e.target.value)}
                    placeholder={
                      newSkpId && skpMap.get(newSkpId)
                        ? `Kosongkan untuk mengikuti RHK (${skpMap.get(newSkpId)?.target_hari_kerja} hari kerja)`
                        : 'Opsional — default mengikuti target RHK (3 hari kerja)'
                    }
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={newFokus}
                  onChange={(e) => setNewFokus(e.target.checked)}
                  className="rounded border-zinc-300 accent-emerald-700"
                />
                Masukkan ke daftar Fokus Hari Ini
              </label>
              <div className="flex justify-end gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                >
                  Simpan Tugas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
