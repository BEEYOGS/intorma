/**
 * Mesin transisi SPK (Surat Perintah Kerja) terpusat.
 *
 * Sebelumnya `canTransition` di `src/lib/status.ts` hanya mengenal 5 status
 * kasar (menunggu/dikerjakan/revisi/selesai/batal). Modul ini menambahkan
 * tahap-tahap SPK yang lebih rinci agar semua rute (admin, desainer, produksi,
 * QC, pengambilan) memakai SATU mesin transisi yang sama, dan setiap transisi
 * bisa dicatat sebagai event/timeline.
 *
 * Prinsip: transisi hanya boleh maju sesuai jalur, kecuali pembatalan dan
 * revisi yang memang mundur satu langkah. Tahap `cancelled` bisa dicapai dari
 * tahap mana pun sebelum `done`.
 */

export const SPK_STAGES = [
  'draft',
  'admin_review',
  'invoiced',
  'paid',
  'designer_final_check',
  'production',
  'qc',
  'pickup',
  'done',
  'cancelled',
] as const;

export type SpkStage = (typeof SPK_STAGES)[number];

export function isSpkStage(value: string): value is SpkStage {
  return (SPK_STAGES as readonly string[]).includes(value);
}

export const SPK_TRANSITIONS: Record<SpkStage, readonly SpkStage[]> = {
  draft: ['admin_review', 'cancelled'],
  admin_review: ['invoiced', 'draft', 'cancelled'],
  invoiced: ['paid', 'admin_review', 'cancelled'],
  paid: ['designer_final_check', 'cancelled'],
  designer_final_check: ['production', 'invoiced', 'cancelled'],
  production: ['qc', 'designer_final_check', 'cancelled'],
  qc: ['pickup', 'production', 'cancelled'],
  pickup: ['done', 'qc', 'cancelled'],
  done: [],
  cancelled: ['draft'],
};

export function canTransitionSpk(from: string, to: string): boolean {
  if (!isSpkStage(from) || !isSpkStage(to)) return false;
  if (from === to) return true;
  return SPK_TRANSITIONS[from].includes(to);
}

export function allowedSpkStages(current: string): readonly SpkStage[] {
  if (!isSpkStage(current)) return SPK_STAGES;
  return [current, ...SPK_TRANSITIONS[current].filter((s) => s !== current)];
}

/** Pemetaan dari status pesanan lama ke tahap SPK terdekat. */
export const LEGACY_STATUS_TO_SPK: Record<string, SpkStage> = {
  menunggu: 'admin_review',
  dikerjakan: 'production',
  revisi: 'designer_final_check',
  selesai: 'done',
  batal: 'cancelled',
};

export function legacyToSpk(status: string): SpkStage {
  return LEGACY_STATUS_TO_SPK[status] ?? 'draft';
}
