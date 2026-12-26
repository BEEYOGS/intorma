/**
 * Churn Risk Predictor — skor risiko kehilangan pelanggan repeat (0–100).
 */
export function predictCustomerChurn(input: {
  daysSinceLastOrder: number;
  avgCycleDays: number;
  orderCount: number;
  unresolvedComplaints?: number;
}): {
  riskScore: number;
  band: 'SEHAT' | 'PERHATIAN' | 'BERISIKO';
  recommendedAction: string;
} {
  const days = Math.max(0, Number(input.daysSinceLastOrder) || 0);
  const cycle = Math.max(7, Number(input.avgCycleDays) || 30);
  const ratio = days / cycle;
  let score = 0;
  if (ratio >= 3) score += 65;
  else if (ratio >= 2) score += 45;
  else if (ratio >= 1.2) score += 25;

  if ((input.unresolvedComplaints ?? 0) > 0) score += 25;
  if (input.orderCount <= 1 && days > 45) score += 15;
  const riskScore = Math.min(100, Math.round(score));

  const band = riskScore >= 60 ? 'BERISIKO' : riskScore >= 30 ? 'PERHATIAN' : 'SEHAT';
  const recommendedAction =
    band === 'BERISIKO'
      ? 'Kirim pesan WA personal + voucher comeback 10%.'
      : band === 'PERHATIAN'
        ? 'Kirim follow-up katalog promo musiman terbaru.'
        : 'Pertahankan layanan cepat & program poin loyalitas.';

  return { riskScore, band, recommendedAction };
}
