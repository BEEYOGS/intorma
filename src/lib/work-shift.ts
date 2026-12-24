/**
 * Kalkulator upah lembur operator produksi studio (aturan jam ke-1 1.5x, selanjutnya 2x).
 */
export function calculateOvertimePay(input: {
  hourlyRate: number;
  overtimeHours: number;
}): { firstHourPay: number; extraHoursPay: number; totalOvertime: number } {
  const rate = Math.max(0, Number(input.hourlyRate) || 0);
  const hours = Math.max(0, Number(input.overtimeHours) || 0);
  const firstH = Math.min(1, hours);
  const restH = Math.max(0, hours - 1);
  const firstHourPay = Math.round(firstH * rate * 1.5);
  const extraHoursPay = Math.round(restH * rate * 2.0);
  return { firstHourPay, extraHoursPay, totalOvertime: firstHourPay + extraHoursPay };
}
