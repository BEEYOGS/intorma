/**
 * Permintaan revisi dengan alasan.
 *
 * Admin/desainer dapat meminta revisi pada SPK dengan alasan wajib.
 * Modul ini murni untuk pencatatan dan validasi.
 */

export interface PermintaanRevisi {
  id: string;
  orderCode: string;
  alasan: string;
  dimintaOleh: string;
  createdAt: string;
  status: 'open' | 'resolved';
}

export function buatPermintaanRevisi(input: {
  id: string;
  orderCode: string;
  alasan: string;
  dimintaOleh: string;
  now?: string;
}): PermintaanRevisi {
  const alasan = String(input.alasan ?? '').trim();
  if (!alasan) throw new Error('Alasan revisi wajib diisi.');
  if (!input.orderCode) throw new Error('Kode order wajib diisi.');
  const now = input.now ?? new Date().toISOString();
  return {
    id: input.id,
    orderCode: input.orderCode,
    alasan,
    dimintaOleh: input.dimintaOleh,
    createdAt: now,
    status: 'open',
  };
}

export function resolveRevisi(r: PermintaanRevisi, now?: string): PermintaanRevisi {
  return { ...r, status: 'resolved', createdAt: r.createdAt };
}

export function revisiTerbuka(list: PermintaanRevisi[]): PermintaanRevisi[] {
  return list.filter((r) => r.status === 'open');
}

export function validasiAlasan(alasan: string): boolean {
  return String(alasan ?? '').trim().length >= 5;
}
