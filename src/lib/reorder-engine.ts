/**
 * Smart Stock Reorder Engine — Safety Stock, Reorder Point (ROP), dan saran jumlah PO (EOQ).
 */
export function computeReorderPlan(input: {
  currentStock: number;
  avgDailyUsage: number;
  leadTimeDays: number;
  safetyDays?: number;
  orderCycleDays?: number;
}): {
  safetyStock: number;
  reorderPoint: number;
  shouldOrderNow: boolean;
  suggestedOrderQty: number;
} {
  const current = Math.max(0, Number(input.currentStock) || 0);
  const daily = Math.max(0, Number(input.avgDailyUsage) || 0);
  const lead = Math.max(1, Number(input.leadTimeDays) || 3);
  const safetyDays = Math.max(1, Number(input.safetyDays ?? 3));
  const cycleDays = Math.max(7, Number(input.orderCycleDays ?? 30));

  const safetyStock = Math.ceil(daily * safetyDays);
  const reorderPoint = Math.ceil(daily * lead + safetyStock);
  const shouldOrderNow = current <= reorderPoint;
  const targetStock = Math.ceil(daily * cycleDays + safetyStock);
  const suggestedOrderQty = shouldOrderNow ? Math.max(1, targetStock - current) : 0;

  return { safetyStock, reorderPoint, shouldOrderNow, suggestedOrderQty };
}
