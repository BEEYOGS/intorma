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

export const REWORK_STATUS_LABEL: Record<StatusRework, string> = {
  open: 'Terbuka',
  in_progress: 'Dikerjakan',
  done: 'Selesai',
  cancelled: 'Dibatalkan',
};

export const REWORK_ALASAN_MAX = 500;
export const REWORK_TUGAS_MAX = 20;
export const REWORK_RIWAYAT_MAX = 40;

export function isStatusRework(v: string): v is StatusRework {
  return (STATUS_REWORK_VALID as readonly string[]).includes(v);
}

function rapikanTeks(raw: unknown, max: number): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function keIso(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Menyelamatkan tugas rework dari JSON lama/rusak tanpa melempar error. */
export function normalisasiTugasRework(raw: unknown, orderCodeFallback = ''): TugasRework[] {
  if (!Array.isArray(raw)) return [];
  const out: TugasRework[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const id = rapikanTeks(row.id, 80);
    const status =
      typeof row.status === 'string' && isStatusRework(row.status) ? row.status : null;
    const alasan = rapikanTeks(row.alasan, REWORK_ALASAN_MAX);
    const createdAt = keIso(row.createdAt);
    if (!id || !status || !alasan || !createdAt) continue;
    const updatedAt = keIso(row.updatedAt) ?? createdAt;
    const orderCode =
      rapikanTeks(row.orderCode, 40) || rapikanTeks(orderCodeFallback, 40);
    const penanggung = rapikanTeks(row.penanggungJawab, 80);
    const riwayatMentah = Array.isArray(row.riwayat) ? row.riwayat : [];
    const riwayat = riwayatMentah
      .flatMap((event) => {
        if (!event || typeof event !== 'object' || Array.isArray(event)) return [];
        const e = event as Record<string, unknown>;
        const at = keIso(e.at) ?? createdAt;
        const eventStatus =
          typeof e.status === 'string' && isStatusRework(e.status) ? e.status : status;
        const note = rapikanTeks(e.note, 200);
        return [{ at, status: eventStatus, ...(note ? { note } : {}) }];
      })
      .slice(-REWORK_RIWAYAT_MAX);
    out.push({
      id,
      orderCode,
      alasan,
      ...(penanggung ? { penanggungJawab: penanggung } : {}),
      status,
      createdAt,
      updatedAt,
      riwayat:
        riwayat.length > 0
          ? riwayat
          : [
              {
                at: createdAt,
                status,
                ...(status === 'open' ? { note: 'Dibuat dari QC gagal' } : {}),
              },
            ],
    });
  }
  return out.slice(-REWORK_TUGAS_MAX);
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
