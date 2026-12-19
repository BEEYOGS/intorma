/**
 * Penjaga: order tidak boleh masuk produksi sebelum pembayaran terpenuhi.
 *
 * Aturan bisnis: SPK hanya boleh masuk tahap `production` bila status
 * pembayaran sudah `lunas` atau `dp` (down payment diterima) sesuai kebijakan.
 * Modul ini murni agar bisa diuji dan dipakai oleh rute admin/produksi.
 */

export type StatusPembayaran = 'belum' | 'dp' | 'lunas' | 'gagal' | 'refund';

export interface RingkasanOrder {
  code: string;
  paymentStatus: StatusPembayaran;
  total: number;
  paidAmount: number;
  requiresFullPaymentBeforeProduction?: boolean;
}

export interface HasilPenjaga {
  boleh: boolean;
  alasan?: string;
}

export function bolehMasukProduksi(order: RingkasanOrder): HasilPenjaga {
  if (order.requiresFullPaymentBeforeProduction) {
    if (order.paymentStatus !== 'lunas') {
      return { boleh: false, alasan: 'Pembayaran penuh belum diterima.' };
    }
    return { boleh: true };
  }
  if (order.paymentStatus === 'belum' || order.paymentStatus === 'gagal') {
    return { boleh: false, alasan: 'Pembayaran belum diterima.' };
  }
  if (order.paymentStatus === 'refund') {
    return { boleh: false, alasan: 'Order dalam status refund.' };
  }
  return { boleh: true };
}

export function persentaseTerbayar(order: RingkasanOrder): number {
  if (order.total <= 0) return 0;
  const pct = (order.paidAmount / order.total) * 100;
  return Math.min(100, Math.max(0, Math.round(pct)));
}
