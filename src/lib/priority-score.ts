/**
 * Skor prioritas antrean produksi (0–100) untuk menentukan urutan cetak.
 */
export function computeOrderPriorityScore(input: {
  isVip?: boolean;
  isPaid?: boolean;
  isUrgent?: boolean;
  hoursToDeadline?: number | null;
}): { score: number; tier: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' } {
  let score = 20;
  if (input.isPaid) score += 20;
  if (input.isVip) score += 15;
  if (input.isUrgent) score += 25;
  if (typeof input.hoursToDeadline === 'number' && Number.isFinite(input.hoursToDeadline)) {
    if (input.hoursToDeadline < 0) score += 30;
    else if (input.hoursToDeadline <= 12) score += 25;
    else if (input.hoursToDeadline <= 24) score += 15;
    else if (input.hoursToDeadline <= 48) score += 8;
  }
  const clamped = Math.min(100, Math.max(0, score));
  const tier =
    clamped >= 80 ? 'CRITICAL' : clamped >= 60 ? 'HIGH' : clamped >= 35 ? 'MEDIUM' : 'LOW';
  return { score: clamped, tier };
}
