/**
 * WhatsApp Lead Scoring Engine (0–100) untuk memprioritaskan prospek bernilai tinggi.
 */
export function scoreWaLead(message: string, isRepeatCustomer = false): {
  score: number;
  temperature: 'HOT' | 'WARM' | 'COLD';
  signals: string[];
} {
  const lower = String(message ?? '').toLowerCase();
  let score = 15;
  const signals: string[] = [];

  if (/(urgent|kilat|sameday|hari ini|besok|cepat)/.test(lower)) {
    score += 25;
    signals.push('Urgensi tinggi');
  }
  if (/(event|seminar|kantor|instansi|pt |cv |tender|grosir|ratusan|ribu)/.test(lower)) {
    score += 25;
    signals.push('Potensi B2B / volume besar');
  }
  if (/(harga|penawaran|invoice|po |transfer|qris|dp|pesan)/.test(lower)) {
    score += 20;
    signals.push('Niat beli kuat');
  }
  if (isRepeatCustomer) {
    score += 15;
    signals.push('Pelanggan repeat');
  }

  score = Math.min(100, score);
  const temperature = score >= 65 ? 'HOT' : score >= 40 ? 'WARM' : 'COLD';
  return { score, temperature, signals };
}
