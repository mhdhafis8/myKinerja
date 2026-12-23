import React from 'react';
import { AlertTriangle, Check, NotebookPen, Pause } from 'lucide-react';
import { useActiveTimer } from '../hooks/useActiveTimer';
import { useKinerja } from '../store/useKinerjaStore';
import { formatStopwatch } from '../lib/dateUtils';

export const FloatingActiveTimerBar: React.FC = () => {
  const {
    activeSession,
    activeTask,
    elapsedSeconds,
    reminderHours,
    isOverReminderLimit,
    pauseTimer,
    completeTask,
  } = useActiveTimer();
  const { openLogModal, openTugasDrawer } = useKinerja();

  if (!activeSession || !activeTask) return null;

  return (
    <div
      aria-label="Pengatur waktu tugas aktif"
      className="fixed bottom-16 left-0 right-0 z-40 px-3 pb-2 md:bottom-4 md:left-64 md:px-6 pointer-events-none no-print"
    >
      <div className="pointer-events-auto mx-auto max-w-4xl rounded-xl border border-zinc-200 bg-white/95 shadow-lg backdrop-blur-md dark:border-zinc-700 dark:bg-zinc-900/95">
        {isOverReminderLimit && (
          <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs text-amber-900 rounded-t-xl dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Timer berjalan lebih dari {reminderHours} jam — pastikan belum lupa menjeda atau sesuaikan di riwayat sesi.
            </span>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:flex-nowrap sm:px-4">
          <button
            type="button"
            onClick={() => openTugasDrawer(activeTask.id)}
            className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded"
          >
            <div className="flex items-center gap-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse shrink-0" />
              <span>Sedang Dikerjakan • Aktif</span>
            </div>
            <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {activeTask.judul_pekerjaan}
            </p>
          </button>

          <div className="font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-50 px-2 shrink-0 sm:text-lg">
            {formatStopwatch(elapsedSeconds)}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => pauseTimer(activeTask.id)}
              aria-label={`Jeda timer ${activeTask.judul_pekerjaan}`}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
            >
              <Pause className="h-3.5 w-3.5 shrink-0" />
              <span>Jeda</span>
            </button>
            <button
              type="button"
              onClick={() => openLogModal(activeTask.id)}
              aria-label={`Catat log ${activeTask.judul_pekerjaan}`}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
            >
              <NotebookPen className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Catat Log</span>
            </button>
            <button
              type="button"
              onClick={() => completeTask(activeTask.id)}
              aria-label={`Selesaikan ${activeTask.judul_pekerjaan}`}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>Selesai</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
