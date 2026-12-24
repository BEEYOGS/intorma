/**
 * Planner kapasitas produksi harian studio (pure functions).
 */
export type CapacityLevel = 'NORMAL' | 'BUSY' | 'OVERLOAD';

export interface CapacityPlan {
  utilizationPercent: number;
  level: CapacityLevel;
  remainingHours: number;
  extraDaysNeeded: number;
}

export function planDailyCapacity(input: {
  queuedHours: number;
  dailyCapacityHours: number;
}): CapacityPlan {
  const cap = Math.max(1, Number(input.dailyCapacityHours) || 8);
  const queued = Math.max(0, Number(input.queuedHours) || 0);
  const utilizationPercent = Math.round((queued / cap) * 100);
  const remainingHours = Number(Math.max(0, cap - queued).toFixed(1));
  const extraDaysNeeded = queued > cap ? Math.ceil((queued - cap) / cap) : 0;
  const level: CapacityLevel =
    utilizationPercent > 100 ? 'OVERLOAD' : utilizationPercent >= 75 ? 'BUSY' : 'NORMAL';
  return { utilizationPercent, level, remainingHours, extraDaysNeeded };
}
