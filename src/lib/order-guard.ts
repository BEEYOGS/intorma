/**
 * Order Anomaly & Fraud Guard — deteksi pola pesanan berisiko sebelum naik cetak.
 */
export interface OrderGuardInput {
  wa: string;
  price: number;
  standardPrice: number;
  discountPercent: number;
  recentSubmitCountIn5Min?: number;
}

export function evaluateOrderRisk(input: OrderGuardInput): {
  level: 'AMAN' | 'TINJAU' | 'TAHAN';
  flags: string[];
} {
  const flags: string[] = [];
  const digits = String(input.wa ?? '').replace(/\D+/g, '');
  if (digits.length < 10) flags.push('Nomor WhatsApp tidak lengkap');
  if (input.discountPercent > 35) flags.push(`Diskon tidak wajar (${input.discountPercent}%)`);
  if (input.standardPrice > 0 && input.price < input.standardPrice * 0.5) {
    flags.push('Harga jauh di bawah standar (<50%)');
  }
  if ((input.recentSubmitCountIn5Min ?? 0) >= 4) {
    flags.push('Terdeteksi pengiriman berulang cepat (spam burst)');
  }

  const level = flags.length >= 2 ? 'TAHAN' : flags.length === 1 ? 'TINJAU' : 'AMAN';
  return { level, flags };
}
