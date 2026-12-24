/**
 * Estimator berapa hari lagi stok bahan akan habis (Days of Inventory).
 */
export function estimateStockDaysLeft(currentStock: number, avgDailyUsage: number): {
  daysLeft: number;
  alert: 'KRITIS' | 'SIAGA' | 'AMAN';
} {
  const stock = Math.max(0, Number(currentStock) || 0);
  const usage = Math.max(0, Number(avgDailyUsage) || 0);
  if (usage === 0) return { daysLeft: 999, alert: 'AMAN' };
  const daysLeft = Math.floor(stock / usage);
  const alert = daysLeft <= 3 ? 'KRITIS' : daysLeft <= 7 ? 'SIAGA' : 'AMAN';
  return { daysLeft, alert };
}
