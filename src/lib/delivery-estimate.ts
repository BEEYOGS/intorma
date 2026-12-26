/**
 * Singkawang studio SLA delivery estimator (skips Sundays).
 */
export function estimateStudioDeliveryDate(input: {
  startIsoDate: string;
  workDays: number;
  rush?: boolean;
}): { isoDate: string; totalCalendarDays: number; rushApplied: boolean } {
  const start = new Date(input.startIsoDate);
  if (Number.isNaN(start.getTime())) {
    throw new Error('Tanggal awal tidak valid');
  }
  const required = input.rush
    ? Math.max(1, Math.ceil((input.workDays || 1) / 2))
    : Math.max(1, Math.floor(input.workDays || 1));

  const cursor = new Date(start.getTime());
  let counted = 0;
  let totalCalendarDays = 0;

  while (counted < required) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    totalCalendarDays += 1;
    if (cursor.getUTCDay() !== 0) {
      counted += 1;
    }
  }

  return {
    isoDate: cursor.toISOString().slice(0, 10),
    totalCalendarDays,
    rushApplied: Boolean(input.rush),
  };
}
