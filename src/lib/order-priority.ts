/**
 * Engine skor prioritas antrean produksi otomatis (0–100).
 */
export function scoreOrderPriority(input: {
  hoursUntilDeadline: number;
  paid: boolean;
  isUrgent?: boolean;
  amount: number;
}): { score: number; level: 'KRITIS' | 'TINGGI' | 'NORMAL' } {
  let score = 20;
  if (input.isUrgent) score += 30;
  if (input.paid) score += 15;
  if (input.hoursUntilDeadline <= 0) score += 35;
  else if (input.hoursUntilDeadline <= 12) score += 25;
  else if (input.hoursUntilDeadline <= 24) score += 15;
  if (input.amount >= 1_000_000) score += 10;
  score = Math.min(100, Math.max(0, score));
  const level = score >= 75 ? 'KRITIS' : score >= 50 ? 'TINGGI' : 'NORMAL';
  return { score, level };
}
