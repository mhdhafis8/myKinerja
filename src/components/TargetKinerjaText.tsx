import React from 'react';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import type { HasilTargetKinerja } from '../types/kinerja';
import { formatAngkaID } from '../lib/dateUtils';

interface TargetKinerjaIndicatorProps {
  metrik: HasilTargetKinerja;
  compact?: boolean;
}

export const TargetKinerjaIndicator: React.FC<TargetKinerjaIndicatorProps> = ({
  metrik,
  compact = false,
}) => {
  const colorClass =
    metrik.status_warna === 'lewat'
      ? 'text-red-700 dark:text-red-400'
      : metrik.status_warna === 'mendekati'
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-emerald-700 dark:text-emerald-400';

  const Icon =
    metrik.status_warna === 'lewat'
      ? AlertCircle
      : metrik.status_warna === 'mendekati'
      ? Clock
      : CheckCircle2;

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
        <span className={`inline-flex items-center gap-1 font-medium ${colorClass}`}>
          <Icon className="h-3.5 w-3.5 shrink-0" />
          {formatAngkaID(metrik.durasi_kerja_internal_hari)} / {metrik.target_hari_kerja} hr
        </span>
        {metrik.waktu_tunggu_eksternal_hari > 0 && (
          <span className="text-zinc-500 dark:text-zinc-400">
            · Tunggu {formatAngkaID(metrik.waktu_tunggu_eksternal_hari)} hr
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-0.5 text-xs tabular-nums">
      <div className={`inline-flex items-center gap-1.5 font-medium ${colorClass}`}>
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span>
          {metrik.label_status} ({formatAngkaID(metrik.durasi_kerja_internal_hari)} / {metrik.target_hari_kerja} hr kerja)
        </span>
      </div>
      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
        Tunggu eksternal: {formatAngkaID(metrik.waktu_tunggu_eksternal_hari)} hr · Total lead time:{' '}
        {formatAngkaID(metrik.total_lead_time_hari)} hr
      </div>
    </div>
  );
};
