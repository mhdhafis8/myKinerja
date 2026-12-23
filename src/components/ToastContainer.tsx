import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useKinerja } from '../store/useKinerjaStore';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useKinerja();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 right-4 z-[80] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 pointer-events-none md:bottom-5 no-print"
    >
      {toasts.map((t) => {
        const Icon =
          t.type === 'error'
            ? AlertCircle
            : t.type === 'warning'
            ? AlertCircle
            : t.type === 'info'
            ? Info
            : CheckCircle2;
        const accent =
          t.type === 'error'
            ? 'text-red-700 dark:text-red-400'
            : t.type === 'warning'
            ? 'text-amber-700 dark:text-amber-400'
            : t.type === 'info'
            ? 'text-zinc-600 dark:text-zinc-300'
            : 'text-emerald-700 dark:text-emerald-400';

        return (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-800 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${accent}`} />
            <p className="flex-1 leading-snug">{t.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Tutup notifikasi"
              className="shrink-0 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
