/**
 * Tracker sisa panjang roll bahan cetak & peringatan restock.
 */
export function checkRollInventory(input: {
  initialMeters: number;
  usedMeters: number;
  rollWidthMeters: number;
  reorderThresholdMeters?: number;
}): {
  remainingMeters: number;
  remainingAreaM2: number;
  percentLeft: number;
  needsReorder: boolean;
} {
  const init = Math.max(1, Number(input.initialMeters) || 1);
  const used = Math.max(0, Number(input.usedMeters) || 0);
  const width = Math.max(0.1, Number(input.rollWidthMeters) || 1);
  const threshold = Math.max(0, Number(input.reorderThresholdMeters ?? 10));
  const remainingMeters = Number(Math.max(0, init - used).toFixed(2));
  return {
    remainingMeters,
    remainingAreaM2: Number((remainingMeters * width).toFixed(2)),
    percentLeft: Math.round((remainingMeters / init) * 100),
    needsReorder: remainingMeters <= threshold,
  };
}
