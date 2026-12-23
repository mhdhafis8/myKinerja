import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { TrendComparison } from '../types/kinerja';
import { formatAngkaID } from '../lib/dateUtils';

interface TrendBadgeProps {
  trend: TrendComparison;
  metric?: 'kuantitas' | 'waktu';
}

export const TrendBadge: React.FC<TrendBadgeProps> = ({ trend, metric = 'kuantitas' }) => {
  const val = metric === 'kuantitas' ? trend.deltaKuantitas : trend.deltaWaktu;
  if (val === null || val === undefined) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums whitespace-nowrap">
        {trend.label} —
      </span>
    );
  }

  const isNeutral = Math.abs(val) < 0.05;
  const isPositive = metric === 'kuantitas' ? val >= 0 : val <= 0;

  const tone = isNeutral
    ? 'text-zinc-500 dark:text-zinc-400'
    : isPositive
    ? 'text-emerald-700 dark:text-emerald-400'
    : 'text-red-700 dark:text-red-400';

  const Icon = isNeutral ? Minus : val > 0 ? ArrowUpRight : ArrowDownRight;
  const sign = val > 0 ? '+' : '';
  const unit = metric === 'kuantitas' ? '%' : ' hr';

  return (
    <span
      title={
        trend.baselineLabel
          ? `Dibandingkan baseline ${trend.baselineLabel}${
              metric === 'waktu' ? ' (lebih cepat = positif)' : ''
            }`
          : undefined
      }
      className={`inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums whitespace-nowrap ${tone}`}
    >
      <span className="text-zinc-500 dark:text-zinc-400 font-normal mr-0.5">{trend.label}</span>
      <Icon className="h-3 w-3 shrink-0" />
      <span>
        {sign}
        {formatAngkaID(val, metric === 'kuantitas' ? 0 : 1)}
        {unit}
      </span>
    </span>
  );
};
