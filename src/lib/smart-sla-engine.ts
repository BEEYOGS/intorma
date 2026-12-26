/**
 * Dynamic SLA Promise Engine — menghitung estimasi tanggal selesai realistis
 * berdasarkan antrean aktif, kapasitas harian, dan prioritas pesanan (lewati Minggu).
 */
import { addStudioWorkdays } from './workday-eta';
import type { PriorityTier } from './rush-surcharge';

export function computeDynamicSlaPromise(input: {
  startDate?: Date;
  activeQueueOrders: number;
  dailyCapacity: number;
  priority: PriorityTier;
}): {
  workdaysNeeded: number;
  promiseDate: Date;
  promiseLabel: string;
  confidence: 'TINGGI' | 'SEDANG' | 'KETAT';
} {
  const start = input.startDate ?? new Date();
  const cap = Math.max(1, Math.floor(input.dailyCapacity || 6));
  const queue = Math.max(0, Math.floor(input.activeQueueOrders || 0));
  const baseDays = Math.max(1, Math.ceil((queue + 1) / cap));

  let workdaysNeeded = baseDays;
  if (input.priority === 'vip_subuh' || input.priority === 'kilat_sameday') workdaysNeeded = 0;
  else if (input.priority === 'ekspres_24h') workdaysNeeded = 1;
  else workdaysNeeded = Math.max(2, baseDays);

  const promiseDate = addStudioWorkdays(start, workdaysNeeded);
  const loadRatio = queue / cap;
  const confidence =
    input.priority === 'vip_subuh' || loadRatio >= 2
      ? 'KETAT'
      : loadRatio >= 1.2
        ? 'SEDANG'
        : 'TINGGI';

  return {
    workdaysNeeded,
    promiseDate,
    promiseLabel: promiseDate.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }),
    confidence,
  };
}
