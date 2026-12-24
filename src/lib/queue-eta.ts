/**
 * Estimator ETA antrean produksi berdasarkan kapasitas harian studio.
 */
export function estimateQueueEtaDays(input: {
  activeOrders: number;
  dailyCapacity: number;
  isUrgent?: boolean;
}): { estimatedDays: number; loadPercent: number; statusLabel: string } {
  const active = Math.max(0, Math.floor(input.activeOrders || 0));
  const cap = Math.max(1, Math.floor(input.dailyCapacity || 6));
  const loadPercent = Math.round((active / cap) * 100);
  const rawDays = Math.max(1, Math.ceil((active + 1) / cap));
  const estimatedDays = input.isUrgent ? Math.max(1, Math.ceil(rawDays / 2)) : rawDays;
  const statusLabel = loadPercent >= 150 ? 'Padat' : loadPercent >= 80 ? 'Sibuk' : 'Lancar';
  return { estimatedDays, loadPercent, statusLabel };
}
