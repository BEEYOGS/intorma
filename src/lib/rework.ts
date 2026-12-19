/**
 * Pelacakan tugas rework (QC gagal).
 *
 * Saat QC gagal, dibuat tugas rework yang bisa ditelusuri: kode SPK asal,
 * alasan, penanggung jawab, status, dan riwayat. Modul ini murni agar bisa
 * diuji tanpa DOM/server.
 */

export type StatusRework = 'open' | 'in_progress' | 'done' | 'cancelled';

export interface TugasRework {
  id: string;
  orderCode: string;
  alasan: string;
  penanggungJawab?: string;
  status: StatusRework;
  createdAt: string;
  updatedAt: string;
  riwayat: { at: string; status: StatusRework; note?: string }[];
}

export const STATUS_REWORK_VALID: readonly StatusRework[] = ['open', 'in_progress', 'done', 'cancelled'];

export function isStatusRework(v: string): v is StatusRework {
  return (STATUS_REWORK_VALID as readonly string[]).includes(v);
}

export function buatRework(input: {
  id: string;
  orderCode: string;
  alasan: string;
  penanggungJawab?: string;
  now?: string;
}): TugasRework {
  const now = input.now ?? new Date().toISOString();
  return {
    id: input.id,
    orderCode: input.orderCode,
    alasan: input.alasan,
    penanggungJawab: input.penanggungJawab,
    status: 'open',
    createdAt: now,
    updatedAt: now,
    riwayat: [{ at: now, status: 'open', note: 'Dibuat dari QC gagal' }],
  };
}

export function transisiRework(tugas: TugasRework, next: StatusRework, note?: string, now?: string): TugasRework {
  if (!isStatusRework(next)) throw new Error('status tidak valid');
  const time = now ?? new Date().toISOString();
  return {
    ...tugas,
    status: next,
    updatedAt: time,
    riwayat: [...tugas.riwayat, { at: time, status: next, note }],
  };
}

export function reworkTerbuka(list: TugasRework[]): TugasRework[] {
  return list.filter((t) => t.status === 'open' || t.status === 'in_progress');
}

export function hitungReworkPerOrder(list: TugasRework[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of list) {
    out[t.orderCode] = (out[t.orderCode] ?? 0) + 1;
  }
  return out;
}
