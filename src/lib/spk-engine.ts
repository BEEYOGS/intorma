/**
 * Mesin SPK terpadu: proyeksi satu tahap kanonik dari data pesanan nyata,
 * gerbang yang harus lolos, transisi sah dari state machine, dan aksi cerdas.
 *
 * Semua fungsi murni dan deterministik. Server memakai fungsi blokir* untuk
 * menegakkan aturan yang sama dengan UI, sehingga tidak ada dua definisi
 * "boleh lanjut" yang bisa saling bertentangan.
 */
import type { Order, ProofStatus, QcRecord } from './types';
import {
  allowedSpkStages,
  type SpkStage,
} from './spk-state-machine';
import {
  analisisAntreanSpk,
  analisisSpk,
  pembayaranTerkonfirmasi,
  type SpkAksiRekomendasi,
  type SpkInsight,
  type SpkTingkatRisiko,
} from './spk-intelligence';
import { designStageLabel, workflowCompletionBlocker } from './workflow';
import { qcCompletionBlocker } from './qc';

export type SpkGerbangKode = 'pembayaran' | 'desain' | 'proof' | 'qc' | 'lapangan';

export interface SpkGerbang {
  kode: SpkGerbangKode;
  label: string;
  lolos: boolean;
  pesan: string;
}

export interface MesinSpkOrder {
  orderCode: string;
  spkNo: string;
  tahap: SpkStage;
  tahapLabel: string;
  progres: number;
  /** Tahap yang sah dituju dari tahap sekarang menurut state machine. */
  transisiSah: SpkStage[];
  gerbang: SpkGerbang[];
  /** Gerbang yang belum lolos untuk pesanan aktif; kosong untuk pesanan tertutup. */
  blocker: string[];
  peringatan: string[];
  aksi: SpkAksiRekomendasi;
  risiko: number;
  tingkat: SpkTingkatRisiko;
}

export interface RingkasanMesinSpk {
  total: number;
  perTahap: Record<SpkStage, number>;
  terblokir: number;
  siapProduksi: number;
}

export interface HasilMesinSpk {
  generatedAt: string;
  items: MesinSpkOrder[];
  ringkasan: RingkasanMesinSpk;
}

export interface OpsiMesinSpk {
  now?: number;
  proofStatus?: ProofStatus;
  semuaOrder?: readonly Order[];
}

export interface OpsiAntreanMesinSpk {
  now?: number;
  proofStatusByCode?: Record<string, ProofStatus>;
}

export const SPK_STAGE_LABEL: Record<SpkStage, string> = {
  draft: 'Draft / brief masuk',
  admin_review: 'Peninjauan admin',
  invoiced: 'Menunggu pembayaran',
  paid: 'Sudah dibayar, siap produksi',
  designer_final_check: 'Desain & verifikasi',
  production: 'Produksi',
  qc: 'Quality control',
  pickup: 'Serah terima',
  done: 'Selesai',
  cancelled: 'Dibatalkan',
};

export const SPK_STAGE_PROGRESS: Record<SpkStage, number> = {
  draft: 5,
  admin_review: 15,
  invoiced: 30,
  paid: 45,
  designer_final_check: 55,
  production: 70,
  qc: 85,
  pickup: 95,
  done: 100,
  cancelled: 0,
};

function orderAktif(order: Order): boolean {
  return order.status !== 'selesai' && order.status !== 'batal';
}

/**
 * Proyeksikan data pesanan nyata (status, tahap desain, pembayaran, checklist
 * produksi, QC) menjadi satu tahap SPK kanonik.
 */
