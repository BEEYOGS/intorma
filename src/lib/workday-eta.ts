/**
 * Kalkulator tanggal selesai berdasarkan hari kerja studio Singkawang (Senin–Sabtu).
 */
export function addStudioWorkdays(startDate: Date, workdays: number): Date {
  const result = new Date(startDate.getTime());
  let remaining = Math.max(0, Math.floor(workdays || 0));
  while (remaining > 0) {
    result.setUTCDate(result.getUTCDate() + 1);
    if (result.getUTCDay() !== 0) {
      remaining -= 1;
    }
  }
  return result;
}
