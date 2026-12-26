/**
 * Executive KPI Snapshot Rollup — metrik performa bisnis studio.
 */
import { formatCompactIdr, formatGrowthPercent } from './terbilang-short';

export function buildExecutiveKpiSnapshot(input: {
  revenueCurrent: number;
  revenuePrevious: number;
  ordersTotal: number;
  ordersOnTime: number;
  grossProfit: number;
}): {
  revenueCompact: string;
  revenueDelta: string;
  aov: number;
  onTimeRatePercent: number;
  grossMarginPercent: number;
} {
  const rev = Math.max(0, Number(input.revenueCurrent) || 0);
  const total = Math.max(0, Math.floor(input.ordersTotal || 0));
  const onTime = Math.max(0, Math.min(total, Math.floor(input.ordersOnTime || 0)));
  return {
    revenueCompact: formatCompactIdr(rev),
    revenueDelta: formatGrowthPercent(rev, Math.max(0, Number(input.revenuePrevious) || 0)),
    aov: total > 0 ? Math.round(rev / total) : 0,
    onTimeRatePercent: total > 0 ? Math.round((onTime / total) * 100) : 100,
    grossMarginPercent: rev > 0 ? Number(((input.grossProfit / rev) * 100).toFixed(1)) : 0,
  };
}