export function proyeksiTahapSpk(order: Order): SpkStage {
  if (order.status === 'batal') return 'cancelled';
  if (order.status === 'selesai') return 'done';

  const wf = order.workflow;
  // `siap` tanpa verified_at belum sah menurut workflowCompletionBlocker,
  // jadi proyeksi tahap tidak boleh menganggapnya sudah siap produksi.
  const designReady =
    (wf.design_stage === 'siap' && Boolean(wf.verified_at)) ||
    wf.design_stage === 'tidak_wajib';
  const bayar = pembayaranTerkonfirmasi(order);

  if (order.status === 'revisi') return 'designer_final_check';

  if (order.status === 'dikerjakan') {
    if (!designReady) return 'designer_final_check';
    const qcStatus = order.qc?.status ?? 'tidak_wajib';
    if (qcStatus === 'rework') return 'production';
    const tasks = order.production_tasks ?? [];
    const semuaTugasSelesai = tasks.length > 0 && tasks.every((task) => task.done);
    if (qcStatus === 'belum') {
      return semuaTugasSelesai ? 'qc' : 'production';
    }
    if (tasks.length > 0 && !semuaTugasSelesai) return 'production';
    return 'pickup';
  }

  // status menunggu
  if (designReady) {
    return bayar ? 'paid' : 'invoiced';
  }
  if (wf.design_stage === 'brief') {
    return String(wf?.designer ?? '').trim() ? 'admin_review' : 'draft';
  }
  return 'designer_final_check';
}

/** Lima gerbang utama SPK; pesan mengikuti aturan yang ditegakkan server. */
export function gerbangSpk(
  order: Order,
  ctx: { proofStatus?: ProofStatus } = {},
): SpkGerbang[] {
  const wf = order.workflow;
  const wfStage = wf.design_stage;

  const bayarLolos = pembayaranTerkonfirmasi(order);
  const desainLolos =
    wfStage === 'tidak_wajib' ||
    (wfStage === 'siap' && Boolean(wf.verified_at));
  const desainPesan = desainLolos
    ? wfStage === 'tidak_wajib'
      ? 'Tanpa desain.'
      : 'Desain siap dan terverifikasi.'
    : wfStage === 'siap'
      ? 'Verifikasi desain belum dikunci.'
      : `Desain belum siap produksi (tahap: ${designStageLabel(wfStage)}).`;

  const proof = ctx.proofStatus;
  const proofLolos = proof !== 'menunggu' && proof !== 'revisi';
  const proofPesan =
    proof === 'menunggu'
      ? 'Proof desain terbaru masih menunggu persetujuan pelanggan.'
      : proof === 'revisi'
        ? 'Pelanggan masih meminta revisi proof desain. Selesaikan proof dulu sebelum menutup pesanan.'
        : 'Tidak ada proof tertunda.';

  const qcBlocker = qcCompletionBlocker(order.qc);
  const fieldLolos = !(
    wf.field?.enabled && wf.field?.status !== 'selesai'
  );

  return [
    {
      kode: 'pembayaran',
      label: 'Pembayaran',
      lolos: bayarLolos,
      pesan: bayarLolos
        ? 'Pembayaran terkonfirmasi.'
        : 'Pembayaran belum terkonfirmasi.',
    },
    {
      kode: 'desain',
      label: 'Desain & verifikasi',
      lolos: desainLolos,
      pesan: desainPesan,
    },
    {
      kode: 'proof',
      label: 'Proof pelanggan',
      lolos: proofLolos,
      pesan: proofPesan,
    },
    {
      kode: 'qc',
      label: 'Quality control',
      lolos: qcBlocker === null,
      pesan: qcBlocker ?? 'QC lolos atau tidak wajib.',
    },
    {
      kode: 'lapangan',
      label: 'Tim lapangan',
      lolos: fieldLolos,
      pesan: fieldLolos
        ? 'Tidak ada tugas lapangan tertunda.'
        : 'Tim lapangan belum menyelesaikan pekerjaan.',
    },
  ];
}

/** Blocker bila pesanan belum boleh masuk produksi (aturan uang). */
export function blokirMulaiProduksi(
  order: Pick<Order, 'paid' | 'payment_status'>,
): string | null {
  return pembayaranTerkonfirmasi(order)
    ? null
    : 'Pembayaran belum terkonfirmasi. Konfirmasi pembayaran/DP dulu sebelum lanjut produksi.';
}

/** Blocker penyelesaian pesanan: proof, workflow/desain/lapangan, lalu QC. */
export function blokirPenyelesaianSpk(
  order: Pick<Order, 'workflow' | 'qc'>,
  ctx: { proofStatus?: ProofStatus } = {},
): string | null {
  if (ctx.proofStatus === 'menunggu') {
    return 'Proof desain terbaru masih menunggu persetujuan pelanggan.';
  }
  if (ctx.proofStatus === 'revisi') {
    return 'Pelanggan masih meminta revisi proof desain. Selesaikan proof dulu sebelum menutup pesanan.';
  }
  const workflowBlocker = workflowCompletionBlocker(order.workflow);
  if (workflowBlocker) return workflowBlocker;
  return qcCompletionBlocker(order.qc);
}

