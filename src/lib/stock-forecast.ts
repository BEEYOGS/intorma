export interface StockForecastResult {
  daysOfSupply: number | null;
  needsReorder: boolean;
  recommendedOrderQty: number;
  status: 'kritis' | 'menipis' | 'aman';
}

export function forecastStock(input: {
  currentStock: number;
  avgDailyUsage: number;
  leadTimeDays?: number;
  targetDaysCover?: number;
}): StockForecastResult {
  const current = Math.max(0, input.currentStock);
  const daily = Math.max(0, input.avgDailyUsage);
  const leadTime = Math.max(1, input.leadTimeDays ?? 3);
  const targetCover = Math.max(leadTime + 3, input.targetDaysCover ?? 14);

  if (daily === 0) {
    return { daysOfSupply: null, needsReorder: false, recommendedOrderQty: 0, status: 'aman' };
  }

  const daysOfSupply = Number((current / daily).toFixed(1));
  const reorderPoint = daily * (leadTime + 2);
  const needsReorder = current <= reorderPoint;
  const recommendedOrderQty = needsReorder
    ? Math.max(1, Math.ceil(daily * targetCover - current))
    : 0;

  const status: StockForecastResult['status'] =
    daysOfSupply <= leadTime ? 'kritis' : needsReorder ? 'menipis' : 'aman';

  return { daysOfSupply, needsReorder, recommendedOrderQty, status };
}
