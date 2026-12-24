/**
 * Helper diagnosa kode error Midtrans Core API menjadi saran perbaikan bahasa Indonesia.
 */
export function diagnoseMidtransError(statusCode?: string, message?: string): string {
  const code = String(statusCode ?? '').trim();
  const msg = String(message ?? '').toLowerCase();

  if (code === '401' || msg.includes('access denied') || msg.includes('unauthorized')) {
    return 'Periksa kecocokan MIDTRANS_SERVER_KEY dengan MIDTRANS_IS_PRODUCTION (Production vs Sandbox).';
  }
  if (code === '402' || msg.includes('payment channel is not activated')) {
    return 'Channel pembayaran (QRIS/VA) belum diaktifkan di Dashboard Midtrans.';
  }
  if (code === '406' || msg.includes('duplicate')) {
    return 'Order ID duplikat di Midtrans; coba buat ulang tagihan baru.';
  }
  if (code === '400' && msg.includes('phone')) {
    return 'Format nomor telepon pelanggan tidak valid.';
  }
  if (code === '500' || code === '503') {
    return 'Layanan Midtrans sedang mengalami gangguan sementara; coba lagi sebentar.';
  }
  return '';
}
