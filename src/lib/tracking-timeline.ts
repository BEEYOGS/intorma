/**
 * Timeline publik 8 tahap kanonik untuk halaman `/track/:tracking_token`.
 *
 * Semua fungsi murni agar mudah diuji dan konsisten antara API & UI.
 */
import type { Order, ProofStatus } from './types';

export type TrackingStageKey =
  | 'payment'
  | 'file_check'
  | 'design'
  | 'acc'
  | 'printing'
  | 'qc'
  | 'ready'
  | 'done';

export type TrackingStageState = 'done' | 'active' | 'pending' | 'cancelled';

export interface TrackingStageItem {
  key: TrackingStageKey;
  label: string;
  state: TrackingStageState;
  detail: string;
}

const STAGE_DEFS: ReadonlyArray<{ key: TrackingStageKey; label: string }> = [
  { key: 'payment', label: 'Menunggu Pembayaran' },
  { key: 'file_check', label: 'Verifikasi File' },
  { key: 'design', label: 'Desain' },
  { key: 'acc', label: 'Menunggu ACC' },
  { key: 'printing', label: 'Cetak' },
  { key: 'qc', label: 'QC' },
  { key: 'ready', label: 'Siap Ambil' },
  { key: 'done', label: 'Selesai' },
];

function isPaid(order: Pick<Order, 'paid' | 'payment_status'>): boolean {
  const ps = String(order.payment_status ?? '');
  return Boolean(order.paid) || ps === 'approved' || ps === 'paid';
}

export function buildTrackingTimeline(
  order: Pick<
    Order,
    'status' | 'paid' | 'payment_status' | 'file_status' | 'workflow' | 'qc' | 'pickup' | 'qty'
  >,
  latestProofStatus?: ProofStatus | null,
): TrackingStageItem[] {
  if (order.status === 'batal') {
    return STAGE_DEFS.map((def, idx) => ({
      key: def.key,
      label: def.label,
      state: idx === 0 ? 'cancelled' : 'pending',
      detail: idx === 0 ? 'Pesanan telah dibatalkan.' : 'Tidak dilanjutkan.',
    }));
  }

  const paid = isPaid(order);
  const designStage = order.workflow?.design_stage ?? 'brief';
  const qcStatus = order.qc?.status ?? 'belum';
  const handed = order.pickup?.handed ?? 0;
  const totalQty = order.qty && order.qty > 0 ? order.qty : 1;

  // Tentukan indeks tahap aktif (0..7) dan 8 (semua selesai).
  let activeIndex = 0;
  if (order.status === 'selesai') {
    activeIndex = 8;
  } else if (handed >= totalQty && totalQty > 0 && qcStatus === 'lolos') {
    activeIndex = 7;
  } else if (qcStatus === 'lolos' || (qcStatus === 'tidak_wajib' && order.status === 'dikerjakan' && designStage === 'siap')) {
    activeIndex = qcStatus === 'lolos' ? 6 : 4;
  } else if (qcStatus === 'rework') {
    activeIndex = 5;
  } else if (order.status === 'dikerjakan') {
    activeIndex = designStage === 'siap' ? 4 : 2;
  } else if (order.status === 'revisi' || latestProofStatus === 'revisi') {
    activeIndex = 3;
  } else if (latestProofStatus === 'menunggu' || designStage === 'verifikasi') {
    activeIndex = 3;
  } else if (!paid) {
    activeIndex = 0;
  } else if (designStage === 'desain') {
    activeIndex = 2;
  } else if (designStage === 'siap' || designStage === 'tidak_wajib') {
    activeIndex = 4;
  } else if (order.file_status === 'siap_cetak') {
    activeIndex = 2;
  } else {
    activeIndex = 1;
  }

  const details: Record<TrackingStageKey, string> = {
    payment: paid
      ? 'Pembayaran terverifikasi.'
      : order.payment_status === 'pending_review'
        ? 'Bukti bayar sedang diperiksa kasir.'
        : 'Menunggu pelunasan pesanan.',
    file_check:
      order.file_status === 'siap_cetak'
        ? 'File dinyatakan siap cetak.'
        : 'Tim mengecek resolusi, ukuran, dan kelengkapan file.',
    design:
      designStage === 'tidak_wajib'
        ? 'Langsung cetak tanpa tahap desain.'
        : designStage === 'siap'
          ? 'Desain final telah dikunci.'
          : 'Tim studio menyiapkan layout cetak.',
    acc:
      latestProofStatus === 'disetujui'
        ? 'Proof desain disetujui.'
        : latestProofStatus === 'revisi'
          ? 'Sedang memproses revisi dari catatan pelanggan.'
          : latestProofStatus === 'menunggu'
            ? 'Menunggu persetujuan proof dari pelanggan.'
            : designStage === 'verifikasi'
              ? 'Verifikasi akhir sebelum produksi.'
              : 'Menunggu preview desain.',
    printing:
      order.status === 'dikerjakan'
        ? 'Pesanan sedang diproses mesin produksi.'
        : activeIndex > 4
          ? 'Proses cetak selesai.'
          : 'Masuk antrean produksi.',
    qc:
      qcStatus === 'lolos'
        ? 'Lulus pemeriksaan kualitas.'
        : qcStatus === 'rework'
          ? 'Perlu perbaikan ulang sebelum siap ambil.'
          : qcStatus === 'tidak_wajib'
            ? 'QC tidak diwajibkan untuk pesanan ini.'
            : 'Menunggu pemeriksaan kualitas.',
    ready:
      handed > 0 && handed < totalQty
        ? `Sebagian diambil (${handed}/${totalQty}).`
        : activeIndex === 6
          ? 'Pesanan siap diambil / dikirim.'
          : activeIndex > 6
            ? 'Sudah diserahkan.'
            : 'Belum siap diambil.',
    done:
      order.status === 'selesai'
        ? 'Pesanan telah selesai. Terima kasih!'
        : 'Menunggu penyelesaian serah terima.',
  };

  return STAGE_DEFS.map((def, idx) => {
    let state: TrackingStageState;
    if (idx < activeIndex) state = 'done';
    else if (idx === activeIndex) state = 'active';
    else state = 'pending';
    return {
      key: def.key,
      label: def.label,
      state,
      detail: details[def.key],
    };
  });
}
