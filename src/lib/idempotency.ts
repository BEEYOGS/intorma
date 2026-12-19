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
