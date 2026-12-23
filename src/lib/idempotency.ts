/**
 * Validasi kunci idempotensi untuk settlement pembayaran.
 *
 * Settlement Midtrans yang sama tidak boleh tercatat dua kali. Modul ini
 * memvalidasi format kunci idempotensi dan membantu deduplikasi.
 */

export interface KunciIdempotensi {
  orderCode: string;
  transactionId: string;
  provider: string;
}

export function buatKunci(k: KunciIdempotensi): string {
  return `${k.provider}:${k.orderCode}:${k.transactionId}`.toLowerCase();
}

export function validasiKunci(k: KunciIdempotensi): boolean {
  return Boolean(k.orderCode && k.transactionId && k.provider);
}

export function dedup(list: KunciIdempotensi[]): KunciIdempotensi[] {
  const seen = new Set<string>();
  const out: KunciIdempotensi[] = [];
  for (const k of list) {
    const key = buatKunci(k);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(k);
  }
  return out;
}

export interface EventWebhookMidtrans {
  orderCode: string;
  orderId: string;
  statusCode: string;
  grossAmount: string;
}

/**
 * Kunci dedupe untuk satu notifikasi webhook Midtrans.
 *
 * Hanya memakai tiga field yang dicakup tanda tangan Midtrans (`order_id`,
 * `status_code`, `gross_amount`); field lain di payload bebas dipalsukan tanpa
 * membatalkan tanda tangan. Notifikasi baru untuk status berbeda (mis. pending
 * `201` lalu settlement `200`) harus tetap diproses, jadi status dan nominal
 * ikut masuk kunci.
 */
export function kunciEventMidtrans(input: EventWebhookMidtrans): string {
  const orderCode = String(input.orderCode ?? '').trim();
  const orderId = String(input.orderId ?? '').trim();
  const statusCode = String(input.statusCode ?? '').trim();
  const grossAmount = String(input.grossAmount ?? '').trim();
  if (!orderCode || !orderId || !statusCode || !grossAmount) return '';
  return buatKunci({
    provider: 'midtrans',
    orderCode,
    transactionId: `${orderId}|${statusCode}|${grossAmount}`,
  });
}
