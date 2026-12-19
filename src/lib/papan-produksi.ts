/**
 * Pembantu papan produksi (kanban): pengurutan dan pengelompokan SPK.
 *
 * Papan produksi menampilkan antrean SPK siap produksi, diurutkan berdasarkan
 * prioritas (urgent lebih dulu), lalu tenggat (lebih dekat lebih dulu), lalu
 * tanggal dibuat (FIFO). Modul ini murni agar bisa diuji tanpa DOM.
 */

export type PrioritasSpk = 'urgent' | 'tinggi' | 'normal' | 'rendah';

export interface ItemPapan {
  code: string;
  stage: string;
  priority: PrioritasSpk;
  dueAt: string | null; // ISO date
  createdAt: string; // ISO date
  machine?: string;
}

const BOBOT_PRIORITAS: Record<PrioritasSpk, number> = {
  urgent: 0,
  tinggi: 1,
  normal: 2,
  rendah: 3,
};

export function prioritasValid(p: string): p is PrioritasSpk {
  return p === 'urgent' || p === 'tinggi' || p === 'normal' || p === 'rendah';
}

export function urutkanPapan(items: ItemPapan[]): ItemPapan[] {
  return [...items].sort((a, b) => {
    const pa = prioritasValid(a.priority) ? BOBOT_PRIORITAS[a.priority] : 2;
    const pb = prioritasValid(b.priority) ? BOBOT_PRIORITAS[b.priority] : 2;
    if (pa !== pb) return pa - pb;
    const da = a.dueAt ? Date.parse(a.dueAt) : Infinity;
    const db = b.dueAt ? Date.parse(b.dueAt) : Infinity;
    if (da !== db) return da - db;
    return Date.parse(a.createdAt) - Date.parse(b.createdAt);
  });
}

export function kelompokkanPerTahap(items: ItemPapan[]): Record<string, ItemPapan[]> {
  const out: Record<string, ItemPapan[]> = {};
  for (const it of items) {
    (out[it.stage] ??= []).push(it);
  }
  for (const k of Object.keys(out)) {
    out[k] = urutkanPapan(out[k]);
  }
  return out;
}

export function hitungTerlambat(items: ItemPapan[], now: Date = new Date()): number {
  return items.filter((it) => it.dueAt && Date.parse(it.dueAt) < now.getTime() && it.stage !== 'done' && it.stage !== 'cancelled').length;
}