/**
 * Pesanan selesai hanya boleh diubah QC-nya bila hasilnya tetap lolos/tidak
 * wajib; membuka kembali ke rework/belum harus lewat status Dikerjakan dulu.
 */
export function blokirPerubahanQc(
  order: Pick<Order, 'status'>,
  nextQc: Pick<QcRecord, 'status'> | null | undefined,
): string | null {
  if (
    order.status === 'selesai' &&
    nextQc &&
    nextQc.status !== 'lolos' &&
    nextQc.status !== 'tidak_wajib'
  ) {
    return 'Pesanan sudah selesai. Ubah status ke Dikerjakan dulu sebelum mencatat QC ulang.';
  }
  return null;
}

/**
 * Susun item mesin dari insight risiko yang sudah dihitung. Dipakai UI agar
 * tidak menghitung analisis risiko dua kali untuk pesanan yang sama.
 */
export function susunItemMesinSpk(
  order: Order,
  insight: SpkInsight,
  proofStatus?: ProofStatus,
): MesinSpkOrder {
  const tahap = proyeksiTahapSpk(order);
  const aktif = orderAktif(order);
  const gerbang = gerbangSpk(order, { proofStatus });
  const peringatan: string[] = [];
  if (aktif && order.workflow?.design_stage === 'siap' && !String(order.workflow?.preflight_note ?? '').trim()) {
    peringatan.push('Catatan pre-flight belum diisi.');
  }
  return {
    orderCode: order.code,
    spkNo: order.workflow.spk_no,
    tahap,
    tahapLabel: SPK_STAGE_LABEL[tahap],
    progres: SPK_STAGE_PROGRESS[tahap],
    transisiSah: allowedSpkStages(tahap).filter((stage) => stage !== tahap),
    gerbang,
    blocker: aktif ? gerbang.filter((item) => !item.lolos).map((item) => item.pesan) : [],
    peringatan,
    aksi: insight.aksi,
    risiko: insight.risiko,
    tingkat: insight.tingkat,
  };
}

export function evaluasiSpk(order: Order, ctx: OpsiMesinSpk = {}): MesinSpkOrder {
  const insight = analisisSpk(order, {
    now: ctx.now,
    proofStatus: ctx.proofStatus,
    semuaOrder: ctx.semuaOrder,
  });
  return susunItemMesinSpk(order, insight, ctx.proofStatus);
}

/**
 * Antrean SPK aktif diurutkan risiko (sama dengan analisis SPK Cerdas),
 * dilengkapi tahap kanonik, gerbang, dan ringkasan per tahap.
 */
export function evaluasiAntreanSpk(
  orders: readonly Order[],
  ctx: OpsiAntreanMesinSpk = {},
): HasilMesinSpk {
  const now = ctx.now ?? Date.now();
  const proofStatusByCode = ctx.proofStatusByCode ?? {};
  const antrean = analisisAntreanSpk(orders, { now, proofStatusByCode });
  const byCode = new Map(orders.map((order) => [order.code, order]));
  const items: MesinSpkOrder[] = [];
  for (const insight of antrean.items) {
    const order = byCode.get(insight.orderCode);
    if (!order) continue;
    items.push(susunItemMesinSpk(order, insight, proofStatusByCode[order.code]));
  }

  const perTahap: Record<SpkStage, number> = {
    draft: 0,
    admin_review: 0,
    invoiced: 0,
    paid: 0,
    designer_final_check: 0,
    production: 0,
    qc: 0,
    pickup: 0,
    done: 0,
    cancelled: 0,
  };
  for (const item of items) perTahap[item.tahap] += 1;

  return {
    generatedAt: new Date(now).toISOString(),
    items,
    ringkasan: {
      total: items.length,
      perTahap,
      terblokir: items.filter((item) => item.blocker.length > 0).length,
      siapProduksi: perTahap.paid,
    },
  };
}
