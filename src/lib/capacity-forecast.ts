/**
 * 7-Day Studio Capacity Forecast Engine — deteksi hari puncak yang butuh lembur.
 */
export interface ForecastDay {
  day: string;
  projectedOrders: number;
  capacity: number;
  utilizationPercent: number;
  needsOvertime: boolean;
}

export function forecastWeeklyCapacity(
  dailyOrders: number[],
  dailyCapacity: number,
  labels: string[] = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'],
): { days: ForecastDay[]; peakDay: ForecastDay | null; overtimeDaysCount: number } {
  const cap = Math.max(1, Math.floor(dailyCapacity || 6));
  const days = labels.map((day, idx) => {
    const projectedOrders = Math.max(0, Math.round(dailyOrders[idx] ?? 0));
    const utilizationPercent = Math.round((projectedOrders / cap) * 100);
    return { day, projectedOrders, capacity: cap, utilizationPercent, needsOvertime: projectedOrders > cap };
  });
  const sorted = [...days].sort((a, b) => b.utilizationPercent - a.utilizationPercent);
  return {
    days,
    peakDay: sorted[0] ?? null,
    overtimeDaysCount: days.filter((d) => d.needsOvertime).length,
  };
}
